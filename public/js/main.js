import { PRESETS } from './constants.js';
import { N, CELLS, parseGridString } from './graphMath.js';
import { state, el } from './state.js';
import { renderBoard } from './render.js';
import {
  stopPlayback,
  applyCursor,
  startPlayback,
  runReplaySolve,
  runStreamSolve,
} from './playback.js';
import {
  loadGrid,
  selectCell,
  editSelectedCell,
  undo,
  newGame,
  exitReplay,
  useHint,
  updateGameHud,
} from './game.js';

function bindEvents() {
  el.grid.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (cell) selectCell(Number(cell.dataset.vertex));
  });

  el.presetSelect.addEventListener('change', (e) => {
    const key = e.target.value;
    if (!key || !PRESETS[key]) return;
    const parsed = parseGridString(PRESETS[key]);
    if (parsed.grid) loadGrid(parsed.grid, key !== 'invalid');
  });

  el.chkGraph.addEventListener('change', (e) => {
    state.showGraph = e.target.checked;
    renderBoard(state.cursor > 0 ? state.events[state.cursor - 1] : null);
  });
  el.btnNewGame.addEventListener('click', newGame);
  el.btnUndo.addEventListener('click', undo);
  el.btnNote.addEventListener('click', () => { state.noteMode = !state.noteMode; updateGameHud(); });
  el.btnHint.addEventListener('click', useHint);
  el.btnBackToGame.addEventListener('click', exitReplay);
  window.addEventListener('resize', () =>
    renderBoard(state.cursor > 0 ? state.events[state.cursor - 1] : null));

  el.btnClear.addEventListener('click', () => {
    loadGrid(new Array(CELLS).fill(0), false); // giữ kích thước bảng hiện tại
  });

  el.btnSolve.addEventListener('click', () => {
    if (state.mode === 'stream') runStreamSolve();
    else runReplaySolve();
  });

  [el.modeReplay, el.modeStream].forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.isStreaming) return;
      state.mode = btn.dataset.mode;
      el.modeReplay.classList.toggle('active', state.mode === 'replay');
      el.modeStream.classList.toggle('active', state.mode === 'stream');
    });
  });

  el.btnTheme.addEventListener('click', () => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
  });

  el.chkCandidates.addEventListener('change', (e) => {
    state.showCandidates = e.target.checked;
    renderBoard(state.cursor > 0 ? state.events[state.cursor - 1] : null);
  });

  document.querySelectorAll('.num-btn').forEach((btn) => {
    btn.addEventListener('click', () => editSelectedCell(Number(btn.dataset.digit)));
  });

  // Event delegation cho nhật ký thực thi (thay vì gắn 500 listener riêng)
  el.traceLog.addEventListener('click', (e) => {
    const row = e.target.closest('.log-row');
    if (!row || !row.dataset.cursor) return;
    stopPlayback();
    applyCursor(Number(row.dataset.cursor));
  });

  document.addEventListener('keydown', (e) => {
    if (!el.importModal.classList.contains('hidden')) return;
    if (e.target.closest && e.target.closest('select, textarea, input')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (state.selectedCell === null) return;
    const v = state.selectedCell;
    const r = Math.floor(v / N), c = v % N;
    if (e.key >= '1' && e.key <= String(N)) {
      e.preventDefault();
      editSelectedCell(Number(e.key));
    } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      editSelectedCell(0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault(); selectCell(r * N + (c + 1) % N);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault(); selectCell(r * N + (c + N - 1) % N);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault(); selectCell(((r + 1) % N) * N + c);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault(); selectCell(((r + N - 1) % N) * N + c);
    }
  });

  // Playback controls
  el.btnFirst.addEventListener('click', () => { stopPlayback(); applyCursor(0); });
  el.btnPrev.addEventListener('click', () => { stopPlayback(); applyCursor(state.cursor - 1); });
  el.btnNext.addEventListener('click', () => { stopPlayback(); applyCursor(state.cursor + 1); });
  el.btnLast.addEventListener('click', () => { stopPlayback(); applyCursor(state.events.length); });
  el.btnPlayPause.addEventListener('click', () => {
    if (state.isPlaying) stopPlayback();
    else startPlayback();
  });
  el.timelineSlider.addEventListener('input', (e) => {
    const target = Number(e.target.value);
    stopPlayback();
    applyCursor(target);
  });

  // Import Modal
  const closeImport = () => el.importModal.classList.add('hidden');
  el.btnImport.addEventListener('click', () => {
    el.importError.classList.add('hidden');
    el.importTextarea.value = state.initialGrid.join('');
    el.importModal.classList.remove('hidden');
    el.importTextarea.focus();
  });
  el.btnCloseImport.addEventListener('click', closeImport);
  el.btnCancelImport.addEventListener('click', closeImport);
  el.btnConfirmImport.addEventListener('click', () => {
    const parsed = parseGridString(el.importTextarea.value);
    if (parsed.error) {
      el.importError.textContent = parsed.error;
      el.importError.classList.remove('hidden');
      return;
    }
    closeImport();
    loadGrid(parsed.grid);
  });
}

bindEvents();
loadGrid(parseGridString(PRESETS.easy).grid);
