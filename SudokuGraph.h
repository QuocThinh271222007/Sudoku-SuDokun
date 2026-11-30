#ifndef SUDOKU_GRAPH_H
#define SUDOKU_GRAPH_H

#include "Graph.h"
#include <array>
#include <vector>

// Mô hình hóa Sudoku 9x9 thành bài toán tô màu đồ thị:
//   - Mỗi ô là một đỉnh (81 đỉnh), đỉnh id = hàng * 9 + cột.
//   - Hai đỉnh kề nhau nếu cùng hàng, cùng cột hoặc cùng khối 3x3
//     (mỗi đỉnh có bậc 20, đồ thị có 810 cạnh).
//   - Mỗi chữ số 1..9 là một màu. Ô đã cho sẵn = đỉnh được tô màu trước.
//   - Lời giải = một cách tô 9 màu hợp lệ (hai đỉnh kề khác màu).
class SudokuGraph {
public:
    static constexpr int N    = 9;
    static constexpr int BOX  = 3;
    static constexpr int CELLS = N * N;

    // grid: 81 phần tử, 0 = ô trống, 1..9 = giá trị cho sẵn
    explicit SudokuGraph(const std::vector<int>& grid);

    bool isValid() const;                      // các ô cho sẵn có mâu thuẫn không
    bool solve();                              // tô màu bằng quay lui + DSATUR
    const std::vector<int>& colors() const { return color; }
    long long steps() const { return stepCount; }

private:
    Graph g;
    std::vector<int> color;      // color[v] = 0 (chưa tô) hoặc 1..9
    // used[v][c] = số đỉnh kề của v đang mang màu c (c = 1..9)
    std::vector<std::array<int, N + 1>> used;
    long long stepCount = 0;

    void buildGraph();
    void assign(int v, int c);   // tô màu c cho v, cập nhật láng giềng
    void unassign(int v);        // xóa màu của v, cập nhật láng giềng
    int  availableMask(int v) const;  // bitmask các màu còn tô được cho v
    int  pickVertex() const;     // DSATUR: chọn đỉnh có ít màu khả dụng nhất
    bool backtrack();
};

#endif
