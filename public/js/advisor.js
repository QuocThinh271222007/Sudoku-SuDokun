import { state, el } from './state.js';
import { fetchCheckSolvable, fetchHints } from './api.js';
import { maskToArray } from './graphMath.js';
import { setBanner, renderBoard, updateCellInspectorBar } from './render.js';
import { placeDigit } from './game.js';

export function clearHintPanel() {
  state.hintSteps = [];
  if (el.hintPanel) el.hintPanel.classList.add('hidden');
  if (el.hintList) el.hintList.innerHTML = '';
}

function renderHintPanel() {
  if (!el.hintPanel || !el.hintList) return;
  if (!state.hintSteps.length) {
    el.hintPanel.classList.add('hidden');
    el.hintList.innerHTML = '';
    return;
  }

  el.hintPanel.classList.remove('hidden');
  el.hintList.innerHTML = state.hintSteps
    .map((st, idx) => {
      const r = Math.floor(st.vertex / 9) + 1;
      const c = (st.vertex % 9) + 1;
      const reasonText =
        st.reason === 'naked_single'
          ? 'Bắt buộc (còn 1 màu)'
          : `DSATUR (còn ${st.candidateCount} màu: {${maskToArray(st.candidateMask).join(',')}})`;
      return `
        <button class="hint-item" type="button" data-hint-idx="${idx}">
          <span class="hint-step-num">B${idx + 1}</span>
          <span class="hint-cell">H${r}C${c} (v=${st.vertex}) → <strong>${st.value}</strong></span>
          <span class="hint-reason">${reasonText}</span>
        </button>`;
    })
    .join('');
}

export async function checkBoardSolvable() {
  if (state.isStreaming || state.events.length > 0) return;
  if (el.btnCheckSolvable) el.btnCheckSolvable.disabled = true;

  try {
    const data = await fetchCheckSolvable(state.currentGrid);
    state.conflicts = data.conflicts || [];
    renderBoard();

    if (!data.valid) {
      setBanner(
        'error',
        `Trạng thái hiện tại có ${data.conflicts.length} ô xung đột (trùng màu cùng hàng/cột/khối).`
      );
      return;
    }

    if (!data.solvable) {
      setBanner(
        'error',
        `Màn chơi hiện tại KHÔNG giải được (${data.elapsedMs.toFixed(2)} ms): có nước đi trước đó dẫn tới ngõ cụt. Hãy Hoàn tác hoặc sửa lại.`
      );
      return;
    }

    if (data.emptyCount === 0) {
      setBanner('success', 'Bảng đã hoàn thành hợp lệ (81/81 đỉnh).');
      return;
    }

    const uniqText = data.unique ? 'nghiệm duy nhất' : 'có nhiều hơn 1 nghiệm';
    setBanner(
      'success',
      `Màn chơi hiện tại GIẢI ĐƯỢC (${uniqText}, còn ${data.emptyCount} ô trống · ${data.elapsedMs.toFixed(2)} ms).`
    );
  } catch (err) {
    setBanner('error', `Lỗi kiểm tra khả năng giải: ${err.message}`);
  } finally {
    if (el.btnCheckSolvable) el.btnCheckSolvable.disabled = false;
  }
}

export async function requestNextHints(count = 3) {
  if (state.isStreaming || state.events.length > 0) return;
  if (el.btnHint) el.btnHint.disabled = true;

  try {
    const data = await fetchHints(state.currentGrid, count);
    state.conflicts = data.conflicts || [];
    renderBoard();

    if (!data.valid) {
      clearHintPanel();
      setBanner(
        'error',
        `Không thể gợi ý: bảng đang có ${data.conflicts.length} ô xung đột màu (tô đỏ).`
      );
      return;
    }

    if (!data.solvable) {
      clearHintPanel();
      setBanner(
        'warn',
        'Không thể gợi ý: trạng thái hiện tại vô nghiệm do có ô điền sai trước đó. Hãy bấm Hoàn tác.'
      );
      return;
    }

    if (!data.steps || data.steps.length === 0) {
      clearHintPanel();
      setBanner('success', 'Bảng đã điền đủ 81 ô.');
      return;
    }

    state.hintSteps = data.steps;
    state.selectedCell = data.steps[0].vertex;
    renderHintPanel();
    renderBoard();
    updateCellInspectorBar();
    setBanner(
      'info',
      `Đã gợi ý ${data.steps.length} bước giải tiếp theo từ trạng thái hiện tại (${data.elapsedMs.toFixed(2)} ms). Nhấn "Áp dụng bước 1" hoặc chọn bước để xem.`
    );
  } catch (err) {
    setBanner('error', `Lỗi lấy gợi ý: ${err.message}`);
  } finally {
    if (el.btnHint) el.btnHint.disabled = false;
  }
}

export function focusHintStep(index) {
  const st = state.hintSteps[index];
  if (!st) return;
  state.selectedCell = st.vertex;
  renderBoard();
  updateCellInspectorBar();
}

export function applyTopHint() {
  if (!state.hintSteps.length) return;
  const step = state.hintSteps[0];
  state.selectedCell = step.vertex;
  placeDigit(step.vertex, step.value, false);
  updateCellInspectorBar();
  clearHintPanel();
}
