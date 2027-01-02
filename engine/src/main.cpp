#include "SudokuGraph.h"
#include <cstdlib>
#include <iostream>

// Cách dùng: sudoku [3|6|9]  (mặc định 9)
// Nhập N*N số (0 = ô trống), in ra lời giải.
int main(int argc, char* argv[]) {
    const int n = argc > 1 ? std::atoi(argv[1]) : 9;
    if (!SudokuGraph::isSupportedSize(n)) {
        std::cerr << "Kich thuoc phai la 3, 6 hoac 9\n";
        return 1;
    }

    std::vector<int> grid(n * n);
    for (int& x : grid) std::cin >> x;

    SudokuGraph sudoku(grid, n);
    if (!sudoku.solve()) {
        std::cout << "Khong co loi giai\n";
        return 0;
    }

    const auto& col = sudoku.colors();
    for (int r = 0; r < n; ++r) {
        for (int c = 0; c < n; ++c)
            std::cout << col[r * n + c] << (c + 1 < n ? ' ' : '\n');
    }
    std::cout << "So buoc to mau: " << sudoku.steps() << '\n';
    return 0;
}
