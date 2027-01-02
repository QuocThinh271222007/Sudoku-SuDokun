#ifndef SUDOKU_GENERATOR_H
#define SUDOKU_GENERATOR_H

#include "SudokuGraph.h"
#include <string>
#include <vector>

class SudokuGenerator {
public:
    struct GeneratedPuzzle {
        std::vector<int> grid;
        std::vector<int> solution;
        std::string difficulty;
        int givenCount = 0;
        int emptyCount = 0;
        bool unique = false;
        double elapsedMs = 0.0;
    };

    // Đếm số nghiệm của bảng (dừng ngay khi đạt limit, mặc định 2 để kiểm tra nghiệm duy nhất)
    static int countSolutions(const std::vector<int>& grid, int limit = 2);

    // Sinh bảng Sudoku mới ngẫu nhiên có nghiệm duy nhất theo độ khó: "easy" | "medium" | "hard" | "expert"
    static GeneratedPuzzle generate(const std::string& difficulty = "easy");
};

#endif
