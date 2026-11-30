#include "Graph.h"

Graph::Graph(int n) : n(n), adj(n), mat(n, std::vector<bool>(n, false)) {}

void Graph::addEdge(int u, int v) {
    if (u == v || mat[u][v]) return;
    mat[u][v] = mat[v][u] = true;
    adj[u].push_back(v);
    adj[v].push_back(u);
}

bool Graph::hasEdge(int u, int v) const {
    return mat[u][v];
}
