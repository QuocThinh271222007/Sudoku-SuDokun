import { PRESETS } from './constants.js';
import { parseGridString } from './graphMath.js';
import { state, el, cellEls } from './state.js';
import { renderBoard, exportTraceCsv } from './render.js';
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
  updateGameHud,
} from './game.js';
import {
  checkBoardSolvable,
  requestNextHints,
  focusHintStep,
  applyTopHint,
  clearHintPanel,
} from './advisor.js';
import { initImportModal } from './importModal.js';

function initGridDOM() {
  el.grid.innerHTML = '';
  for (let v = 0; v < 81; v++) {
    const r = Math.floor(v / 9);
    const c = v % 9;
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.dataset.vertex = String(v);
    cell.dataset.row = String(r);
    cell.dataset.col = String(c);
    cell.setAttribute('role', 'gridcell');
    cell.tabIndex = 0;
    cell.addEventListener('click', () => selectCell(v));
    el.grid.appendChild(cell);
    cellEls.push(cell);
  }
}

function bindEvents() {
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
  el.btnCheckSolvable.addEventListener('click', checkBoardSolvable);
  el.btnHint.addEventListener('click', () => requestNextHints(3));
  el.btnApplyHint.addEventListener('click', applyTopHint);
  el.btnCloseHint.addEventListener('click', clearHintPanel);
  el.hintList.addEventListener('click', (e) => {
    const item = e.target.closest('.hint-item');
    if (!item || item.dataset.hintIdx === undefined) return;
    focusHintStep(Number(item.dataset.hintIdx));
  });
  el.btnBackToGame.addEventListener('click', exitReplay);
  window.addEventListener('resize', () =>
    renderBoard(state.cursor > 0 ? state.events[state.cursor - 1] : null));

  el.btnClear.addEventListener('click', () => {
    loadGrid(new Array(81).fill(0), false);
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
  if (el.btnExportCsv) {
    el.btnExportCsv.addEventListener('click', exportTraceCsv);
  }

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
    const r = Math.floor(v / 9), c = v % 9;
    if (e.key >= '1' && e.key <= '9') {
      e.preventDefault();
      editSelectedCell(Number(e.key));
    } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      editSelectedCell(0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault(); selectCell(r * 9 + (c + 1) % 9);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault(); selectCell(r * 9 + (c + 8) % 9);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault(); selectCell(((r + 1) % 9) * 9 + c);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault(); selectCell(((r + 8) % 9) * 9 + c);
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

  // Visual Import Modal
  initImportModal();
}

initGridDOM();
bindEvents();
loadGrid(parseGridString(PRESETS.easy).grid);
