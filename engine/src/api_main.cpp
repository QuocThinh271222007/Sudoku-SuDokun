#include "SudokuGraph.h"
#include <cstdlib>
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
    for (int v = 0; v < sg.cells(); ++v) {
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
    long long maxEvents = 50000;
    int n = 9;
    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--validate") mode = "validate";
        else if (arg == "--solve") mode = "solve";
        else if (arg == "--stream") mode = "stream";
        else if (arg.rfind("--max-events=", 0) == 0) {
            maxEvents = std::stoll(arg.substr(13));
        }
        else if (arg.rfind("--size=", 0) == 0) n = std::atoi(arg.c_str() + 7);
    }
    if (!SudokuGraph::isSupportedSize(n)) {
        std::cerr << "{\"error\":\"Size must be 3, 6 or 9\"}\n";
        return 1;
    }
    const int cells = n * n;

    std::vector<int> grid(cells, 0);
    for (int i = 0; i < cells; ++i) {
        if (!(std::cin >> grid[i])) {
            std::cerr << "{\"error\":\"Expected " << cells << " integers on stdin\"}\n";
            return 1;
        }
        if (grid[i] < 0 || grid[i] > n) {
            std::cerr << "{\"error\":\"Cell values must be between 0 and " << n << "\"}\n";
            return 1;
        }
    }

    SudokuGraph sudoku(grid, n);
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
                  << ",\"vertices\":" << cells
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
        std::cout << ",\"vertices\":" << cells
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
