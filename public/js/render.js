import { ACTION_LABELS } from './constants.js';
import {
  N, BOX_ROWS, BOX_COLS, CELLS, NEIGHBORS, setSize, posOf, arePeers, maskToArray, computeCandidateMask,
} from './graphMath.js';
import { state, el, cellEls } from './state.js';

// Đổi kích thước bảng: dựng lại lưới, bàn phím số và nhãn
export function setBoardSize(n) {
  if (n === N) return;
  setSize(n);
  state.selectedCell = null;

  el.grid.innerHTML = '';
  cellEls.length = 0;
  el.grid.style.setProperty('--n', n);
  el.grid.style.setProperty('--box-rows', BOX_ROWS);
  el.grid.style.setProperty('--cell-font', { 3: '48px', 6: '28px', 9: '19px' }[n]);
  el.grid.style.setProperty('--note-font', { 3: '18px', 6: '13px', 9: '9px' }[n]);
  for (let v = 0; v < CELLS; v++) {
    const r = Math.floor(v / n);
    const c = v % n;
    const classes = ['cell'];
    if (c === n - 1) classes.push('edge-right');
    else if (c % BOX_COLS === BOX_COLS - 1) classes.push('box-right');
    if (r === n - 1) classes.push('edge-bottom');
    else if (BOX_ROWS > 1 && r % BOX_ROWS === BOX_ROWS - 1) classes.push('box-bottom');

    const cell = document.createElement('div');
    cell.dataset.base = classes.join(' '); // renderBoard() đặt lại className từ đây
    cell.className = cell.dataset.base;
    cell.dataset.vertex = String(v);
    cell.dataset.row = String(r);
    cell.dataset.col = String(c);
    cell.setAttribute('role', 'gridcell');
    cell.tabIndex = 0;
    el.grid.appendChild(cell);
    cellEls.push(cell);
  }

  el.boardTitle.textContent = `Bảng ${n}×${n}`;
  el.grid.setAttribute('aria-label', `Bảng Sudoku ${n}x${n}`);
  el.brandMark.textContent = { 3: 'G₃', 6: 'G₆', 9: 'G₉' }[n];
  document.querySelectorAll('.num-btn').forEach((btn) => {
    btn.classList.toggle('hidden', Number(btn.dataset.digit) > n);
  });
  updateCellInspectorBar();
}

function cornerHtml(has) {
  let html = '<div class="candidates-grid">';
  for (let d = 1; d <= N; d++) html += `<span class="cand-dot">${has(d) ? d : ''}</span>`;
  return html + '</div>';
}

export function setBanner(type, message) {
  if (!message) {
    el.statusBanner.className = 'status-banner hidden';
    el.statusBanner.textContent = '';
    return;
  }
  el.statusBanner.className = `status-banner ${type}`;
  el.statusBanner.textContent = message;
}

export function updateCellInspectorBar() {
  if (state.selectedCell === null) {
    el.cellInspectorBar.innerHTML = `<span>Chọn một ô · nhập 1–${N} để điền · 0/Del để xóa</span>`;
    return;
  }
  const v = state.selectedCell;
  const { r, c, box } = posOf(v);
  const val = state.currentGrid[v];
  const mask = computeCandidateMask(state.currentGrid, v);
  const cands = val === 0 ? maskToArray(mask) : [];
  const candText = val !== 0 ? `Màu=${val}` : `Ứng viên={${cands.join(',') || '∅'}}`;
  el.cellInspectorBar.innerHTML = `<span>Đỉnh v=${v} (H${r}C${c}, Khối ${box}) · bậc=${NEIGHBORS[v].length}</span><span>${candText}</span>`;
}

export function drawEdges(v) {
  const svg = el.graphOverlay;
  svg.innerHTML = '';
  if (!state.showGraph || v === null || v === undefined || v < 0) return;
  const box = svg.getBoundingClientRect();
  if (!box.width) return;
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);

  // Neo đỉnh đồ thị tại góc trên-phải của mỗi ô để không đè lên chữ số ở giữa
  const anchor = (i) => {
    const r = cellEls[i].getBoundingClientRect();
    return [r.left - box.left + r.width - 6, r.top - box.top + 6];
  };

  const [x1, y1] = anchor(v);
  const cv = state.currentGrid[v];
  let linesHtml = '';
  let nodesHtml = '';

  for (const u of NEIGHBORS[v]) {
    const [x2, y2] = anchor(u);
    const clash = cv !== 0 && state.currentGrid[u] === cv;
    const col = clash ? 'var(--rose)' : 'var(--accent)';
    linesHtml += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${clash ? 1.8 : 0.9}" opacity="${clash ? 0.88 : 0.22}"/>`;
    nodesHtml += `<circle cx="${x2}" cy="${y2}" r="${clash ? 3.2 : 2.2}" fill="${col}" opacity="${clash ? 0.95 : 0.55}"/>`;
  }

  nodesHtml += `<circle cx="${x1}" cy="${y1}" r="3.6" fill="var(--accent)"/>`;
  svg.innerHTML = linesHtml + nodesHtml;
}

export function renderBoard(activeEv = null) {
  const activeVertex = activeEv ? activeEv.vertex : -1;
  const focusVertex = activeVertex >= 0 ? activeVertex : state.selectedCell;

  for (let v = 0; v < CELLS; v++) {
    const cell = cellEls[v];
    const val = state.currentGrid[v];
    const isGiven = state.initialGrid[v] !== 0;

    cell.className = cell.dataset.base;
    if (isGiven) cell.classList.add('is-given');
    if (state.conflicts.includes(v)) cell.classList.add('is-conflict');
    if (state.selectedCell === v) cell.classList.add('is-selected');
    if (state.showGraph && focusVertex !== null && focusVertex >= 0 && arePeers(focusVertex, v)) {
      cell.classList.add('is-peer');
    }
    if (activeEv && activeEv.vertex === v) {
      if (activeEv.type === 'assign') cell.classList.add('is-active-assign');
      else if (activeEv.type === 'unassign') cell.classList.add('is-active-unassign');
      else if (activeEv.type === 'deadend') cell.classList.add('is-active-deadend');
    }
    if (state.solvedComplete && !isGiven && val !== 0) {
      cell.classList.add('is-solved-cell');
    }

    if (val !== 0) {
      cell.textContent = String(val);
    } else if (state.gameMode && state.events.length === 0 && state.notes[v].size > 0) {
      cell.innerHTML = cornerHtml((d) => state.notes[v].has(d));
    } else if (state.showCandidates) {
      const mask = computeCandidateMask(state.currentGrid, v);
      if (mask) cell.innerHTML = cornerHtml((d) => Boolean(mask & (1 << d)));
      else cell.textContent = '';
    } else {
      cell.textContent = '';
    }
  }
  drawEdges(focusVertex);
}

export function renderKPIs(upToCursor = state.events.length) {
  let assigns = 0;
  let backtracks = 0;
  let deadEnds = 0;
  let maxDepth = 0;

  for (let i = 0; i < upToCursor; i++) {
    const ev = state.events[i];
    if (ev.type === 'assign') assigns++;
    else if (ev.type === 'unassign') backtracks++;
    else if (ev.type === 'deadend') deadEnds++;
    if (ev.depth > maxDepth) maxDepth = ev.depth;
  }

  if (upToCursor === state.events.length && state.stats) {
    el.kpiSteps.textContent = String(state.stats.totalSteps);
    el.kpiBacktracks.textContent = String(state.stats.unassignCount);
    el.kpiDeadEnds.textContent = String(state.stats.deadEndCount);
    el.kpiMaxDepth.textContent = String(state.stats.maxDepth);
    el.kpiTime.textContent = `${state.stats.elapsedMs.toFixed(2)} ms`;
    el.kpiStatus.textContent = state.stats.solved ? 'ĐÃ GIẢI' : (state.stats.valid ? 'VÔ NGHIỆM' : 'XUNG ĐỘT');
  } else {
    el.kpiSteps.textContent = String(assigns);
    el.kpiBacktracks.textContent = String(backtracks);
    el.kpiDeadEnds.textContent = String(deadEnds);
    el.kpiMaxDepth.textContent = String(maxDepth);
    if (!state.stats) {
      el.kpiTime.textContent = state.isStreaming ? 'TRỰC TIẾP' : '—';
      el.kpiStatus.textContent = state.isStreaming ? 'ĐANG CHẠY' : 'SẴN SÀNG';
    }
  }
}

export function renderStepInspector(ev) {
  if (!ev) {
    el.stepActionBadge.className = 'action-pill';
    el.stepActionBadge.textContent = 'SẴN SÀNG';
    el.stepInspectorBody.innerHTML =
      '<div class="inspector-empty">Nhấn <strong>Giải</strong> để quan sát cách chọn đỉnh DSATUR và tập màu khả dụng.</div>';
    return;
  }

  el.stepActionBadge.className = `action-pill ${ev.type}`;
  el.stepActionBadge.textContent = ACTION_LABELS[ev.type] || ev.type.toUpperCase();

  if (ev.type === 'solved') {
    el.stepInspectorBody.innerHTML = `
      <div class="inspector-empty" style="color: var(--emerald); font-weight: 600;">
        Đã tô màu hợp lệ toàn bộ ${CELLS} đỉnh sau ${ev.stepCount} bước (độ sâu ${ev.depth}).
      </div>`;
    return;
  }

  const { r, c, box } = posOf(ev.vertex);
  const sat = N - ev.candidateCount;

  let chipsHtml = '';
  for (let d = 1; d <= N; d++) {
    const avail = Boolean(ev.candidateMask & (1 << d));
    const chosen = ev.type === 'assign' && ev.value === d;
    chipsHtml += `<span class="cand-chip ${avail ? 'is-avail' : ''} ${chosen ? 'is-chosen' : ''}">${d}</span>`;
  }

  el.stepInspectorBody.innerHTML = `
    <div class="inspector-grid">
      <div class="insp-metric">
        <div class="insp-metric-label">Đỉnh</div>
        <div class="insp-metric-val">v=${ev.vertex} (H${r}C${c})</div>
      </div>
      <div class="insp-metric">
        <div class="insp-metric-label">Khối / Độ sâu</div>
        <div class="insp-metric-val">K${box} · d=${ev.depth}</div>
      </div>
      <div class="insp-metric">
        <div class="insp-metric-label">Bão hòa DSATUR</div>
        <div class="insp-metric-val">${sat} / ${N} (còn ${ev.candidateCount})</div>
      </div>
      <div class="insp-metric">
        <div class="insp-metric-label">Màu (Giá trị)</div>
        <div class="insp-metric-val">${ev.type === 'assign' ? ev.value : (ev.type === 'unassign' ? `↩ ${ev.prevValue}` : '∅')}</div>
      </div>
    </div>
    <div class="cand-chips">
      <span class="label-muted" style="margin-right:4px;">Màu khả dụng:</span>
      ${chipsHtml}
    </div>
  `;
}

export function renderDepthChart() {
  const svg = el.depthChart;
  const total = state.events.length;
  if (total === 0) {
    svg.innerHTML = '';
    el.chartMeta.textContent = 'Độ sâu 0';
    return;
  }

  const W = 400, H = 64, pad = 6;
  const maxD = Math.max(1, ...state.events.map((e) => e.depth));
  const step = Math.max(1, Math.floor(total / 250));
  const pts = [];
  for (let i = 0; i < total; i += step) {
    const x = pad + (i / Math.max(1, total - 1)) * (W - pad * 2);
    const y = H - pad - (state.events[i].depth / maxD) * (H - pad * 2);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const lastEv = state.events[total - 1];
  const lastX = W - pad;
  const lastY = H - pad - (lastEv.depth / maxD) * (H - pad * 2);
  pts.push(`${lastX.toFixed(1)},${lastY.toFixed(1)}`);

  const curIdx = Math.max(0, state.cursor - 1);
  const curX = total > 1 ? pad + (curIdx / (total - 1)) * (W - pad * 2) : pad;
  const curDepth = state.cursor > 0 ? state.events[curIdx].depth : 0;
  el.chartMeta.textContent = `Độ sâu ${curDepth} / Tối đa ${maxD}`;

  svg.innerHTML = `
    <polyline fill="none" stroke="var(--accent)" stroke-width="1.6" points="${pts.join(' ')}" />
    <line x1="${curX.toFixed(1)}" y1="0" x2="${curX.toFixed(1)}" y2="${H}" stroke="var(--cyan)" stroke-width="1.5" stroke-dasharray="3,2" />
  `;
}

function createLogRow(ev, idx) {
  const row = document.createElement('div');
  row.className = 'log-row';
  row.dataset.cursor = String(idx);
  const pos = ev.vertex >= 0 ? `H${posOf(ev.vertex).r}C${posOf(ev.vertex).c}` : 'TẤT CẢ';
  const detail =
    ev.type === 'assign'
      ? `màu=${ev.value} · khả dụng={${maskToArray(ev.candidateMask).join(',')}}`
      : ev.type === 'unassign'
      ? `hoàn tác ${ev.prevValue} → 0`
      : ev.type === 'deadend'
      ? 'hết màu khả dụng'
      : `xong sau ${ev.stepCount} bước`;

  row.innerHTML = `
    <span>#${ev.seq}</span>
    <span class="log-type-${ev.type}">${ACTION_LABELS[ev.type] || ev.type.toUpperCase()}</span>
    <span>${pos} (d=${ev.depth})</span>
    <span>${detail}</span>
  `;
  return row;
}

export function highlightCurrentLogRow() {
  const prev = el.traceLog.querySelector('.log-row.is-current');
  if (prev) prev.classList.remove('is-current');
  if (state.cursor > 0 && state.cursor <= 500) {
    const cur = el.traceLog.querySelector(`.log-row[data-cursor="${state.cursor}"]`);
    if (cur) {
      cur.classList.add('is-current');
      const box = el.traceLog;
      const top = cur.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      if (top < box.scrollTop || top + cur.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTop = top - box.clientHeight / 2;
      }
    }
  }
}

export function renderTraceLog() {
  const total = state.events.length;
  el.logCount.textContent = `${total} sự kiện`;
  if (total === 0) {
    el.traceLog.innerHTML = '<div class="log-empty">Chưa có sự kiện nào.</div>';
    return;
  }

  const maxRender = Math.min(total, 500);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < maxRender; i++) {
    frag.appendChild(createLogRow(state.events[i], i + 1));
  }
  if (total > maxRender) {
    const note = document.createElement('div');
    note.className = 'log-empty';
    note.textContent = `Đang hiển thị ${maxRender} / ${total} sự kiện đầu tiên (kéo thanh thời gian để xem toàn bộ).`;
    frag.appendChild(note);
  }
  el.traceLog.innerHTML = '';
  el.traceLog.appendChild(frag);
  highlightCurrentLogRow();
}
