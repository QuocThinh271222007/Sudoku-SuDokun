(() => {
  'use strict';

  const PRESETS = {
    easy: '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
    medium: '009748000700000000020109000007000240064010590098000300000803020000000006000275900',
    hard: '800000000003600000070090200050007000000045700000100030001000068008500010090000400',
    minimal17: '000000010400000000020000000000050407008000300001090000300400200050100000000806000',
    invalid: '550070000600195000098000060800060003400803001700020006060000280000419005000080079',
  };

  // Application State
  const state = {
    initialGrid: new Array(81).fill(0),
    currentGrid: new Array(81).fill(0),
    candidateMasks: new Array(81).fill(0),
    conflicts: [],
    selectedCell: null,
    mode: 'replay', // 'replay' | 'stream'
    events: [],
    stats: null,
    cursor: 0, // 0 = initial state, 1..events.length = after event[cursor-1]
    isPlaying: false,
    isStreaming: false,
    playTimer: null,
    streamAbort: null,
    showCandidates: true,
    showPeers: true,
    solvedComplete: false,
  };

  // DOM Elements
  const el = {
    grid: document.getElementById('sudokuGrid'),
    boardSummary: document.getElementById('boardSummary'),
    cellInspectorBar: document.getElementById('cellInspectorBar'),
    statusBanner: document.getElementById('statusBanner'),
    presetSelect: document.getElementById('presetSelect'),
    btnImport: document.getElementById('btnImport'),
    btnClear: document.getElementById('btnClear'),
    btnValidate: document.getElementById('btnValidate'),
    btnSolve: document.getElementById('btnSolve'),
    modeReplay: document.getElementById('modeReplay'),
    modeStream: document.getElementById('modeStream'),
    btnTheme: document.getElementById('btnTheme'),
    chkCandidates: document.getElementById('chkCandidates'),
    chkPeers: document.getElementById('chkPeers'),
    btnFirst: document.getElementById('btnFirst'),
    btnPrev: document.getElementById('btnPrev'),
    btnPlayPause: document.getElementById('btnPlayPause'),
    btnNext: document.getElementById('btnNext'),
    btnLast: document.getElementById('btnLast'),
    speedSelect: document.getElementById('speedSelect'),
    timelineSlider: document.getElementById('timelineSlider'),
    timelineCounter: document.getElementById('timelineCounter'),
    kpiSteps: document.getElementById('kpiSteps'),
    kpiBacktracks: document.getElementById('kpiBacktracks'),
    kpiDeadEnds: document.getElementById('kpiDeadEnds'),
    kpiMaxDepth: document.getElementById('kpiMaxDepth'),
    kpiTime: document.getElementById('kpiTime'),
    kpiStatus: document.getElementById('kpiStatus'),
    stepActionBadge: document.getElementById('stepActionBadge'),
    stepInspectorBody: document.getElementById('stepInspectorBody'),
    depthChart: document.getElementById('depthChart'),
    chartMeta: document.getElementById('chartMeta'),
    traceLog: document.getElementById('traceLog'),
    logCount: document.getElementById('logCount'),
    importModal: document.getElementById('importModal'),
    importTextarea: document.getElementById('importTextarea'),
    importError: document.getElementById('importError'),
    btnCloseImport: document.getElementById('btnCloseImport'),
    btnCancelImport: document.getElementById('btnCancelImport'),
    btnConfirmImport: document.getElementById('btnConfirmImport'),
  };

  const cellEls = [];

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

  function arePeers(u, v) {
    if (u === v || u < 0 || v < 0) return false;
    const r1 = Math.floor(u / 9), c1 = u % 9;
    const r2 = Math.floor(v / 9), c2 = v % 9;
    if (r1 === r2 || c1 === c2) return true;
    return Math.floor(r1 / 3) === Math.floor(r2 / 3) && Math.floor(c1 / 3) === Math.floor(c2 / 3);
  }

  function maskToArray(mask) {
    const out = [];
    for (let d = 1; d <= 9; d++) {
      if (mask & (1 << d)) out.push(d);
    }
    return out;
  }

  function setBanner(type, message) {
    if (!message) {
      el.statusBanner.className = 'status-banner hidden';
      el.statusBanner.textContent = '';
      return;
    }
    el.statusBanner.className = `status-banner ${type}`;
    el.statusBanner.textContent = message;
  }

  function stopPlayback() {
    state.isPlaying = false;
    if (state.playTimer) {
      clearTimeout(state.playTimer);
      state.playTimer = null;
    }
    updatePlaybackControls();
  }

  function resetTrace() {
    stopPlayback();
    state.events = [];
    state.stats = null;
    state.cursor = 0;
    state.solvedComplete = false;
    state.currentGrid = [...state.initialGrid];
    renderKPIs();
    renderStepInspector(null);
    renderDepthChart();
    renderTraceLog();
    updatePlaybackControls();
  }

  function parseGridString(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return { error: 'Input is empty.' };
    if (/^[0-9.\s]+$/.test(trimmed)) {
      const compact = trimmed.replace(/\s+/g, '');
      if (compact.length === 81) {
        return { grid: compact.split('').map((ch) => (ch === '.' ? 0 : Number(ch))) };
      }
      const tokens = trimmed.split(/\s+/);
      if (tokens.length === 81 && tokens.every((t) => /^[0-9]$/.test(t))) {
        return { grid: tokens.map(Number) };
      }
    }
    return { error: 'Expected 81 characters (0-9 or .) or 81 space-separated digits.' };
  }

  function loadGrid(grid) {
    state.initialGrid = [...grid];
    state.conflicts = [];
    resetTrace();
    renderBoard();
    validateBoard(true);
  }

  async function validateBoard(silent = false) {
    try {
      const res = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grid: state.initialGrid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Validation failed');

      state.conflicts = data.conflicts || [];
      state.candidateMasks = data.candidateMasks || new Array(81).fill(0);
      el.boardSummary.textContent = `${data.givenCount} given · ${data.emptyCount} empty`;

      if (!data.valid) {
        el.kpiStatus.textContent = 'INVALID';
        setBanner('error', `Graph coloring conflict detected at ${data.conflicts.length} vertices (same row/col/box color).`);
      } else {
        if (!state.stats) el.kpiStatus.textContent = 'VALID';
        if (!silent) {
          setBanner('success', `Valid 9×9 Sudoku graph (${data.vertices} vertices, ${data.edges} edges, 0 conflicts).`);
        } else {
          setBanner(null, '');
        }
      }
      renderBoard();
      updateCellInspectorBar();
      return data.valid;
    } catch (err) {
      setBanner('error', `Backend error: ${err.message}`);
      return false;
    }
  }

  function selectCell(v) {
    state.selectedCell = v;
    renderBoard();
    updateCellInspectorBar();
  }

  function updateCellInspectorBar() {
    if (state.selectedCell === null) {
      el.cellInspectorBar.innerHTML = '<span>Click any cell to edit (1–9, 0/Del to clear, arrows to move)</span>';
      return;
    }
    const v = state.selectedCell;
    const r = Math.floor(v / 9) + 1;
    const c = (v % 9) + 1;
    const box = Math.floor((r - 1) / 3) * 3 + Math.floor((c - 1) / 3) + 1;
    const val = state.currentGrid[v];
    const mask = state.candidateMasks[v] || 0;
    const cands = val === 0 ? maskToArray(mask) : [];
    const candText = val !== 0 ? `Color=${val}` : `Candidates={${cands.join(',') || '∅'}}`;
    el.cellInspectorBar.innerHTML = `<span>v=${v} (R${r}C${c}, Box ${box}) · deg=20</span><span>${candText}</span>`;
  }

  function editSelectedCell(digit) {
    if (state.isStreaming || state.selectedCell === null) return;
    if (state.events.length > 0) {
      // Editing exits replay mode back to editable board
      resetTrace();
    }
    state.initialGrid[state.selectedCell] = digit;
    state.currentGrid[state.selectedCell] = digit;
    renderBoard();
    validateBoard(true);
  }

  function applyCursor(targetCursor) {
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

    const currentEv = clamped > 0 ? state.events[clamped - 1] : null;
    renderBoard(currentEv);
    renderKPIs(clamped);
    renderStepInspector(currentEv);
    renderDepthChart();
    highlightCurrentLogRow();
    updatePlaybackControls();
  }

  function renderBoard(activeEv = null) {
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
      if (state.showPeers && focusVertex !== null && focusVertex >= 0 && arePeers(focusVertex, v)) {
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
      } else if (state.showCandidates && state.events.length === 0 && state.candidateMasks[v]) {
        const mask = state.candidateMasks[v];
        let html = '<div class="candidates-grid">';
        for (let d = 1; d <= 9; d++) {
          html += `<span class="cand-dot">${mask & (1 << d) ? d : ''}</span>`;
        }
        html += '</div>';
        cell.innerHTML = html;
      } else {
        cell.textContent = '';
      }
    }
  }

  function renderKPIs(upToCursor = state.events.length) {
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
      el.kpiStatus.textContent = state.stats.solved ? 'SOLVED' : (state.stats.valid ? 'UNSOLVABLE' : 'INVALID');
    } else {
      el.kpiSteps.textContent = String(assigns);
      el.kpiBacktracks.textContent = String(backtracks);
      el.kpiDeadEnds.textContent = String(deadEnds);
      el.kpiMaxDepth.textContent = String(maxDepth);
      if (!state.stats) {
        el.kpiTime.textContent = state.isStreaming ? 'LIVE' : '—';
        el.kpiStatus.textContent = state.isStreaming ? 'STREAMING' : 'IDLE';
      }
    }
  }

  function renderStepInspector(ev) {
    if (!ev) {
      el.stepActionBadge.className = 'action-pill';
      el.stepActionBadge.textContent = 'READY';
      el.stepInspectorBody.innerHTML =
        '<div class="inspector-empty">Run <strong>Solve &amp; Visualize</strong> to inspect vertex selection, saturation degree, and available color masks.</div>';
      return;
    }

    el.stepActionBadge.className = `action-pill ${ev.type}`;
    el.stepActionBadge.textContent = ev.type.toUpperCase();

    if (ev.type === 'solved') {
      el.stepInspectorBody.innerHTML = `
        <div class="inspector-empty" style="color: var(--emerald); font-weight: 600;">
          All 81 vertices validly colored in ${ev.stepCount} steps (depth ${ev.depth}).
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
          <div class="insp-metric-label">Vertex</div>
          <div class="insp-metric-val">v=${ev.vertex} (R${r}C${c})</div>
        </div>
        <div class="insp-metric">
          <div class="insp-metric-label">Box / Depth</div>
          <div class="insp-metric-val">B${box} · d=${ev.depth}</div>
        </div>
        <div class="insp-metric">
          <div class="insp-metric-label">DSATUR Sat.</div>
          <div class="insp-metric-val">${sat} / 9 (${ev.candidateCount} free)</div>
        </div>
        <div class="insp-metric">
          <div class="insp-metric-label">Color</div>
          <div class="insp-metric-val">${ev.type === 'assign' ? ev.value : (ev.type === 'unassign' ? `↩ ${ev.prevValue}` : '∅')}</div>
        </div>
      </div>
      <div class="cand-chips">
        <span class="label-muted" style="margin-right:4px;">availableMask:</span>
        ${chipsHtml}
      </div>
    `;
  }

  function renderDepthChart() {
    const svg = el.depthChart;
    const total = state.events.length;
    if (total === 0) {
      svg.innerHTML = '';
      el.chartMeta.textContent = 'Depth 0';
      return;
    }

    const W = 400, H = 88, pad = 6;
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
    el.chartMeta.textContent = `Depth ${curDepth} / Max ${maxD}`;

    svg.innerHTML = `
      <polyline fill="none" stroke="var(--accent)" stroke-width="1.6" points="${pts.join(' ')}" />
      <line x1="${curX.toFixed(1)}" y1="0" x2="${curX.toFixed(1)}" y2="${H}" stroke="var(--cyan)" stroke-width="1.5" stroke-dasharray="3,2" />
    `;
  }

  function renderTraceLog() {
    const total = state.events.length;
    el.logCount.textContent = `${total} events`;
    if (total === 0) {
      el.traceLog.innerHTML = '<div class="log-empty">No trace events recorded yet.</div>';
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
      note.textContent = `Showing first ${maxRender} of ${total} events in log (use timeline slider to scrub all events).`;
      frag.appendChild(note);
    }
    el.traceLog.innerHTML = '';
    el.traceLog.appendChild(frag);
    highlightCurrentLogRow();
  }

  function createLogRow(ev, idx) {
    const row = document.createElement('div');
    row.className = 'log-row';
    row.dataset.cursor = String(idx);
    const pos = ev.vertex >= 0 ? `R${Math.floor(ev.vertex / 9) + 1}C${(ev.vertex % 9) + 1}` : 'ALL';
    const detail =
      ev.type === 'assign'
        ? `color=${ev.value} cands={${maskToArray(ev.candidateMask).join(',')}}`
        : ev.type === 'unassign'
        ? `revert ${ev.prevValue} → 0`
        : ev.type === 'deadend'
        ? '0 candidates left'
        : `done in ${ev.stepCount} steps`;

    row.innerHTML = `
      <span>#${ev.seq}</span>
      <span class="log-type-${ev.type}">${ev.type.toUpperCase()}</span>
      <span>${pos} (d=${ev.depth})</span>
      <span>${detail}</span>
    `;
    row.addEventListener('click', () => {
      stopPlayback();
      applyCursor(idx);
    });
    return row;
  }

  function highlightCurrentLogRow() {
    const prev = el.traceLog.querySelector('.log-row.is-current');
    if (prev) prev.classList.remove('is-current');
    if (state.cursor > 0 && state.cursor <= 500) {
      const cur = el.traceLog.querySelector(`.log-row[data-cursor="${state.cursor}"]`);
      if (cur) {
        cur.classList.add('is-current');
      }
    }
  }

  function updatePlaybackControls() {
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
    el.btnPlayPause.textContent = state.isPlaying ? '⏸ Pause' : '▶ Play';
  }

  function startPlayback() {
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
      }
    };
    tick();
  }

  async function runReplaySolve() {
    resetTrace();
    setBanner('info', 'Solving in C++ SudokuGraph backend…');
    el.btnSolve.disabled = true;

    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grid: state.initialGrid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Solve request failed');

      state.conflicts = data.conflicts || [];
      state.events = data.events || [];
      state.stats = data.stats || null;

      if (!data.valid) {
        setBanner('error', `Invalid input board: ${state.conflicts.length} conflicting vertices.`);
        renderBoard();
        renderKPIs(0);
        return;
      }

      renderTraceLog();
      renderDepthChart();
      updatePlaybackControls();

      const truncNote = data.stats?.traceTruncated ? ' (trace capped at 50,000 events)' : '';
      if (data.solved) {
        setBanner('success', `Solved in ${data.stats.totalSteps} coloring steps (${data.stats.elapsedMs.toFixed(2)} ms)${truncNote}. Playing trace…`);
        startPlayback();
      } else {
        setBanner('warn', `No solution exists after ${data.stats.totalSteps} steps (${data.stats.elapsedMs.toFixed(2)} ms).`);
        applyCursor(state.events.length);
      }
    } catch (err) {
      setBanner('error', `Solver error: ${err.message}`);
    } finally {
      el.btnSolve.disabled = false;
    }
  }

  async function runStreamSolve() {
    if (state.isStreaming && state.streamAbort) {
      state.streamAbort.abort();
      return;
    }

    resetTrace();
    state.isStreaming = true;
    state.streamAbort = new AbortController();
    el.btnSolve.textContent = 'Stop Stream';
    el.btnSolve.classList.add('is-stop');
    el.kpiStatus.textContent = 'STREAMING';
    setBanner('info', 'Streaming live DSATUR + Backtracking events from C++ backend…');
    updatePlaybackControls();

    try {
      const res = await fetch('/api/solve/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grid: state.initialGrid }),
        signal: state.streamAbort.signal,
      });
      if (!res.ok || !res.body) throw new Error('Stream failed to start');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEventName = 'message';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const payload = JSON.parse(line.slice(5).trim());
            handleStreamMessage(currentEventName, payload);
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setBanner('warn', 'Live stream stopped by user.');
      } else {
        setBanner('error', `Stream error: ${err.message}`);
      }
    } finally {
      state.isStreaming = false;
      state.streamAbort = null;
      el.btnSolve.textContent = 'Solve & Visualize';
      el.btnSolve.classList.remove('is-stop');
      renderTraceLog();
      updatePlaybackControls();
    }
  }

  function handleStreamMessage(eventName, payload) {
    if (eventName === 'meta') {
      state.conflicts = payload.conflicts || [];
      if (!payload.valid) {
        setBanner('error', `Invalid input board: ${state.conflicts.length} conflicting vertices.`);
      }
    } else if (eventName === 'step') {
      state.events.push(payload);
      applyCursor(state.events.length);
    } else if (eventName === 'summary') {
      state.stats = payload.stats;
      applyCursor(state.events.length);
      if (payload.solved) {
        setBanner('success', `Stream complete: Solved in ${payload.stats.totalSteps} steps (${payload.stats.elapsedMs.toFixed(2)} ms).`);
      } else if (payload.stats.valid) {
        setBanner('warn', `Stream complete: Unsolvable after ${payload.stats.totalSteps} steps.`);
      }
    } else if (eventName === 'error') {
      setBanner('error', payload.error || 'Stream error');
    }
  }

  // Event Listeners
  function bindEvents() {
    el.presetSelect.addEventListener('change', (e) => {
      const key = e.target.value;
      if (!key || !PRESETS[key]) return;
      const parsed = parseGridString(PRESETS[key]);
      if (parsed.grid) loadGrid(parsed.grid);
      e.target.value = '';
    });

    el.btnClear.addEventListener('click', () => {
      loadGrid(new Array(81).fill(0));
    });

    el.btnValidate.addEventListener('click', () => validateBoard(false));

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

    el.chkPeers.addEventListener('change', (e) => {
      state.showPeers = e.target.checked;
      renderBoard(state.cursor > 0 ? state.events[state.cursor - 1] : null);
    });

    document.querySelectorAll('.num-btn').forEach((btn) => {
      btn.addEventListener('click', () => editSelectedCell(Number(btn.dataset.digit)));
    });

    document.addEventListener('keydown', (e) => {
      if (!el.importModal.classList.contains('hidden')) return;
      if (state.selectedCell === null) return;
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        editSelectedCell(Number(e.key));
      } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        editSelectedCell(0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectCell((state.selectedCell + 1) % 81);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectCell((state.selectedCell + 80) % 81);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectCell((state.selectedCell + 9) % 81);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectCell((state.selectedCell + 72) % 81);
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
      stopPlayback();
      applyCursor(Number(e.target.value));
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

  // Initialize
  initGridDOM();
  bindEvents();
  loadGrid(parseGridString(PRESETS.easy).grid);
})();
