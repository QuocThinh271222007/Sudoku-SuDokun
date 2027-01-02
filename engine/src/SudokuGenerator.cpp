#include "SudokuGenerator.h"
#include <algorithm>
#include <array>
#include <chrono>
#include <numeric>
#include <random>

namespace {

constexpr int N = SudokuGraph::N;
constexpr int BOX = SudokuGraph::BOX;
constexpr int CELLS = SudokuGraph::CELLS;

int popcountBits(int x) {
    int c = 0;
    while (x) { x &= x - 1; ++c; }
    return c;
}

const std::array<std::vector<int>, CELLS>& peerTable() {
    static const std::array<std::vector<int>, CELLS> table = [] {
        std::array<std::vector<int>, CELLS> t;
        for (int u = 0; u < CELLS; ++u) {
            int r1 = u / N, c1 = u % N;
            for (int v = 0; v < CELLS; ++v) {
                if (u == v) continue;
                int r2 = v / N, c2 = v % N;
                bool sameRow = (r1 == r2);
                bool sameCol = (c1 == c2);
                bool sameBox = (r1 / BOX == r2 / BOX) && (c1 / BOX == c2 / BOX);
                if (sameRow || sameCol || sameBox) t[u].push_back(v);
            }
        }
        return t;
    }();
    return table;
}

struct FastBoard {
    std::array<int, CELLS> color{};
    std::array<std::array<int, N + 1>, CELLS> used{};

    FastBoard() = default;

    explicit FastBoard(const std::vector<int>& grid) {
        for (int v = 0; v < CELLS; ++v) {
            if (grid[v] >= 1 && grid[v] <= N) assign(v, grid[v]);
        }
    }

    void assign(int v, int c) {
        color[v] = c;
        for (int u : peerTable()[v]) ++used[u][c];
    }

    void unassign(int v) {
        int c = color[v];
        color[v] = 0;
        for (int u : peerTable()[v]) --used[u][c];
    }

    int availableMask(int v) const {
        int mask = 0;
        for (int c = 1; c <= N; ++c) {
            if (used[v][c] == 0) mask |= (1 << c);
        }
        return mask;
    }

    bool isValid() const {
        for (int v = 0; v < CELLS; ++v) {
            if (color[v] == 0) continue;
            for (int u : peerTable()[v]) {
                if (color[u] == color[v]) return false;
            }
        }
        return true;
    }

    int pickVertex() const {
        int best = -1, bestCnt = N + 1;
        for (int v = 0; v < CELLS; ++v) {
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
    candidates.reserve(N);
    for (int c = 1; c <= N; ++c) {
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

    for (int c = 1; c <= N; ++c) {
        if (!(mask & (1 << c))) continue;
        b.assign(v, c);
        countBacktrack(b, limit, found);
        b.unassign(v);
        if (found >= limit) return;
    }
}

int targetGivensFor(const std::string& difficulty) {
    if (difficulty == "easy") return 36;
    if (difficulty == "medium") return 30;
    if (difficulty == "hard") return 25;
    if (difficulty == "expert" || difficulty == "minimal17") return 22;
    return 34;
}

}  // namespace

int SudokuGenerator::countSolutions(const std::vector<int>& grid, int limit) {
    if (static_cast<int>(grid.size()) != CELLS) return 0;
    FastBoard b(grid);
    if (!b.isValid()) return 0;
    int found = 0;
    countBacktrack(b, limit, found);
    return found;
}

SudokuGenerator::GeneratedPuzzle SudokuGenerator::generate(const std::string& difficulty) {
    auto t0 = std::chrono::steady_clock::now();

    std::random_device rd;
    auto timeSeed = static_cast<unsigned int>(
        std::chrono::high_resolution_clock::now().time_since_epoch().count());
    std::seed_seq seq{rd(), timeSeed, rd()};
    std::mt19937 rng(seq);

    FastBoard full;
    fillRandomBoard(full, rng);

    std::vector<int> solution(full.color.begin(), full.color.end());
    std::vector<int> puzzle = solution;

    std::vector<int> order(CELLS);
    std::iota(order.begin(), order.end(), 0);
    std::shuffle(order.begin(), order.end(), rng);

    int targetGivens = targetGivensFor(difficulty);
    int givens = CELLS;

    for (int v : order) {
        if (givens <= targetGivens) break;
        int backup = puzzle[v];
        puzzle[v] = 0;
        if (countSolutions(puzzle, 2) == 1) {
            --givens;
        } else {
            puzzle[v] = backup;
        }
    }

    auto t1 = std::chrono::steady_clock::now();

    GeneratedPuzzle res;
    res.grid = std::move(puzzle);
    res.solution = std::move(solution);
    res.difficulty = difficulty;
    res.givenCount = givens;
    res.emptyCount = CELLS - givens;
    res.unique = true;
    res.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}
