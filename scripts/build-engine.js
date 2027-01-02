const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(ROOT_DIR, 'build');
const ENGINE_INCLUDE_DIR = path.join('engine', 'include');
const ENGINE_SRC_DIR = path.join('engine', 'src');
const EXE_EXT = process.platform === 'win32' ? '.exe' : '';
const CXX_FLAGS = ['-std=c++17', '-O2', '-Wall', '-Wextra', `-I${ENGINE_INCLUDE_DIR}`];

function findCompiler() {
  const candidates = process.env.CXX
    ? [process.env.CXX]
    : ['g++', 'clang++', 'c++'];

  for (const cmd of candidates) {
    const probe = spawnSync(cmd, ['--version'], { stdio: 'ignore' });
    if (!probe.error && probe.status === 0) {
      return cmd;
    }
  }
  return null;
}

function compileTarget(compiler, sources, outputRelPath) {
  const outputPath = path.join(ROOT_DIR, outputRelPath);
  const srcPaths = sources.map((file) => path.join(ENGINE_SRC_DIR, file));
  const args = [...CXX_FLAGS, ...srcPaths, '-o', outputPath];
  console.log(`[build] ${compiler} ${args.join(' ')}`);

  const res = spawnSync(compiler, args, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });

  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

function main() {
  const compiler = findCompiler();
  if (!compiler) {
    console.error('Error: No C++ compiler found (tried CXX, g++, clang++, c++).');
    process.exit(1);
  }

  fs.mkdirSync(BUILD_DIR, { recursive: true });

  compileTarget(
    compiler,
    ['api_main.cpp', 'SudokuAdvisor.cpp', 'SudokuGenerator.cpp', 'SudokuGraph.cpp', 'Graph.cpp'],
    path.join('build', `sudoku_engine${EXE_EXT}`)
  );

  compileTarget(
    compiler,
    ['main.cpp', 'SudokuGraph.cpp', 'Graph.cpp'],
    `sudoku${EXE_EXT}`
  );

  console.log('[build] Done.');
}

main();
