# TÀI LIỆU ĐẶC TẢ KỸ THUẬT TOÀN DIỆN: SUDOKU-SUDOKUN

**Tên gói (`package.json`):** `sudoku-graph-visualizer` (Phiên bản `1.0.0`, Giấy phép `MIT`)  
**Mô tả:** Ứng dụng Web trực quan hóa thuật toán Tô màu đồ thị (*Graph Coloring*) kết hợp Quay lui (*Backtracking*) và Heuristic **DSATUR** (*Degree of Saturation* / MRV) để giải Sudoku 9×9, kèm chế độ chơi tương tác.  
**Kiến trúc:** Hybrid Multi-Process Architecture (Frontend SPA + Node.js HTTP/SSE Gateway + C++17 Native Compute Engine)  
**Nền tảng hỗ trợ:** Windows (`win32`), Linux, macOS (`darwin`)

---

## MỤC LỤC
1. [Cấu trúc thư mục & Danh mục mã nguồn](#1-cấu-trúc-thư-mục--danh-mục-mã-nguồn)
2. [Mô hình toán học & Thuật toán lõi](#2-mô-hình-toán-học--thuật-toán-lõi)
3. [Sơ đồ kiến trúc & Luồng xử lý](#3-sơ-đồ-kiến-trúc--luồng-xử-lý)
4. [Đặc tả chi tiết Backend — Tầng 1: C++17 Core Engine](#4-đặc-tả-chi-tiết-backend--tầng-1-c17-core-engine)
5. [Đặc tả chi tiết Backend — Tầng 2: Node.js HTTP/SSE Gateway (`server.js`)](#5-đặc-tả-chi-tiết-backend--tầng-2-nodejs-httpsse-gateway-serverjs)
6. [Đặc tả chi tiết Backend — Tầng 3: Hệ thống Build đa nền tảng](#6-đặc-tả-chi-tiết-backend--tầng-3-hệ-thống-build-đa-nền-tảng)
7. [Đặc tả chi tiết Frontend SPA (`public/`)](#7-đặc-tả-chi-tiết-frontend-spa-public)
8. [Xử lý biên, Bảo mật & Hiệu năng](#8-xử-lý-biên-bảo-mật--hiệu-năng)
9. [Hướng dẫn vận hành, Biến môi trường & Khắc phục sự cố](#9-hướng-dẫn-vận-hành-biến-môi-trường--khắc-phục-sự-cố)

---

## 1. Cấu trúc thư mục & Danh mục mã nguồn

```text
Sudoku-SuDokun/
├── Graph.h                  # Khai báo lớp Graph (đồ thị vô hướng: adj + mat)
├── Graph.cpp                # Cài đặt Graph(n), addEdge(u,v), hasEdge(u,v)
├── SudokuGraph.h            # Khai báo SudokuGraph, SolveEvent, SolveStats
├── SudokuGraph.cpp          # Cài đặt mô hình 81 đỉnh/810 cạnh, DSATUR + Backtracking + Trace
├── api_main.cpp             # Entrypoint C++ cho Backend IPC (--validate, --solve, --stream)
├── main.cpp                 # Entrypoint C++ cho Standalone CLI (đọc 81 số từ stdin)
├── server.js                # Node.js HTTP/SSE Gateway, Static Server, Binary Resolver
├── package.json             # Manifest npm (scripts: build:engine, start)
├── Makefile                 # Cấu hình GNU Make đa nền tảng (OS=Windows_NT aware)
├── .gitignore               # Loại trừ build/, sudoku, sudoku.exe, node_modules/
├── scripts/
│   └── build-engine.js      # Script biên dịch C++ thuần Node.js (CXX/g++/clang++/c++)
├── build/
│   └── sudoku_engine[.exe]  # Binary C++ phục vụ server.js (tạo sau khi build)
├── sudoku[.exe]             # Binary CLI độc lập (tạo sau khi build)
├── docs/
│   ├── BACKEND_ARCHITECTURE_REPORT.md / .txt
│   └── PROJECT_TECHNICAL_REPORT.md / .txt
└── public/
    ├── index.html           # Giao diện HTML5 SPA (Grid, SVG, Numpad, Game Bar, KPI, Log, Modal)
    ├── app.js               # Logic Frontend SPA (1120 dòng: State, SSE, Replay, Game Mode)
    └── styles.css           # Định dạng CSS3 (807 dòng: Light/Dark Theme, Grid, Responsive)
```

---

## 2. Mô hình toán học & Thuật toán lõi

### 2.1. Quy dẫn Sudoku 9×9 về Bài toán Tô màu đồ thị ($k$-Coloring)
- **Tập đỉnh $V$:** $|V| = 81$ đỉnh, đánh chỉ số $v \in \{0, 1, \dots, 80\}$.
  - Từ tọa độ hàng $r \in \{0..8\}$, cột $c \in \{0..8\}$: $v = r \times 9 + c$.
  - Ngược lại từ đỉnh $v$: $r = \lfloor v / 9 \rfloor$, $c = v \bmod 9$, khối $3\times 3$ có chỉ số $box = \lfloor r / 3 \rfloor \times 3 + \lfloor c / 3 \rfloor$.
- **Tập cạnh $E$:** Hai đỉnh phân biệt $u, v$ có cạnh vô hướng $(u, v) \in E$ khi và chỉ khi:
  $$\text{sameRow}(u,v) \lor \text{sameCol}(u,v) \lor \text{sameBox}(u,v)$$
  - Mỗi đỉnh nối với: $8$ ô cùng hàng $+ 8$ ô cùng cột $+ 4$ ô còn lại trong khối $3\times 3$ $= 20$ đỉnh kề (**đồ thị chính quy bậc 20**, $20$-regular graph).
  - Tổng số cạnh: $|E| = \frac{81 \times 20}{2} = 810$ cạnh.
- **Tập màu $C$:** $C = \{1, 2, \dots, 9\}$ (giá trị `0` biểu thị đỉnh chưa được tô màu).
- **Ràng buộc tô màu hợp lệ:** $\forall (u, v) \in E,\; color[u] \neq 0 \land color[v] \neq 0 \implies color[u] \neq color[v]$.

### 2.2. Thuật toán Quay lui kết hợp Heuristic DSATUR (MRV)
- **Độ bão hòa (*Saturation Degree*):** Số lượng màu phân biệt đã xuất hiện ở 20 đỉnh kề của đỉnh $v$. Do tổng số màu là $9$, số màu khả dụng còn lại của $v$ là `candidateCount = 9 - saturation(v)`.
- **Chiến lược chọn đỉnh (`pickVertex`):** Tại mỗi nút của cây tìm kiếm, chọn đỉnh chưa tô $v$ có `popcount(availableMask(v))` nhỏ nhất (tương đương độ bão hòa lớn nhất / *Minimum Remaining Values*).
  - **Cắt tỉa sớm (*Early Exit*):** Nếu gặp đỉnh có `cnt <= 1` (`0` = ngõ cụt phát hiện ngay lập tức; `1` = bắt buộc điền/naked single), vòng lặp tìm đỉnh ngắt ngay (`break`).
- **Độ phức tạp thao tác cục bộ:**
  - `hasEdge(u, v)`: $O(1)$ nhờ ma trận kề `mat`.
  - `assign(v, c)` / `unassign(v)`: $O(\deg(v)) = O(20) = O(1)$ nhờ mảng đếm `used[u][c]`.
  - `availableMask(v)`: $O(9) = O(1)$.
  - `pickVertex()`: $O(81) = O(1)$ hằng số kích thước bảng (hoặc $O(|V|)$ tổng quát).
  - **Độ phức tạp tìm kiếm:** Trường hợp xấu nhất $O(9^{E_{empty}})$ (với $E_{empty} \le 81$), thực tế cực nhanh nhờ DSATUR triệt tiêu nhánh sớm khi `cnt == 0` hoặc `cnt == 1`.

---

## 3. Sơ đồ kiến trúc & Luồng xử lý

### 3.1. Kiến trúc tổng thể hệ thống

```mermaid
flowchart TB
    subgraph FE["Frontend SPA (public/)"]
        HTML["index.html\n(DOM Grid, SVG Overlay, Playback, Game Bar, KPI, Modal)"]
        CSS["styles.css\n(Light/Dark CSS Variables, Grid, Responsive)"]
        JS["app.js\n(State Machine, Replay/SSE Client, Game Mode, Canvas/SVG)"]
        HTML <--> JS
        CSS -.-> HTML
    end

    subgraph BE_GW["Backend Layer 1: Node.js HTTP/SSE Gateway (server.js)"]
        ROUTER["HTTP Router\n(/api/health, /api/validate, /api/solve, /api/solve/stream)"]
        STATIC["Static Server\n(serveStatic + Path Traversal Guard)"]
        VALID["Payload Validator\n(readRequestBody <= 64KB, parseGridPayload)"]
        RESOLVER["Binary Resolver\n(resolveEnginePath + isExistingFile)"]
        SPAWNER["Process Manager\n(child_process.spawn + stdin/stdout/stderr + SIGTERM)"]
        SSE["SSE Streamer\n(readline crlfDelay:Infinity -> text/event-stream)"]
    end

    subgraph BE_BUILD["Backend Layer 2: Cross-Platform Build"]
        JSBUILD["scripts/build-engine.js\n(CXX / g++ / clang++ / c++)"]
        MAKEFILE["Makefile\n(OS=Windows_NT -> EXE=.exe)"]
    end

    subgraph BE_CPP["Backend Layer 3: C++17 Core Engine"]
        APIMAIN["api_main.cpp\n(build/sudoku_engine[.exe])"]
        CLIMAIN["main.cpp\n(sudoku[.exe])"]
        SGRAPH["SudokuGraph\n(DSATUR + Backtracking + Bitmask + Trace)"]
        GRAPH["Graph\n(Adjacency List adj + Adjacency Matrix mat)"]
    end

    JS <-->|"HTTP GET/POST & SSE"| ROUTER
    HTML <-->|"HTTP GET /*"| STATIC
    ROUTER --> VALID --> SPAWNER
    RESOLVER -.->|"Đường dẫn binary hợp lệ"| SPAWNER
    SPAWNER <-->|"stdin (81 ints)\nstdout (JSON/NDJSON)"| APIMAIN
    SPAWNER --> SSE -->|"meta/step/summary/error/done"| JS
    APIMAIN --> SGRAPH --> GRAPH
    CLIMAIN --> SGRAPH
    JSBUILD -.->|"Biên dịch"| APIMAIN
    JSBUILD -.->|"Biên dịch"| CLIMAIN
    MAKEFILE -.->|"Biên dịch"| APIMAIN
    MAKEFILE -.->|"Biên dịch"| CLIMAIN
```

### 3.2. Flowchart phân giải Binary đa nền tảng (`resolveEnginePath`)

```mermaid
flowchart TD
    A(["Gọi resolveEnginePath()"]) --> B{"Có ENV: ENGINE_PATH\nhoặc SUDOKU_ENGINE_PATH?"}
    B -- "Có" --> C["resolved = path.resolve(customPath)"]
    C --> D{"isExistingFile(resolved)\nstatSync(resolved).isFile()?"}
    D -- "True" --> R1(["Trả về resolved"])
    D -- "False" --> E
    B -- "Không" --> E{"process.platform === 'win32'?"}

    E -- "win32" --> F["candidates = [\n  'sudoku_engine.exe',\n  'sudoku_engine'\n]"]
    E -- "linux / darwin / POSIX" --> G["candidates = [\n  'sudoku_engine',\n  'sudoku_engine.exe'\n]"]

    F --> H["Duyệt tuần tự từng name\ncandidatePath = path.join(BUILD_DIR, name)"]
    G --> H
    H --> I{"isExistingFile(candidatePath)?"}
    I -- "True" --> R2(["Trả về candidatePath"])
    I -- "False (còn ứng viên)" --> H
    I -- "False (hết danh sách)" --> R3(["Trả về null -> Báo ENGINE_MISSING_MSG"])
```

### 3.3. Sequence Diagram: Chế độ Streaming SSE (`/api/solve/stream`)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend (app.js)
    participant GW as Node.js Gateway (server.js)
    participant CPP as C++ Engine (--stream)

    FE->>GW: POST /api/solve/stream { grid: [81 ints] } (AbortController)
    GW->>GW: readRequestBody(<= 64KB) & parseGridPayload()
    GW->>GW: resolveEnginePath()
    alt Binary không tồn tại
        GW-->>FE: HTTP 500 JSON { error: ENGINE_MISSING_MSG }
    else Binary hợp lệ
        GW-->>FE: HTTP 200 (Content-Type: text/event-stream; charset=utf-8)
        GW->>CPP: spawn(enginePath, ['--stream'], stdio: pipe)
        GW->>CPP: stdin.write(grid.join(' ') + '\n') & stdin.end()

        CPP-->>GW: {"kind":"meta", ...}\n (std::flush)
        GW-->>FE: event: meta\ndata: {...}\n\n

        loop Mỗi bước backtrackWithTrace (tối đa maxEvents = 50000)
            CPP-->>GW: {"kind":"event","event":{...}}\n (std::flush)
            GW-->>FE: event: step\ndata: {...}\n\n
        end

        CPP-->>GW: {"kind":"summary", ...}\n (std::flush)
        GW-->>FE: event: summary\ndata: {...}\n\n

        alt Client hủy request (req 'close')
            FE-xGW: streamAbort.abort()
            GW->>CPP: child.kill('SIGTERM')
        else Tiến trình con lỗi spawn (child 'error')
            CPP-->>GW: Error
            GW-->>FE: event: error\ndata: { error }\n\nevent: done\ndata: {}\n\n
        else Tiến trình con kết thúc (close)
            CPP-->>GW: exit code
            opt code !== 0
                GW-->>FE: event: error\ndata: { error: stderr || exit code }\n\n
            end
            GW-->>FE: event: done\ndata: {}\n\n
        end
    end
```

### 3.4. State Machine của Frontend (`public/app.js`)

```mermaid
stateDiagram-v2
    [*] --> GameMode: Khởi tạo (PRESETS.easy) / newGame() / loadGrid(grid, true)
    [*] --> EditorMode: Bấm "Xóa bảng" -> loadGrid(0..0, false)
    EditorMode --> EditorMode: Điền đề gốc (initialGrid[v] = digit)
    EditorMode --> ReplayMode: Bấm "Giải" (mode='replay')
    EditorMode --> StreamingMode: Bấm "Giải" (mode='stream')

    GameMode --> GameMode: Nhập số / Note / Undo / Hint / Timer
    GameMode --> ReplayMode: Bấm "Giải" (mode='replay') -> snapshotPlayerBoard()
    GameMode --> StreamingMode: Bấm "Giải" (mode='stream') -> snapshotPlayerBoard()

    StreamingMode --> ReplayMode: Nhận SSE 'done' -> solvedComplete=true
    StreamingMode --> GameMode: Hủy stream / Bấm "Về ván chơi" -> exitReplay()

    ReplayMode --> ReplayMode: Play/Pause, First, Prev, Next, Last, Slider, Speed
    ReplayMode --> GameMode: Bấm "Về ván chơi" / Sửa ô -> exitReplay()
```

---

## 4. Đặc tả chi tiết Backend — Tầng 1: C++17 Core Engine

### 4.1. Lớp `Graph` (`Graph.h`, `Graph.cpp`)
- **Thành phần private:**
  - `int n`: số đỉnh.
  - `std::vector<std::vector<int>> adj`: danh sách kề (lưu các đỉnh kề theo thứ tự thêm).
  - `std::vector<std::vector<bool>> mat`: ma trận kề `n × n` khởi tạo toàn `false`.
- **API Public:**
  - `explicit Graph(int n = 0)`: khởi tạo đồ thị `n` đỉnh không cạnh.
  - `void addEdge(int u, int v)`: bỏ qua nếu `u == v || mat[u][v]`; ngược lại gán `mat[u][v] = mat[v][u] = true` và đẩy `v` vào `adj[u]`, `u` vào `adj[v]`.
  - `bool hasEdge(int u, int v) const`: trả về `mat[u][v]` trong $O(1)$.
  - `int size() const`: trả về `n`.
  - `const std::vector<int>& neighbors(int u) const`: trả tham chiếu hằng tới `adj[u]`.

### 4.2. Lớp `SudokuGraph` (`SudokuGraph.h`, `SudokuGraph.cpp`)
- **Hằng số tĩnh:** `N = 9`, `BOX = 3`, `CELLS = 81`.
- **Thành phần private:**
  - `Graph g`: đồ thị 81 đỉnh, 810 cạnh.
  - `std::vector<int> color`: mảng 81 phần tử (`0` = chưa tô, `1..9` = màu hiện tại).
  - `std::vector<std::array<int, 10>> used`: `used[v][c]` đếm số đỉnh kề của `v` đang mang màu `c` ($c \in [1..9]$).
  - `long long stepCount`: tổng số lần thực hiện `assign` trong quá trình tìm kiếm.
- **Chi tiết các phương thức:**
  - `SudokuGraph(const std::vector<int>& grid)`: khởi tạo `g(81)`, `color(81, 0)`, điền `0` vào `used`, gọi `buildGraph()`, và với mỗi `grid[v]` thuộc `[1..9]` thì gọi `assign(v, grid[v])`.
  - `buildGraph()`: duyệt $0 \le u < v < 81$, gọi `g.addEdge(u, v)` nếu cùng hàng, cùng cột hoặc cùng khối $3\times 3$.
  - `assign(int v, int c)`: gán `color[v] = c` và tăng `++used[u][c]` cho 20 đỉnh kề `u`.
  - `unassign(int v)`: lưu `c = color[v]`, đặt `color[v] = 0`, giảm `--used[u][c]` cho 20 đỉnh kề `u`.
  - `availableMask(int v) const`: duyệt `c = 1..9`, nếu `used[v][c] == 0` thì bật bit `(1 << c)`.
  - `isValid() const`: kiểm tra với mọi `v` có `color[v] != 0`, không tồn tại đỉnh kề `u` mà `color[u] == color[v]`.
  - `conflictingVertices() const`: trả về `std::vector<int>` chứa các đỉnh `v` (đã tô) có ít nhất một đỉnh kề cùng màu.
  - `edgeCount() const`: tính tổng bậc 81 đỉnh rồi chia đôi (`810`).
  - `pickVertex() const`: duyệt `v = 0..80` với `color[v] == 0`, tính `cnt = popcount(availableMask(v))` (dùng Brian Kernighan `x &= x - 1`), cập nhật `best` nếu `cnt < bestCount`, `break` ngay nếu `cnt <= 1`. Trả `-1` nếu đã tô hết.
  - `solve()` / `backtrack()`: giải nhanh không ghi trace (dùng cho `main.cpp`).
  - `solveWithTrace(onEvent, stats, maxEvents = 50000)`: reset `stats`, đếm `givenCount` / `emptyCount`, kiểm tra `isValid()`, đo thời gian bằng `std::chrono::steady_clock`, gọi `backtrackWithTrace(0, onEvent, stats, maxEvents)`.

#### Struct `SudokuGraph::SolveEvent`
| Trường | Kiểu C++ | Giá trị & Ý nghĩa |
| :--- | :--- | :--- |
| `seq` | `long long` | Thứ tự sự kiện (`1, 2, 3, ...`) |
| `type` | `std::string` | `"assign"`, `"deadend"`, `"unassign"`, `"solved"` |
| `vertex` | `int` | `0..80` hoặc `-1` (khi `type == "solved"`) |
| `value` | `int` | Màu `1..9` (khi `"assign"`), `0` với các loại khác |
| `prevValue` | `int` | Màu cũ trước khi gỡ (khi `"unassign"`), `0` với loại khác |
| `candidateMask` | `int` | Bitmask 10-bit (bit `1..9`) của `availableMask(v)` |
| `candidateCount` | `int` | `popcount(candidateMask)` |
| `depth` | `int` | Độ sâu đệ quy (gốc = `0`) |
| `stepCount` | `long long` | Giá trị `stepCount` tại thời điểm phát sự kiện |

#### Struct `SudokuGraph::SolveStats`
| Trường | Kiểu C++ | Giá trị mặc định & Ý nghĩa |
| :--- | :--- | :--- |
| `valid` | `bool` | `false`; kết quả `isValid()` trên bảng đầu vào |
| `solved` | `bool` | `false`; `true` nếu tìm được lời giải hợp lệ |
| `totalSteps` | `long long` | `0`; tổng số lần thử gán màu (`stepCount`) |
| `assignCount` | `long long` | `0`; số sự kiện `"assign"` |
| `unassignCount` | `long long` | `0`; số sự kiện `"unassign"` |
| `deadEndCount` | `long long` | `0`; số lần gặp đỉnh có `mask == 0` |
| `totalEvents` | `long long` | `0`; tổng số sự kiện thực tế phát sinh (kể cả phần bị cắt) |
| `traceTruncated` | `bool` | `false`; `true` nếu `totalEvents > maxEvents` |
| `maxDepth` | `int` | `0`; độ sâu đệ quy lớn nhất đạt được |
| `givenCount` | `int` | `0`; số ô gợi ý ban đầu (`color[v] != 0`) |
| `emptyCount` | `int` | `0`; số ô trống ban đầu (`81 - givenCount`) |
| `vertices` | `int` | `81` |
| `edges` | `int` | `810` |
| `elapsedMs` | `double` | `0.0`; thời gian giải tính bằng millisecond (`std::milli`) |

### 4.3. Giao thức CLI (`api_main.cpp` & `main.cpp`)

#### `api_main.cpp` (tạo `build/sudoku_engine[.exe]`)
- **Tham số dòng lệnh:**
  - `--validate`: chỉ kiểm tra xung đột và tính `candidateMasks`.
  - `--solve` *(mặc định)*: giải và xuất toàn bộ JSON kèm `events[]`.
  - `--stream`: giải và xuất từng dòng NDJSON (`kind`: `meta`, `event`, `summary`) kèm `std::flush`.
  - `--max-events=<N>`: đặt lại `maxEvents` (mặc định `50000`).
- **Đầu vào (`stdin`):** Đúng 81 số nguyên thuộc `[0..9]` phân tách bởi khoảng trắng.
  - Thiếu số: ghi `{"error":"Expected 81 integers on stdin"}\n` ra `stderr`, thoát mã `1`.
  - Ngoài `[0..9]`: ghi `{"error":"Cell values must be between 0 and 9"}\n` ra `stderr`, thoát mã `1`.
- **Đầu ra (`stdout`):**
  - `--validate`: `{"valid":bool,"conflicts":[...],"candidateMasks":[...],"givenCount":int,"emptyCount":int,"vertices":81,"edges":810}`
  - `--solve`: `{"valid":bool,"conflicts":[...],"solved":bool,"initialGrid":[81],"finalGrid":[81],"stats":{...},"events":[...]}`
  - `--stream`:
    1. `{"kind":"meta","valid":bool,"conflicts":[...],"initialGrid":[81],"vertices":81,"edges":810}`
    2. `{"kind":"event","event":{...}}` (lặp cho mỗi event khi `totalEvents <= maxEvents`)
    3. `{"kind":"summary","solved":bool,"finalGrid":[81],"stats":{...}}`

#### `main.cpp` (tạo `sudoku[.exe]`)
- Đọc 81 số từ `std::cin`, gọi `sudoku.solve()`.
- Nếu vô nghiệm/không hợp lệ: in `"Khong co loi giai\n"`.
- Nếu thành công: in ma trận 9 dòng × 9 số cách nhau bởi dấu cách, dòng cuối in `"So buoc to mau: <steps>\n"`.

---

## 5. Đặc tả chi tiết Backend — Tầng 2: Node.js HTTP/SSE Gateway (`server.js`)

### 5.1. Cấu hình & Hằng số
- `PORT = Number(process.env.PORT || 3000)`
- `HOST = process.env.HOST || '127.0.0.1'`
- `BUILD_DIR = path.join(__dirname, 'build')`
- `PUBLIC_DIR = path.join(__dirname, 'public')`
- `ENGINE_MISSING_MSG = 'C++ engine binary not found. Run \`npm run build:engine\` (or \`make\`) first.'`
- `MIME_TYPES`: `.html` (`text/html; charset=utf-8`), `.css` (`text/css; charset=utf-8`), `.js` (`application/javascript; charset=utf-8`), `.json` (`application/json; charset=utf-8`), `.svg` (`image/svg+xml`), `.png` (`image/png`), `.ico` (`image/x-icon`). Fallback: `application/octet-stream`.

### 5.2. Danh sách hàm & Trách nhiệm
1. `sendJson(res, statusCode, payload)`: Serialize JSON, đặt `Content-Type: application/json; charset=utf-8` và `Content-Length: Buffer.byteLength(body)`.
2. `isExistingFile(filePath)`: Dùng `fs.statSync(filePath).isFile()` trong `try/catch` để xác minh tệp tồn tại thực sự (loại trừ thư mục).
3. `resolveEnginePath()`:
   - Kiểm tra `process.env.ENGINE_PATH || process.env.SUDOKU_ENGINE_PATH` -> `path.resolve()`.
   - Fallback sang `BUILD_DIR` với thứ tự ưu tiên theo `process.platform === 'win32'` (`['sudoku_engine.exe', 'sudoku_engine']` trên Windows; ngược lại `['sudoku_engine', 'sudoku_engine.exe']`).
   - Trả về `string` đường dẫn hoặc `null`.
4. `readRequestBody(req, maxBytes = 64 * 1024)`: Thu thập chunk, chặn vượt quá 64 KB bằng `req.destroy()` + reject Error `'Request body too large'`.
5. `parseGridPayload(rawBody)`: Kiểm tra JSON hợp lệ, `Array.isArray(parsed.grid)`, `length === 81`, và từng phần tử là số nguyên `0..9`. Trả về `{ grid }` hoặc `{ error }`.
6. `runEngineOnce(mode, grid)`: Chạy `--validate` hoặc `--solve` qua `child_process.spawn`, truyền `grid.join(' ') + '\n'` vào `stdin`, parse JSON từ `stdout` khi `close` với `code === 0`.
7. `handleStreamSolve(req, res, grid)`:
   - Thiết lập SSE response (`200`, `text/event-stream`, `no-cache, no-transform`, `keep-alive`).
   - Spawn `enginePath` với `['--stream']`.
   - Dùng `readline.createInterface({ input: child.stdout, crlfDelay: Infinity })` để tương thích cả CRLF (`\r\n`) lẫn LF (`\n`).
   - Ánh xạ `msg.kind`: `'meta'` -> `event: meta`, `'event'` -> `event: step` (payload là `msg.event`), `'summary'` -> `event: summary`.
   - Dọn dẹp: `req.on('close')` -> `child.kill('SIGTERM')`; `child.on('error')` -> gửi `event: error` + `event: done`; `child.on('close', code)` -> gửi `event: error` nếu `code !== 0`, rồi `event: done` và `res.end()`.
8. `serveStatic(req, res, pathname)`: Chuẩn hóa đường dẫn, chặn Path Traversal (`!resolved.startsWith(PUBLIC_DIR)` -> `403`), đọc file với `Cache-Control: no-cache` (`404` nếu `ENOENT`, `500` nếu lỗi đọc khác).

### 5.3. Bảng HTTP Endpoints & Mã lỗi
| Method | Path | Mã HTTP trả về | Chi tiết |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | `200` | `{ ok, engine, platform, enginePath }` (`enginePath` là đường dẫn tương đối từ `__dirname` hoặc `null`) |
| `POST` | `/api/validate` | `200` / `400` / `500` | `400` nếu JSON/grid sai; `500` nếu thiếu binary hoặc engine lỗi |
| `POST` | `/api/solve` | `200` / `400` / `500` | Trả về toàn bộ JSON kết quả giải & `events[]` |
| `POST` | `/api/solve/stream` | `200` (SSE) / `400` / `500` | Trả `500` JSON nếu thiếu binary trước khi mở stream; các lỗi sau khi mở stream gửi qua `event: error` |
| `GET` | `/*` | `200` / `403` / `404` / `500` | Phục vụ tệp tĩnh trong `public/` (`/` ánh xạ thành `index.html`) |
| Khác | `*` | `405` | `{ error: 'Method Not Allowed' }` |

---

## 6. Đặc tả chi tiết Backend — Tầng 3: Hệ thống Build đa nền tảng

### 6.1. `scripts/build-engine.js` (`npm run build:engine`)
- **Modules:** `fs`, `path`, `child_process` (`spawnSync`).
- **Hằng số:** `ROOT_DIR = path.resolve(__dirname, '..')`, `BUILD_DIR = path.join(ROOT_DIR, 'build')`, `EXE_EXT = process.platform === 'win32' ? '.exe' : ''`, `CXX_FLAGS = ['-std=c++17', '-O2', '-Wall', '-Wextra']`.
- **Quy trình `main()`:**
  1. `findCompiler()`: Nếu có `process.env.CXX`, dùng `[process.env.CXX]`; ngược lại thử lần lượt `['g++', 'clang++', 'c++']` bằng `spawnSync(cmd, ['--version'], { stdio: 'ignore' })`. Thoát mã `1` nếu không tìm thấy.
  2. `fs.mkdirSync(BUILD_DIR, { recursive: true })`.
  3. `compileTarget(...)` cho `build/sudoku_engine[.exe]` và `sudoku[.exe]`. Nếu compiler trả `status !== 0`, thoát ngay với mã lỗi đó.

### 6.2. `Makefile`
- **Cờ mặc định:** `CXX := g++`, `CXXFLAGS := -std=c++17 -O2 -Wall -Wextra`.
- **Nhánh Windows (`ifeq ($(OS),Windows_NT)`):** `EXE := .exe`, `MKDIR_BUILD := if not exist build mkdir build`, `CLEAN_CMD := if exist build rmdir /s /q build & if exist sudoku.exe del /q sudoku.exe & if exist sudoku del /q sudoku`.
- **Nhánh POSIX:** `EXE :=`, `MKDIR_BUILD := mkdir -p build`, `CLEAN_CMD := rm -rf build sudoku sudoku.exe`.
- **Targets:** `all`, `build/sudoku_engine$(EXE)`, `sudoku$(EXE)`, `clean`, `.PHONY: all clean`.

---

## 7. Đặc tả chi tiết Frontend SPA (`public/`)

### 7.1. Cấu trúc DOM & Thành phần UI (`public/index.html`)
- **Topbar:** `presetSelect` (`easy`, `medium`, `hard`, `minimal17`, `invalid`), `btnImport`, `btnClear`, `btnValidate`, `levelSelect`, `btnNewGame`, `modeReplay`/`modeStream`, `btnSolve`, `btnTheme`.
- **Board Panel:**
  - `boardSummary`, toggles `chkCandidates` (mặc định tắt), `chkPeers` (bật), `chkGraph` (bật).
  - `sudokuGrid` (81 `div.cell`) + `graphOverlay` (`<svg>` vẽ cạnh đồ thị).
  - `cellInspectorBar`: hiển thị `Đỉnh v=... (H..C.., Khối ..) · bậc=20` và tập ứng viên cục bộ.
  - `numpad`: 10 nút (`1..9` và `0`/xóa).
  - `game-bar`: `gameTimer` (`00:00`), `gameErrors` (`Lỗi: 0`), `btnUndo`, `btnNote`, `btnHint`, `btnBackToGame`.
  - `playback-deck`: `btnFirst`, `btnPrev`, `btnPlayPause`, `btnNext`, `btnLast`, `speedSelect` (`500ms`=0.25×, `180ms`=0.5×, `70ms`=1×, `25ms`=3×, `8ms`=10×, `1ms`=Tối đa), `timelineSlider`, `timelineCounter`.
- **Telemetry Column:**
  - `kpi-grid`: `kpiSteps`, `kpiBacktracks`, `kpiDeadEnds`, `kpiMaxDepth`, `kpiTime`, `kpiStatus`.
  - `inspector-panel`: `stepActionBadge`, `stepInspectorBody`, `depthChart` (`<svg viewBox="0 0 400 64">`).
  - `log-panel`: `traceLog` (render tối đa 500 dòng đầu để giữ mượt DOM), `logCount`.
- **Import Modal:** `importModal`, `importTextarea`, `importError`, `btnCloseImport`, `btnCancelImport`, `btnConfirmImport`.

### 7.2. Cơ chế hoạt động của `public/app.js`
- **5 Bảng mẫu (`PRESETS`):** `easy` (30 gợi ý), `medium` (26 gợi ý), `hard` (22 gợi ý), `minimal17` (17 gợi ý), `invalid` (2 số `5` kề nhau ở đỉnh 0 và 1).
- **Khởi tạo ván mới (`pickPuzzle(level)`):** Lấy bảng nền từ `PRESETS[level]` và áp dụng hoán vị ngẫu nhiên Fisher-Yates lên tập 9 chữ số `[1..9]` (phép đẳng cấu màu bảo toàn tính hợp lệ và nghiệm duy nhất).
- **Vẽ đồ thị SVG (`drawEdges(v)`):** Tính tâm các ô qua `getBoundingClientRect()`, vẽ 20 đoạn `<line>` và `<circle>` từ đỉnh đang chọn/đang chạy `v` tới `NEIGHBORS[v]`. Nếu hai đỉnh kề trùng màu (`cv !== 0 && currentGrid[u] === cv`), tô màu đỏ (`var(--rose)`, `stroke-width: 2`, `opacity: 0.9`); bình thường tô màu `var(--accent)`.
- **Phím tắt bàn phím:**
  - `1..9`: điền số / bật tắt ghi chú.
  - `0`, `Backspace`, `Delete`: xóa ô.
  - `ArrowUp/Down/Left/Right`: di chuyển con trỏ vòng quanh lưới 9×9 (modulo 9).
  - `Ctrl+Z` / `Cmd+Z`: hoàn tác (`undo()`).
  - Tự động bỏ qua phím tắt khi mở `importModal` hoặc focus đang ở `select`, `textarea`, `input`.
- **Tối ưu render SSE (`scheduleStreamRender`):** Gộp nhiều sự kiện `step` đến cùng lúc vào một khung hình `requestAnimationFrame` để tránh layout thrashing khi C++ stream hàng nghìn sự kiện/giây.

### 7.3. Hệ thống Theme (`public/styles.css`)
- Hỗ trợ 2 theme qua thuộc tính `data-theme="light" | "dark"` trên `<html>`, dùng CSS Custom Properties (`--bg-canvas`, `--bg-surface`, `--accent`, `--cyan`, `--amber`, `--rose`, `--emerald`, `--peer-bg`, `--given-bg`).

---

## 8. Xử lý biên, Bảo mật & Hiệu năng

| Khía cạnh | Cơ chế bảo vệ / Tối ưu | Vị trí mã nguồn |
| :--- | :--- | :--- |
| **DoS Payload lớn** | Giới hạn HTTP body tối đa `64 KB` (`65536` bytes), hủy socket ngay khi vượt | `server.js` (`readRequestBody`) |
| **Input Injection** | Kiểm tra `grid` là mảng đúng 81 số nguyên `0..9` ở cả Node.js và C++ | `server.js`, `api_main.cpp` |
| **Path Traversal** | `path.resolve(PUBLIC_DIR, relPath)` phải bắt đầu bằng `PUBLIC_DIR` | `server.js` (`serveStatic`) |
| **Orphan Process** | Client đóng kết nối SSE -> Node.js gửi `SIGTERM` cho tiến trình C++ | `server.js` (`handleStreamSolve`) |
| **Crash SSE Stream** | Bắt `child.on('error')` gửi `event: error` + `event: done` thay vì crash server | `server.js` (`handleStreamSolve`) |
| **Tràn bộ nhớ Trace** | Giới hạn `maxEvents = 50000` trong C++, đặt `traceTruncated = true` nhưng vẫn giải tiếp | `SudokuGraph.cpp` |
| **Đơ UI khi Replay/Stream** | Trace log chỉ render DOM tối đa `500` dòng; Depth Chart lấy mẫu tối đa `250` điểm; SSE gom render qua `rAF` | `public/app.js` |

---

## 9. Hướng dẫn vận hành, Biến môi trường & Khắc phục sự cố

### 9.1. Lệnh vận hành chuẩn
```bash
# 1. Biên dịch C++ Engine (Windows, Linux, macOS - không cần Make)
npm run build:engine

# (Hoặc dùng Make nếu máy có GNU Make)
make

# 2. Khởi chạy Web Server (mặc định http://127.0.0.1:3000)
npm start

# 3. Chạy CLI độc lập
./sudoku < input.txt          # Linux/macOS
.\sudoku.exe < input.txt      # Windows
```

### 9.2. Biến môi trường hỗ trợ
| Biến môi trường | Mặc định | Tác dụng |
| :--- | :--- | :--- |
| `PORT` | `3000` | Cổng HTTP server lắng nghe |
| `HOST` | `127.0.0.1` | Địa chỉ bind của HTTP server |
| `ENGINE_PATH` / `SUDOKU_ENGINE_PATH` | *(rỗng)* | Chỉ định đường dẫn tuyệt đối/tương đối tới binary C++ tùy biến |
| `CXX` | Tự dò (`g++`, `clang++`, `c++`) | Chỉ định trình biên dịch C++ cho `scripts/build-engine.js` |

### 9.3. Khắc phục sự cố thường gặp
- **`GET /api/health` trả về `"ok": false` hoặc lỗi `C++ engine binary not found`:**
  Chạy `npm run build:engine` để tạo `build/sudoku_engine` (hoặc `.exe`), hoặc trỏ `ENGINE_PATH` tới file binary đã biên dịch. Không cần khởi động lại `server.js` vì `resolveEnginePath()` kiểm tra động theo từng request.
- **`Error: No C++ compiler found` khi chạy `npm run build:engine`:**
  Cài đặt `g++` (MinGW-w64 trên Windows, `build-essential` trên Ubuntu/Debian, Xcode Command Line Tools trên macOS) hoặc truyền đường dẫn compiler qua biến môi trường `CXX`.
- **Replay kết thúc hiển thị bảng chưa giải hết khi gặp đề rất khó:**
  Kiểm tra `stats.traceTruncated === true` (vượt quá 50.000 sự kiện). `applyCursor()` sẽ tự động đồng bộ `currentGrid = [...state.finalGrid]` ở bước cuối cùng để hiển thị đúng nghiệm hoàn chỉnh.
