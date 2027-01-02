import { state, el } from './state.js';
import { fetchSolve, fetchSolveStream } from './api.js';
import {
  setBanner,
  renderBoard,
  renderKPIs,
  renderStepInspector,
  renderDepthChart,
  renderTraceLog,
  highlightCurrentLogRow,
} from './render.js';
import { updateGameHud, snapshotPlayerBoard, exitReplay } from './game.js';

let streamRenderQueued = false;

export function resultText(stats, total) {
  const trunc = stats.traceTruncated ? ' (lịch sử bị cắt ở 50.000 sự kiện)' : '';
  return `${stats.totalSteps} lần gán màu · ${total} sự kiện (gán, quay lui, ngõ cụt) · ${stats.elapsedMs.toFixed(2)} ms${trunc}`;
}

export function updatePlaybackControls() {
  const hasEvents = state.events.length > 0 && !state.isStreaming;
  el.btnFirst.disabled = !hasEvents || state.cursor === 0;
  el.btnPrev.disabled = !hasEvents || state.cursor === 0;
  el.btnPlayPause.disabled = !hasEvents;
  el.btnNext.disabled = !hasEvents || state.cursor >= state.events.length;
  el.btnLast.disabled = !hasEvents || state.cursor >= state.events.length;
  el.timelineSlider.disabled = !hasEvents;
  el.timelineSlider.max = String(state.events.length);
  el.timelineSlider.value = String(state.cursor);
  el.timelineCounter.textContent = `${state.cursor} / ${state.events.length}`;
  el.timelineCounter.title = 'Bước hiện tại / tổng số sự kiện (gán + quay lui + ngõ cụt + hoàn tất)';
  el.btnPlayPause.textContent = state.isPlaying ? '⏸ Tạm dừng' : '▶ Phát';

  updateGameHud();
}

export function stopPlayback() {
  state.isPlaying = false;
  if (state.playTimer) {
    clearTimeout(state.playTimer);
    state.playTimer = null;
  }
  updatePlaybackControls();
}

export function resetTrace() {
  stopPlayback();
  state.events = [];
  state.stats = null;
  state.finalGrid = null;
  state.cursor = 0;
  state.solvedComplete = false;
  state.currentGrid = [...state.initialGrid];
  renderKPIs();
  renderStepInspector(null);
  renderDepthChart();
  renderTraceLog();
  updatePlaybackControls();
}

export function applyCursor(targetCursor) {
  const clamped = Math.max(0, Math.min(targetCursor, state.events.length));
  state.cursor = clamped;

  const board = [...state.initialGrid];
  for (let i = 0; i < clamped; i++) {
    const ev = state.events[i];
    if (ev.type === 'assign') board[ev.vertex] = ev.value;
    else if (ev.type === 'unassign') board[ev.vertex] = 0;
  }
  state.currentGrid = board;
  state.solvedComplete = clamped === state.events.length && Boolean(state.stats && state.stats.solved);
  if (state.solvedComplete && state.stats.traceTruncated && state.finalGrid) {
    state.currentGrid = [...state.finalGrid];
  }
  const currentEv = clamped > 0 ? state.events[clamped - 1] : null;
  renderBoard(currentEv);
  renderKPIs(clamped);
  renderStepInspector(currentEv);
  renderDepthChart();
  highlightCurrentLogRow();
  updatePlaybackControls();
}

export function startPlayback() {
  if (state.events.length === 0) return;
  if (state.cursor >= state.events.length) {
    applyCursor(0);
  }
  state.isPlaying = true;
  updatePlaybackControls();

  const tick = () => {
    if (!state.isPlaying) return;
    if (state.cursor < state.events.length) {
      applyCursor(state.cursor + 1);
      const delay = Number(el.speedSelect.value || 70);
      state.playTimer = setTimeout(tick, delay);
    } else {
      stopPlayback();
      if (state.stats && state.stats.solved) {
        setBanner('success', `Phát lại xong: ${resultText(state.stats, state.events.length)}.`);
      }
    }
  };
  tick();
}

export async function runReplaySolve() {
  snapshotPlayerBoard();
  resetTrace();
  setBanner('info', 'Đang giải bằng backend C++ SudokuGraph…');
  el.btnSolve.disabled = true;
  const grid = state.initialGrid;

  try {
    const data = await fetchSolve(grid);
    if (state.initialGrid !== grid) return; // đã nạp bảng khác trong lúc chờ

    state.conflicts = data.conflicts || [];
    state.events = data.events || [];
    state.stats = data.stats || null;
    state.finalGrid = data.finalGrid || null;

    if (!data.valid) {
      const n = state.conflicts.length;
      if (state.playerSnapshot) exitReplay();
      state.conflicts = data.conflicts || [];
      setBanner('error', `Bảng đầu vào không hợp lệ: có ${n} đỉnh xung đột.`);
      renderBoard();
      renderKPIs(0);
      return;
    }

    renderTraceLog();
    renderDepthChart();
    updatePlaybackControls();

    if (data.solved) {
      setBanner('success', `Đã giải xong: ${resultText(data.stats, state.events.length)}. Đang phát lại…`);
      startPlayback();
    } else {
      setBanner('warn', `Không có lời giải sau ${data.stats.totalSteps} bước (${data.stats.elapsedMs.toFixed(2)} ms).`);
      applyCursor(state.events.length);
    }
  } catch (err) {
    if (state.playerSnapshot) exitReplay();
    setBanner('error', `Lỗi bộ giải: ${err.message}`);
  } finally {
    el.btnSolve.disabled = false;
  }
}

function scheduleStreamRender() {
  if (streamRenderQueued) return;
  streamRenderQueued = true;
  requestAnimationFrame(() => {
    streamRenderQueued = false;
    if (!state.isStreaming) return;
    renderBoard(state.liveEvent);
    renderKPIs();
    renderStepInspector(state.liveEvent);
    el.timelineCounter.textContent = `${state.cursor} / ${state.events.length}`;
  });
}

function handleStreamMessage(eventName, payload) {
  if (eventName === 'meta') {
    state.conflicts = payload.conflicts || [];
    if (!payload.valid) {
      setBanner('error', `Bảng đầu vào không hợp lệ: có ${state.conflicts.length} đỉnh xung đột.`);
    }
  } else if (eventName === 'step') {
    state.events.push(payload);
    if (payload.type === 'assign') state.currentGrid[payload.vertex] = payload.value;
    else if (payload.type === 'unassign') state.currentGrid[payload.vertex] = 0;
    state.cursor = state.events.length;
    state.liveEvent = payload;
    scheduleStreamRender();
  } else if (eventName === 'summary') {
    state.stats = payload.stats;
    state.finalGrid = payload.finalGrid || null;
    applyCursor(state.events.length);
    if (payload.solved) {
      setBanner('success', `Hoàn tất: ${resultText(payload.stats, state.events.length)}.`);
    } else if (payload.stats.valid) {
      setBanner('warn', `Hoàn tất: Vô nghiệm sau ${payload.stats.totalSteps} bước.`);
    }
  } else if (eventName === 'error') {
    setBanner('error', payload.error || 'Lỗi luồng SSE');
  }
}

export async function runStreamSolve() {
  if (state.isStreaming && state.streamAbort) {
    state.streamAbort.abort();
    return;
  }
  snapshotPlayerBoard();

  resetTrace();
  state.isStreaming = true;
  state.streamAbort = new AbortController();
  el.btnSolve.textContent = 'Dừng';
  el.btnSolve.classList.add('is-stop');
  el.kpiStatus.textContent = 'ĐANG CHẠY';
  setBanner('info', 'Đang nhận luồng sự kiện DSATUR + Quay lui trực tiếp từ C++…');
  updatePlaybackControls();

  try {
    await fetchSolveStream(state.initialGrid, state.streamAbort.signal, handleStreamMessage);
  } catch (err) {
    if (err.name === 'AbortError') {
      setBanner('warn', 'Đã dừng luồng trực tiếp.');
    } else {
      setBanner('error', `Lỗi luồng SSE: ${err.message}`);
    }
  } finally {
    state.isStreaming = false;
    state.streamAbort = null;
    el.btnSolve.textContent = 'Giải';
    el.btnSolve.classList.remove('is-stop');
    if (state.events.length > 0) applyCursor(state.events.length);
    else renderKPIs();
    renderTraceLog();
    updatePlaybackControls();
  }
}
