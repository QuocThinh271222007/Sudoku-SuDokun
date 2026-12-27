#include "SudokuGraph.h"
#include <iostream>

// Nhập 81 số (0 = ô trống), in ra lời giải.
int main() {
    std::vector<int> grid(SudokuGraph::CELLS);
    for (int& x : grid) std::cin >> x;

    SudokuGraph sudoku(grid);
    if (!sudoku.solve()) {
        std::cout << "Khong co loi giai\n";
        return 0;
    }

    const auto& col = sudoku.colors();
    for (int r = 0; r < SudokuGraph::N; ++r) {
        for (int c = 0; c < SudokuGraph::N; ++c)
            std::cout << col[r * SudokuGraph::N + c] << (c + 1 < SudokuGraph::N ? ' ' : '\n');
    }
    std::cout << "So buoc to mau: " << sudoku.steps() << '\n';
    return 0;
}
