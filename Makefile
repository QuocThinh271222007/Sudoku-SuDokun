CXX := g++
CXXFLAGS := -std=c++17 -O2 -Wall -Wextra

all: build/sudoku_engine sudoku

build/sudoku_engine: api_main.cpp SudokuGraph.cpp Graph.cpp SudokuGenerator.cpp SudokuGraph.h Graph.h SudokuGenerator.h
	@mkdir -p build
	$(CXX) $(CXXFLAGS) api_main.cpp SudokuGraph.cpp Graph.cpp SudokuGenerator.cpp -o build/sudoku_engine

sudoku: main.cpp SudokuGraph.cpp Graph.cpp SudokuGraph.h Graph.h
	$(CXX) $(CXXFLAGS) main.cpp SudokuGraph.cpp Graph.cpp -o sudoku

clean:
	rm -rf build sudoku

.PHONY: all clean