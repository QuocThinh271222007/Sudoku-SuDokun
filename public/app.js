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
    showCandidates: false,   // mặc định tắt: ứng viên tự động làm lộ đáp án, Ghi chú mới có ý nghĩa
    showPeers: true,
    solvedComplete: false,
        // --- TV4: chế độ chơi ---
    gameMode: false,
    solution: null,
    notes: Array.from({ length: 81 }, () => new Set()),
    noteMode: false,
    undoStack: [],
    errors: 0,
    playerSnapshot: null,
    elapsedMs: 0,
    timerStartedAt: 0,
    timerId: null,
    showGraph: true,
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
    gameTimer: document.getElementById('gameTimer'),
    gameErrors: document.getElementById('gameErrors'),
    levelSelect: document.getElementById('levelSelect'),
    btnNewGame: document.getElementById('btnNewGame'),
    btnUndo: document.getElementById('btnUndo'),
    btnNote: document.getElementById('btnNote'),
    btnHint: document.getElementById('btnHint'),
    btnBackToGame: document.getElementById('btnBackToGame'),
    chkGraph: document.getElementById('chkGraph'),
    graphOverlay: document.getElementById('graphOverlay'),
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

  function computeCandidateMask(grid, v) {
    if (grid[v] !== 0) return 0;
    const r = Math.floor(v / 9);
    const c = v % 9;
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    let used = 0;
    for (let i = 0; i < 9; i++) {
      const rv = grid[r * 9 + i];
      if (rv) used |= (1 << rv);
      const cv = grid[i * 9 + c];
      if (cv) used |= (1 << cv);
      const bv = grid[(br + Math.floor(i / 3)) * 9 + (bc + (i % 3))];
      if (bv) used |= (1 << bv);
    }
    let mask = 0;
    for (let d = 1; d <= 9; d++) {
      if (!(used & (1 << d))) mask |= (1 << d);
    }
    return mask;
  }
    // ===== TV4: đỉnh kề, xung đột, ghi chú =====
  const NEIGHBORS = Array.from({ length: 81 }, (_, v) => {
    const list = [];
    for (let u = 0; u < 81; u++) if (arePeers(v, u)) list.push(u);
    return list; // đúng 20 đỉnh kề
  });

  function popcount(x) {
    let c = 0;
    while (x) { x &= x - 1; c++; }
    return c;
  }

  // Cập nhật danh sách đỉnh đang trùng màu với đỉnh kề (chạy cục bộ, không gọi backend)
  function refreshConflicts() {
    const bad = [];
    for (let v = 0; v < 81; v++) {
      const c = state.currentGrid[v];
      if (c && NEIGHBORS[v].some((u) => state.currentGrid[u] === c)) bad.push(v);
    }
    state.conflicts = bad;
  }

  function cornerHtml(has) {
    let html = '<div class="candidates-grid">';
    for (let d = 1; d <= 9; d++) html += `<span class="cand-dot">${has(d) ? d : ''}</span>`;
    return html + '</div>';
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

  const ACTION_LABELS = {
    assign: 'TÔ MÀU',
    unassign: 'QUAY LUI',
    deadend: 'NGÕ CỤT',
    solved: 'HOÀN TẤT',
  };

  function parseGridString(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return { error: 'Dữ liệu đầu vào đang trống.' };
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
    return { error: 'Cần đúng 81 ký tự (0-9 hoặc .) hoặc 81 số cách nhau bởi khoảng trắng.' };
  }

    function loadGrid(grid, asGame = true) {
    state.initialGrid = [...grid];
    state.conflicts = [];
    state.solution = null;
    state.notes = Array.from({ length: 81 }, () => new Set());
    state.undoStack = [];
    state.errors = 0;
    state.noteMode = false;
    state.playerSnapshot = null;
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

  async function validateBoard(silent = false) {
    try {
      const res = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grid: state.initialGrid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Kiểm tra thất bại');

      state.conflicts = data.conflicts || [];
      state.candidateMasks = data.candidateMasks || new Array(81).fill(0);
      el.boardSummary.textContent = `${data.givenCount} gợi ý · ${data.emptyCount} trống`;

      // Đang chơi: backend chỉ kiểm tra ĐỀ GỐC, còn xung đột của người chơi tính cục bộ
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

  function selectCell(v) {
    state.selectedCell = v;
    renderBoard();
    updateCellInspectorBar();
  }

  function updateCellInspectorBar() {
    if (state.selectedCell === null) {
      el.cellInspectorBar.innerHTML = '<span>Chọn một ô · nhập 1–9 để điền · 0/Del để xóa</span>';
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

    function editSelectedCell(digit) {
    if (state.isStreaming || state.selectedCell === null) return;
    const v = state.selectedCell;

    // Chế độ soạn đề (sau khi bấm "Xóa bảng"): giữ hành vi cũ
    if (!state.gameMode) {
      if (state.events.length > 0) resetTrace();
      state.initialGrid[v] = digit;
      state.currentGrid[v] = digit;
      renderBoard();
      validateBoard(true);
      return;
    }

    if (state.events.length > 0) exitReplay();        // đang xem mô phỏng -> về bàn chơi
    if (state.initialGrid[v] !== 0) return;           // KHÓA đỉnh của đề bài

    if (state.noteMode && digit !== 0) {              // chế độ ghi chú
      if (state.currentGrid[v] !== 0) return;
      const s = state.notes[v];
      if (s.has(digit)) s.delete(digit); else s.add(digit);
      renderBoard();
      return;
    }
    placeDigit(v, digit, true);
  }

  // ===== TV4: logic game =====
  function placeDigit(v, digit, countError) {
    const prev = state.currentGrid[v];
    if (prev === digit) return;
    state.undoStack.push({ v, prev, prevNotes: new Set(state.notes[v]) });
    state.currentGrid[v] = digit;
    state.notes[v].clear();
    refreshConflicts();
    if (countError && digit !== 0 && state.conflicts.includes(v)) state.errors++;
    renderBoard();
    updateGameHud();
    checkWin();
  }

  function undo() {
    if (!state.gameMode || state.events.length > 0) return;
    const m = state.undoStack.pop();
    if (!m) return;
    state.currentGrid[m.v] = m.prev;
    state.notes[m.v] = m.prevNotes;
    refreshConflicts();
    renderBoard();
    updateGameHud();
  }

  function checkWin() {
    if (!state.gameMode || state.events.length > 0) return;
    if (state.currentGrid.includes(0) || state.conflicts.length > 0) return;
    stopTimer();
    setBanner('success',
      `Chúc mừng! 81 đỉnh đã được tô màu hợp lệ. Thời gian ${el.gameTimer.textContent}, ${state.errors} lỗi.`);
  }

  // Đồng hồ (có tạm dừng / chạy tiếp khi xem mô phỏng)
  function startTimer(reset = true) {
    stopTimer();
    if (reset) state.elapsedMs = 0;
    state.timerStartedAt = Date.now();
    state.timerId = setInterval(tickTimer, 250);
    tickTimer();
  }
  function stopTimer() {
    if (state.timerId) {
      state.elapsedMs += Date.now() - state.timerStartedAt;
      clearInterval(state.timerId);
      state.timerId = null;
    }
    tickTimer();
  }
  function tickTimer() {
    const ms = state.elapsedMs + (state.timerId ? Date.now() - state.timerStartedAt : 0);
    const s = Math.floor(ms / 1000);
    el.gameTimer.textContent =
      String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function updateGameHud() {
    el.gameErrors.textContent = `Lỗi: ${state.errors}`;
    el.btnNote.textContent = `Ghi chú: ${state.noteMode ? 'Bật' : 'Tắt'}`;
    el.btnNote.classList.toggle('is-on', state.noteMode);
    const inReplay = state.events.length > 0 || state.isStreaming;
    const lock = !state.gameMode || inReplay;
    el.btnUndo.disabled = lock || state.undoStack.length === 0;
    el.btnHint.disabled = lock;
    el.btnNote.disabled = lock;
    el.btnBackToGame.classList.toggle('hidden', !(state.gameMode && state.playerSnapshot));
  }

  // Ván mới (tạm lấy từ PRESETS rồi hoán vị chữ số để mỗi ván khác nhau,
  // hoán vị màu vẫn giữ tính hợp lệ và nghiệm duy nhất; thay bằng generator của TV2 sau)
  function pickPuzzle(level) {
    const base = PRESETS[level].split('').map(Number);
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = digits.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [digits[i], digits[j]] = [digits[j], digits[i]];
    }
    return base.map((x) => (x === 0 ? 0 : digits[x - 1]));
  }
  function newGame() {
    loadGrid(pickPuzzle(el.levelSelect.value), true);
  }

  // Lưu bàn người chơi trước khi chạy mô phỏng, và khôi phục khi thoát
  function snapshotPlayerBoard() {
    if (state.gameMode && !state.playerSnapshot) {
      state.playerSnapshot = [...state.currentGrid];
      stopTimer();
    }
  }
  function exitReplay() {
    stopPlayback();
    if (state.streamAbort) state.streamAbort.abort();
    state.events = [];
    state.stats = null;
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

  // Hint: ô trống có ít màu hợp lệ nhất (MRV/DSATUR), điền màu từ lời giải của backend C++
  async function useHint() {
    if (!state.gameMode || state.events.length > 0 || state.isStreaming) return;
    try {
      if (!state.solution) {
        const res = await fetch('/api/solve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ grid: state.initialGrid }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'Không lấy được lời giải');
        if (!d.solved) { setBanner('warn', 'Đề này không có lời giải.'); return; }
        state.solution = d.finalGrid;
      }
    } catch (err) {
      setBanner('error', `Lỗi gợi ý: ${err.message}`);
      return;
    }
    let best = -1, bestCnt = 10;
    for (let v = 0; v < 81; v++) {
      if (state.currentGrid[v] !== 0) continue;
      const cnt = popcount(computeCandidateMask(state.currentGrid, v));
      if (cnt < bestCnt) { bestCnt = cnt; best = v; }
    }
    if (best < 0) return;
    if (bestCnt === 0) {
      setBanner('warn', 'Có ô đang điền sai khiến một đỉnh hết màu hợp lệ. Hãy kiểm tra các ô màu đỏ.');
      return;
    }
    state.selectedCell = best;
    setBanner('info', `Gợi ý: đỉnh v=${best} chỉ còn ${bestCnt} màu hợp lệ, tô màu ${state.solution[best]}.`);
    placeDigit(best, state.solution[best], false);   // đặt SAU banner để thông báo thắng không bị đè
    updateCellInspectorBar();
  }

  // Vẽ 20 cạnh từ tâm đỉnh v tới tâm các đỉnh kề (điểm nhấn đồ án)
  function drawEdges(v) {
    const svg = el.graphOverlay;
    svg.innerHTML = '';
    if (!state.showGraph || v === null || v === undefined || v < 0) return;
    const box = svg.getBoundingClientRect();
    if (!box.width) return;
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const center = (i) => {
      const r = cellEls[i].getBoundingClientRect();
      return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2];
    };
    const [x1, y1] = center(v);
    const cv = state.currentGrid[v];
    let html = '';
    for (const u of NEIGHBORS[v]) {
      const [x2, y2] = center(u);
      const clash = cv !== 0 && state.currentGrid[u] === cv;   // hai đỉnh kề cùng màu -> cạnh đỏ
      const col = clash ? 'var(--rose)' : 'var(--accent)';
      html += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${clash ? 2 : 1}" opacity="${clash ? 0.9 : 0.35}"/>`;
      html += `<circle cx="${x2}" cy="${y2}" r="3" fill="${col}"/>`;
    }
    html += `<circle cx="${x1}" cy="${y1}" r="5" fill="var(--accent)"/>`;
    svg.innerHTML = html;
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
      } else if (state.gameMode && state.events.length === 0 && state.notes[v].size > 0) {
        cell.innerHTML = cornerHtml((d) => state.notes[v].has(d));   // ghi chú của người chơi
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

  function renderStepInspector(ev) {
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
          Đã tô màu hợp lệ toàn bộ 81 đỉnh sau ${ev.stepCount} bước (độ sâu ${ev.depth}).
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

  function renderDepthChart() {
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

  function renderTraceLog() {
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

  function createLogRow(ev, idx) {
    const row = document.createElement('div');
    row.className = 'log-row';
    row.dataset.cursor = String(idx);
    const pos = ev.vertex >= 0 ? `H${Math.floor(ev.vertex / 9) + 1}C${(ev.vertex % 9) + 1}` : 'TẤT CẢ';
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
        const box = el.traceLog;                                           // THÊM 5 dòng
        const top = cur.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
        if (top < box.scrollTop || top + cur.offsetHeight > box.scrollTop + box.clientHeight) {
          box.scrollTop = top - box.clientHeight / 2;
        }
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
    el.timelineCounter.title = 'Bước hiện tại / tổng số sự kiện (gán + quay lui + ngõ cụt + hoàn tất)';
    el.btnPlayPause.textContent = state.isPlaying ? '⏸ Tạm dừng' : '▶ Phát';

    updateGameHud();
  }

  function resultText(stats, total) {
    const trunc = stats.traceTruncated ? ' (lịch sử bị cắt ở 50.000 sự kiện)' : '';
    return `${stats.totalSteps} lần gán màu · ${total} sự kiện (gán, quay lui, ngõ cụt) · ${stats.elapsedMs.toFixed(2)} ms${trunc}`;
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
        if (state.stats && state.stats.solved) {                 // THÊM 3 dòng
          setBanner('success', `Phát lại xong: ${resultText(state.stats, state.events.length)}.`);
        }
      }
    };
    tick();
  }

  async function runReplaySolve() {
    snapshotPlayerBoard();
    resetTrace();
    setBanner('info', 'Đang giải bằng backend C++ SudokuGraph…');
    el.btnSolve.disabled = true;

    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grid: state.initialGrid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Yêu cầu giải thất bại');

      state.conflicts = data.conflicts || [];
      state.events = data.events || [];
      state.stats = data.stats || null;
      state.finalGrid = data.finalGrid || null;

      if (!data.valid) {
        const n = state.conflicts.length;
        if (state.playerSnapshot) exitReplay();     // trả lại bàn đang chơi
        state.conflicts = data.conflicts || [];
        setBanner('error', `Bảng đầu vào không hợp lệ: có ${n} đỉnh xung đột.`);
        renderBoard();
        renderKPIs(0);
        return;
      }

      renderTraceLog();
      renderDepthChart();
      updatePlaybackControls();

      const truncNote = data.stats?.traceTruncated ? ' (lịch sử giới hạn ở 50.000 sự kiện)' : '';
      if (data.solved) {
                setBanner('success', `Đã giải xong: ${resultText(data.stats, state.events.length)}. Đang phát lại…`);
        startPlayback();
      } else {
        setBanner('warn', `Không có lời giải sau ${data.stats.totalSteps} bước (${data.stats.elapsedMs.toFixed(2)} ms).`);
        applyCursor(state.events.length);
      }
    } catch (err) {
      if (state.playerSnapshot) exitReplay();       // lỗi mạng: không làm mất ván đang chơi
      setBanner('error', `Lỗi bộ giải: ${err.message}`);
    } finally {
      el.btnSolve.disabled = false;
    }
  }

  async function runStreamSolve() {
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
      const res = await fetch('/api/solve/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grid: state.initialGrid }),
        signal: state.streamAbort.signal,
      });
      if (!res.ok || !res.body) throw new Error('Không thể khởi tạo luồng SSE');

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
      renderTraceLog();
      updatePlaybackControls();
    }
  }
  let streamRenderQueued = false;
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

  // Event Listeners
  function bindEvents() {
    el.presetSelect.addEventListener('change', (e) => {
      const key = e.target.value;
      if (!key || !PRESETS[key]) return;
      const parsed = parseGridString(PRESETS[key]);
      if (parsed.grid) loadGrid(parsed.grid);
      e.target.value = '';
    });

    // ===== TV4: sự kiện của chế độ chơi (phải nằm NGOÀI handler của presetSelect) =====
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
      loadGrid(new Array(81).fill(0), false);   // chế độ soạn đề, không chấm điểm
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
      // Không chiếm phím khi đang thao tác trên select / ô nhập / thanh trượt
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
      const target = Number(e.target.value);   // đọc TRƯỚC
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

  // Initialize
  initGridDOM();
  bindEvents();
  loadGrid(parseGridString(PRESETS.easy).grid);
})();
