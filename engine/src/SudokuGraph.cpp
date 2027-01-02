#include "SudokuGraph.h"
#include <chrono>

namespace {
int popcount(int x) {
    int c = 0;
    while (x) { x &= x - 1; ++c; }
    return c;
}
}

SudokuGraph::SudokuGraph(const std::vector<int>& grid, int n)
    : N(n), boxRows(n / 3), boxCols(3), CELLS(n * n), g(CELLS), color(CELLS, 0), used(CELLS) {
    for (auto& a : used) a.fill(0);
    buildGraph();
    for (int v = 0; v < CELLS; ++v)
        if (grid[v] >= 1 && grid[v] <= N) assign(v, grid[v]);  // tô màu trước
}

// Xây dựng đồ thị: nối hai ô cùng hàng, cùng cột hoặc cùng khối.
void SudokuGraph::buildGraph() {
    for (int u = 0; u < CELLS; ++u) {
        int r1 = u / N, c1 = u % N;
        for (int v = u + 1; v < CELLS; ++v) {
            int r2 = v / N, c2 = v % N;
            bool sameRow = (r1 == r2);
            bool sameCol = (c1 == c2);
            bool sameBox = (r1 / boxRows == r2 / boxRows) && (c1 / boxCols == c2 / boxCols);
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
    if (v == -1) return true;            // đã tô hết mọi đỉnh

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

std::vector<int> SudokuGraph::conflictingVertices() const {
    std::vector<int> conflicts;
    for (int v = 0; v < CELLS; ++v) {
        if (color[v] == 0) continue;
        for (int u : g.neighbors(v)) {
            if (color[u] == color[v]) {
                conflicts.push_back(v);
                break;
            }
        }
    }
    return conflicts;
}

int SudokuGraph::edgeCount() const {
    long long degSum = 0;
    for (int v = 0; v < CELLS; ++v) {
        degSum += static_cast<long long>(g.neighbors(v).size());
    }
    return static_cast<int>(degSum / 2);
}

bool SudokuGraph::backtrackWithTrace(int depth,
                                     const std::function<void(const SolveEvent&)>& onEvent,
                                     SolveStats& stats,
                                     long long maxEvents) {
    if (depth > stats.maxDepth) stats.maxDepth = depth;

    int v = pickVertex();
    if (v == -1) {
        ++stats.totalEvents;
        if (onEvent && stats.totalEvents <= maxEvents) {
            onEvent(SolveEvent{stats.totalEvents, "solved", -1, 0, 0, 0, 0, depth, stepCount});
        } else if (stats.totalEvents > maxEvents) {
            stats.traceTruncated = true;
        }
        return true;
    }

    int mask = availableMask(v);
    int candCount = popcount(mask);
    if (mask == 0) {
        ++stats.deadEndCount;
        ++stats.totalEvents;
        if (onEvent && stats.totalEvents <= maxEvents) {
            onEvent(SolveEvent{stats.totalEvents, "deadend", v, 0, 0, 0, 0, depth, stepCount});
        } else if (stats.totalEvents > maxEvents) {
            stats.traceTruncated = true;
        }
        return false;
    }

    for (int c = 1; c <= N; ++c) {
        if (!(mask & (1 << c))) continue;
        ++stepCount;
        ++stats.assignCount;
        assign(v, c);

        ++stats.totalEvents;
        if (onEvent && stats.totalEvents <= maxEvents) {
            onEvent(SolveEvent{stats.totalEvents, "assign", v, c, 0, mask, candCount, depth, stepCount});
        } else if (stats.totalEvents > maxEvents) {
            stats.traceTruncated = true;
        }

        if (backtrackWithTrace(depth + 1, onEvent, stats, maxEvents)) return true;

        int prev = color[v];
        unassign(v);
        ++stats.unassignCount;
        ++stats.totalEvents;
        if (onEvent && stats.totalEvents <= maxEvents) {
            onEvent(SolveEvent{stats.totalEvents, "unassign", v, 0, prev, mask, candCount, depth, stepCount});
        } else if (stats.totalEvents > maxEvents) {
            stats.traceTruncated = true;
        }
    }
    return false;
}

bool SudokuGraph::solveWithTrace(const std::function<void(const SolveEvent&)>& onEvent,
                                 SolveStats& stats,
                                 long long maxEvents) {
    stats = SolveStats{};
    stats.vertices = CELLS;
    stats.edges = edgeCount();
    for (int v = 0; v < CELLS; ++v) {
        if (color[v] != 0) ++stats.givenCount;
        else ++stats.emptyCount;
    }

    stats.valid = isValid();
    if (!stats.valid) {
        stats.solved = false;
        return false;
    }

    stepCount = 0;
    auto t0 = std::chrono::steady_clock::now();
    bool ok = backtrackWithTrace(0, onEvent, stats, maxEvents);
    auto t1 = std::chrono::steady_clock::now();
    stats.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    stats.totalSteps = stepCount;
    stats.solved = ok;
    return ok;
}
