#ifndef SUDOKU_GENERATOR_H
#define SUDOKU_GENERATOR_H

#include "SudokuGraph.h"
#include <random>
#include <string>
#include <vector>

class SudokuGenerator {
public:
    struct GeneratedPuzzle {
        std::string difficulty;       // "easy", "medium", "hard"
        std::vector<int> puzzle;      // 81 phần tử (0 = ô trống)
        std::vector<int> solution;    // 81 phần tử đáp án
        int givenCount = 0;           // Số đỉnh tô sẵn
        int emptyCount = 0;           // Số đỉnh cần người chơi tô
        double elapsedMs = 0.0;       // Thời gian sinh đề (ms)
    };

    struct BenchmarkRow {
        int testId;
        long long dsaturSteps;
        double dsaturMs;
        long long naiveSteps;
        double naiveMs;
    };

    SudokuGenerator();

    // 1. Tạo bảng 81 đỉnh tô màu hoàn chỉnh ngẫu nhiên
    std::vector<int> generateFullBoard();

    // 2. Đếm số nghiệm của bảng (dừng sớm ngay khi đạt limit = 2)
    int countSolutions(std::vector<int> grid, int limit = 2) const;

    // 3. Sinh đề theo độ khó ("easy", "medium", "hard") đảm bảo nghiệm duy nhất
    GeneratedPuzzle generatePuzzle(const std::string& difficulty = "medium");

    // 4. Đo hiệu năng so sánh DSATUR (của nhóm) vs Backtracking tuần tự (đưa vào Báo cáo)
    std::vector<BenchmarkRow> runBenchmark(int numTests = 20);

private:
    std::mt19937 rng;

    void fillBox(std::vector<int>& grid, int startRow, int startCol);
    bool isSafeLocal(const std::vector<int>& grid, int v, int c, const SudokuGraph& refGraph) const;
    void countHelper(std::vector<int>& grid, int& count, int limit, const SudokuGraph& refGraph) const;

    // Hàm giải Backtracking tuần tự (không dùng DSATUR) để làm đối chứng Benchmark
    bool solveNaive(std::vector<int>& grid, int v, long long& steps, const SudokuGraph& refGraph) const;
};

#endif