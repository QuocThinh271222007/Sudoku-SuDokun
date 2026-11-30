#include "SudokuGraph.h"

namespace {
int popcount(int x) {
    int c = 0;
    while (x) { x &= x - 1; ++c; }
    return c;
}
}

SudokuGraph::SudokuGraph(const std::vector<int>& grid)
    : g(CELLS), color(CELLS, 0), used(CELLS) {
    for (auto& a : used) a.fill(0);
    buildGraph();
    for (int v = 0; v < CELLS; ++v)
        if (grid[v] >= 1 && grid[v] <= N) assign(v, grid[v]);  // tô màu trước
}

// Xây dựng đồ thị: nối hai ô cùng hàng, cùng cột hoặc cùng khối 3x3.
void SudokuGraph::buildGraph() {
    for (int u = 0; u < CELLS; ++u) {
        int r1 = u / N, c1 = u % N;
        for (int v = u + 1; v < CELLS; ++v) {
            int r2 = v / N, c2 = v % N;
            bool sameRow = (r1 == r2);
            bool sameCol = (c1 == c2);
            bool sameBox = (r1 / BOX == r2 / BOX) && (c1 / BOX == c2 / BOX);
            if (sameRow || sameCol || sameBox) g.addEdge(u, v);
        }
    }
}

void SudokuGraph::assign(int v, int c) {
    color[v] = c;
    for (int u : g.neighbors(v)) ++used[u][c];
}

void SudokuGraph::unassign(int v) {
    int c = color[v];
    color[v] = 0;
    for (int u : g.neighbors(v)) --used[u][c];
}

int SudokuGraph::availableMask(int v) const {
    int mask = 0;
    for (int c = 1; c <= N; ++c)
        if (used[v][c] == 0) mask |= (1 << c);
    return mask;
}

// Kiểm tra tô màu ban đầu: không có hai đỉnh kề cùng màu.
bool SudokuGraph::isValid() const {
    for (int v = 0; v < CELLS; ++v) {
        if (color[v] == 0) continue;
        for (int u : g.neighbors(v))
            if (color[u] == color[v]) return false;
    }
    return true;
}

// Heuristic DSATUR (Degree of Saturation):
// chọn đỉnh chưa tô có độ bão hòa lớn nhất, tức là ít màu khả dụng nhất.
// Trả về -1 nếu mọi đỉnh đã được tô.
int SudokuGraph::pickVertex() const {
    int best = -1, bestCount = N + 1;
    for (int v = 0; v < CELLS; ++v) {
        if (color[v] != 0) continue;
        int cnt = popcount(availableMask(v));
        if (cnt < bestCount) {
            bestCount = cnt;
            best = v;
            if (cnt <= 1) break;  // không thể tốt hơn
        }
    }
    return best;
}

// Quay lui: thử lần lượt các màu hợp lệ cho đỉnh được chọn.
bool SudokuGraph::backtrack() {
    int v = pickVertex();
    if (v == -1) return true;            // đã tô hết 81 đỉnh

    int mask = availableMask(v);
    if (mask == 0) return false;         // đỉnh không còn màu nào -> quay lui

    for (int c = 1; c <= N; ++c) {
        if (!(mask & (1 << c))) continue;
        ++stepCount;
        assign(v, c);
        if (backtrack()) return true;
        unassign(v);
    }
    return false;
}

bool SudokuGraph::solve() {
    if (!isValid()) return false;
    stepCount = 0;
    return backtrack();
}
