const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const readline = require('readline');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const BUILD_DIR = path.join(__dirname, 'build');
const PUBLIC_DIR = path.join(__dirname, 'public');
const ENGINE_MISSING_MSG = 'C++ engine binary not found. Run `npm run build:engine` (or `make`) first.';

function isExistingFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function resolveEnginePath() {
  const customPath = process.env.ENGINE_PATH || process.env.SUDOKU_ENGINE_PATH;
  if (customPath) {
    const resolved = path.resolve(customPath);
    if (isExistingFile(resolved)) return resolved;
  }

  const candidates = process.platform === 'win32'
    ? ['sudoku_engine.exe', 'sudoku_engine']
    : ['sudoku_engine', 'sudoku_engine.exe'];

  for (const name of candidates) {
    const candidatePath = path.join(BUILD_DIR, name);
    if (isExistingFile(candidatePath)) return candidatePath;
  }

  return null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readRequestBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseGridPayload(rawBody) {
  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { error: 'Invalid JSON body' };
  }
  if (!parsed || !Array.isArray(parsed.grid) || parsed.grid.length !== 81) {
    return { error: 'Payload must contain "grid" as an array of 81 integers (0..9)' };
  }
  const grid = new Array(81);
  for (let i = 0; i < 81; i++) {
    const val = Number(parsed.grid[i]);
    if (!Number.isInteger(val) || val < 0 || val > 9) {
      return { error: `Invalid cell value at index ${i}: must be integer 0..9` };
    }
    grid[i] = val;
  }
  return { grid };
}

function runEngineOnce(mode, grid) {
  return new Promise((resolve, reject) => {
    const enginePath = resolveEnginePath();
    if (!enginePath) {
      reject(new Error(ENGINE_MISSING_MSG));
      return;
    }

    const child = spawn(enginePath, [`--${mode}`], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Engine exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(new Error(`Failed to parse engine output: ${err.message}`));
      }
    });

    child.stdin.write(grid.join(' ') + '\n');
    child.stdin.end();
  });
}

function handleStreamSolve(req, res, grid) {
  const enginePath = resolveEnginePath();
  if (!enginePath) {
    sendJson(res, 500, { error: ENGINE_MISSING_MSG });
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });

  const child = spawn(enginePath, ['--stream'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  let closed = false;
  req.on('close', () => {
    closed = true;
    if (!child.killed) child.kill('SIGTERM');
  });

  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (closed || !line.trim()) return;
    try {
      const msg = JSON.parse(line);
      if (msg.kind === 'meta') {
        res.write(`event: meta\ndata: ${JSON.stringify(msg)}\n\n`);
      } else if (msg.kind === 'event') {
        res.write(`event: step\ndata: ${JSON.stringify(msg.event)}\n\n`);
      } else if (msg.kind === 'summary') {
        res.write(`event: summary\ndata: ${JSON.stringify(msg)}\n\n`);
      }
    } catch {
      // ignore malformed line
    }
  });

  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });

  child.on('error', (err) => {
    if (closed) return;
    res.write(`event: error\ndata: ${JSON.stringify({ error: err.message || 'Failed to start C++ engine' })}\n\n`);
    res.write('event: done\ndata: {}\n\n');
    res.end();
  });

  child.on('close', (code) => {
    if (closed) return;
    if (code !== 0) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: stderr.trim() || `Engine exited with code ${code}` })}\n\n`);
    }
    res.write('event: done\ndata: {}\n\n');
    res.end();
  });

  child.stdin.write(grid.join(' ') + '\n');
  child.stdin.end();
}

function serveStatic(req, res, pathname) {
  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, relPath);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, data) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500);
      res.end(err.code === 'ENOENT' ? 'Not Found' : 'Internal Server Error');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      const enginePath = resolveEnginePath();
      return sendJson(res, 200, {
        ok: Boolean(enginePath),
        engine: 'SudokuGraph C++ (Backtracking + DSATUR)',
        platform: process.platform,
        enginePath: enginePath ? path.relative(__dirname, enginePath) : null,
      });
    }

    if (req.method === 'POST' && pathname === '/api/validate') {
      const raw = await readRequestBody(req);
      const { grid, error } = parseGridPayload(raw);
      if (error) return sendJson(res, 400, { error });
      const result = await runEngineOnce('validate', grid);
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && pathname === '/api/solve') {
      const raw = await readRequestBody(req);
      const { grid, error } = parseGridPayload(raw);
      if (error) return sendJson(res, 400, { error });
      const result = await runEngineOnce('solve', grid);
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && pathname === '/api/solve/stream') {
      const raw = await readRequestBody(req);
      const { grid, error } = parseGridPayload(raw);
      if (error) return sendJson(res, 400, { error });
      return handleStreamSolve(req, res, grid);
    }

    if (req.method === 'GET') {
      return serveStatic(req, res, pathname);
    }

    sendJson(res, 405, { error: 'Method Not Allowed' });
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`SudokuGraph Visualizer server listening on http://${HOST}:${PORT}`);
});
