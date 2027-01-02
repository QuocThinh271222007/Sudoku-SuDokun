# ĐẶC TẢ KỸ THUẬT HỆ THỐNG: SUDOKU-SUDOKUN

**Định danh gói:** `sudoku-graph-visualizer` (Phiên bản `1.0.0`, Giấy phép `MIT`)  
**Phạm vi:** Hệ thống giải và trực quan hóa bài toán Sudoku 3×3, 6×6 và 9×9 theo mô hình Tô màu đồ thị (*Graph Coloring*), sử dụng thuật toán Quay lui (*Backtracking*) kết hợp Heuristic **DSATUR** (*Degree of Saturation* / MRV).  
**Kiến trúc:** Đa tiến trình phân lớp (*Modular Hybrid Multi-Process*): Frontend SPA (ES Modules) + Node.js HTTP/SSE Gateway (CommonJS) + C++17 Native Engine.  
**Nền tảng mục tiêu:** Windows (`win32`), Linux, macOS (`darwin`).

---

## MỤC LỤC
1. [Cấu trúc thư mục và phân rã mô-đun](#1-cấu-trúc-thư-mục-và-phân-rã-mô-đun)
2. [Cơ sở toán học và phân tích độ phức tạp](#2-cơ-sở-toán-học-và-phân-tích-độ-phức-tạp)
3. [Sơ đồ kiến trúc và luồng xử lý](#3-sơ-đồ-kiến-trúc-và-luồng-xử-lý)
4. [Đặc tả Tầng 1: C++17 Core Engine (`engine/`)](#4-đặc-tả-tầng-1-c17-core-engine-engine)
5. [Đặc tả Tầng 2: Node.js HTTP/SSE Gateway (`server/`)](#5-đặc-tả-tầng-2-nodejs-httpsse-gateway-server)
6. [Đặc tả Tầng 3: Hệ thống biên dịch đa nền tảng](#6-đặc-tả-tầng-3-hệ-thống-biên-dịch-đa-nền-tảng)
7. [Đặc tả Tầng 4: Frontend SPA ES Modules (`public/`)](#7-đặc-tả-tầng-4-frontend-spa-es-modules-public)
8. [An toàn hệ thống và tối ưu hiệu năng](#8-an-toàn-hệ-thống-và-tối-ưu-hiệu-năng)
9. [Vận hành, cấu hình môi trường và xử lý sự cố](#9-vận-hành-cấu-hình-môi-trường-và-xử-lý-sự-cố)

---

## 1. Cấu trúc thư mục và phân rã mô-đun

Hệ thống tổ chức theo nguyên lý phân tách trách nhiệm (*Separation of Concerns*) gồm 4 tầng độc lập, không sử dụng thư viện phụ thuộc ngoài (*zero external dependencies*):

```text
Sudoku-SuDokun/
├── engine/                       # Tầng 1: Lõi tính toán C++17
│   ├── include/
│   │   ├── Graph.h               # Khai báo lớp Graph (adj, mat)
│   │   ├── SudokuGraph.h         # Khai báo SudokuGraph, SolveEvent, SolveStats
│   │   ├── SudokuGenerator.h     # Khai báo SudokuGenerator (sinh đề nghiệm duy nhất)
│   │   └── SudokuAdvisor.h       # Khai báo SudokuAdvisor (kiểm tra giải & gợi ý nhiều bước)
│   └── src/
│       ├── Graph.cpp             # Cài đặt Graph
│       ├── SudokuGraph.cpp       # Cài đặt đồ thị Sudoku, DSATUR, Backtracking, Trace
│       ├── SudokuGenerator.cpp   # Sinh bảng ngẫu nhiên + đếm nghiệm (countSolutions)
│       ├── SudokuAdvisor.cpp     # Kiểm tra khả năng giải & gợi ý bước tiếp DSATUR/MRV
│       ├── api_main.cpp          # Điểm vào IPC (--generate, --check-solvable, --hint, --validate, --solve, --stream)
│       └── main.cpp              # Điểm vào CLI độc lập (stdin -> stdout)
├── server/                       # Tầng 2: Node.js HTTP/SSE Gateway
│   ├── index.js                  # Khởi tạo HTTP server và lắng nghe HOST:PORT
│   ├── config.js                 # Hằng số cấu hình, đường dẫn, MIME_TYPES
│   ├── routes.js                 # Định tuyến REST API (/api/*) và tệp tĩnh
│   ├── engine.js                 # Phân giải binary đa nền tảng và quản lý tiến trình IPC/SSE
│   ├── httpUtils.js              # sendJson, readRequestBody (<= 64KB), parseGridPayload
│   └── static.js                 # Phục vụ tệp tĩnh trong public/ (kiểm soát Path Traversal)
├── public/                       # Tầng 4: Frontend SPA (Native ES Modules)
│   ├── index.html                # Cấu trúc DOM SPA (<script type="module" src="/js/main.js">)
│   ├── styles.css                # Hệ thống biến CSS (Light/Dark Theme), bố cục lưới
│   └── js/
│       ├── main.js               # Đăng ký sự kiện và nạp bảng mặc định
│       ├── state.js              # Trạng thái ứng dụng (state) và tham chiếu DOM (el, cellEls)
│       ├── constants.js          # Bảng mẫu PRESETS và nhãn ACTION_LABELS
│       ├── graphMath.js          # Hàm toán đồ thị thuần (arePeers, NEIGHBORS, bitmask, popcount)
│       ├── api.js                # Giao tiếp HTTP JSON và đọc luồng SSE
│       ├── render.js             # Dựng và cập nhật DOM lưới N×N, SVG cạnh kề, KPI, biểu đồ, nhật ký
│       ├── playback.js           # Điều khiển phát lại (Replay) và luồng trực tiếp (SSE)
│       ├── game.js               # Logic chế độ chơi (Timer, Undo, Notes, tạo ván mới, Snapshot)
│       ├── advisor.js            # Kiểm tra màn chơi giải được không & gợi ý nhiều bước tiếp theo
│       └── importModal.js        # Hộp thoại nhập đề trực quan bằng bảng Sudoku 9×9 trống
├── scripts/
│   └── build-engine.js           # Tầng 3: Script biên dịch C++17 đa nền tảng thuần Node.js
├── Makefile                      # Tầng 3: Cấu hình GNU Make đa nền tảng (OS=Windows_NT)
├── package.json                  # Khai báo entrypoint (server/index.js) và npm scripts
├── .gitignore                    # Loại trừ build/, sudoku, sudoku.exe, node_modules/
├── build/sudoku_engine[.exe]     # Binary C++ phục vụ Gateway
├── sudoku[.exe]                  # Binary CLI độc lập
└── docs/                         # Tài liệu đặc tả (.md, .txt, .docx) và hình ảnh minh họa
```

---

## 2. Cơ sở toán học và phân tích độ phức tạp

### 2.1. Mô hình hóa Sudoku 9×9 thành bài toán tô màu đồ thị ($9$-Coloring)

Hệ thống hỗ trợ ba cỡ bảng. Khối luôn có $N/3$ hàng × 3 cột:

| Cấp độ | Bảng | Khối | Số màu | Đỉnh | Bậc | Cạnh |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Dễ | 3×3 | 1×3 (trùng với hàng) | 3 | 9 | 4 | 18 |
| Bình thường | 6×6 | 2×3 | 6 | 36 | 12 | 216 |
| Khó | 9×9 | 3×3 | 9 | 81 | 20 | 810 |

Phần phân tích dưới đây và các con số 81, 810, 20, `1..9` trong báo cáo ứng với cỡ lớn nhất 9×9.

- **Tập đỉnh $V$:** $|V| = 81$, đánh chỉ số $v \in \{0, 1, \dots, 80\}$.
  - Ánh xạ thuận từ hàng $r \in \{0..8\}$, cột $c \in \{0..8\}$: $v = 9r + c$.
  - Ánh xạ ngược từ $v$: $r = \lfloor v / 9 \rfloor$, $c = v \bmod 9$; chỉ số khối $3\times 3$ là $b = 3\lfloor r / 3 \rfloor + \lfloor c / 3 \rfloor$.
- **Tập cạnh $E$:** Với hai đỉnh phân biệt $u, v \in V$, tồn tại cạnh vô hướng $(u, v) \in E$ khi và chỉ khi:
  $$\text{sameRow}(u,v) \lor \text{sameCol}(u,v) \lor \text{sameBox}(u,v)$$
  - Đồ thị chính quy bậc 20: $\deg(v) = 8 + 8 + 4 = 20,\; \forall v \in V$.
  - Tổng số cạnh: $|E| = \frac{1}{2}\sum_{v \in V}\deg(v) = \frac{81 \times 20}{2} = 810$.
- **Tập màu $C$:** $C = \{1, 2, \dots, 9\}$; giá trị `0` biểu thị đỉnh chưa tô.
- **Ràng buộc hợp lệ:** $\forall (u, v) \in E,\; color[u] \neq 0 \land color[v] \neq 0 \implies color[u] \neq color[v]$.

### 2.2. Thuật toán Quay lui kết hợp Heuristic DSATUR (MRV)
- **Độ bão hòa (*Saturation Degree*):** Số màu phân biệt xuất hiện tại 20 đỉnh kề của đỉnh $v$. Số màu khả dụng còn lại: $cand(v) = 9 - sat(v)$.
- **Quy tắc chọn đỉnh (`SudokuGraph::pickVertex`):** Chọn đỉnh chưa tô $v$ cực tiểu hóa `popcount(availableMask(v))`. Ngắt vòng lặp ngay (`break`) khi $cand(v) \le 1$ ($0$: phát hiện ngõ cụt tức thời; $1$: gán bắt buộc).
- **Độ phức tạp tính toán:**
  - `Graph::hasEdge(u, v)`: $O(1)$.
  - `SudokuGraph::assign(v, c)` và `unassign(v)`: $O(\deg(v)) = O(20) = O(1)$.
  - `SudokuGraph::availableMask(v)`: $O(|C|) = O(9) = O(1)$.
  - `SudokuGraph::pickVertex()`: $O(|V|) = O(81) = O(1)$.
  - Tìm kiếm toàn cục: cận trên lý thuyết $O(9^{E_{empty}})$ với $E_{empty} \le 81$.

---

## 3. Sơ đồ kiến trúc và luồng xử lý

### 3.1. Kiến trúc 4 tầng mô-đun hóa

```mermaid
flowchart TB
    subgraph FE["Tầng 4: Frontend SPA (public/js/ — ES Modules)"]
        FE_MAIN["main.js\n(Khởi tạo DOM & Sự kiện)"]
        FE_GAME["game.js & playback.js\n(Game Mode, Replay, SSE)"]
        FE_UI["render.js, state.js, graphMath.js, constants.js\n(Grid, SVG, KPI, Depth Chart, Log)"]
        FE_API["api.js\n(fetchValidate, fetchSolve, fetchSolveStream)"]
        FE_MAIN --> FE_GAME --> FE_UI
        FE_GAME --> FE_API
    end

    subgraph BE_GW["Tầng 2: Node.js HTTP/SSE Gateway (server/ — CommonJS)"]
        GW_IDX["index.js + config.js\n(HTTP Server & Cấu hình)"]
        GW_RT["routes.js\n(/api/health, /api/validate, /api/solve, /api/solve/stream)"]
        GW_ST["static.js\n(Kiểm soát Path Traversal)"]
        GW_HTTP["httpUtils.js\n(Body <= 64KB, Validate 9/36/81 ints)"]
        GW_ENG["engine.js\n(resolveEnginePath, runEngineOnce, handleStreamSolve)"]
        GW_IDX --> GW_RT
        GW_RT --> GW_ST
        GW_RT --> GW_HTTP --> GW_ENG
    end

    subgraph BE_BUILD["Tầng 3: Hệ thống Build đa nền tảng"]
        B_NODE["scripts/build-engine.js\n(CXX -> g++ -> clang++ -> c++)"]
        B_MAKE["Makefile\n(OS=Windows_NT -> EXE=.exe)"]
    end

    subgraph BE_CPP["Tầng 1: C++17 Core Engine (engine/)"]
        CPP_API["engine/src/api_main.cpp\n(build/sudoku_engine[.exe])"]
        CPP_CLI["engine/src/main.cpp\n(sudoku[.exe])"]
        CPP_SG["engine/include/SudokuGraph.h\nengine/src/SudokuGraph.cpp"]
        CPP_GR["engine/include/Graph.h\nengine/src/Graph.cpp"]
        CPP_API --> CPP_SG --> CPP_GR
        CPP_CLI --> CPP_SG
    end

    FE_API <-->|"HTTP JSON / SSE"| GW_RT
    FE_MAIN <-->|"HTTP GET /*"| GW_ST
    GW_ENG <-->|"--size=N, stdin (N*N ints)\nstdout (JSON / NDJSON)"| CPP_API
    B_NODE -.->|"-Iengine/include"| BE_CPP
    B_MAKE -.->|"-Iengine/include"| BE_CPP
```

### 3.2. Lưu đồ phân giải binary đa nền tảng (`server/engine.js`)

```mermaid
flowchart TD
    A(["resolveEnginePath()"]) --> B{"ENV: ENGINE_PATH hoặc\nSUDOKU_ENGINE_PATH?"}
    B -- "Có" --> C["resolved = path.resolve(customPath)"]
    C --> D{"isExistingFile(resolved)?"}
    D -- "True" --> R1(["Trả về resolved"])
    D -- "False" --> E
    B -- "Không" --> E{"process.platform === 'win32'?"}

    E -- "win32" --> F["['sudoku_engine.exe', 'sudoku_engine']"]
    E -- "POSIX" --> G["['sudoku_engine', 'sudoku_engine.exe']"]

    F --> H["Duyệt tuần tự trong BUILD_DIR"]
    G --> H
    H --> I{"isExistingFile(candidatePath)?"}
    I -- "True" --> R2(["Trả về candidatePath"])
    I -- "False (còn ứng viên)" --> H
    I -- "False (hết danh sách)" --> R3(["Trả về null -> ENGINE_MISSING_MSG"])
```

### 3.3. Biểu đồ tuần tự luồng Streaming SSE (`/api/solve/stream`)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend (api.js, playback.js)
    participant RT as Router (server/routes.js)
    participant ENG as Engine Runner (server/engine.js)
    participant CPP as C++ Binary (--stream)

    FE->>RT: POST /api/solve/stream { grid: [N*N ints] }
    RT->>RT: readRequestBody(<= 64KB) + parseGridPayload()
    RT->>ENG: handleStreamSolve(req, res, grid)
    ENG->>ENG: resolveEnginePath()
    alt Không tìm thấy binary
        ENG-->>FE: HTTP 500 JSON { error: ENGINE_MISSING_MSG }
    else Binary hợp lệ
        ENG-->>FE: HTTP 200 (Content-Type: text/event-stream)
        ENG->>CPP: spawn(enginePath, ['--stream'], stdio: pipe)
        ENG->>CPP: stdin.write(grid.join(' ') + '\n') & stdin.end()

        CPP-->>ENG: {"kind":"meta", ...}\n (std::flush)
        ENG-->>FE: event: meta\ndata: {...}\n\n

        loop Mỗi bước backtrackWithTrace (<= maxEvents)
            CPP-->>ENG: {"kind":"event","event":{...}}\n (std::flush)
            ENG-->>FE: event: step\ndata: {...}\n\n
        end

        CPP-->>ENG: {"kind":"summary", ...}\n (std::flush)
        ENG-->>FE: event: summary\ndata: {...}\n\n

        alt Client ngắt kết nối (req 'close')
            FE-xENG: streamAbort.abort()
            ENG->>CPP: child.kill('SIGTERM')
        else Lỗi khởi chạy tiến trình con (child 'error')
            CPP-->>ENG: Error
            ENG-->>FE: event: error + event: done
        else Kết thúc tiến trình con (close)
            CPP-->>ENG: exit code
            opt code !== 0
                ENG-->>FE: event: error
            end
            ENG-->>FE: event: done
        end
    end
```

### 3.4. Máy trạng thái Frontend (`public/js/`)

```mermaid
stateDiagram-v2
    [*] --> GameMode: loadGrid(grid, true) / newGame()
    [*] --> EditorMode: loadGrid(zeros, false)
    EditorMode --> EditorMode: Cập nhật initialGrid[v]
    EditorMode --> ReplayMode: Giải (mode='replay')
    EditorMode --> StreamingMode: Giải (mode='stream')

    GameMode --> GameMode: Nhập số / Ghi chú / Hoàn tác / Gợi ý
    GameMode --> ReplayMode: Giải (mode='replay') -> snapshotPlayerBoard()
    GameMode --> StreamingMode: Giải (mode='stream') -> snapshotPlayerBoard()

    StreamingMode --> ReplayMode: SSE 'done' -> solvedComplete=true
    StreamingMode --> GameMode: Hủy luồng / exitReplay()

    ReplayMode --> ReplayMode: Play, Pause, Step, Slider, Speed
    ReplayMode --> GameMode: exitReplay()
```

---

## 4. Đặc tả Tầng 1: C++17 Core Engine (`engine/`)

### 4.1. Lớp `Graph` (`engine/include/Graph.h`, `engine/src/Graph.cpp`)
- **Dữ liệu thành viên:** `int n`; `std::vector<std::vector<int>> adj` (danh sách kề); `std::vector<std::vector<bool>> mat` (ma trận kề `n × n`).
- **Giao diện công khai:**
  - `explicit Graph(int n = 0)`: cấp phát `adj(n)` và `mat(n, vector<bool>(n, false))`.
  - `void addEdge(int u, int v)`: bỏ qua nếu `u == v || mat[u][v]`; cập nhật đối xứng `mat` và `adj` trong $O(1)$.
  - `bool hasEdge(int u, int v) const`: trả về `mat[u][v]` trong $O(1)$.
  - `int size() const`, `const std::vector<int>& neighbors(int u) const`.

### 4.2. Lớp `SudokuGraph` (`engine/include/SudokuGraph.h`, `engine/src/SudokuGraph.cpp`)
- **Kích thước:** chọn khi khởi tạo `SudokuGraph(grid, n)`, `n` = 3, 6 hoặc 9 (mặc định 9); `boxRows = n/3`, `boxCols = 3`, `CELLS = n*n`.
- **Trạng thái nội bộ:** `Graph g` (81 đỉnh, 810 cạnh); `std::vector<int> color` (`0..9`); `std::vector<std::array<int, 10>> used` (`used[v][c]` là số láng giềng của `v` mang màu `c`); `long long stepCount`.
- **Phương thức chính:** `buildGraph()`, `assign(v, c)`, `unassign(v)`, `availableMask(v)`, `isValid()`, `conflictingVertices()`, `edgeCount()`, `pickVertex()` (DSATUR với Brian Kernighan `popcount`), `solve()`/`backtrack()`, `solveWithTrace(onEvent, stats, maxEvents = 50000)` đo thời gian bằng `std::chrono::steady_clock`.

#### Cấu trúc `SudokuGraph::SolveEvent`
| Trường | Kiểu C++ | Đặc tả |
| :--- | :--- | :--- |
| `seq` | `long long` | Chỉ số tuần tự sự kiện (bắt đầu từ `1`) |
| `type` | `std::string` | `"assign"`, `"deadend"`, `"unassign"`, `"solved"` |
| `vertex` | `int` | Chỉ số đỉnh `0..80`, hoặc `-1` với `"solved"` |
| `value` | `int` | Màu gán `1..9` với `"assign"`, `0` với loại khác |
| `prevValue` | `int` | Màu trước khi gỡ với `"unassign"`, `0` với loại khác |
| `candidateMask` | `int` | Bitmask 10-bit (bit `1..9`) của `availableMask(v)` |
| `candidateCount` | `int` | `popcount(candidateMask)` |
| `depth` | `int` | Độ sâu đệ quy (gốc = `0`) |
| `stepCount` | `long long` | Số lần thử gán màu tích lũy |

#### Cấu trúc `SudokuGraph::SolveStats`
| Trường | Kiểu C++ | Đặc tả |
| :--- | :--- | :--- |
| `valid`, `solved` | `bool` | Tính hợp lệ đầu vào và trạng thái có nghiệm |
| `totalSteps` | `long long` | Tổng số phép gán thử (`stepCount`) |
| `assignCount`, `unassignCount`, `deadEndCount` | `long long` | Số sự kiện gán, quay lui và ngõ cụt |
| `totalEvents` | `long long` | Tổng số sự kiện phát sinh thực tế |
| `traceTruncated` | `bool` | `true` khi `totalEvents > maxEvents` |
| `maxDepth` | `int` | Độ sâu đệ quy cực đại |
| `givenCount`, `emptyCount` | `int` | Số ô cho sẵn và số ô trống ban đầu |
| `vertices`, `edges` | `int` | Số đỉnh và số cạnh theo cỡ bảng (9×9: `81`, `810`) |
| `elapsedMs` | `double` | Thời gian thực thi (ms) |

### 4.3. Mô-đun `SudokuGenerator` và `SudokuAdvisor`
- **`SudokuGenerator`** (`engine/include/SudokuGenerator.h`, `engine/src/SudokuGenerator.cpp`):
  - `countSolutions(grid, n = 9, limit = 2)`: đếm số nghiệm của bảng $N \times N$ ($N \in \{3, 6, 9\}$) bằng DSATUR backtracking, dừng sớm khi đạt `limit`.
  - `generate(difficulty)`: sinh bảng đầy ngẫu nhiên (`std::mt19937`), đục lỗ theo mức (`easy` 3×3: 3 ô, `medium` 6×6: 12 ô, `hard` 9×9: 25 ô, `expert`/`minimal17` 9×9: 22 ô) với ràng buộc `countSolutions == 1`.
- **`SudokuAdvisor`** (`engine/include/SudokuAdvisor.h`, `engine/src/SudokuAdvisor.cpp`):
  - `checkSolvable(grid, n = 9)`: kiểm tra xung đột cục bộ, khả năng giải (`solvable`) và tính duy nhất (`unique`) trên trạng thái hiện tại mà không xuất nghiệm.
  - `suggestNextSteps(grid, n = 9, maxSteps = 3)`: giải trên trạng thái hiện tại, gợi ý tuần tự tối đa `maxSteps` bước tiếp theo theo DSATUR/MRV (`naked_single` hoặc `dsatur_mrv`).

### 4.4. Điểm vào IPC và CLI (`engine/src/api_main.cpp`, `engine/src/main.cpp`)
- **`api_main.cpp`** (`build/sudoku_engine[.exe]`): Hỗ trợ `--size=3|6|9` (mặc định `9`), `--generate=<difficulty>`, `--check-solvable`, `--hint=<count>`, `--validate`, `--solve` (mặc định), `--stream` (NDJSON kèm `std::flush`), `--max-events=<N>` (mặc định `50000`). Ngoại trừ `--generate`, các chế độ khác đọc $N \times N$ số nguyên `0..N` từ `stdin`; lỗi đầu vào xuất JSON `{"error":...}` ra `stderr` và thoát mã `1`.
- **`main.cpp`** (`sudoku[.exe]`): Nhận tham số `[3|6|9]` (mặc định `9`), đọc $N \times N$ số từ `stdin`, gọi `sudoku.solve()`, xuất lưới $N \times N$ và `So buoc to mau: <steps>` hoặc `"Khong co loi giai"`.

---

## 5. Đặc tả Tầng 2: Node.js HTTP/SSE Gateway (`server/`)

### 5.1. Danh mục mô-đun
| Mô-đun | Thành phần xuất (*Exports*) | Chức năng |
| :--- | :--- | :--- |
| `server/config.js` | `PORT`, `HOST`, `ROOT_DIR`, `BUILD_DIR`, `PUBLIC_DIR`, `MAX_BODY_BYTES`, `ENGINE_MISSING_MSG`, `MIME_TYPES` | Cấu hình tập trung |
| `server/httpUtils.js` | `sendJson`, `readRequestBody`, `parseGridPayload` | Tuần tự hóa JSON, giới hạn body `<= 64 KB`, xác thực mảng 9, 36 hoặc 81 số nguyên `0..N` |
| `server/engine.js` | `isExistingFile`, `resolveEnginePath`, `runEngineOnce`, `handleStreamSolve` | Phân giải binary động theo request, điều khiển `child_process.spawn`, biến đổi NDJSON thành SSE qua `readline` (`crlfDelay: Infinity`), xử lý `SIGTERM` và `child.on('error')` |
| `server/static.js` | `serveStatic` | Phục vụ tệp tĩnh trong `public/`, chặn Path Traversal (`403`) |
| `server/routes.js` | `handleRequest` | Định tuyến REST/SSE và tệp tĩnh |
| `server/index.js` | `server` | Khởi tạo HTTP server trên `HOST:PORT`, tự động tăng cổng tối đa +20 khi `EADDRINUSE` nếu không truyền biến `PORT` |

### 5.2. Hợp đồng giao tiếp HTTP Endpoints
| Phương thức | Đường dẫn | Mã HTTP | Phản hồi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | `200` | `{ ok, engine, platform, enginePath }` |
| `POST` | `/api/generate` | `200` / `400` / `500` | `{ difficulty, grid, solution, givenCount, emptyCount, unique, elapsedMs }` |
| `POST` | `/api/check-solvable` | `200` / `400` / `500` | `{ valid, solvable, unique, conflicts, givenCount, emptyCount, elapsedMs }` |
| `POST` | `/api/hint` | `200` / `400` / `500` | `{ valid, solvable, conflicts, steps: [{ vertex, value, candidateMask, candidateCount, reason }], elapsedMs }` |
| `POST` | `/api/validate` | `200` / `400` / `500` | `{ valid, conflicts, candidateMasks, givenCount, emptyCount, vertices, edges }` |
| `POST` | `/api/solve` | `200` / `400` / `500` | `{ valid, conflicts, solved, initialGrid, finalGrid, stats, events }` |
| `POST` | `/api/solve/stream` | `200` (SSE) / `400` / `500` | Các sự kiện SSE: `meta`, `step`, `summary`, `error`, `done` |
| `GET` | `/*` | `200` / `403` / `404` / `500` | Tệp tĩnh trong `public/` (`/` ánh xạ `index.html`) |
| Khác | `*` | `405` | `{ error: 'Method Not Allowed' }` |

---

## 6. Đặc tả Tầng 3: Hệ thống biên dịch đa nền tảng

### 6.1. `scripts/build-engine.js` (`npm run build:engine`)
- Sử dụng mô-đun chuẩn Node.js (`fs`, `path`, `child_process`), không phụ thuộc GNU Make.
- Cờ biên dịch: `-std=c++17 -O2 -Wall -Wextra -Iengine/include`.
- `findCompiler()`: kiểm tra `process.env.CXX`, sau đó dò tuần tự `g++`, `clang++`, `c++` qua `spawnSync(cmd, ['--version'])`.
- Gán `EXE_EXT = '.exe'` trên `win32` và `''` trên POSIX; biên dịch `build/sudoku_engine[.exe]` và `sudoku[.exe]` từ `engine/src/`.

### 6.2. `Makefile`
- Thiết lập `CXXFLAGS := -std=c++17 -O2 -Wall -Wextra -Iengine/include`.
- Phân nhánh `ifeq ($(OS),Windows_NT)` để gán `EXE := .exe` và lệnh tạo/xóa thư mục tương thích Windows `cmd.exe` và POSIX shell.

---

## 7. Đặc tả Tầng 4: Frontend SPA ES Modules (`public/`)

### 7.1. Danh mục mô-đun ES Modules (`public/js/`)
| Mô-đun | Chức năng và ký hiệu chính |
| :--- | :--- |
| `public/js/constants.js` | 5 bảng mẫu `PRESETS` (`easy`, `medium`, `hard`, `minimal17`, `invalid`) và `ACTION_LABELS` |
| `public/js/graphMath.js` | `setSize` (đổi N), `posOf`, `arePeers`, `NEIGHBORS` (4, 12 hoặc 20 đỉnh kề/đỉnh), `maskToArray`, `computeCandidateMask`, `popcount`, `parseGridString`, `pickPuzzle` (hoán vị Fisher-Yates trên N màu; bảng 3×3 và 6×6 xáo thêm hàng, cột) |
| `public/js/state.js` | Đối tượng `state`, tập tham chiếu DOM `el`, mảng phần tử ô `cellEls` |
| `public/js/api.js` | `fetchGenerate`, `fetchCheckSolvable`, `fetchHints`, `fetchValidate`, `fetchSolve`, `fetchSolveStream` (`ReadableStream` + `TextDecoder`) |
| `public/js/render.js` | `setBoardSize` (dựng lưới N×N), `setBanner`, `updateCellInspectorBar`, `drawEdges` (cạnh SVG neo góc trên-phải ô), `renderBoard`, `renderKPIs`, `renderStepInspector`, `renderDepthChart`, `renderTraceLog` (bảng ma trận bước chuẩn `BtapLTDT.xlsx`), `exportTraceCsv`, `highlightCurrentLogRow` |
| `public/js/playback.js` | `resultText`, `updatePlaybackControls`, `stopPlayback`, `resetTrace`, `applyCursor`, `startPlayback`, `runReplaySolve`, `runStreamSolve`, `scheduleStreamRender` (`requestAnimationFrame`) |
| `public/js/game.js` | `refreshConflicts`, `startTimer`/`stopTimer`/`tickTimer`, `updateGameHud`, `loadGrid`, `validateBoard`, `selectCell`, `placeDigit`, `editSelectedCell`, `undo`, `newGame` (gọi `/api/generate`), `snapshotPlayerBoard`, `exitReplay` |
| `public/js/advisor.js` | `checkBoardSolvable`, `requestNextHints`, `focusHintStep`, `applyTopHint`, `clearHintPanel` |
| `public/js/importModal.js` | `initImportModal`, `openImportModal`, `closeImportModal` (bảng trống trực quan hỗ trợ 3×3, 6×6, 9×9, kiểm tra xung đột tức thời) |
| `public/js/main.js` | `bindEvents` (event delegation cho lưới, `traceLog`, `hintList`; phím tắt `1..N`, `0/Del/Backspace`, phím mũi tên modulo N, `Ctrl/Cmd+Z`), nạp mặc định `PRESETS.easy` |

### 7.2. Giao diện và tham số hiển thị (`public/index.html`, `public/styles.css`)
- **Thanh công cụ hợp nhất:** Một bộ chọn duy nhất `#presetSelect` (`Dễ` 3×3, `Bình thường` 6×6, `Khó` 9×9, `Tối thiểu 17 ô`, `Mẫu xung đột`) kết hợp nút `Ván mới` (`#btnNewGame`), `Nhập`, `Xóa`; chế độ chạy `Phát lại | Trực tiếp`, nút `Giải` và chuyển đổi chủ đề `data-theme="light" | "dark"`.
- **Hiển thị theo ngữ cảnh:** Tùy chọn `Đồ thị kề` (`#chkGraph`) đồng bộ cả nền các ô kề và các cạnh SVG neo góc trên-phải. Khi chơi hiển thị `#numpad` và `#gameBar`; khi phát lại/trực tiếp hiển thị `#playbackDeck` kèm nút `Về ván chơi` (`#btnBackToGame`) và ẩn vùng nhập số.
- **Tốc độ phát lại:** `500ms` (0.25×), `180ms` (0.5×), `70ms` (1×), `25ms` (3×), `8ms` (10×), `1ms` (Tối đa).

---

## 8. An toàn hệ thống và tối ưu hiệu năng

| Hạng mục | Cơ chế kỹ thuật | Vị trí cài đặt |
| :--- | :--- | :--- |
| Chống DoS kích thước body | Giới hạn `64 KB`, gọi `req.destroy()` khi vượt ngưỡng | `server/httpUtils.js` |
| Xác thực dữ liệu đầu vào | Kiểm tra mảng đúng 9, 36 hoặc 81 số nguyên `0..N` tại Gateway và Engine | `server/httpUtils.js`, `engine/src/api_main.cpp` |
| Chống Path Traversal | Ràng buộc `path.resolve(PUBLIC_DIR, relPath).startsWith(PUBLIC_DIR)` -> `403` | `server/static.js` |
| Chống tiến trình mồ côi | Sự kiện `req 'close'` gửi `SIGTERM` tới tiến trình C++ | `server/engine.js` |
| Bảo vệ luồng SSE | Sự kiện `child 'error'` phát `event: error` + `event: done` và đóng phản hồi | `server/engine.js` |
| Kiểm soát bộ nhớ Trace | Giới hạn `maxEvents = 50000`, đặt `traceTruncated = true`, tiếp tục giải tới nghiệm | `engine/src/SudokuGraph.cpp` |
| Tối ưu render giao diện | Event delegation trên `traceLog`, tối đa 500 dòng DOM, 250 điểm biểu đồ, gom SSE bằng `rAF` | `public/js/main.js`, `render.js`, `playback.js` |

---

## 9. Vận hành, cấu hình môi trường và xử lý sự cố

### 9.1. Lệnh vận hành
```bash
# Biên dịch C++17 Engine và CLI
npm run build:engine
# Hoặc biên dịch bằng GNU Make
make

# Khởi chạy Web Server (mặc định http://127.0.0.1:3000)
npm start

# Thực thi CLI độc lập
./sudoku < input.txt          # Linux/macOS
.\sudoku.exe < input.txt      # Windows
```

### 9.2. Biến môi trường
| Biến | Giá trị mặc định | Mô tả |
| :--- | :--- | :--- |
| `PORT` | `3000` | Cổng lắng nghe HTTP server |
| `HOST` | `127.0.0.1` | Địa chỉ bind HTTP server |
| `ENGINE_PATH` / `SUDOKU_ENGINE_PATH` | *(rỗng)* | Đường dẫn tùy chỉnh tới binary C++ |
| `CXX` | Tự dò (`g++`, `clang++`, `c++`) | Trình biên dịch C++ cho `scripts/build-engine.js` |

### 9.3. Bảng xử lý sự cố
| Hiện tượng | Nguyên nhân | Biện pháp xử lý |
| :--- | :--- | :--- |
| `/api/health` trả `"ok": false` | Chưa có binary trong `build/` | Chạy `npm run build:engine` hoặc đặt `ENGINE_PATH` (không cần khởi động lại server) |
| `No C++ compiler found` | Thiếu trình biên dịch C++17 trong `PATH` | Cài đặt `g++`/`clang++` hoặc cấu hình biến `CXX` |
| `EADDRINUSE` trên cổng 3000 | Cổng mặc định đang bị tiến trình khác sử dụng | `server/index.js` tự động thử cổng tiếp theo (+20); hoặc chỉ định `PORT` cố định |
| `traceTruncated === true` | Số sự kiện vượt `50000` | `applyCursor()` tự đồng bộ `currentGrid = finalGrid` tại bước cuối |
