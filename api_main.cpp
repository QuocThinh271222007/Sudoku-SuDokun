#include "SudokuGraph.h"
#include "SudokuGenerator.h"
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

namespace {

void printIntArray(std::ostream& os, const std::vector<int>& arr) {
    os << '[';
    for (size_t i = 0; i < arr.size(); ++i) {
        if (i > 0) os << ',';
        os << arr[i];
    }
    os << ']';
}

void printCandidateMasks(std::ostream& os, const SudokuGraph& sg) {
    os << '[';
    for (int v = 0; v < SudokuGraph::CELLS; ++v) {
        if (v > 0) os << ',';
        if (sg.colors()[v] != 0) {
            os << 0;
        } else {
            os << sg.candidateMaskFor(v);
        }
    }
    os << ']';
}

void printEventJson(std::ostream& os, const SudokuGraph::SolveEvent& ev) {
    os << "{\"seq\":" << ev.seq
       << ",\"type\":\"" << ev.type << "\""
       << ",\"vertex\":" << ev.vertex
       << ",\"value\":" << ev.value
       << ",\"prevValue\":" << ev.prevValue
       << ",\"candidateMask\":" << ev.candidateMask
       << ",\"candidateCount\":" << ev.candidateCount
       << ",\"depth\":" << ev.depth
       << ",\"stepCount\":" << ev.stepCount
       << '}';
}

void printStatsJson(std::ostream& os, const SudokuGraph::SolveStats& st) {
    os << "{\"valid\":" << (st.valid ? "true" : "false")
       << ",\"solved\":" << (st.solved ? "true" : "false")
       << ",\"totalSteps\":" << st.totalSteps
       << ",\"assignCount\":" << st.assignCount
       << ",\"unassignCount\":" << st.unassignCount
       << ",\"deadEndCount\":" << st.deadEndCount
       << ",\"totalEvents\":" << st.totalEvents
       << ",\"traceTruncated\":" << (st.traceTruncated ? "true" : "false")
       << ",\"maxDepth\":" << st.maxDepth
       << ",\"givenCount\":" << st.givenCount
       << ",\"emptyCount\":" << st.emptyCount
       << ",\"vertices\":" << st.vertices
       << ",\"edges\":" << st.edges
       << ",\"elapsedMs\":" << std::fixed << std::setprecision(3) << st.elapsedMs
       << '}';
}

}  // namespace

int main(int argc, char* argv[]) {
    std::string mode = "solve";
    std::string difficulty = "medium";
    long long maxEvents = 50000;

    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--validate") mode = "validate";
        else if (arg == "--solve") mode = "solve";
        else if (arg == "--stream") mode = "stream";
        else if (arg == "--generate") mode = "generate";
        else if (arg == "--benchmark") mode = "benchmark";
        else if (arg.rfind("--difficulty=", 0) == 0) {
            difficulty = arg.substr(13);
        }
        else if (arg.rfind("--max-events=", 0) == 0) {
            maxEvents = std::stoll(arg.substr(13));
        }
    } // <-- Dấu ngoặc nhọn đóng vòng lặp for bị thiếu ở code cũ

    // Đặt --generate và --benchmark TRƯỚC đoạn đọc 81 số từ std::cin
    if (mode == "generate") {
        SudokuGenerator gen;
        auto res = gen.generatePuzzle(difficulty);
        std::cout << "{\"difficulty\":\"" << res.difficulty << "\""
                  << ",\"givenCount\":" << res.givenCount
                  << ",\"emptyCount\":" << res.emptyCount
                  << ",\"elapsedMs\":" << std::fixed << std::setprecision(3) << res.elapsedMs
                  << ",\"puzzle\":";
        printIntArray(std::cout, res.puzzle);
        std::cout << ",\"solution\":";
        printIntArray(std::cout, res.solution);
        std::cout << "}\n";
        return 0;
    }

    if (mode == "benchmark") {
        SudokuGenerator gen;
        auto rows = gen.runBenchmark(20);
        std::cout << "Test,DSATUR_Steps,DSATUR_Ms,Naive_Steps,Naive_Ms\n";
        for (const auto& r : rows) {
            std::cout << r.testId << ',' << r.dsaturSteps << ',' << r.dsaturMs << ','
                      << r.naiveSteps << ',' << r.naiveMs << '\n';
        }
        return 0;
    }

    // Các chế độ cần nhập 81 số từ stdin (validate, stream, solve)
    std::vector<int> grid(SudokuGraph::CELLS, 0);
    for (int i = 0; i < SudokuGraph::CELLS; ++i) {
        if (!(std::cin >> grid[i])) {
            std::cerr << "{\"error\":\"Expected 81 integers on stdin\"}\n";
            return 1;
        }
        if (grid[i] < 0 || grid[i] > 9) {
            std::cerr << "{\"error\":\"Cell values must be between 0 and 9\"}\n";
            return 1;
        }
    }

    SudokuGraph sudoku(grid);
    std::vector<int> conflicts = sudoku.conflictingVertices();
    bool valid = conflicts.empty();

    if (mode == "validate") {
        int given = 0, empty = 0;
        for (int x : grid) {
            if (x != 0) ++given;
            else ++empty;
        }
        std::cout << "{\"valid\":" << (valid ? "true" : "false")
                  << ",\"conflicts\":";
        printIntArray(std::cout, conflicts);
        std::cout << ",\"candidateMasks\":";
        printCandidateMasks(std::cout, sudoku);
        std::cout << ",\"givenCount\":" << given
                  << ",\"emptyCount\":" << empty
                  << ",\"vertices\":" << SudokuGraph::CELLS
                  << ",\"edges\":" << sudoku.edgeCount()
                  << "}\n";
        return 0;
    }

    if (mode == "stream") {
        std::cout << "{\"kind\":\"meta\",\"valid\":" << (valid ? "true" : "false")
                  << ",\"conflicts\":";
        printIntArray(std::cout, conflicts);
        std::cout << ",\"initialGrid\":";
        printIntArray(std::cout, grid);
        std::cout << ",\"vertices\":" << SudokuGraph::CELLS
                  << ",\"edges\":" << sudoku.edgeCount()
                  << "}\n" << std::flush;

        SudokuGraph::SolveStats stats;
        sudoku.solveWithTrace(
            [](const SudokuGraph::SolveEvent& ev) {
                std::cout << "{\"kind\":\"event\",\"event\":";
                printEventJson(std::cout, ev);
                std::cout << "}\n" << std::flush;
            },
            stats, maxEvents);

        std::cout << "{\"kind\":\"summary\",\"solved\":" << (stats.solved ? "true" : "false")
                  << ",\"finalGrid\":";
        printIntArray(std::cout, sudoku.colors());
        std::cout << ",\"stats\":";
        printStatsJson(std::cout, stats);
        std::cout << "}\n" << std::flush;
        return 0;
    }

    // Default: "solve"
    std::vector<SudokuGraph::SolveEvent> events;
    SudokuGraph::SolveStats stats;
    sudoku.solveWithTrace(
        [&events](const SudokuGraph::SolveEvent& ev) {
            events.push_back(ev);
        },
        stats, maxEvents);

    std::cout << "{\"valid\":" << (valid ? "true" : "false")
              << ",\"conflicts\":";
    printIntArray(std::cout, conflicts);
    std::cout << ",\"solved\":" << (stats.solved ? "true" : "false")
              << ",\"initialGrid\":";
    printIntArray(std::cout, grid);
    std::cout << ",\"finalGrid\":";
    printIntArray(std::cout, sudoku.colors());
    std::cout << ",\"stats\":";
    printStatsJson(std::cout, stats);
    std::cout << ",\"events\":[";
    for (size_t i = 0; i < events.size(); ++i) {
        if (i > 0) std::cout << ',';
        printEventJson(std::cout, events[i]);
    }
    std::cout << "]}\n";
    return 0;
}