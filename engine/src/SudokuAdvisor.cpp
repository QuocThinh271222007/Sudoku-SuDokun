#include "SudokuAdvisor.h"
#include "SudokuGenerator.h"
#include <algorithm>
#include <chrono>

namespace {

int popcountMask(int x) {
    int c = 0;
    while (x) { x &= x - 1; ++c; }
    return c;
}

}  // namespace

SudokuAdvisor::SolvabilityResult SudokuAdvisor::checkSolvable(const std::vector<int>& grid, int n) {
    auto t0 = std::chrono::steady_clock::now();
    SolvabilityResult res;

    for (int x : grid) {
        if (x != 0) ++res.givenCount;
        else ++res.emptyCount;
    }

    SudokuGraph sg(grid, n);
    res.conflicts = sg.conflictingVertices();
    res.valid = res.conflicts.empty();

    if (res.valid) {
        int solCount = SudokuGenerator::countSolutions(grid, n, 2);
        res.solvable = (solCount >= 1);
        res.unique = (solCount == 1);
    }

    auto t1 = std::chrono::steady_clock::now();
    res.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}

SudokuAdvisor::HintResult SudokuAdvisor::suggestNextSteps(const std::vector<int>& grid, int n, int maxSteps) {
    auto t0 = std::chrono::steady_clock::now();
    HintResult res;

    int clampedSteps = std::max(1, std::min(maxSteps, 10));

    SudokuGraph checker(grid, n);
    res.conflicts = checker.conflictingVertices();
    res.valid = res.conflicts.empty();
    if (!res.valid) {
        auto t1 = std::chrono::steady_clock::now();
        res.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
        return res;
    }

    SudokuGraph solver(grid, n);
    if (!solver.solve()) {
        res.solvable = false;
        auto t1 = std::chrono::steady_clock::now();
        res.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
        return res;
    }

    res.solvable = true;
    const std::vector<int>& solution = solver.colors();
    std::vector<int> working = grid;
    const int cells = n * n;

    for (int stepIdx = 0; stepIdx < clampedSteps; ++stepIdx) {
        SudokuGraph current(working, n);
        int bestV = -1;
        int bestMask = 0;
        int bestCnt = n + 1;

        for (int v = 0; v < cells; ++v) {
            if (working[v] != 0) continue;
            int mask = current.candidateMaskFor(v);
            int cnt = popcountMask(mask);
            if (cnt < bestCnt) {
                bestCnt = cnt;
                bestMask = mask;
                bestV = v;
                if (cnt <= 1) break;
            }
        }

        if (bestV == -1) break;

        HintStep step;
        step.vertex = bestV;
        step.value = solution[bestV];
        step.candidateMask = bestMask;
        step.candidateCount = bestCnt;
        step.reason = (bestCnt == 1) ? "naked_single" : "dsatur_mrv";
        res.steps.push_back(std::move(step));

        working[bestV] = solution[bestV];
    }

    auto t1 = std::chrono::steady_clock::now();
    res.elapsedMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}
