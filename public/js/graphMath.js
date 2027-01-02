import { PRESETS, SIZE_BY_CELLS } from './constants.js';

// Kích thước bảng hiện tại: N = 3, 6 hoặc 9. Khối có N/3 hàng × 3 cột
// (ở bảng 3×3 khối trùng với hàng nên không thêm ràng buộc nào).
// Các module khác import trực tiếp, giá trị tự cập nhật sau khi gọi setSize().
export const BOX_COLS = 3;
export let N = 0;
export let BOX_ROWS = 0;
export let CELLS = 0;
export let NEIGHBORS = []; // danh sách đỉnh kề: bậc 4 (3×3), 12 (6×6), 20 (9×9)

export function setSize(n) {
  N = n;
  BOX_ROWS = n / 3;
  CELLS = n * n;
  NEIGHBORS = Array.from({ length: CELLS }, (_, v) => {
    const list = [];
    for (let u = 0; u < CELLS; u++) if (arePeers(v, u)) list.push(u);
    return list;
  });
}

// Hàng, cột, khối của đỉnh v (đánh số từ 1)
export function posOf(v) {
  const r = Math.floor(v / N), c = v % N;
  const box = Math.floor(r / BOX_ROWS) * (N / BOX_COLS) + Math.floor(c / BOX_COLS) + 1;
  return { r: r + 1, c: c + 1, box };
}

export function arePeers(u, v) {
  if (u === v || u < 0 || v < 0) return false;
  const r1 = Math.floor(u / N), c1 = u % N;
  const r2 = Math.floor(v / N), c2 = v % N;
  if (r1 === r2 || c1 === c2) return true;
  return Math.floor(r1 / BOX_ROWS) === Math.floor(r2 / BOX_ROWS) && Math.floor(c1 / BOX_COLS) === Math.floor(c2 / BOX_COLS);
}

export function maskToArray(mask) {
  const out = [];
  for (let d = 1; d <= N; d++) {
    if (mask & (1 << d)) out.push(d);
  }
  return out;
}

export function computeCandidateMask(grid, v) {
  if (grid[v] !== 0) return 0;
  let used = 0;
  for (const u of NEIGHBORS[v]) if (grid[u]) used |= (1 << grid[u]);
  let mask = 0;
  for (let d = 1; d <= N; d++) {
    if (!(used & (1 << d))) mask |= (1 << d);
  }
  return mask;
}

export function popcount(x) {
  let c = 0;
  while (x) { x &= x - 1; c++; }
  return c;
}

export function parseGridString(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return { error: 'Dữ liệu đầu vào đang trống.' };
  const compact = trimmed.replace(/\s+/g, '');
  const size = SIZE_BY_CELLS[compact.length];
  if (!size || !/^[0-9.]+$/.test(compact)) {
    return { error: 'Cần đúng 9, 36 hoặc 81 ký tự (chữ số hoặc dấu .), có thể cách nhau bởi khoảng trắng.' };
  }
  const grid = compact.split('').map((ch) => (ch === '.' ? 0 : Number(ch)));
  if (grid.some((x) => x > size)) {
    return { error: `Bảng ${size}×${size} chỉ dùng các số từ 1 đến ${size}.` };
  }
  return { grid };
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Xáo thứ tự các nhóm hàng/cột và thứ tự bên trong mỗi nhóm (giữ nguyên cấu trúc khối)
function shuffledLines(n, groupSize) {
  const groups = Array.from({ length: n / groupSize }, (_, g) =>
    shuffle(Array.from({ length: groupSize }, (_, i) => g * groupSize + i)));
  return shuffle(groups).flat();
}

// Tạo ván mới bằng phép hoán vị đẳng cấu màu 1..N trên bảng mẫu
export function pickPuzzle(level) {
  const base = PRESETS[level].split('').map(Number);
  const n = SIZE_BY_CELLS[base.length];
  const digits = shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const recolored = base.map((x) => (x === 0 ? 0 : digits[x - 1]));
  if (n === 9) return recolored;
  // Bảng nhỏ có ít cách hoán vị chữ số nên xáo thêm hàng và cột để ván mới không bị lặp
  const rows = shuffledLines(n, n / 3);
  const cols = shuffledLines(n, BOX_COLS);
  return rows.flatMap((r) => cols.map((c) => recolored[r * n + c]));
}
