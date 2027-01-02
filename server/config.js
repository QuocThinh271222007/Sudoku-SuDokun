const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

// Số ô -> cạnh bảng: 3x3, 6x6, 9x9
const SIZE_BY_CELLS = { 9: 3, 36: 6, 81: 9 };

module.exports = {
  SIZE_BY_CELLS,
  PORT: Number(process.env.PORT || 3000),
  HOST: process.env.HOST || '127.0.0.1',
  ROOT_DIR,
  BUILD_DIR: path.join(ROOT_DIR, 'build'),
  PUBLIC_DIR: path.join(ROOT_DIR, 'public'),
  MAX_BODY_BYTES: 64 * 1024,
  ENGINE_MISSING_MSG: 'C++ engine binary not found. Run `npm run build:engine` (or `make`) first.',
  MIME_TYPES: {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
  },
};
