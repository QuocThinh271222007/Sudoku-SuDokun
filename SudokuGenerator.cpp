#include "SudokuGenerator.h"
#include <algorithm>
#include <chrono>
#include <numeric>

SudokuGenerator::SudokuGenerator() {
    std::random_device rd;
    rng.seed(rd());
}

void SudokuGenerator::fillBox(std::vector<int>& grid, int startRow, int startCol) {
    std::vector<int> colors = {1, 2, 3, 4, 5, 6, 7, 8, 9};
    std::shuffle(colors.begin(), colors.end(), rng);

    int idx = 0;
    for (int r = 0; r < SudokuGraph::BOX; ++r) {
        for (int c = 0; c < SudokuGraph::BOX; ++c) {
            int v = (startRow + r) * SudokuGraph::N + (startCol + c);
            grid[v] = colors[idx++];
        }
    }
}

std::vector<int> SudokuGenerator::generateFullBoard() {
    while (true) {
        std::vector<int> grid(SudokuGraph::CELLS, 0);
        // Tô ngẫu nhiên 3 khối 3x3 trên đường chéo chính (độc lập nhau trên đồ thị)
        fillBox(grid, 0, 0);
        fillBox(grid, 3, 3);
        fillBox(grid, 6, 6);

        // Dùng chính bộ giải DSATUR của nhóm để lấp đầy 54 đỉnh còn lại
        SudokuGraph solver(grid);
        if (solver.solve()) {
            return solver.colors();
        }
    }
}

bool SudokuGenerator::isSafeLocal(const std::vector<int>& grid, int v, int c, const SudokuGraph& refGraph) const {
    for (int u : refGraph.neighbors(v)) {
        if (grid[u] == c) return false;
    }
    return true;
}

void SudokuGenerator::countHelper(std::vector<int>& grid, int& count, int limit, const SudokuGraph& refGraph) const {
    if (count >= limit) return;

    // Áp dụng tư tưởng chọn đỉnh ít lựa chọn nhất (MRV) để đếm nghiệm cực nhanh
    int bestV = -1, bestCandCount = 10, bestMask = 0;
    for (int v = 0; v < SudokuGraph::CELLS; ++v) {
        if (grid[v] != 0) continue;
        int mask = 0, cnt = 0;
        for (int c = 1; c <= 9; ++c) {
            if (isSafeLocal(grid, v, c, refGraph)) {
                mask |= (1 << c);
                ++cnt;
            }
        }
        if (cnt == 0) return; // Ngõ cụt -> quay lui ngay
        if (cnt < bestCandCount) {
            bestCandCount = cnt;
            bestV = v;
            bestMask = mask;
            if (cnt == 1) break;
        }
    }

    if (bestV == -1) {
        ++count; // Đã tô đủ 81 đỉnh hợp lệ -> tìm thấy 1 nghiệm
        return;
    }

    for (int c = 1; c <= 9; ++c) {
        if (bestMask & (1 << c)) {
            grid[bestV] = c;
            countHelper(grid, count, limit, refGraph);
            grid[bestV] = 0;
            if (count >= limit) return;
        }
    }
}

int SudokuGenerator::countSolutions(std::vector<int> grid, int limit) const {
    SudokuGraph refGraph(grid);
    if (!refGraph.isValid()) return 0;

    int count = 0;
    countHelper(grid, count, limit, refGraph);
    return count;
}

SudokuGenerator::GeneratedPuzzle SudokuGenerator::generatePuzzle(const std::string& difficulty) {
    auto t0 = std::chrono::steady_clock::now();

    int targetRemove = 49; // medium: giữ 32 ô
    if (difficulty == "easy") targetRemove = 41;       // easy: giữ 40 ô
    else if (difficulty == "hard") targetRemove = 55;  // hard: giữ 26 ô

    std::vector<int> solution = generateFullBoard();
    std::vector<int> puzzle = solution;
    SudokuGraph refGraph(puzzle);

    std::vector<int> vertices(SudokuGraph::CELLS);
    std::iota(vertices.begin(), vertices.end(), 0);
    std::shuffle(vertices.begin(), vertices.end(), rng);

    int removed = 0;
    for (int v : vertices) {
        if (removed >= targetRemove) break;

        int backup = puzzle[v];
        puzzle[v] = 0;

        int sols = 0;
        countHelper(puzzle, sols, 2, refGraph);
        if (sols != 1) {
            puzzle[v] = backup; // Mất tính duy nhất -> khôi phục màu đỉnh v
        } else {
            ++removed;
        }
    }

    auto t1 = std::chrono::steady_clock::now();

    GeneratedPuzzle res;
    res.difficulty = difficulty;
    res.puzzle = puzzle;
    res.solution = solution;
    res.emptyCount = removed;
    res.givenCount = SudokuGraph::CELLS - removed;
    res.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}

bool SudokuGenerator::solveNaive(std::vector<int>& grid, int v, long long& steps, const SudokuGraph& refGraph) const {
    while (v < SudokuGraph::CELLS && grid[v] != 0) ++v;
    if (v == SudokuGraph::CELLS) return true;

    for (int c = 1; c <= 9; ++c) {
        if (isSafeLocal(grid, v, c, refGraph)) {
            ++steps;
            grid[v] = c;
            if (solveNaive(grid, v + 1, steps, refGraph)) return true;
            grid[v] = 0;
        }
    }
    return false;
}

std::vector<SudokuGenerator::BenchmarkRow> SudokuGenerator::runBenchmark(int numTests) {
    std::vector<BenchmarkRow> results;
    SudokuGraph refGraph(std::vector<int>(SudokuGraph::CELLS, 0));

    for (int i = 1; i <= numTests; ++i) {
        GeneratedPuzzle gp = generatePuzzle("hard");

        // 1. Đo thuật toán DSATUR của nhóm
        auto t0 = std::chrono::steady_clock::now();
        SudokuGraph sg(gp.puzzle);
        sg.solve();
        auto t1 = std::chrono::steady_clock::now();

        // 2. Đo thuật toán Backtracking tuần tự (0 -> 80)
        std::vector<int> naiveGrid = gp.puzzle;
        long long naiveSteps = 0;
        auto t2 = std::chrono::steady_clock::now();
        solveNaive(naiveGrid, 0, naiveSteps, refGraph);
        auto t3 = std::chrono::steady_clock::now();

        BenchmarkRow row;
        row.testId = i;
        row.dsaturSteps = sg.steps();
        row.dsaturMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
        row.naiveSteps = naiveSteps;
        row.naiveMs = std::chrono::duration<double, std::milli>(t3 - t2).count();
        results.push_back(row);
    }
    return results;
}