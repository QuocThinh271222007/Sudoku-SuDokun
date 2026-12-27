import { PRESETS } from './constants.js';

export function arePeers(u, v) {
  if (u === v || u < 0 || v < 0) return false;
  const r1 = Math.floor(u / 9), c1 = u % 9;
  const r2 = Math.floor(v / 9), c2 = v % 9;
  if (r1 === r2 || c1 === c2) return true;
  return Math.floor(r1 / 3) === Math.floor(r2 / 3) && Math.floor(c1 / 3) === Math.floor(c2 / 3);
}

// Danh sách đúng 20 đỉnh kề cho mỗi đỉnh 0..80
export const NEIGHBORS = Array.from({ length: 81 }, (_, v) => {
  const list = [];
  for (let u = 0; u < 81; u++) if (arePeers(v, u)) list.push(u);
  return list;
});

export function maskToArray(mask) {
  const out = [];
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << d)) out.push(d);
  }
  return out;
}

export function computeCandidateMask(grid, v) {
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

export function popcount(x) {
  let c = 0;
  while (x) { x &= x - 1; c++; }
  return c;
}

export function parseGridString(raw) {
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

// Tạo ván mới bằng phép hoán vị đẳng cấu màu 1..9 trên bảng mẫu
export function pickPuzzle(level) {
  const base = PRESETS[level].split('').map(Number);
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  return base.map((x) => (x === 0 ? 0 : digits[x - 1]));
}
