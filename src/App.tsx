import {
  BACKGROUND_COLOR,
  DEFAULT_BOARD_SIZE,
  fillIn,
  generateUniquePuzzle,
  type Move,
  MoveKind,
  pushMove,
  SlitherlinkBoard,
  SlitherlinkBoardHelper,
  SOLUTION_INSIDE_COLOR,
  SOLUTION_LINE_COLOR,
} from "../common";
import { SlitherlinkBoardSvg, VIEWBOX_SIZE } from "./SlitherlinkBoardSvg";
import { useEffect, useState } from "react";
import Checkpoint from "./Checkpoint";
import styled from "@emotion/styled";

export const HISTORY_STORAGE_KEY = "history";

export type History = {
  index: number;
  moveHistory: Move[];
  checkpointIndex: number;
};

type Histories = Record<string, History>;

const isMove = (value: unknown): value is Move => {
  if (typeof value !== "object" || value === null) return false;
  const move = value as Record<string, unknown>;
  return (
    typeof move.row === "number" &&
    typeof move.col === "number" &&
    typeof move.value === "number" &&
    (move.kind === MoveKind.Square || move.kind === MoveKind.HorEdge || move.kind === MoveKind.VertEdge)
  );
};

const isHistory = (value: unknown): value is History => {
  if (typeof value !== "object" || value === null) return false;
  const history = value as Record<string, unknown>;
  return (
    typeof history.index === "number" &&
    Array.isArray(history.moveHistory) &&
    history.moveHistory.every(isMove) &&
    typeof history.checkpointIndex === "number"
  );
};

const loadHistories = (): Histories => {
  try {
    const stored = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (stored === null) return {};
    const parsed = JSON.parse(stored) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      return {};
    }
    const histories: Histories = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!isHistory(value)) {
        window.localStorage.removeItem(HISTORY_STORAGE_KEY);
        return {};
      }
      histories[key] = value;
    }
    return histories;
  } catch {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    return {};
  }
};

export const loadHistory = (seed: string): History => {
  const histories = loadHistories();
  const existing = histories[seed];
  if (existing !== undefined) return existing;

  const maxIndex = Object.values(histories).reduce((max, history) => Math.max(max, history.index), -1);
  const history: History = { index: maxIndex + 1, moveHistory: [], checkpointIndex: -1 };
  histories[seed] = history;
  window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(histories));
  return history;
};

export const saveHistory = (seed: string, history: History): void => {
  const histories = loadHistories();
  histories[seed] = history;
  window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(histories));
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
    setMoveValue(board, move, move.value);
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
          value: next.squares[row][col],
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
          value: next.horEdges[row][col],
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
          value: next.vertEdges[row][col],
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
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: 2px solid hsl(32deg 54% 75%);
  border-radius: 0.25rem;
  background: hsl(32deg 54% 80%);
  color: #444;
  text-decoration: none;
  cursor: pointer;
  font-size: 16px;
  -webkit-user-select: none;
  user-select: none;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;

const StyledActionLink = StyledActionButton.withComponent("a");

const StyledButtonRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
`;

const StyledSolutionBoard = styled.div`
  width: 20%;
  pointer-events: none;
`;

export function App() {
  const [seed] = useState(() => getOrCreateSeed());
  const [puzzle] = useState(() => generateUniquePuzzle(seed));
  const [history, setHistory] = useState<History>(() => loadHistory(seed));
  const [board, setBoard] = useState(() => createBoardFromMoveHistory(history.moveHistory));
  const [showSolution, setShowSolution] = useState(false);
  const { moveHistory, checkpointIndex } = history;
  const canGotoCheckpoint = checkpointIndex >= 0 && checkpointIndex < moveHistory.length - 1;

  useEffect(() => {
    saveHistory(seed, history);
  }, [seed, history]);

  const solutionBoard = SlitherlinkBoardHelper.createSolutionBoard(puzzle.solution);
  const solutionClues = puzzle.solution.map((row) => row.map(() => -1));

  const handleBoardChange = (nextBoard: SlitherlinkBoard): void => {
    const move = getMove(board, nextBoard);
    if (move) {
      setHistory((current) => ({
        ...current,
        moveHistory: pushMove(current.moveHistory, move),
      }));
    }
    setBoard(nextBoard);
  };

  const handleUndo = (): void => {
    if (moveHistory.length === 0) return;

    // Moves only store their new value, so reconstruct the previous board by
    // starting empty and replaying the history without the last move.
    const previousMoveHistory = moveHistory.slice(0, -1);
    setBoard(createBoardFromMoveHistory(previousMoveHistory));
    setHistory((current) => ({
      ...current,
      moveHistory: previousMoveHistory,
      checkpointIndex: current.checkpointIndex >= previousMoveHistory.length ? -1 : current.checkpointIndex,
    }));
  };

  const handleClear = (): void => {
    setBoard(new SlitherlinkBoard(DEFAULT_BOARD_SIZE, DEFAULT_BOARD_SIZE));
    setHistory((current) => ({ ...current, moveHistory: [], checkpointIndex: -1 }));
  };

  const handleFillIn = (): void => {
    const fillMoves = fillIn(board);
    if (fillMoves.length === 0) return;

    const nextMoveHistory = fillMoves.reduce((result, move) => pushMove(result, move), moveHistory);
    setBoard(createBoardFromMoveHistory(nextMoveHistory));
    setHistory((current) => ({ ...current, moveHistory: nextMoveHistory }));
  };

  const handleSaveCheckpoint = (): void => {
    if (moveHistory.length === 0) return;
    setHistory((current) => ({ ...current, checkpointIndex: current.moveHistory.length - 1 }));
  };

  const handleGotoCheckpoint = (): void => {
    if (!canGotoCheckpoint) return;

    const checkpointHistory = moveHistory.slice(0, checkpointIndex + 1);
    setBoard(createBoardFromMoveHistory(checkpointHistory));
    setHistory((current) => ({ ...current, moveHistory: checkpointHistory }));
  };

  const handleNewPuzzle = (): void => {
    let newSeed = createSeed();
    while (newSeed === seed) {
      newSeed = createSeed();
    }

    loadHistory(newSeed);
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
          <StyledActionButton type="button" onClick={handleFillIn}>
            Fill in
          </StyledActionButton>
          <StyledActionButton type="button" onClick={handleSaveCheckpoint} disabled={moveHistory.length === 0}>
            Save <Checkpoint size={20} />
          </StyledActionButton>
          <StyledActionButton
            type="button"
            onClick={handleGotoCheckpoint}
            disabled={!canGotoCheckpoint}
          >
            Goto <Checkpoint size={20} />
          </StyledActionButton>
          <StyledActionButton type="button" onClick={handleNewPuzzle}>
            New puzzle
          </StyledActionButton>
          <StyledActionLink href={`/threejs/?seed=${encodeURIComponent(seed)}`}>3D</StyledActionLink>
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
