import { N, BOX_COLS } from './graphMath.js';
import { el } from './state.js';
import { loadGrid } from './game.js';

let draftSize = 9;
let draftGrid = [];
const draftCells = [];
let selectedIdx = 0;

function areDraftPeers(u, v, n) {
  if (u === v) return false;
  const boxRows = n / 3;
  const r1 = Math.floor(u / n), c1 = u % n;
  const r2 = Math.floor(v / n), c2 = v % n;
  if (r1 === r2 || c1 === c2) return true;
  return Math.floor(r1 / boxRows) === Math.floor(r2 / boxRows) &&
         Math.floor(c1 / BOX_COLS) === Math.floor(c2 / BOX_COLS);
}

function getDraftConflicts() {
  const bad = new Set();
  const cells = draftSize * draftSize;
  for (let v = 0; v < cells; v++) {
    const val = draftGrid[v];
    if (!val) continue;
    for (let u = 0; u < cells; u++) {
      if (areDraftPeers(v, u, draftSize) && draftGrid[u] === val) {
        bad.add(v);
        break;
      }
    }
  }
  return bad;
}

function renderImportGrid() {
  const conflicts = getDraftConflicts();
  const cells = draftSize * draftSize;
  let givens = 0;

  for (let v = 0; v < cells; v++) {
    const val = draftGrid[v];
    if (val !== 0) givens++;
    const cell = draftCells[v];
    cell.className = cell.dataset.base;
    if (val !== 0) cell.classList.add('is-filled');
    if (v === selectedIdx) cell.classList.add('is-selected');
    if (conflicts.has(v)) cell.classList.add('is-conflict');
    cell.textContent = val !== 0 ? String(val) : '';
  }

  el.importSummary.textContent = `${givens} gợi ý · ${cells - givens} trống`;
  if (el.importHelp) el.importHelp.textContent = `Chọn ô · 1–${draftSize}: nhập · 0/Del: xóa`;

  if (conflicts.size > 0) {
    el.importError.textContent = `Xung đột tại ${conflicts.size} đỉnh.`;
    el.importError.classList.remove('hidden');
  } else {
    el.importError.textContent = '';
    el.importError.classList.add('hidden');
  }
}

function buildImportGrid(size) {
  draftSize = size;
  const cells = size * size;
  const boxRows = size / 3;
  draftGrid = new Array(cells).fill(0);
  selectedIdx = 0;

  el.importGrid.innerHTML = '';
  draftCells.length = 0;
  el.importGrid.style.setProperty('--import-n', size);
  el.importGrid.style.setProperty('--import-font', { 3: '32px', 6: '22px', 9: '16px' }[size]);

  for (let v = 0; v < cells; v++) {
    const r = Math.floor(v / size);
    const c = v % size;
    const classes = ['import-cell'];
    if (c === size - 1) classes.push('edge-right');
    else if (c % BOX_COLS === BOX_COLS - 1) classes.push('box-right');
    if (r === size - 1) classes.push('edge-bottom');
    else if (boxRows > 1 && r % boxRows === boxRows - 1) classes.push('box-bottom');

    const cell = document.createElement('div');
    cell.dataset.base = classes.join(' ');
    cell.className = cell.dataset.base;
    cell.setAttribute('role', 'gridcell');
    cell.tabIndex = 0;
    cell.addEventListener('click', () => {
      selectedIdx = v;
      renderImportGrid();
    });
    el.importGrid.appendChild(cell);
    draftCells.push(cell);
  }

  el.importNumpad.querySelectorAll('.import-num-btn').forEach((btn) => {
    const d = Number(btn.dataset.digit);
    btn.classList.toggle('hidden', d > size);
  });

  if (el.importSizeGroup) {
    el.importSizeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.size) === size);
    });
  }

  renderImportGrid();
}

function setDraftDigit(digit) {
  if (digit > draftSize) return;
  if (selectedIdx === null || selectedIdx < 0 || selectedIdx >= draftGrid.length) return;
  draftGrid[selectedIdx] = digit;
  renderImportGrid();
}

export function openImportModal() {
  buildImportGrid(N || 9);
  el.importModal.classList.remove('hidden');
  if (draftCells[0]) draftCells[0].focus();
}

export function closeImportModal() {
  el.importModal.classList.add('hidden');
}

export function initImportModal() {
  if (el.importSizeGroup) {
    el.importSizeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      buildImportGrid(Number(btn.dataset.size));
    });
  }

  el.importNumpad.addEventListener('click', (e) => {
    const btn = e.target.closest('.import-num-btn');
    if (!btn) return;
    setDraftDigit(Number(btn.dataset.digit));
  });

  el.btnImport.addEventListener('click', openImportModal);
  el.btnCloseImport.addEventListener('click', closeImportModal);
  el.btnCancelImport.addEventListener('click', closeImportModal);
  el.btnClearImport.addEventListener('click', () => buildImportGrid(draftSize));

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

    const r = Math.floor(selectedIdx / draftSize);
    const c = selectedIdx % draftSize;
    if (e.key >= '1' && e.key <= String(draftSize)) {
      e.preventDefault();
      setDraftDigit(Number(e.key));
    } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      setDraftDigit(0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectedIdx = r * draftSize + ((c + 1) % draftSize);
      renderImportGrid();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectedIdx = r * draftSize + ((c + draftSize - 1) % draftSize);
      renderImportGrid();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = ((r + 1) % draftSize) * draftSize + c;
      renderImportGrid();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = ((r + draftSize - 1) % draftSize) * draftSize + c;
      renderImportGrid();
    }
  });
}
