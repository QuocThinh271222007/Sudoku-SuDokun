#include "SudokuGenerator.h"
#include <algorithm>
#include <array>
#include <chrono>
#include <numeric>
#include <random>

namespace {

int popcountBits(int x) {
    int c = 0;
    while (x) { x &= x - 1; ++c; }
    return c;
}

std::vector<std::vector<int>> buildPeerTable(int n) {
    const int cells = n * n;
    const int boxRows = n / 3;
    const int boxCols = 3;
    std::vector<std::vector<int>> t(cells);
    for (int u = 0; u < cells; ++u) {
        int r1 = u / n, c1 = u % n;
        for (int v = 0; v < cells; ++v) {
            if (u == v) continue;
            int r2 = v / n, c2 = v % n;
            bool sameRow = (r1 == r2);
            bool sameCol = (c1 == c2);
            bool sameBox = (r1 / boxRows == r2 / boxRows) && (c1 / boxCols == c2 / boxCols);
            if (sameRow || sameCol || sameBox) t[u].push_back(v);
        }
    }
    return t;
}

struct FastBoard {
    int n;
    int cells;
    const std::vector<std::vector<int>>& peers;
    std::vector<int> color;
    std::vector<std::array<int, SudokuGraph::MAX_N + 1>> used;

    FastBoard(int n_, const std::vector<std::vector<int>>& peers_)
        : n(n_), cells(n_ * n_), peers(peers_), color(cells, 0), used(cells) {
        for (auto& a : used) a.fill(0);
    }

    FastBoard(const std::vector<int>& grid, int n_, const std::vector<std::vector<int>>& peers_)
        : FastBoard(n_, peers_) {
        for (int v = 0; v < cells; ++v) {
            if (grid[v] >= 1 && grid[v] <= n) assign(v, grid[v]);
        }
    }

    void assign(int v, int c) {
        color[v] = c;
        for (int u : peers[v]) ++used[u][c];
    }

    void unassign(int v) {
        int c = color[v];
        color[v] = 0;
        for (int u : peers[v]) --used[u][c];
    }

    int availableMask(int v) const {
        int mask = 0;
        for (int c = 1; c <= n; ++c) {
            if (used[v][c] == 0) mask |= (1 << c);
        }
        return mask;
    }

    bool isValid() const {
        for (int v = 0; v < cells; ++v) {
            if (color[v] == 0) continue;
            for (int u : peers[v]) {
                if (color[u] == color[v]) return false;
            }
        }
        return true;
    }

    int pickVertex() const {
        int best = -1, bestCnt = n + 1;
        for (int v = 0; v < cells; ++v) {
            if (color[v] != 0) continue;
            int cnt = popcountBits(availableMask(v));
            if (cnt < bestCnt) {
                bestCnt = cnt;
                best = v;
                if (cnt <= 1) break;
            }
        }
        return best;
    }
};

bool fillRandomBoard(FastBoard& b, std::mt19937& rng) {
    int v = b.pickVertex();
    if (v == -1) return true;
    int mask = b.availableMask(v);
    if (mask == 0) return false;

    std::vector<int> candidates;
    candidates.reserve(b.n);
    for (int c = 1; c <= b.n; ++c) {
        if (mask & (1 << c)) candidates.push_back(c);
    }
    std::shuffle(candidates.begin(), candidates.end(), rng);

    for (int c : candidates) {
        b.assign(v, c);
        if (fillRandomBoard(b, rng)) return true;
        b.unassign(v);
    }
    return false;
}

void countBacktrack(FastBoard& b, int limit, int& found) {
    if (found >= limit) return;
    int v = b.pickVertex();
    if (v == -1) {
        ++found;
        return;
    }
    int mask = b.availableMask(v);
    if (mask == 0) return;

    for (int c = 1; c <= b.n; ++c) {
        if (!(mask & (1 << c))) continue;
        b.assign(v, c);
        countBacktrack(b, limit, found);
        b.unassign(v);
        if (found >= limit) return;
    }
}

void configForDifficulty(const std::string& difficulty, int& n, int& targetGivens) {
    if (difficulty == "easy") {
        n = 3;
        targetGivens = 3;
    } else if (difficulty == "medium") {
        n = 6;
        targetGivens = 12;
    } else if (difficulty == "expert" || difficulty == "minimal17") {
        n = 9;
        targetGivens = 22;
    } else {
        n = 9;
        targetGivens = 25;
    }
}

}  // namespace

int SudokuGenerator::countSolutions(const std::vector<int>& grid, int n, int limit) {
    if (!SudokuGraph::isSupportedSize(n)) return 0;
    if (static_cast<int>(grid.size()) != n * n) return 0;
    auto peers = buildPeerTable(n);
    FastBoard b(grid, n, peers);
    if (!b.isValid()) return 0;
    int found = 0;
    countBacktrack(b, limit, found);
    return found;
}

SudokuGenerator::GeneratedPuzzle SudokuGenerator::generate(const std::string& difficulty) {
    auto t0 = std::chrono::steady_clock::now();

    int n = 9;
    int targetGivens = 25;
    configForDifficulty(difficulty, n, targetGivens);
    const int cells = n * n;
    auto peers = buildPeerTable(n);

    std::random_device rd;
    auto timeSeed = static_cast<unsigned int>(
        std::chrono::high_resolution_clock::now().time_since_epoch().count());
    std::seed_seq seq{rd(), timeSeed, rd()};
    std::mt19937 rng(seq);

    FastBoard full(n, peers);
    fillRandomBoard(full, rng);

    std::vector<int> solution = full.color;
    std::vector<int> puzzle = solution;

    std::vector<int> order(cells);
    std::iota(order.begin(), order.end(), 0);
    std::shuffle(order.begin(), order.end(), rng);

    int givens = cells;

    for (int v : order) {
        if (givens <= targetGivens) break;
        int backup = puzzle[v];
        puzzle[v] = 0;
        FastBoard probe(puzzle, n, peers);
        int found = 0;
        countBacktrack(probe, 2, found);
        if (found == 1) {
            --givens;
        } else {
            puzzle[v] = backup;
        }
    }

    auto t1 = std::chrono::steady_clock::now();

    GeneratedPuzzle res;
    res.size = n;
    res.grid = std::move(puzzle);
    res.solution = std::move(solution);
    res.difficulty = difficulty;
    res.givenCount = givens;
    res.emptyCount = cells - givens;
    res.unique = true;
    res.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}
