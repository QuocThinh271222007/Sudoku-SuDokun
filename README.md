# Sudoku-SuDokun — Giải Sudoku bằng thuật toán tô màu đồ thị

Đồ án môn Lý thuyết đồ thị: giải Sudoku 3×3, 6×6 và 9×9 bằng cách đưa về bài toán **tô màu đồ thị**, dùng **quay lui (backtracking)** kết hợp heuristic **DSATUR**. Lõi thuật toán viết bằng C++17; kèm một web app (Node.js) để trực quan hóa quá trình tô màu từng bước.

![Giao diện web đang phát lại quá trình tô màu DSATUR](docs/images/demo-solving.png)

## Cấp độ

| Cấp độ | Bảng | Khối | Số màu | Đỉnh | Bậc mỗi đỉnh | Cạnh |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Dễ | 3×3 | 1×3 (trùng với hàng) | 3 | 9 | 4 | 18 |
| Bình thường | 6×6 | 2×3 | 6 | 36 | 12 | 216 |
| Khó | 9×9 | 3×3 | 9 | 81 | 20 | 810 |

## Ý tưởng

Bảng dưới mô tả cho cỡ 9×9; các cỡ khác làm tương tự với `N` màu.

| Sudoku | Đồ thị |
| :--- | :--- |
| 81 ô | 81 đỉnh, đỉnh `id = hàng * 9 + cột` |
| Hai ô cùng hàng / cùng cột / cùng khối 3×3 | Hai đỉnh kề nhau (mỗi đỉnh bậc 20, tổng 810 cạnh) |
| Chữ số 1..9 | 9 màu |
| Ô cho sẵn | Đỉnh được tô màu trước |
| Lời giải | Một cách tô 9 màu hợp lệ: hai đỉnh kề không cùng màu |

**Thuật toán** (`SudokuGraph::backtrack`):

1. Kiểm tra các ô cho sẵn không mâu thuẫn (không có hai đỉnh kề cùng màu).
2. Chọn đỉnh chưa tô có **độ bão hòa lớn nhất**, tức là còn ít màu khả dụng nhất (DSATUR).
3. Lần lượt thử từng màu khả dụng cho đỉnh đó rồi đệ quy.
4. Nếu gặp đỉnh không còn màu nào thì **quay lui**: xóa màu vừa tô và thử màu tiếp theo.
5. Dừng khi mọi đỉnh đã được tô.

Mỗi đỉnh lưu `used[v][c]` = số láng giềng đang mang màu `c`, nên tô và xóa màu chỉ tốn O(bậc của đỉnh), tối đa 20, còn lấy tập màu khả dụng tốn O(N).

## Cấu trúc thư mục

```
engine/
  include/
    Graph.h                Đồ thị vô hướng (danh sách kề + ma trận kề)
    SudokuGraph.h          Khai báo mô hình Sudoku N×N (N = 3, 6, 9), DSATUR + quay lui
    SudokuGenerator.h      Sinh bảng Sudoku N×N ngẫu nhiên có nghiệm duy nhất
    SudokuAdvisor.h        Kiểm tra khả năng giải & gợi ý các bước giải tiếp theo
  src/
    Graph.cpp              Cài đặt Graph
    SudokuGraph.cpp        Cài đặt DSATUR + quay lui + ghi vết từng bước
    SudokuGenerator.cpp    Cài đặt sinh bảng ngẫu nhiên & đếm nghiệm (uniqueness)
    SudokuAdvisor.cpp      Cài đặt kiểm tra giải được & gợi ý nhiều bước DSATUR/MRV
    main.cpp               Chương trình dòng lệnh: đọc N×N số, in lời giải
    api_main.cpp           Engine cho web server (--size, --generate, --check-solvable, --hint, --validate, --solve, --stream)
server/
  index.js                 Khởi chạy HTTP server Node.js
  config.js                Cấu hình cổng, thư mục, MIME types
  routes.js                Điều hướng REST API (/api/*) & static fallback
  engine.js                Tìm binary C++ đa nền tảng & chạy IPC/SSE
  httpUtils.js             Đọc body (<= 64KB), validate payload 9/36/81 số, sendJson
  static.js                Phục vụ tệp tĩnh trong public/ (chống Path Traversal)
public/
  index.html               Giao diện web SPA
  styles.css               Giao diện Sáng/Tối & bố cục responsive
  js/
    main.js                Khởi tạo DOM & gắn sự kiện bàn phím/UI
    state.js               Trạng thái ứng dụng & tham chiếu DOM
    constants.js           Bảng mẫu PRESETS & nhãn sự kiện
    graphMath.js           Hàm toán đồ thị (đỉnh kề, bitmask, popcount, parse, tạo đề)
    api.js                 Gọi REST API & đọc luồng SSE
    render.js              Dựng và vẽ bảng N×N, cạnh SVG, KPI, biểu đồ độ sâu & nhật ký
    playback.js            Điều khiển phát lại (Replay) & Streaming SSE
    game.js                Chế độ chơi (Timer, Undo, Ghi chú, tạo ván mới, kiểm tra thắng)
    advisor.js             Kiểm tra màn chơi hiện tại có giải được không & gợi ý nhiều bước
    importModal.js         Hộp thoại nhập đề trực quan trên bảng 9×9 trống
scripts/build-engine.js    Script build engine đa nền tảng không cần make
Makefile                   Build bằng make
docs/                      Báo cáo kỹ thuật chi tiết
```

## Yêu cầu

- Trình biên dịch C++17: `g++` (MinGW-w64 trên Windows) hoặc `clang++`
- Node.js (chỉ cần cho web demo)

## Cách chạy

### 1. Build

```bash
npm run build:engine
# hoặc: make
```

Lệnh tạo ra `sudoku[.exe]` (bản dòng lệnh) và `build/sudoku_engine[.exe]` (engine cho web).

Hoặc biên dịch tay bản dòng lệnh:

```bash
g++ -std=c++17 -O2 -Iengine/include engine/src/Graph.cpp engine/src/SudokuGraph.cpp engine/src/main.cpp -o sudoku
```

### 2. Chạy bản dòng lệnh

Cú pháp `./sudoku [3|6|9]`, mặc định là 9. Nhập N×N số theo thứ tự từng hàng, `0` là ô trống:

```bash
echo "5 3 0 0 7 0 0 0 0 6 0 0 1 9 5 0 0 0 0 9 8 0 0 0 0 6 0 8 0 0 0 6 0 0 0 3 4 0 0 8 0 3 0 0 1 7 0 0 0 2 0 0 0 6 0 6 0 0 0 0 2 8 0 0 0 0 4 1 9 0 0 5 0 0 0 0 8 0 0 7 9" | ./sudoku
```

Kết quả:

```
5 3 4 6 7 8 9 1 2
6 7 2 1 9 5 3 4 8
1 9 8 3 4 2 5 6 7
8 5 9 7 6 1 4 2 3
4 2 6 8 5 3 7 9 1
7 1 3 9 2 4 8 5 6
9 6 1 5 3 7 2 8 4
2 8 7 4 1 9 6 3 5
3 4 5 2 8 6 1 7 9
So buoc to mau: 51
```

Bảng 3×3:

```bash
echo "0 0 3 2 3 0 0 0 0" | ./sudoku 3
```

### 3. Chạy web demo

```bash
npm start
```

Mở địa chỉ in ra trên terminal (mặc định http://127.0.0.1:3000; nếu cổng bị chiếm và không đặt `PORT`, server tự động chuyển sang cổng trống tiếp theo). Có thể cố định cổng bằng biến môi trường `PORT`.

**Đang giải (bước 25/52):** ô đang tô được tô sáng, các đường nối tới đỉnh kề cùng hàng, cột và khối 3×3. Khung bên phải hiện độ bão hòa DSATUR, tập màu khả dụng và nhật ký từng sự kiện.

![Đang giải: bước 25 trên 52](docs/images/demo-solving.png)

**Đã giải xong:** cả 81 đỉnh được tô màu hợp lệ sau 51 bước, không phải quay lui lần nào.

![Đã giải xong](docs/images/demo-solved.png)

API:

| Phương thức | Đường dẫn | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Kiểm tra engine đã sẵn sàng |
| `POST` | `/api/generate` | Sinh ván Sudoku mới ngẫu nhiên có nghiệm duy nhất (`{ difficulty }`) |
| `POST` | `/api/check-solvable` | Kiểm tra trạng thái bảng hiện tại có còn giải được không (không lộ đáp án) |
| `POST` | `/api/hint` | Gợi ý `count` bước giải tiếp theo từ trạng thái hiện tại (`{ grid, count }`) |
| `POST` | `/api/validate` | Kiểm tra đề có mâu thuẫn không |
| `POST` | `/api/solve` | Giải và trả về kết quả + thống kê |
| `POST` | `/api/solve/stream` | Giải và stream từng bước tô màu (SSE) |

Body của các lệnh `POST`: `{ "grid": [9, 36 hoặc 81 số, 0 = ô trống] }`. Kích thước bảng được suy ra từ số phần tử.

## Tài liệu

Báo cáo kỹ thuật đầy đủ: [`docs/PROJECT_TECHNICAL_REPORT.md`](docs/PROJECT_TECHNICAL_REPORT.md).
