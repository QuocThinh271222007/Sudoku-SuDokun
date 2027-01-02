#ifndef SUDOKU_ADVISOR_H
#define SUDOKU_ADVISOR_H

#include "SudokuGraph.h"
#include <string>
#include <vector>

class SudokuAdvisor {
public:
    struct SolvabilityResult {
        bool valid = false;
        bool solvable = false;
        bool unique = false;
        std::vector<int> conflicts;
        int givenCount = 0;
        int emptyCount = 0;
        double elapsedMs = 0.0;
    };

    struct HintStep {
        int vertex = -1;
        int value = 0;
        int candidateMask = 0;
        int candidateCount = 0;
        std::string reason;  // "naked_single" | "dsatur_mrv"
    };

    struct HintResult {
        bool valid = false;
        bool solvable = false;
        std::vector<int> conflicts;
        std::vector<HintStep> steps;
        double elapsedMs = 0.0;
    };

    // Kiểm tra trạng thái bảng hiện tại có hợp lệ, còn giải được và có nghiệm duy nhất không
    static SolvabilityResult checkSolvable(const std::vector<int>& grid);

    // Gợi ý tối đa maxSteps bước giải tiếp theo dựa trên trạng thái bảng hiện tại
    static HintResult suggestNextSteps(const std::vector<int>& grid, int maxSteps = 3);
};

#endif
