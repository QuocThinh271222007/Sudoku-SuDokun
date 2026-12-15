# ĐẶC TẢ KỸ THUẬT CHI TIẾT DỰ ÁN: SUDOKU-SUDOKUN

**Tên gói (`package.json`):** `sudoku-graph-visualizer` (v1.0.0, License: MIT)  
**Kiến trúc:** Hybrid Multi-Process (Frontend SPA + Node.js HTTP/SSE Gateway + C++17 Native Compute Engine)  
**Nền tảng hỗ trợ:** Windows (`win32`), Linux, macOS (`darwin`)  
**Thuật toán lõi:** Graph Coloring + Backtracking + Heuristic DSATUR (*Degree of Saturation* / MRV)

---

## 1. Danh mục tệp nguồn toàn dự án

| Tệp | Ngôn ngữ | Tầng | Chức năng & Ký hiệu chính |
| :--- | :--- | :--- | :--- |
| `Graph.h`, `Graph.cpp` | C++17 | Core Engine | Lớp `Graph`: biểu diễn đồ thị vô hướng bằng danh sách kề `adj` và ma trận kề `mat` |
| `SudokuGraph.h`, `SudokuGraph.cpp` | C++17 | Core Engine | Lớp `SudokuGraph`, `SolveEvent`, `SolveStats`: mô hình hóa 81 đỉnh / 810 cạnh, DSATUR + Backtracking + Trace |
| `api_main.cpp` | C++17 | Engine CLI/IPC | Entrypoint tạo binary `build/sudoku_engine[.exe]`; hỗ trợ `--validate`, `--solve`, `--stream`, `--max-events=N` |
| `main.cpp` | C++17 | Standalone CLI | Entrypoint tạo binary `sudoku[.exe]`; đọc 81 số từ `stdin`, in lưới kết quả và `stepCount` |
| `server.js` | Node.js | Backend Gateway | HTTP Server, Static Server, Binary Resolver (`resolveEnginePath`), Child Process IPC, SSE Streamer |
| `scripts/build-engine.js` | Node.js | Build System | Trình biên dịch C++ đa nền tảng không phụ thuộc `make` (`findCompiler`, `compileTarget`) |
| `Makefile` | GNU Make | Build System | Cấu hình build đa nền tảng nhận diện `OS=Windows_NT` để gán `EXE=.exe` |
| `package.json` | JSON | Manifest | Khai báo `scripts.build:engine` và `scripts.start` |
| `.gitignore` | Text | VCS | Loại trừ `build/`, `sudoku`, `sudoku.exe`, `node_modules/` |
| `public/index.html` | HTML5 | Frontend SPA | Khung giao diện: Topbar, Grid 9×9, SVG Overlay, Numpad, Game Bar, Playback Deck, KPI, Depth Chart, Trace Log, Import Modal |
| `public/app.js` | Vanilla JS | Frontend SPA | Quản lý `state`, SSE/Replay client, SVG Graph, Canvas Depth Chart, Game Mode (`undoStack`, `notes`, `hint`, `timer`) |
| `public/styles.css` | CSS3 | Frontend SPA | Hệ thống theme Sáng/Tối (`data-theme`), Grid layout, responsive breakpoints |

---

## 2. Sơ đồ kiến trúc & Luồng vận hành

### 2.1. Kiến trúc tổng thể 4 lớp (System Architecture)

```mermaid
flowchart TB
    subgraph FE["Frontend SPA (public/index.html, app.js, styles.css)"]
        FE_UI["UI Components\n(9x9 Grid, SVG Graph Overlay, Canvas Depth Chart, KPI, Log)"]
        FE_STATE["State Machine (state)\n(gameMode | replay | stream, undoStack, notes, cursor)"]
        FE_NET["Network Client\n(fetch JSON & ReadableStream SSE Parser)"]
        FE_UI <--> FE_STATE <--> FE_NET
    end

    subgraph BE_GW["Backend Layer 1: Node.js HTTP/SSE Gateway (server.js)"]
        GW_ROUTER["HTTP Router\n(/api/health, /api/validate, /api/solve, /api/solve/stream)"]
        GW_STATIC["Static File Server\n(serveStatic + Path Traversal Guard)"]
        GW_VAL["Request Guard & Validator\n(readRequestBody <= 64KB, parseGridPayload)"]
        GW_RES["Cross-Platform Binary Resolver\n(resolveEnginePath + isExistingFile)"]
        GW_IPC["Process Manager\n(child_process.spawn + stdin/stdout/stderr + SIGTERM)"]
        GW_SSE["SSE Transform\n(readline NDJSON -> text/event-stream)"]
    end

    subgraph BE_BUILD["Backend Layer 2: Cross-Platform Build System"]
        B_NODE["scripts/build-engine.js\n(CXX -> g++ -> clang++ -> c++)"]
        B_MAKE["Makefile\n(OS=Windows_NT -> EXE=.exe)"]
    end

    subgraph BE_CPP["Backend Layer 3: C++17 Compute Engine"]
        CPP_API["api_main.cpp\n(build/sudoku_engine[.exe])"]
        CPP_CLI["main.cpp\n(sudoku[.exe])"]
        CPP_SG["SudokuGraph\n(DSATUR + Backtracking + Bitmask + Trace)"]
        CPP_GR["Graph\n(Adjacency List + Adjacency Matrix)"]
    end

    FE_NET <-->|"HTTP / JSON / SSE"| GW_ROUTER
    FE_UI <-->|"HTTP GET /*"| GW_STATIC
    GW_ROUTER --> GW_VAL --> GW_IPC
    GW_RES -.->|"Trả về đường dẫn binary"| GW_IPC
    GW_IPC <-->|"stdin (81 ints)\nstdout (JSON / NDJSON)"| CPP_API
    GW_IPC --> GW_SSE -->|"event: meta/step/summary/error/done"| FE_NET
    CPP_API --> CPP_SG --> CPP_GR
    CPP_CLI --> CPP_SG
    B_NODE -.->|"Biên dịch"| CPP_API
    B_NODE -.->|"Biên dịch"| CPP_CLI
    B_MAKE -.->|"Biên dịch"| CPP_API
    B_MAKE -.->|"Biên dịch"| CPP_CLI
```

---

### 2.2. Flowchart phân giải Binary C++ đa nền tảng (`resolveEnginePath`)

```mermaid
flowchart TD
    S(["Gọi resolveEnginePath()"]) --> E1{"Có process.env.ENGINE_PATH\nhoặc SUDOKU_ENGINE_PATH?"}
    E1 -- "Có" --> E2["resolved = path.resolve(customPath)"]
    E2 --> E3{"isExistingFile(resolved)\nstatSync(resolved).isFile()?"}
    E3 -- "True" --> R1(["Trả về resolved"])
    E3 -- "False" --> P1
    E1 -- "Không" --> P1{"process.platform === 'win32'?"}

    P1 -- "win32" --> W1["candidates = [\n  'sudoku_engine.exe',\n  'sudoku_engine'\n]"]
    P1 -- "linux / darwin / other" --> U1["candidates = [\n  'sudoku_engine',\n  'sudoku_engine.exe'\n]"]

    W1 --> L1["Duyệt từng name trong candidates\ncandidatePath = path.join(BUILD_DIR, name)"]
    U1 --> L1
    L1 --> C1{"isExistingFile(candidatePath)?"}
    C1 -- "True" --> R2(["Trả về candidatePath"])
    C1 -- "False (còn phần tử)" --> L1
    C1 -- "False (hết danh sách)" --> R3(["Trả về null -> Báo ENGINE_MISSING_MSG"])
```

---

### 2.3. Sequence Diagram: Chế độ Batch (`/api/validate`, `/api/solve`)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend (app.js)
    participant GW as Node.js Gateway (server.js)
    participant CPP as C++ Engine (--validate / --solve)

    FE->>GW: POST /api/solve { grid: [81 ints] }
    GW->>GW: readRequestBody(req, 65536)
    alt Payload > 64KB hoặc JSON/grid không hợp lệ
        GW-->>FE: HTTP 400 / 500 { error }
    else Hợp lệ
        GW->>GW: resolveEnginePath()
        alt Không tìm thấy binary
            GW-->>FE: HTTP 500 { error: ENGINE_MISSING_MSG }
        else Có binary
            GW->>CPP: spawn(enginePath, ['--solve'], stdio: pipe)
            GW->>CPP: stdin.write(grid.join(' ') + '\n') & stdin.end()
            CPP->>CPP: SudokuGraph::solveWithTrace()
            CPP-->>GW: stdout (1 JSON object) + exit code 0
            GW->>GW: JSON.parse(stdout)
            GW-->>FE: HTTP 200 JSON { valid, conflicts, solved, initialGrid, finalGrid, stats, events }
        end
    end
```

---

### 2.4. Sequence Diagram: Chế độ Streaming SSE (`/api/solve/stream`)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend (app.js)
    participant GW as Node.js Gateway (server.js)
    participant CPP as C++ Engine (--stream)

    FE->>GW: POST /api/solve/stream { grid: [81 ints] } (AbortController)
    GW->>GW: readRequestBody() + parseGridPayload() + resolveEnginePath()
    GW-->>FE: HTTP 200 (Content-Type: text/event-stream; charset=utf-8)
    GW->>CPP: spawn(enginePath, ['--stream'], stdio: pipe)
    GW->>CPP: stdin.write(grid.join(' ') + '\n') & stdin.end()

    CPP-->>GW: {"kind":"meta",...}\n (std::flush)
    GW-->>FE: event: meta\ndata: {...}\n\n

    loop Mỗi bước backtrackWithTrace (tối đa maxEvents = 50000)
        CPP-->>GW: {"kind":"event","event":{...}}\n (std::flush)
        GW-->>FE: event: step\ndata: {...}\n\n
    end

    CPP-->>GW: {"kind":"summary",...}\n (std::flush)
    GW-->>FE: event: summary\ndata: {...}\n\n

    alt Client ngắt kết nối sớm (req 'close')
        FE-xGW: streamAbort.abort()
        GW->>CPP: child.kill('SIGTERM')
    else Lỗi spawn tiến trình con (child 'error')
        CPP-->>GW: Error (ENOENT / EACCES / ENOEXEC)
        GW-->>FE: event: error\ndata: { error }\n\nevent: done\ndata: {}\n\n
    else Tiến trình con đóng (close)
        CPP-->>GW: exit code (0 hoặc != 0)
        opt code !== 0
            GW-->>FE: event: error\ndata: { error: stderr || exit code }\n\n
        end
        GW-->>FE: event: done\ndata: {}\n\n
    end
```

---

### 2.5. State Machine của Frontend (`public/app.js`)

```mermaid
stateDiagram-v2
    [*] --> GameMode: Khởi tạo / newGame() / loadGrid(grid, true)
    GameMode --> GameMode: Nhập số / Note / Undo / Hint / Timer
    GameMode --> ReplayMode: Bấm "Giải" (mode='replay') -> snapshotPlayerBoard()
    GameMode --> StreamingMode: Bấm "Giải" (mode='stream') -> snapshotPlayerBoard()

    StreamingMode --> ReplayMode: Nhận SSE 'done' -> solvedComplete=true
    StreamingMode --> GameMode: Hủy stream / exitReplay()

    ReplayMode --> ReplayMode: Play/Pause, Next, Prev, Slider, Speed
    ReplayMode --> GameMode: Bấm "Về ván chơi" -> exitReplay() (khôi phục playerSnapshot)
```

---

## 3. Đặc tả chi tiết Backend — Tầng 1: Node.js Gateway (`server.js`)

### 3.1. Hằng số & Cấu hình
- `PORT = Number(process.env.PORT || 3000)`
- `HOST = process.env.HOST || '127.0.0.1'`
- `BUILD_DIR = path.join(__dirname, 'build')`
- `PUBLIC_DIR = path.join(__dirname, 'public')`
- `ENGINE_MISSING_MSG = 'C++ engine binary not found. Run \`npm run build:engine\` (or \`make\`) first.'`
- `MIME_TYPES`: hỗ trợ `.html`, `.css`, `.js`, `.json` (`utf-8`), `.svg`, `.png`, `.ico`; mặc định `application/octet-stream`.

### 3.2. Các hàm lõi & Cơ chế an toàn

1. **`isExistingFile(filePath)`**
   - Gọi `fs.statSync(filePath).isFile()` trong `try/catch`; trả `false` nếu lỗi hoặc đường dẫn là thư mục.
2. **`resolveEnginePath()`**
   - Kiểm tra `process.env.ENGINE_PATH || process.env.SUDOKU_ENGINE_PATH` -> `path.resolve(customPath)`.
   - Nếu không có hoặc không hợp lệ, duyệt mảng ứng viên trong `BUILD_DIR`:
     - `win32`: `['sudoku_engine.exe', 'sudoku_engine']`
     - Khác (`linux`, `darwin`, ...): `['sudoku_engine', 'sudoku_engine.exe']`
   - Thực thi **động trên từng request**, cho phép build lại binary mà không cần restart Node.js server.
3. **`readRequestBody(req, maxBytes = 64 * 1024)`**
   - Tích lũy `Buffer` chunks; nếu `size > maxBytes` thì reject Error `'Request body too large'` và gọi `req.destroy()` ngay lập tức.
4. **`parseGridPayload(rawBody)`**
   - `JSON.parse(rawBody)`; kiểm tra `Array.isArray(parsed.grid)` và `parsed.grid.length === 81`.
   - Ép kiểu `Number(parsed.grid[i])`, yêu cầu `Number.isInteger(val) && val >= 0 && val <= 9`.
5. **`runEngineOnce(mode, grid)`**
   - Dùng cho `validate` và `solve`.
   - `spawn(enginePath, ['--' + mode], { stdio: ['pipe', 'pipe', 'pipe'] })`.
   - Ghi `grid.join(' ') + '\n'` vào `child.stdin` rồi `end()`.
   - Khi `close`: nếu `code !== 0` reject bằng `stderr.trim()` hoặc exit code; ngược lại `JSON.parse(stdout)`.
6. **`handleStreamSolve(req, res, grid)`**
   - Trả HTTP 200 với headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`.
   - Dùng `readline.createInterface({ input: child.stdout, crlfDelay: Infinity })` đọc từng dòng NDJSON:
     - `msg.kind === 'meta'` -> `event: meta\ndata: <JSON>\n\n`
     - `msg.kind === 'event'` -> `event: step\ndata: <JSON(msg.event)>\n\n`
     - `msg.kind === 'summary'` -> `event: summary\ndata: <JSON>\n\n`
   - Xử lý vòng đời:
     - `req.on('close')`: đặt `closed = true`, gọi `child.kill('SIGTERM')` nếu chưa killed.
     - `child.on('error', err)`: gửi `event: error` + `event: done` và đóng `res`.
     - `child.on('close', code)`: nếu `code !== 0` gửi `event: error`, sau đó gửi `event: done` và `res.end()`.
7. **`serveStatic(req, res, pathname)`**
   - `relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')`.
   - `resolved = path.resolve(PUBLIC_DIR, relPath)`.
   - Chặn Path Traversal: nếu `!resolved.startsWith(PUBLIC_DIR)` -> HTTP `403 Forbidden`.

### 3.3. Đặc tả Contract các HTTP Endpoints

| Endpoint | Method | Request Body | Response Schema |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | — | `{ ok: boolean, engine: string, platform: string, enginePath: string \| null }` |
| `/api/validate` | `POST` | `{ grid: number[81] }` | `{ valid: boolean, conflicts: number[], candidateMasks: number[81], givenCount: number, emptyCount: number, vertices: 81, edges: 810 }` |
| `/api/solve` | `POST` | `{ grid: number[81] }` | `{ valid: boolean, conflicts: number[], solved: boolean, initialGrid: number[81], finalGrid: number[81], stats: SolveStats, events: SolveEvent[] }` |
| `/api/solve/stream` | `POST` | `{ grid: number[81] }` | SSE stream: `meta`, `step` (payload = `SolveEvent`), `summary` (`{ kind, solved, finalGrid, stats }`), `error`, `done` |

---

## 4. Đặc tả chi tiết Backend — Tầng 2: Hệ thống Build đa nền tảng

### 4.1. `scripts/build-engine.js` (`npm run build:engine`)
- **Phụ thuộc:** Thuần Node.js built-ins (`fs`, `path`, `child_process`).
- **`CXX_FLAGS`:** `['-std=c++17', '-O2', '-Wall', '-Wextra']`.
- **`EXE_EXT`:** `process.platform === 'win32' ? '.exe' : ''`.
- **`findCompiler()`:** Kiểm tra `process.env.CXX` nếu có; ngược lại thử tuần tự `['g++', 'clang++', 'c++']` bằng `spawnSync(cmd, ['--version'], { stdio: 'ignore' })` đến khi `status === 0`.
- **`compileTarget(compiler, sources, outputRelPath)`:** Tạo `build/` qua `fs.mkdirSync(BUILD_DIR, { recursive: true })`, gọi `spawnSync` biên dịch:
  1. `api_main.cpp`, `SudokuGraph.cpp`, `Graph.cpp` -> `build/sudoku_engine[.exe]`
  2. `main.cpp`, `SudokuGraph.cpp`, `Graph.cpp` -> `sudoku[.exe]`

### 4.2. `Makefile`
- Kiểm tra `ifeq ($(OS),Windows_NT)`:
  - **Windows:** `EXE := .exe`, `MKDIR_BUILD := if not exist build mkdir build`, `CLEAN_CMD := if exist build rmdir /s /q build & if exist sudoku.exe del /q sudoku.exe & if exist sudoku del /q sudoku`.
  - **POSIX (Linux/macOS):** `EXE :=`, `MKDIR_BUILD := mkdir -p build`, `CLEAN_CMD := rm -rf build sudoku sudoku.exe`.
- Target `all: $(ENGINE_BIN) $(CLI_BIN)` với `ENGINE_BIN := build/sudoku_engine$(EXE)` và `CLI_BIN := sudoku$(EXE)`.

---

## 5. Đặc tả chi tiết Backend — Tầng 3: C++17 Core Engine

### 5.1. Lớp `Graph` (`Graph.h`, `Graph.cpp`)
- **Thuộc tính private:**
  - `int n`: số đỉnh.
  - `std::vector<std::vector<int>> adj`: danh sách kề.
  - `std::vector<std::vector<bool>> mat`: ma trận kề `n x n`.
- **Phương thức:**
  - `explicit Graph(int n = 0)`: cấp phát `adj(n)` và `mat(n, vector<bool>(n, false))`.
  - `void addEdge(int u, int v)`: kiểm tra `u == v || mat[u][v]`; thêm cạnh vô hướng vào cả `mat` và `adj`. Độ phức tạp **O(1)**.
  - `bool hasEdge(int u, int v) const`: trả `mat[u][v]` trong **O(1)**.
  - `const std::vector<int>& neighbors(int u) const`: trả tham chiếu hằng tới `adj[u]`.

### 5.2. Lớp `SudokuGraph` (`SudokuGraph.h`, `SudokuGraph.cpp`)

#### Hằng số & Cấu trúc dữ liệu
- `static constexpr int N = 9`, `BOX = 3`, `CELLS = 81`.
- `Graph g`: đồ thị 81 đỉnh, 810 cạnh (mỗi đỉnh bậc 20).
- `std::vector<int> color`: kích thước 81, `0` = chưa tô, `1..9` = đã tô.
- `std::vector<std::array<int, 10>> used`: `used[v][c]` là số đỉnh kề của `v` đang mang màu `c` (`c = 1..9`).
- `long long stepCount`: bộ đếm số lần thử gán màu (`assign`).

#### Struct `SolveEvent`
| Trường | Kiểu | Ý nghĩa |
| :--- | :--- | :--- |
| `seq` | `long long` | Số thứ tự sự kiện (bắt đầu từ 1) |
| `type` | `std::string` | `"assign"`, `"deadend"`, `"unassign"`, `"solved"` |
| `vertex` | `int` | Chỉ số đỉnh `0..80` (`-1` nếu `type == "solved"`) |
| `value` | `int` | Màu được gán `1..9` (nếu `"assign"`), `0` với các loại khác |
| `prevValue` | `int` | Màu cũ trước khi gỡ (chỉ dùng cho `"unassign"`) |
| `candidateMask` | `int` | Bitmask các màu khả dụng tại thời điểm xét |
| `candidateCount` | `int` | `popcount(candidateMask)` |
| `depth` | `int` | Độ sâu đệ quy hiện tại (gốc = `0`) |
| `stepCount` | `long long` | Giá trị `stepCount` tích lũy tại sự kiện |

#### Struct `SolveStats`
| Trường | Kiểu | Ý nghĩa |
| :--- | :--- | :--- |
| `valid` | `bool` | Bảng đầu vào không có 2 đỉnh kề cùng màu |
| `solved` | `bool` | Tìm thấy lời giải hợp lệ cho cả 81 đỉnh |
| `totalSteps` | `long long` | Tổng số bước thử (`stepCount`) |
| `assignCount` | `long long` | Tổng số sự kiện `"assign"` |
| `unassignCount` | `long long` | Tổng số sự kiện `"unassign"` (backtrack) |
| `deadEndCount` | `long long` | Tổng số lần gặp ngõ cụt (`mask == 0`) |
| `totalEvents` | `long long` | Tổng số sự kiện phát sinh thực tế |
| `traceTruncated` | `bool` | `true` nếu `totalEvents > maxEvents` |
| `maxDepth` | `int` | Độ sâu đệ quy cực đại đạt được |
| `givenCount` | `int` | Số ô cho sẵn ban đầu |
| `emptyCount` | `int` | Số ô trống ban đầu (`81 - givenCount`) |
| `vertices` | `int` | `81` |
| `edges` | `int` | `810` |
| `elapsedMs` | `double` | Thời gian giải (ms) đo bằng `std::chrono::steady_clock` |

#### Chi tiết thuật toán
- **`buildGraph()`**: Duyệt cặp `0 <= u < v < 81`, nối cạnh nếu cùng hàng (`u/9 == v/9`), cùng cột (`u%9 == v%9`), hoặc cùng khối 3×3 (`(r1/3 == r2/3) && (c1/3 == c2/3)`).
- **`assign(v, c)` / `unassign(v)`**: Cập nhật `color[v]` và đồng bộ `used[u][c]` trên toàn bộ 20 đỉnh kề `u` trong **O(20) = O(1)**.
- **`availableMask(v)`**: Duyệt `c = 1..9`, bật bit `(1 << c)` nếu `used[v][c] == 0`.
- **`pickVertex()` (DSATUR / MRV)**: Duyệt `v = 0..80` với `color[v] == 0`, chọn `v` có `popcount(availableMask(v))` nhỏ nhất; ngắt sớm (`break`) khi `cnt <= 1`. Trả về `-1` nếu mọi đỉnh đã tô.
- **`backtrackWithTrace(depth, onEvent, stats, maxEvents)`**:
  1. Cập nhật `stats.maxDepth = max(stats.maxDepth, depth)`.
  2. Gọi `v = pickVertex()`. Nếu `v == -1`: phát sự kiện `"solved"` (nếu `totalEvents <= maxEvents`), trả `true`.
  3. Tính `mask = availableMask(v)`. Nếu `mask == 0`: tăng `deadEndCount`, phát `"deadend"`, trả `false`.
  4. Với mỗi `c = 1..9` thỏa `(mask & (1 << c))`:
     - Tăng `stepCount`, `assignCount`, gọi `assign(v, c)`, phát `"assign"`.
     - Đệ quy `backtrackWithTrace(depth + 1, ...)`. Nếu `true` -> trả `true`.
     - Gọi `unassign(v)`, tăng `unassignCount`, phát `"unassign"`.
  5. Trả `false`.

### 5.3. Entrypoint `api_main.cpp` & `main.cpp`
- **`api_main.cpp`**:
  - Tham số CLI: `--validate`, `--solve` (mặc định), `--stream`, `--max-events=<N>` (mặc định `50000`).
  - Đọc 81 số nguyên từ `std::cin`. Nếu thiếu hoặc ngoài `[0, 9]`, ghi JSON lỗi ra `std::cerr` và `return 1`.
  - Xuất JSON thủ công qua `std::ostream` (không phụ thuộc thư viện JSON bên ngoài); chế độ `--stream` gọi `std::flush` sau mỗi dòng.
- **`main.cpp`**:
  - Đọc 81 số từ `std::cin`, gọi `sudoku.solve()`, in lưới 9×9 và `So buoc to mau: <steps>` hoặc `"Khong co loi giai"`.

---

## 6. Đặc tả chi tiết Frontend SPA (`public/`)

### 6.1. Cấu trúc trạng thái (`state` trong `public/app.js`)
- **Dữ liệu bảng:** `initialGrid[81]`, `currentGrid[81]`, `candidateMasks[81]`, `conflicts[]`, `selectedCell`.
- **Điều khiển giải & Trace:** `mode` (`'replay' | 'stream'`), `events[]`, `stats`, `cursor`, `isPlaying`, `isStreaming`, `playTimer`, `streamAbort` (`AbortController`), `solvedComplete`.
- **Hiển thị:** `showCandidates` (mặc định `false`), `showPeers` (mặc định `true`), `showGraph` (mặc định `true`).
- **Chế độ chơi (`gameMode`):** `solution[81]`, `notes` (`81` `Set`), `noteMode`, `undoStack[]`, `errors`, `playerSnapshot`, `elapsedMs`, `timerStartedAt`, `timerId`.

### 6.2. Các phân hệ chức năng chính trong `public/app.js`
1. **Trực quan hóa đồ thị & Lưới (`initGridDOM`, `drawEdges`, `renderBoard`)**:
   - Tạo 81 `div.cell` với `data-vertex`, `data-row`, `data-col`.
   - `drawEdges(v)`: Vẽ các đường nối SVG (`svg#graphOverlay`) từ đỉnh `v` đến 20 đỉnh kề (`arePeers(u, v)`).
   - `computeCandidateMask(grid, v)` & `popcount(x)`: Tính bitmask ứng viên phía client để hiển thị tức thì khi người dùng chỉnh bảng hoặc bật `chkCandidates`.
2. **Phát lại & Streaming (`runReplaySolve`, `runStreamSolve`, `handleStreamMessage`, `applyCursor`)**:
   - `runReplaySolve()`: Gọi `POST /api/solve`, lưu `events`, `stats`, đưa `cursor = 0` và chạy `startPlayback()`.
   - `runStreamSolve()`: Dùng `fetch('/api/solve/stream', { signal: streamAbort.signal })`, đọc `response.body.getReader()` + `TextDecoder`, tách các block SSE `\n\n`, gom render qua `requestAnimationFrame` (`scheduleStreamRender()`) để tránh nghẽn UI khi tốc độ event cao.
   - `applyCursor(targetCursor)`: Tua tiến/lùi trạng thái `currentGrid` từ `0` đến `targetCursor` dựa trên `assign` và `unassign`.
3. **Phân tích & Biểu đồ (`renderKPIs`, `renderStepInspector`, `renderDepthChart`, `renderTraceLog`)**:
   - `renderDepthChart()`: Vẽ biểu đồ đường độ sâu đệ quy (`depth`) theo thời gian trên `<canvas id="depthChart">`.
   - `renderStepInspector(ev)`: Hiển thị đỉnh đang xét `(r, c)`, hành động (`assign`/`unassign`/`deadend`/`solved`), độ sâu và tập ứng viên từ `ev.candidateMask`.
4. **Chế độ chơi (`newGame`, `pickPuzzle`, `placeDigit`, `undo`, `useHint`, `snapshotPlayerBoard`, `exitReplay`)**:
   - `useHint()`: Dùng `computeCandidateMask` tìm ô trống có ít ứng viên nhất (MRV), gọi `POST /api/solve` nếu chưa có `solution` để điền giá trị đúng.
   - `snapshotPlayerBoard()` / `exitReplay()`: Lưu toàn bộ `currentGrid`, `notes`, `undoStack`, `errors`, `elapsedMs` trước khi chạy Replay/Stream để người dùng có thể quay lại ván đang chơi bất kỳ lúc nào.
