import { NEIGHBORS } from './graphMath.js';
import { el } from './state.js';
import { loadGrid } from './game.js';

const draftGrid = new Array(81).fill(0);
const draftCells = [];
let selectedIdx = 0;

function getDraftConflicts() {
  const bad = new Set();
  for (let v = 0; v < 81; v++) {
    const val = draftGrid[v];
    if (val && NEIGHBORS[v].some((u) => draftGrid[u] === val)) {
      bad.add(v);
    }
  }
  return bad;
}

function renderImportGrid() {
  const conflicts = getDraftConflicts();
  let givens = 0;

  for (let v = 0; v < 81; v++) {
    const val = draftGrid[v];
    if (val !== 0) givens++;
    const cell = draftCells[v];
    cell.className = 'import-cell';
    if (val !== 0) cell.classList.add('is-filled');
    if (v === selectedIdx) cell.classList.add('is-selected');
    if (conflicts.has(v)) cell.classList.add('is-conflict');
    cell.textContent = val !== 0 ? String(val) : '';
  }

  el.importSummary.textContent = `${givens} gợi ý · ${81 - givens} trống`;

  if (conflicts.size > 0) {
    el.importError.textContent = `Phát hiện ${conflicts.size} ô trùng số cùng hàng, cột hoặc khối 3×3 (tô đỏ).`;
    el.importError.classList.remove('hidden');
  } else {
    el.importError.textContent = '';
    el.importError.classList.add('hidden');
  }
}

function setDraftDigit(digit) {
  if (selectedIdx === null || selectedIdx < 0 || selectedIdx >= 81) return;
  draftGrid[selectedIdx] = digit;
  renderImportGrid();
}

function clearDraft() {
  draftGrid.fill(0);
  selectedIdx = 0;
  renderImportGrid();
}

export function openImportModal() {
  clearDraft();
  el.importModal.classList.remove('hidden');
  if (draftCells[0]) draftCells[0].focus();
}

export function closeImportModal() {
  el.importModal.classList.add('hidden');
}

export function initImportModal() {
  el.importGrid.innerHTML = '';
  draftCells.length = 0;

  for (let v = 0; v < 81; v++) {
    const r = Math.floor(v / 9);
    const c = v % 9;
    const cell = document.createElement('div');
    cell.className = 'import-cell';
    cell.dataset.row = String(r);
    cell.dataset.col = String(c);
    cell.setAttribute('role', 'gridcell');
    cell.tabIndex = 0;
    cell.addEventListener('click', () => {
      selectedIdx = v;
      renderImportGrid();
    });
    el.importGrid.appendChild(cell);
    draftCells.push(cell);
  }

  el.importNumpad.addEventListener('click', (e) => {
    const btn = e.target.closest('.import-num-btn');
    if (!btn) return;
    setDraftDigit(Number(btn.dataset.digit));
  });

  el.btnImport.addEventListener('click', openImportModal);
  el.btnCloseImport.addEventListener('click', closeImportModal);
  el.btnCancelImport.addEventListener('click', closeImportModal);
  el.btnClearImport.addEventListener('click', clearDraft);

  el.btnConfirmImport.addEventListener('click', () => {
    const conflicts = getDraftConflicts();
    const hasAny = draftGrid.some((x) => x !== 0);
    closeImportModal();
    loadGrid([...draftGrid], hasAny && conflicts.size === 0);
  });

  document.addEventListener('keydown', (e) => {
    if (el.importModal.classList.contains('hidden')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeImportModal();
      return;
    }

    const r = Math.floor(selectedIdx / 9);
    const c = selectedIdx % 9;
    if (e.key >= '1' && e.key <= '9') {
      e.preventDefault();
      setDraftDigit(Number(e.key));
    } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      setDraftDigit(0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectedIdx = r * 9 + ((c + 1) % 9);
      renderImportGrid();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectedIdx = r * 9 + ((c + 8) % 9);
      renderImportGrid();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = ((r + 1) % 9) * 9 + c;
      renderImportGrid();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = ((r + 8) % 9) * 9 + c;
      renderImportGrid();
    }
  });
}
