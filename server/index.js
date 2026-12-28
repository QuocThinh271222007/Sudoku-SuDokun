const http = require('http');
const { PORT, HOST } = require('./config');
const { handleRequest } = require('./routes');

const hasExplicitPort = Boolean(process.env.PORT);
const MAX_PORT_RETRIES = 20;
let currentPort = PORT;

const server = http.createServer(handleRequest);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && !hasExplicitPort && currentPort < PORT + MAX_PORT_RETRIES) {
    console.warn(`Port ${currentPort} is already in use, retrying on ${currentPort + 1}...`);
    currentPort += 1;
    server.listen(currentPort, HOST);
    return;
  }
  console.error(`Failed to start server on http://${HOST}:${currentPort}: ${err.message}`);
  process.exit(1);
});

server.on('listening', () => {
  console.log(`SudokuGraph Visualizer server listening on http://${HOST}:${currentPort}`);
});

server.listen(currentPort, HOST);

module.exports = server;
