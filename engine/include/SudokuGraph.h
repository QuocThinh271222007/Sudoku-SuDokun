#ifndef SUDOKU_GRAPH_H
#define SUDOKU_GRAPH_H

#include "Graph.h"
#include <array>
#include <functional>
#include <string>
#include <vector>

// Mô hình hóa Sudoku NxN (N = 3, 6 hoặc 9) thành bài toán tô màu đồ thị:
//   - Mỗi ô là một đỉnh (N*N đỉnh), đỉnh id = hàng * N + cột.
//   - Hai đỉnh kề nhau nếu cùng hàng, cùng cột hoặc cùng khối:
//       N = 3: khối 1x3 (trùng với hàng), bậc 4,  9 đỉnh,  18 cạnh
//       N = 6: khối 2x3,                  bậc 12, 36 đỉnh, 216 cạnh
//       N = 9: khối 3x3,                  bậc 20, 81 đỉnh, 810 cạnh
//   - Mỗi chữ số 1..N là một màu. Ô đã cho sẵn = đỉnh được tô màu trước.
//   - Lời giải = một cách tô N màu hợp lệ (hai đỉnh kề khác màu).
class SudokuGraph {
public:
    static constexpr int MAX_N = 9;
    static bool isSupportedSize(int n) { return n == 3 || n == 6 || n == 9; }

    // grid: n*n phần tử, 0 = ô trống, 1..n = giá trị cho sẵn; n là 3, 6 hoặc 9
    explicit SudokuGraph(const std::vector<int>& grid, int n = 9);

    int size() const { return N; }
    int cells() const { return CELLS; }

    bool isValid() const;                      // các ô cho sẵn có mâu thuẫn không
    bool solve();                              // tô màu bằng quay lui + DSATUR
    const std::vector<int>& colors() const { return color; }
    long long steps() const { return stepCount; }

    struct SolveEvent {
        long long seq;
        std::string type;      // "assign", "deadend", "unassign", "solved"
        int vertex;            // 0..N*N-1, or -1 for "solved"
        int value;             // 1..N for "assign", 0 otherwise
        int prevValue;         // previous color on "unassign"
        int candidateMask;     // availableMask(v) at this step
        int candidateCount;    // popcount(candidateMask)
        int depth;             // recursion depth
        long long stepCount;   // current stepCount
    };

    struct SolveStats {
        bool valid = false;
        bool solved = false;
        long long totalSteps = 0;
        long long assignCount = 0;
        long long unassignCount = 0;
        long long deadEndCount = 0;
        long long totalEvents = 0;
        bool traceTruncated = false;
        int maxDepth = 0;
        int givenCount = 0;
        int emptyCount = 0;
        int vertices = 0;
        int edges = 0;
        double elapsedMs = 0.0;
    };

    std::vector<int> conflictingVertices() const;
    int candidateMaskFor(int v) const { return availableMask(v); }
    int edgeCount() const;
    const std::vector<int>& neighbors(int v) const { return g.neighbors(v); }
    bool solveWithTrace(const std::function<void(const SolveEvent&)>& onEvent,
                        SolveStats& stats,
                        long long maxEvents = 50000);

private:
    int N;                       // cạnh bảng = số màu
    int boxRows, boxCols;        // kích thước khối
    int CELLS;                   // số đỉnh = N * N
    Graph g;
    std::vector<int> color;      // color[v] = 0 (chưa tô) hoặc 1..N
    // used[v][c] = số đỉnh kề của v đang mang màu c (c = 1..N)
    std::vector<std::array<int, MAX_N + 1>> used;
    long long stepCount = 0;

    void buildGraph();
    void assign(int v, int c);   // tô màu c cho v, cập nhật láng giềng
    void unassign(int v);        // xóa màu của v, cập nhật láng giềng
    int  availableMask(int v) const;  // bitmask các màu còn tô được cho v
    int  pickVertex() const;     // DSATUR: chọn đỉnh có ít màu khả dụng nhất
    bool backtrack();
    bool backtrackWithTrace(int depth,
                            const std::function<void(const SolveEvent&)>& onEvent,
                            SolveStats& stats,
                            long long maxEvents);
};

#endif
