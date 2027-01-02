const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const readline = require('readline');
const { BUILD_DIR, ENGINE_MISSING_MSG, SIZE_BY_CELLS } = require('./config');
const { sendJson } = require('./httpUtils');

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

function runEngineArgs(args, grid = null) {
  return new Promise((resolve, reject) => {
    const enginePath = resolveEnginePath();
    if (!enginePath) {
      reject(new Error(ENGINE_MISSING_MSG));
      return;
    }

    const finalArgs = grid ? [...args, `--size=${SIZE_BY_CELLS[grid.length]}`] : args;
    const child = spawn(enginePath, finalArgs, {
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

    if (grid) {
      child.stdin.write(grid.join(' ') + '\n');
    }
    child.stdin.end();
  });
}

function runEngineOnce(mode, grid) {
  return runEngineArgs([`--${mode}`], grid);
}

function generatePuzzle(difficulty = 'easy') {
  return runEngineArgs([`--generate=${difficulty}`]);
}

function checkSolvable(grid) {
  return runEngineArgs(['--check-solvable'], grid);
}

function getHints(grid, count = 3) {
  return runEngineArgs([`--hint=${count}`], grid);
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

  const child = spawn(enginePath, ['--stream', `--size=${SIZE_BY_CELLS[grid.length]}`], {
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

module.exports = {
  isExistingFile,
  resolveEnginePath,
  runEngineOnce,
  generatePuzzle,
  checkSolvable,
  getHints,
  handleStreamSolve,
};
