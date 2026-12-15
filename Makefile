CXX := g++
CXXFLAGS := -std=c++17 -O2 -Wall -Wextra

ifeq ($(OS),Windows_NT)
	EXE := .exe
	MKDIR_BUILD := if not exist build mkdir build
	CLEAN_CMD := if exist build rmdir /s /q build & if exist sudoku.exe del /q sudoku.exe & if exist sudoku del /q sudoku
else
	EXE :=
	MKDIR_BUILD := mkdir -p build
	CLEAN_CMD := rm -rf build sudoku sudoku.exe
endif

ENGINE_BIN := build/sudoku_engine$(EXE)
CLI_BIN := sudoku$(EXE)

all: $(ENGINE_BIN) $(CLI_BIN)

$(ENGINE_BIN): api_main.cpp SudokuGraph.cpp Graph.cpp SudokuGraph.h Graph.h
	@$(MKDIR_BUILD)
	$(CXX) $(CXXFLAGS) api_main.cpp SudokuGraph.cpp Graph.cpp -o $(ENGINE_BIN)

$(CLI_BIN): main.cpp SudokuGraph.cpp Graph.cpp SudokuGraph.h Graph.h
	$(CXX) $(CXXFLAGS) main.cpp SudokuGraph.cpp Graph.cpp -o $(CLI_BIN)

clean:
	$(CLEAN_CMD)

.PHONY: all clean
