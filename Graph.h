#ifndef GRAPH_H
#define GRAPH_H

#include <vector>

// Đồ thị vô hướng biểu diễn bằng danh sách kề.
class Graph {
public:
    explicit Graph(int n = 0);

    void addEdge(int u, int v);           // thêm cạnh u - v (bỏ qua nếu đã có)
    bool hasEdge(int u, int v) const;
    int  size() const { return n; }
    const std::vector<int>& neighbors(int u) const { return adj[u]; }

private:
    int n;
    std::vector<std::vector<int>>  adj;   // danh sách kề
    std::vector<std::vector<bool>> mat;   // ma trận kề, để kiểm tra cạnh O(1)
};

#endif
