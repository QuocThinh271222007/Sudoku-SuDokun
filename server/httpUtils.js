const { MAX_BODY_BYTES, SIZE_BY_CELLS } = require('./config');

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readRequestBody(req, maxBytes = MAX_BODY_BYTES) {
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
  const size = parsed && Array.isArray(parsed.grid) ? SIZE_BY_CELLS[parsed.grid.length] : undefined;
  if (!size) {
    return { error: 'Payload must contain "grid" as an array of 9, 36 or 81 integers (0..N)' };
  }
  const grid = new Array(size * size);
  for (let i = 0; i < grid.length; i++) {
    const val = Number(parsed.grid[i]);
    if (!Number.isInteger(val) || val < 0 || val > size) {
      return { error: `Invalid cell value at index ${i}: must be integer 0..${size}` };
    }
    grid[i] = val;
  }
  return { grid };
}

function parseGeneratePayload(rawBody) {
  if (!rawBody || !rawBody.trim()) return { difficulty: 'easy' };
  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { error: 'Invalid JSON body' };
  }
  const allowed = new Set(['easy', 'medium', 'hard', 'expert', 'minimal17']);
  const difficulty = String((parsed && parsed.difficulty) || 'easy').toLowerCase();
  if (!allowed.has(difficulty)) {
    return { error: 'Invalid difficulty: must be easy, medium, hard, or expert' };
  }
  return { difficulty };
}

function parseHintPayload(rawBody) {
  const base = parseGridPayload(rawBody);
  if (base.error) return base;
  let count = 3;
  try {
    const parsed = JSON.parse(rawBody);
    if (parsed && parsed.count !== undefined) {
      const n = Number(parsed.count);
      if (!Number.isInteger(n) || n < 1 || n > 10) {
        return { error: 'Invalid "count": must be integer 1..10' };
      }
      count = n;
    }
  } catch {
    // already validated in parseGridPayload
  }
  return { grid: base.grid, count };
}

module.exports = {
  sendJson,
  readRequestBody,
  parseGridPayload,
  parseGeneratePayload,
  parseHintPayload,
};
