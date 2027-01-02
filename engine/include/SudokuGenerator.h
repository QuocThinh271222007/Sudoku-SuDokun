#ifndef SUDOKU_GENERATOR_H
#define SUDOKU_GENERATOR_H

#include "SudokuGraph.h"
#include <string>
#include <vector>

class SudokuGenerator {
public:
    struct GeneratedPuzzle {
        int size = 9;
        std::vector<int> grid;
        std::vector<int> solution;
        std::string difficulty;
        int givenCount = 0;
        int emptyCount = 0;
        bool unique = false;
        double elapsedMs = 0.0;
    };

    // Đếm số nghiệm của bảng n×n (n = 3, 6, 9), dừng ngay khi đạt limit
    static int countSolutions(const std::vector<int>& grid, int n = 9, int limit = 2);

    // Sinh bảng Sudoku mới ngẫu nhiên có nghiệm duy nhất theo độ khó:
    //   "easy" (3×3) | "medium" (6×6) | "hard" (9×9) | "expert"/"minimal17" (9×9)
    static GeneratedPuzzle generate(const std::string& difficulty = "easy");
};

#endif
