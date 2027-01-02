import { ACTION_LABELS } from './constants.js';
import { arePeers, NEIGHBORS, maskToArray, computeCandidateMask, popcount } from './graphMath.js';
import { state, el, cellEls } from './state.js';

function cornerHtml(has) {
  let html = '<div class="candidates-grid">';
  for (let d = 1; d <= 9; d++) html += `<span class="cand-dot">${has(d) ? d : ''}</span>`;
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
    el.cellInspectorBar.innerHTML = '<span>Chọn ô · 1–9: điền · 0/Del: xóa</span>';
    return;
  }
  const v = state.selectedCell;
  const r = Math.floor(v / 9) + 1;
  const c = (v % 9) + 1;
  const box = Math.floor((r - 1) / 3) * 3 + Math.floor((c - 1) / 3) + 1;
  const val = state.currentGrid[v];
  const mask = computeCandidateMask(state.currentGrid, v);
  const cands = val === 0 ? maskToArray(mask) : [];
  const candText = val !== 0 ? `Màu=${val}` : `Ứng viên={${cands.join(',') || '∅'}}`;
  el.cellInspectorBar.innerHTML = `<span>Đỉnh v=${v} (H${r}C${c}, Khối ${box}) · bậc=20</span><span>${candText}</span>`;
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

  for (let v = 0; v < 81; v++) {
    const cell = cellEls[v];
    const val = state.currentGrid[v];
    const isGiven = state.initialGrid[v] !== 0;

    cell.className = 'cell';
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
    el.stepInspectorBody.innerHTML = '<div class="inspector-empty">Chưa có dữ liệu bước.</div>';
    return;
  }

  el.stepActionBadge.className = `action-pill ${ev.type}`;
  el.stepActionBadge.textContent = ACTION_LABELS[ev.type] || ev.type.toUpperCase();

  if (ev.type === 'solved') {
    el.stepInspectorBody.innerHTML = `
      <div class="inspector-empty" style="color: var(--emerald); font-weight: 600;">
        Hoàn tất 81/81 đỉnh · ${ev.stepCount} gán · d=${ev.depth}.
      </div>`;
    return;
  }

  const r = Math.floor(ev.vertex / 9) + 1;
  const c = (ev.vertex % 9) + 1;
  const box = Math.floor((r - 1) / 3) * 3 + Math.floor((c - 1) / 3) + 1;
  const sat = 9 - ev.candidateCount;

  let chipsHtml = '';
  for (let d = 1; d <= 9; d++) {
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
        <div class="insp-metric-val">${sat} / 9 (còn ${ev.candidateCount})</div>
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

function getEmptyVertices() {
  const cols = [];
  for (let v = 0; v < 81; v++) {
    if (state.initialGrid[v] === 0) cols.push(v);
  }
  return cols;
}

function buildMatrixRows(maxSteps = 150) {
  const emptyVerts = getEmptyVertices();
  const board = [...state.initialGrid];
  const rows = [];

  // Step 0: trạng thái khởi tạo (giống Step 0 trong BtapLTDT.xlsx)
  const row0 = emptyVerts.map((v) => {
    const mask = computeCandidateMask(board, v);
    const cnt = popcount(mask);
    const sat = 9 - cnt;
    return {
      text: `(${sat},${cnt})`,
      cls: '',
      title: `Đỉnh v=${v} (H${Math.floor(v / 9) + 1}C${(v % 9) + 1}): bão hòa ${sat}/9, còn ${cnt} màu {${maskToArray(mask).join(',') || '∅'}}`,
    };
  });
  rows.push({ step: 0, cursor: 0, ev: null, cells: row0 });

  const limit = Math.min(state.events.length, maxSteps);
  for (let i = 0; i < limit; i++) {
    const ev = state.events[i];
    if (ev.type === 'assign') board[ev.vertex] = ev.value;
    else if (ev.type === 'unassign') board[ev.vertex] = 0;

    const cells = emptyVerts.map((v) => {
      if (ev.vertex === v) {
        const sat = 9 - ev.candidateCount;
        if (ev.type === 'assign') {
          return {
            text: `(${sat},${ev.value})*`,
            cls: 'ltdt-star',
            title: `Bước ${ev.seq}: Chọn đỉnh v=${v}, bão hòa ${sat}/9, chốt tô màu ${ev.value}`,
          };
        }
        if (ev.type === 'unassign') {
          return {
            text: `↩${ev.prevValue}`,
            cls: 'ltdt-backtrack',
            title: `Bước ${ev.seq}: Quay lui gỡ màu ${ev.prevValue} tại v=${v}`,
          };
        }
        if (ev.type === 'deadend') {
          return {
            text: '(9,∅)!',
            cls: 'ltdt-deadend',
            title: `Bước ${ev.seq}: Ngõ cụt tại v=${v} (không còn màu khả dụng)`,
          };
        }
      }

      if (board[v] !== 0) {
        return {
          text: '-',
          cls: 'ltdt-done',
          title: `Đỉnh v=${v} đã tô màu ${board[v]}`,
        };
      }

      const mask = computeCandidateMask(board, v);
      const cnt = popcount(mask);
      const sat = 9 - cnt;
      return {
        text: `(${sat},${cnt})`,
        cls: '',
        title: `Đỉnh v=${v}: bão hòa ${sat}/9, còn ${cnt} màu {${maskToArray(mask).join(',') || '∅'}}`,
      };
    });

    rows.push({ step: ev.seq, cursor: i + 1, ev, cells });
  }

  return { emptyVerts, rows, truncated: state.events.length > limit };
}

export function exportTraceCsv() {
  if (!state.events.length) return;
  const { emptyVerts, rows } = buildMatrixRows(500);
  const lines = [];
  lines.push(['Tô màu đồ thị Sudoku 9x9 (DSATUR + Quay lui)'].join(','));
  lines.push(['Step', ...emptyVerts.map((v) => `v${v}(H${Math.floor(v / 9) + 1}C${(v % 9) + 1})`)].join(','));

  for (const r of rows) {
    lines.push([r.step, ...r.cells.map((c) => `"${c.text}"`)].join(','));
  }

  const visit = state.events
    .filter((e) => e.type === 'assign')
    .map((e) => `v${e.vertex}=${e.value}`);
  lines.push(`"Visit = {${visit.join(', ')}}"`);

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sudoku_ltdt_table.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function highlightCurrentLogRow() {
  const prev = el.traceLog.querySelector('.log-row.is-current');
  if (prev) prev.classList.remove('is-current');
  const cur = el.traceLog.querySelector(`.log-row[data-cursor="${state.cursor}"]`);
  if (cur) {
    cur.classList.add('is-current');
    const box = el.traceLog;
    const top = cur.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop + 72 || top + cur.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = Math.max(0, top - box.clientHeight / 2);
    }
    const star = cur.querySelector('.ltdt-star, .ltdt-backtrack, .ltdt-deadend');
    if (star) {
      const left = star.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
      if (left < box.scrollLeft + 56 || left + star.offsetWidth > box.scrollLeft + box.clientWidth) {
        box.scrollLeft = Math.max(0, left - box.clientWidth / 2);
      }
    }
  }
}

export function renderTraceLog() {
  const total = state.events.length;
  el.logCount.textContent = `${total} bước`;
  if (el.btnExportCsv) el.btnExportCsv.disabled = total === 0;

  if (total === 0) {
    el.traceLog.innerHTML = '<div class="log-empty">Chưa có dữ liệu.</div>';
    return;
  }

  const { emptyVerts, rows, truncated } = buildMatrixRows(150);
  const colSpan = emptyVerts.length + 1;

  const table = document.createElement('table');
  table.className = 'ltdt-table';

  const thead = document.createElement('thead');
  thead.innerHTML = `
    <tr class="ltdt-title-row">
      <th colspan="${colSpan}">Tô màu đồ thị Sudoku 9×9 (${emptyVerts.length} đỉnh cần tô · 810 cạnh)</th>
    </tr>
    <tr class="ltdt-algo-row">
      <th colspan="${colSpan}">DSATUR + Quay lui · (sat, k) · (sat, màu)* = chốt · - = đã tô · ↩ = quay lui</th>
    </tr>
    <tr class="ltdt-head-row">
      <th class="sticky-col">Step</th>
      ${emptyVerts
        .map((v) => `<th title="Hàng ${Math.floor(v / 9) + 1}, Cột ${(v % 9) + 1}">v${v}</th>`)
        .join('')}
    </tr>
  `;
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.className = `log-row${r.ev ? ` log-row-${r.ev.type}` : ''}`;
    tr.dataset.cursor = String(r.cursor);

    let html = `<td class="sticky-col col-step">${r.step}</td>`;
    for (const c of r.cells) {
      html += `<td class="${c.cls}" title="${c.title}">${c.text}</td>`;
    }
    tr.innerHTML = html;
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  const frag = document.createDocumentFragment();
  frag.appendChild(table);

  // Dòng tổng kết Visit & Tính toán (giống sheet Prim/Dijkstra trong BtapLTDT.xlsx)
  const visited = [];
  const notes = [];
  for (const ev of state.events) {
    if (ev.type === 'assign') visited.push(`v${ev.vertex}(${ev.value})`);
    else if (ev.type === 'deadend' && notes.length < 3) {
      notes.push(`step ${ev.seq}: tại v${ev.vertex} hết màu khả dụng (9,∅) nên quay lui`);
    }
  }

  const footer = document.createElement('div');
  footer.className = 'ltdt-footer';
  const visitPreview =
    visited.length > 18
      ? `${visited.slice(0, 18).join(', ')}, … (${visited.length} lần gán)`
      : visited.join(', ');
  const st = state.stats;
  footer.innerHTML = `
    <div><strong>Visit</strong> = {${visitPreview}}</div>
    ${
      st
        ? `<div><strong>Tính toán:</strong> ${st.totalSteps} bước tô màu · ${st.unassignCount} quay lui · ${st.deadEndCount} ngõ cụt · ${st.elapsedMs.toFixed(2)} ms</div>`
        : ''
    }
    ${notes.length ? `<div class="ltdt-note"><strong>Ghi chú:</strong> ${notes.join(' ; ')}</div>` : ''}
    ${
      truncated
        ? `<div class="ltdt-note">Hiển thị Step 0..150 / ${total} bước (dùng thanh tua hoặc Xuất CSV để xem đủ).</div>`
        : ''
    }
  `;
  frag.appendChild(footer);

  el.traceLog.innerHTML = '';
  el.traceLog.appendChild(frag);
  highlightCurrentLogRow();
}
