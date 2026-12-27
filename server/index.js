const http = require('http');
const { PORT, HOST } = require('./config');
const { handleRequest } = require('./routes');

const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  console.log(`SudokuGraph Visualizer server listening on http://${HOST}:${PORT}`);
});

module.exports = server;
