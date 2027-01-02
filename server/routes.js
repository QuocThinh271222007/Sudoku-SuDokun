const path = require('path');
const { ROOT_DIR } = require('./config');
const {
  sendJson,
  readRequestBody,
  parseGridPayload,
  parseGeneratePayload,
  parseHintPayload,
} = require('./httpUtils');
const {
  resolveEnginePath,
  runEngineOnce,
  generatePuzzle,
  checkSolvable,
  getHints,
  handleStreamSolve,
} = require('./engine');
const { serveStatic } = require('./static');

async function handleRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      const enginePath = resolveEnginePath();
      return sendJson(res, 200, {
        ok: Boolean(enginePath),
        engine: 'SudokuGraph C++ (Backtracking + DSATUR)',
        platform: process.platform,
        enginePath: enginePath ? path.relative(ROOT_DIR, enginePath) : null,
      });
    }

    if (req.method === 'POST' && pathname === '/api/generate') {
      const raw = await readRequestBody(req);
      const { difficulty, error } = parseGeneratePayload(raw);
      if (error) return sendJson(res, 400, { error });
      const result = await generatePuzzle(difficulty);
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && pathname === '/api/check-solvable') {
      const raw = await readRequestBody(req);
      const { grid, error } = parseGridPayload(raw);
      if (error) return sendJson(res, 400, { error });
      const result = await checkSolvable(grid);
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && pathname === '/api/hint') {
      const raw = await readRequestBody(req);
      const { grid, count, error } = parseHintPayload(raw);
      if (error) return sendJson(res, 400, { error });
      const result = await getHints(grid, count);
      return sendJson(res, 200, result);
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
}

module.exports = { handleRequest };
