CXX := g++
CXXFLAGS := -std=c++17 -O2 -Wall -Wextra -Iengine/include

ENGINE_HEADERS := engine/include/Graph.h engine/include/SudokuGraph.h engine/include/SudokuGenerator.h engine/include/SudokuAdvisor.h
CORE_SRCS := engine/src/SudokuGraph.cpp engine/src/Graph.cpp
API_EXTRA_SRCS := engine/src/SudokuGenerator.cpp engine/src/SudokuAdvisor.cpp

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

$(ENGINE_BIN): engine/src/api_main.cpp $(CORE_SRCS) $(API_EXTRA_SRCS) $(ENGINE_HEADERS)
	@$(MKDIR_BUILD)
	$(CXX) $(CXXFLAGS) engine/src/api_main.cpp $(API_EXTRA_SRCS) $(CORE_SRCS) -o $(ENGINE_BIN)

$(CLI_BIN): engine/src/main.cpp $(CORE_SRCS) $(ENGINE_HEADERS)
	$(CXX) $(CXXFLAGS) engine/src/main.cpp $(CORE_SRCS) -o $(CLI_BIN)

clean:
	$(CLEAN_CMD)

.PHONY: all clean
