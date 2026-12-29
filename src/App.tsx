import {
  BACKGROUND_COLOR,
  DEFAULT_BOARD_SIZE,
  generateUniquePuzzle,
  SlitherlinkBoard,
  SlitherlinkBoardHelper,
  SOLUTION_INSIDE_COLOR,
  SOLUTION_LINE_COLOR,
  UNKNOWN_SQUARE,
} from "../common";
import { SlitherlinkBoardSvg, VIEWBOX_SIZE } from "./SlitherlinkBoardSvg";
import { useEffect, useState } from "react";
import styled from "@emotion/styled";

export enum MoveKind {
  Square = "Square",
  HorEdge = "HorEdge",
  VertEdge = "VertEdge",
}

export interface Move {
  kind: MoveKind;
  row: number;
  col: number;
  fromValue: number | null;
  toValue: number;
}

export const MOVE_HISTORY_STORAGE_KEY = "slitherlink-move-history";

type StoredMoveHistory = { seed: string; moveHistory: Move[] };

const isMove = (value: unknown): value is Move => {
  if (typeof value !== "object" || value === null) return false;
  const move = value as Record<string, unknown>;
  return (
    typeof move.row === "number" &&
    typeof move.col === "number" &&
    (move.fromValue === null || typeof move.fromValue === "number") &&
    typeof move.toValue === "number" &&
    (move.kind === MoveKind.Square || move.kind === MoveKind.HorEdge || move.kind === MoveKind.VertEdge)
  );
};

export const loadMoveHistory = (seed: string): Move[] => {
  try {
    const stored = window.localStorage.getItem(MOVE_HISTORY_STORAGE_KEY);
    if (stored === null) return [];
    const parsed = JSON.parse(stored) as unknown;
    if (typeof parsed !== "object" || parsed === null) {
      window.localStorage.removeItem(MOVE_HISTORY_STORAGE_KEY);
      return [];
    }
    const storedValue = parsed as Partial<StoredMoveHistory>;
    if (
      storedValue.seed !== seed ||
      !Array.isArray(storedValue.moveHistory) ||
      !storedValue.moveHistory.every(isMove)
    ) {
      window.localStorage.removeItem(MOVE_HISTORY_STORAGE_KEY);
      return [];
    }
    return storedValue.moveHistory;
  } catch {
    window.localStorage.removeItem(MOVE_HISTORY_STORAGE_KEY);
    return [];
  }
};

const setMoveValue = (board: SlitherlinkBoard, move: Move, value: number): void => {
  if (move.kind === MoveKind.Square) {
    board.squares[move.row][move.col] = value;
  } else if (move.kind === MoveKind.HorEdge) {
    board.horEdges[move.row][move.col] = value;
  } else {
    board.vertEdges[move.row][move.col] = value;
  }
};

export const createBoardFromMoveHistory = (moveHistory: Move[]): SlitherlinkBoard => {
  const board = new SlitherlinkBoard(DEFAULT_BOARD_SIZE, DEFAULT_BOARD_SIZE);
  for (const move of moveHistory) {
    setMoveValue(board, move, move.toValue);
  }
  return board;
};

export const getMove = (previous: SlitherlinkBoard, next: SlitherlinkBoard): Move | null => {
  for (let row = 0; row < previous.squares.length; row++) {
    for (let col = 0; col < previous.squares[row].length; col++) {
      if (previous.squares[row][col] !== next.squares[row][col]) {
        return {
          kind: MoveKind.Square,
          row,
          col,
          fromValue: previous.squares[row][col],
          toValue: next.squares[row][col],
        };
      }
    }
  }

  for (let row = 0; row < previous.horEdges.length; row++) {
    for (let col = 0; col < previous.horEdges[row].length; col++) {
      if (previous.horEdges[row][col] !== next.horEdges[row][col]) {
        return {
          kind: MoveKind.HorEdge,
          row,
          col,
          fromValue: previous.horEdges[row][col],
          toValue: next.horEdges[row][col],
        };
      }
    }
  }

  for (let row = 0; row < previous.vertEdges.length; row++) {
    for (let col = 0; col < previous.vertEdges[row].length; col++) {
      if (previous.vertEdges[row][col] !== next.vertEdges[row][col]) {
        return {
          kind: MoveKind.VertEdge,
          row,
          col,
          fromValue: previous.vertEdges[row][col],
          toValue: next.vertEdges[row][col],
        };
      }
    }
  }

  return null;
};

const createSeed = (): string =>
  Math.floor(Math.random() * 0x10000)
    .toString(16)
    .padStart(4, "0");

export const getOrCreateSeed = (): string => {
  const url = new URL(window.location.href);
  const existingSeed = url.searchParams.get("seed");
  if (existingSeed) return existingSeed;

  const seed = createSeed();
  url.searchParams.set("seed", seed);
  window.history.replaceState(window.history.state, "", url.toString());
  return seed;
};

const StyledApp = styled.main`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  min-height: 100vh;
  padding: 16px;
  background: #f5f1e8;
`;

const StyledBoardColumn = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 100%;
  max-width: ${VIEWBOX_SIZE}px;
`;

const StyledActionButton = styled.button`
  padding: 8px 16px;
  border: 1px solid #2b2b2b;
  border-radius: 4px;
  background: #ffffff;
  cursor: pointer;
  font-size: 16px;
  -webkit-user-select: none;
  user-select: none;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;

const StyledButtonRow = styled.div`
  display: flex;
  gap: 8px;
`;

const StyledSolutionBoard = styled.div`
  width: 20%;
  pointer-events: none;
`;

export function App() {
  const [seed] = useState(() => getOrCreateSeed());
  const [puzzle] = useState(() => generateUniquePuzzle(seed));
  const [moveHistory, setMoveHistory] = useState<Move[]>(() => loadMoveHistory(seed));
  const [board, setBoard] = useState(() => createBoardFromMoveHistory(moveHistory));
  const [showSolution, setShowSolution] = useState(false);

  useEffect(() => {
    window.localStorage.setItem(MOVE_HISTORY_STORAGE_KEY, JSON.stringify({ seed, moveHistory }));
  }, [seed, moveHistory]);

  const solutionBoard = SlitherlinkBoardHelper.createSolutionBoard(puzzle.solution);
  const solutionClues = puzzle.solution.map((row) => row.map(() => -1));

  const handleBoardChange = (nextBoard: SlitherlinkBoard): void => {
    const move = getMove(board, nextBoard);
    if (move) {
      setMoveHistory((history) => [...history, move]);
    }
    setBoard(nextBoard);
  };

  const handleUndo = (): void => {
    const lastMove = moveHistory[moveHistory.length - 1];
    if (lastMove === undefined) return;

    const previousBoard = board.clone();
    const previousValue = lastMove.fromValue ?? (lastMove.kind === MoveKind.Square ? UNKNOWN_SQUARE : 0);
    setMoveValue(previousBoard, lastMove, previousValue);

    setBoard(previousBoard);
    setMoveHistory(moveHistory.slice(0, -1));
  };

  const handleClear = (): void => {
    setBoard(new SlitherlinkBoard(DEFAULT_BOARD_SIZE, DEFAULT_BOARD_SIZE));
    setMoveHistory([]);
  };

  const handleNewPuzzle = (): void => {
    let newSeed = createSeed();
    while (newSeed === seed) {
      newSeed = createSeed();
    }

    window.localStorage.removeItem(MOVE_HISTORY_STORAGE_KEY);
    const url = new URL(window.location.href);
    url.searchParams.set("seed", newSeed);
    window.location.assign(url.toString());
  };

  return (
    <StyledApp>
      <StyledBoardColumn>
        <SlitherlinkBoardSvg board={board} clues={puzzle.clues} onBoardChange={handleBoardChange} />
        <StyledButtonRow>
          <StyledActionButton type="button" onClick={() => setShowSolution(true)}>
            Show solution
          </StyledActionButton>
          <StyledActionButton type="button" onClick={handleUndo} disabled={moveHistory.length === 0}>
            Undo
          </StyledActionButton>
          <StyledActionButton type="button" onClick={handleClear} disabled={moveHistory.length === 0}>
            Clear
          </StyledActionButton>
          <StyledActionButton type="button" onClick={handleNewPuzzle}>
            New puzzle
          </StyledActionButton>
        </StyledButtonRow>
        {showSolution ? (
          <StyledSolutionBoard data-solution-board="true">
            <SlitherlinkBoardSvg
              board={solutionBoard}
              clues={solutionClues}
              options={{
                outsideColor: BACKGROUND_COLOR,
                insideColor: SOLUTION_INSIDE_COLOR,
                connectedDotColor: SOLUTION_LINE_COLOR,
                unconnectedDotColor: SOLUTION_LINE_COLOR,
                lineColor: SOLUTION_LINE_COLOR,
                crossColor: SOLUTION_LINE_COLOR,
              }}
            />
          </StyledSolutionBoard>
        ) : null}
      </StyledBoardColumn>
    </StyledApp>
  );
}
