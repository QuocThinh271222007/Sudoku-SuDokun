import { NEIGHBORS, pickPuzzle } from './graphMath.js';
import { state, el } from './state.js';
import { fetchValidate, fetchGenerate } from './api.js';
import {
  setBanner,
  updateCellInspectorBar,
  renderBoard,
  renderKPIs,
  renderStepInspector,
  renderDepthChart,
  renderTraceLog,
} from './render.js';
import { stopPlayback, resetTrace, updatePlaybackControls } from './playback.js';
import { clearHintPanel } from './advisor.js';

export function refreshConflicts() {
  const bad = [];
  for (let v = 0; v < 81; v++) {
    const c = state.currentGrid[v];
    if (c && NEIGHBORS[v].some((u) => state.currentGrid[u] === c)) bad.push(v);
  }
  state.conflicts = bad;
}

export function tickTimer() {
  const ms = state.elapsedMs + (state.timerId ? Date.now() - state.timerStartedAt : 0);
  const s = Math.floor(ms / 1000);
  el.gameTimer.textContent =
    String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

export function stopTimer() {
  if (state.timerId) {
    state.elapsedMs += Date.now() - state.timerStartedAt;
    clearInterval(state.timerId);
    state.timerId = null;
  }
  tickTimer();
}

export function startTimer(reset = true) {
  stopTimer();
  if (reset) state.elapsedMs = 0;
  state.timerStartedAt = Date.now();
  state.timerId = setInterval(tickTimer, 250);
  tickTimer();
}

export function updateGameHud() {
  el.gameErrors.textContent = `Lỗi: ${state.errors}`;
  el.btnNote.textContent = `Ghi chú: ${state.noteMode ? 'Bật' : 'Tắt'}`;
  el.btnNote.classList.toggle('is-on', state.noteMode);
  const inReplay = state.events.length > 0 || state.isStreaming;
  const lock = !state.gameMode || inReplay;

  el.playbackDeck.classList.toggle('hidden', !inReplay);
  el.numpad.classList.toggle('hidden', inReplay);
  el.gameBar.classList.toggle('hidden', inReplay);

  el.btnUndo.disabled = lock || state.undoStack.length === 0;
  el.btnCheckSolvable.disabled = inReplay;
  el.btnHint.disabled = inReplay;
  el.btnNote.disabled = lock;
  el.btnBackToGame.classList.toggle('hidden', !(state.gameMode && state.playerSnapshot));
}

export function loadGrid(grid, asGame = true, precomputedSolution = null) {
  state.initialGrid = [...grid];
  state.conflicts = [];
  state.solution = precomputedSolution ? [...precomputedSolution] : null;
  state.notes = Array.from({ length: 81 }, () => new Set());
  state.undoStack = [];
  state.errors = 0;
  state.noteMode = false;
  state.playerSnapshot = null;
  clearHintPanel();
  resetTrace();
  state.gameMode = asGame;
  if (asGame) {
    startTimer(true);
  } else {
    stopTimer();
    state.elapsedMs = 0;
    tickTimer();
  }
  renderBoard();
  updateGameHud();
  validateBoard(true);
}

export async function validateBoard(silent = false) {
  try {
    const data = await fetchValidate(state.initialGrid);

    state.conflicts = data.conflicts || [];
    state.candidateMasks = data.candidateMasks || new Array(81).fill(0);
    el.boardSummary.textContent = `${data.givenCount} gợi ý · ${data.emptyCount} trống`;

    if (state.gameMode && state.events.length === 0) {
      if (data.valid) {
        refreshConflicts();
        if (state.conflicts.length > 0) {
          setBanner('error', `Bàn của bạn có ${state.conflicts.length} đỉnh trùng màu với đỉnh kề (ô màu đỏ).`);
        } else if (!silent) {
          setBanner('success', `Chưa có xung đột (${data.vertices} đỉnh, ${data.edges} cạnh).`);
        } else {
          setBanner(null, '');
        }
        renderBoard();
        updateCellInspectorBar();
        return state.conflicts.length === 0;
      }
    }

    if (!data.valid) {
      el.kpiStatus.textContent = 'XUNG ĐỘT';
      setBanner('error', `Phát hiện xung đột tô màu tại ${data.conflicts.length} đỉnh (trùng màu cùng hàng/cột/khối).`);
    } else {
      if (!state.stats) el.kpiStatus.textContent = 'HỢP LỆ';
      if (!silent) {
        setBanner('success', `Bảng hợp lệ (${data.vertices} đỉnh, ${data.edges} cạnh, 0 xung đột).`);
      } else {
        setBanner(null, '');
      }
    }
    renderBoard();
    updateCellInspectorBar();
    return data.valid;
  } catch (err) {
    setBanner('error', `Lỗi kết nối backend: ${err.message}`);
    return false;
  }
}

export function selectCell(v) {
  state.selectedCell = v;
  renderBoard();
  updateCellInspectorBar();
}

function checkWin() {
  if (!state.gameMode || state.events.length > 0) return;
  if (state.currentGrid.includes(0) || state.conflicts.length > 0) return;
  stopTimer();
  setBanner('success',
    `Chúc mừng! 81 đỉnh đã được tô màu hợp lệ. Thời gian ${el.gameTimer.textContent}, ${state.errors} lỗi.`);
}

export function placeDigit(v, digit, countError) {
  const prev = state.currentGrid[v];
  if (prev === digit) return;
  state.undoStack.push({ v, prev, prevNotes: new Set(state.notes[v]) });
  state.currentGrid[v] = digit;
  state.notes[v].clear();
  clearHintPanel();
  refreshConflicts();
  if (countError && digit !== 0 && state.conflicts.includes(v)) state.errors++;
  renderBoard();
  updateGameHud();
  checkWin();
}

export function editSelectedCell(digit) {
  if (state.isStreaming || state.selectedCell === null) return;
  const v = state.selectedCell;

  if (!state.gameMode) {
    if (state.events.length > 0) resetTrace();
    state.initialGrid[v] = digit;
    state.currentGrid[v] = digit;
    renderBoard();
    validateBoard(true);
    return;
  }

  if (state.events.length > 0) exitReplay();
  if (state.initialGrid[v] !== 0) return;

  if (state.noteMode && digit !== 0) {
    if (state.currentGrid[v] !== 0) return;
    const s = state.notes[v];
    if (s.has(digit)) s.delete(digit); else s.add(digit);
    renderBoard();
    return;
  }
  placeDigit(v, digit, true);
}

export function undo() {
  if (!state.gameMode || state.events.length > 0) return;
  const m = state.undoStack.pop();
  if (!m) return;
  state.currentGrid[m.v] = m.prev;
  state.notes[m.v] = m.prevNotes;
  clearHintPanel();
  refreshConflicts();
  renderBoard();
  updateGameHud();
}

export async function newGame() {
  const level = el.presetSelect.value || 'easy';
  if (level === 'invalid') {
    loadGrid(pickPuzzle(level), false);
    return;
  }

  el.btnNewGame.disabled = true;
  setBanner('info', 'Đang sinh ván Sudoku mới (nghiệm duy nhất) từ C++…');
  try {
    const data = await fetchGenerate(level);
    loadGrid(data.grid, true, data.solution);
    setBanner(
      'success',
      `Đã tạo ván mới (${data.givenCount} gợi ý · nghiệm duy nhất · ${data.elapsedMs.toFixed(2)} ms).`
    );
  } catch {
    loadGrid(pickPuzzle(level), true);
  } finally {
    el.btnNewGame.disabled = false;
  }
}

export function snapshotPlayerBoard() {
  if (state.gameMode && !state.playerSnapshot) {
    state.playerSnapshot = [...state.currentGrid];
    stopTimer();
  }
}

export function exitReplay() {
  stopPlayback();
  if (state.streamAbort) state.streamAbort.abort();
  state.events = [];
  state.stats = null;
  state.finalGrid = null;
  state.cursor = 0;
  state.solvedComplete = false;
  state.currentGrid = state.playerSnapshot ? [...state.playerSnapshot] : [...state.initialGrid];
  state.playerSnapshot = null;
  refreshConflicts();
  setBanner(null, '');
  renderKPIs();
  renderStepInspector(null);
  renderDepthChart();
  renderTraceLog();
  updatePlaybackControls();
  renderBoard();
  if (state.gameMode) startTimer(false);
}
