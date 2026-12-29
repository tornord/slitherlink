import {
  BACKGROUND_COLOR,
  CLUE_COLOR,
  CROSS_COLOR,
  DOT_COLOR,
  INSIDE_COLOR,
  INSIDE_SQUARE,
  isDotConnected,
  LINE_COLOR,
  OUTSIDE_COLOR,
  OUTSIDE_SQUARE,
  type SlitherlinkBoard,
  UNCONNECTED_DOT_COLOR,
  UNKNOWN_SQUARE,
} from "../common";
import styled from "@emotion/styled";
import { useState } from "react";

export const VIEWBOX_SIZE = 512;
export const DOT_SIZE = 20;
export const LINE_WIDTH = 12;
export const LINE_CLICK_WIDTH = 26;
export const CROSS_SIZE = 16;

const SVG_PADDING = Math.max(DOT_SIZE / 2, LINE_WIDTH / 2, LINE_CLICK_WIDTH / 2) + 2;

const StyledSvg = styled.svg`
  display: block;
  width: 100%;
  max-width: ${VIEWBOX_SIZE}px;
  height: auto;

  .square-hit,
  .edge-hit {
    cursor: pointer;
  }

  .clue {
    -webkit-user-select: none;
    user-select: none;
  }
`;

export type SlitherlinkBoardSvgProps = {
  board: SlitherlinkBoard;
  /** Optional clue matrix. Defaults to board.calcClues(). Negative clues are hidden. */
  clues?: number[][];
  /** Called with a new board after a square or edge has been clicked. */
  onBoardChange?: (board: SlitherlinkBoard) => void;
  /** Optional color overrides; missing colors use the default palette. */
  options?: SlitherlinkBoardSvgOptions;
};

export type SlitherlinkBoardSvgOptions = {
  /** Color for outside (0) squares. */
  outsideColor?: string;
  /** Color for inside (1) squares. */
  insideColor?: string;
  /** Color for dots that have at least one connected edge. */
  connectedDotColor?: string;
  /** Color for dots with no connected edges. */
  unconnectedDotColor?: string;
  lineColor?: string;
  crossColor?: string;
};

export const getNextEdgeState = (state: number): number => {
  if (state === 0) return 1;
  if (state === 1) return -1;
  return 0;
};

export const getNextSquareState = (square: number): number => {
  if (square === UNKNOWN_SQUARE) return OUTSIDE_SQUARE;
  if (square === OUTSIDE_SQUARE) return INSIDE_SQUARE;
  return UNKNOWN_SQUARE;
};

const getSquareFill = (square: number, outsideColor: string, insideColor: string): string => {
  if (square === OUTSIDE_SQUARE) return outsideColor;
  if (square === INSIDE_SQUARE) return insideColor;
  return BACKGROUND_COLOR;
};

export function SlitherlinkBoardSvg({
  board: boardProp,
  clues: cluesProp,
  onBoardChange,
  options,
}: SlitherlinkBoardSvgProps) {
  const [uncontrolledBoard, setUncontrolledBoard] = useState<SlitherlinkBoard>(boardProp);
  const board = onBoardChange ? boardProp : uncontrolledBoard;
  const clues = cluesProp ?? board.calcClues();
  const {
    outsideColor = OUTSIDE_COLOR,
    insideColor = INSIDE_COLOR,
    connectedDotColor = DOT_COLOR,
    unconnectedDotColor = UNCONNECTED_DOT_COLOR,
    lineColor = LINE_COLOR,
    crossColor = CROSS_COLOR,
  } = options ?? {};

  const rows = board.squares.length;
  const cols = board.squares[0]?.length ?? 0;
  const squareSize = (VIEWBOX_SIZE - SVG_PADDING * 2) / Math.max(rows, cols, 1);
  const xOffset = (VIEWBOX_SIZE - cols * squareSize) / 2;
  const yOffset = (VIEWBOX_SIZE - rows * squareSize) / 2;
  const clickHalfWidth = Math.min(LINE_CLICK_WIDTH / 2, squareSize / 2);

  const x = (col: number): number => xOffset + col * squareSize;
  const y = (row: number): number => yOffset + row * squareSize;

  const commitBoard = (nextBoard: SlitherlinkBoard): void => {
    if (onBoardChange) {
      onBoardChange(nextBoard);
    } else {
      setUncontrolledBoard(nextBoard);
    }
  };

  const handleSquareClick = (rowIndex: number, colIndex: number): void => {
    const nextBoard = board.clone();
    nextBoard.squares[rowIndex][colIndex] = getNextSquareState(nextBoard.squares[rowIndex][colIndex]);
    commitBoard(nextBoard);
  };

  const handleHorEdgeClick = (rowIndex: number, colIndex: number): void => {
    const nextBoard = board.clone();
    nextBoard.horEdges[rowIndex][colIndex] = getNextEdgeState(nextBoard.horEdges[rowIndex][colIndex]);
    commitBoard(nextBoard);
  };

  const handleVertEdgeClick = (rowIndex: number, colIndex: number): void => {
    const nextBoard = board.clone();
    nextBoard.vertEdges[rowIndex][colIndex] = getNextEdgeState(nextBoard.vertEdges[rowIndex][colIndex]);
    commitBoard(nextBoard);
  };

  const horizontalClickArea = (rowIndex: number, colIndex: number): string => {
    const x1 = x(colIndex);
    const x2 = x(colIndex + 1);
    const y0 = y(rowIndex);
    return [
      `${x1},${y0}`,
      `${x1 + clickHalfWidth},${y0 - clickHalfWidth}`,
      `${x2 - clickHalfWidth},${y0 - clickHalfWidth}`,
      `${x2},${y0}`,
      `${x2 - clickHalfWidth},${y0 + clickHalfWidth}`,
      `${x1 + clickHalfWidth},${y0 + clickHalfWidth}`,
    ].join(" ");
  };

  const verticalClickArea = (rowIndex: number, colIndex: number): string => {
    const x0 = x(colIndex);
    const y1 = y(rowIndex);
    const y2 = y(rowIndex + 1);
    return [
      `${x0},${y1}`,
      `${x0 + clickHalfWidth},${y1 + clickHalfWidth}`,
      `${x0 + clickHalfWidth},${y2 - clickHalfWidth}`,
      `${x0},${y2}`,
      `${x0 - clickHalfWidth},${y2 - clickHalfWidth}`,
      `${x0 - clickHalfWidth},${y1 + clickHalfWidth}`,
    ].join(" ");
  };

  return (
    <StyledSvg
      viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
      width={VIEWBOX_SIZE}
      height={VIEWBOX_SIZE}
      role="img"
      aria-label="Slitherlink board"
    >
      <rect
        className="svg-background"
        x={0}
        y={0}
        width={VIEWBOX_SIZE}
        height={VIEWBOX_SIZE}
        fill={outsideColor}
        pointerEvents="none"
      />

      {board.squares.map((row, rowIndex) =>
        row.map((square, colIndex) => (
          <rect
            key={`square-${rowIndex}-${colIndex}`}
            className="square-hit"
            data-square={`${rowIndex}-${colIndex}`}
            x={x(colIndex)}
            y={y(rowIndex)}
            width={squareSize}
            height={squareSize}
            fill={getSquareFill(square, outsideColor, insideColor)}
            pointerEvents="all"
            onClick={() => handleSquareClick(rowIndex, colIndex)}
          />
        ))
      )}

      <g pointerEvents="none">
        {board.horEdges.map((edges, rowIndex) =>
          edges.map((edge, colIndex) => {
            if (edge === 1) {
              return (
                <line
                  key={`hor-line-${rowIndex}-${colIndex}`}
                  data-edge-line={`hor-${rowIndex}-${colIndex}`}
                  x1={x(colIndex)}
                  y1={y(rowIndex)}
                  x2={x(colIndex + 1)}
                  y2={y(rowIndex)}
                  stroke={lineColor}
                  strokeWidth={LINE_WIDTH}
                  strokeLinecap="round"
                />
              );
            }
            if (edge === -1) {
              const midX = x(colIndex) + squareSize / 2;
              const midY = y(rowIndex);
              const halfCross = CROSS_SIZE / 2;
              return (
                <g key={`hor-cross-${rowIndex}-${colIndex}`} data-cross={`hor-${rowIndex}-${colIndex}`}>
                  <line
                    x1={midX - halfCross}
                    y1={midY - halfCross}
                    x2={midX + halfCross}
                    y2={midY + halfCross}
                    stroke={crossColor}
                    strokeWidth={LINE_WIDTH}
                    strokeLinecap="round"
                  />
                  <line
                    x1={midX - halfCross}
                    y1={midY + halfCross}
                    x2={midX + halfCross}
                    y2={midY - halfCross}
                    stroke={crossColor}
                    strokeWidth={LINE_WIDTH}
                    strokeLinecap="round"
                  />
                </g>
              );
            }
            return null;
          })
        )}

        {board.vertEdges.map((edges, rowIndex) =>
          edges.map((edge, colIndex) => {
            if (edge === 1) {
              return (
                <line
                  key={`vert-line-${rowIndex}-${colIndex}`}
                  data-edge-line={`vert-${rowIndex}-${colIndex}`}
                  x1={x(colIndex)}
                  y1={y(rowIndex)}
                  x2={x(colIndex)}
                  y2={y(rowIndex + 1)}
                  stroke={lineColor}
                  strokeWidth={LINE_WIDTH}
                  strokeLinecap="round"
                />
              );
            }
            if (edge === -1) {
              const midX = x(colIndex);
              const midY = y(rowIndex) + squareSize / 2;
              const halfCross = CROSS_SIZE / 2;
              return (
                <g key={`vert-cross-${rowIndex}-${colIndex}`} data-cross={`vert-${rowIndex}-${colIndex}`}>
                  <line
                    x1={midX - halfCross}
                    y1={midY - halfCross}
                    x2={midX + halfCross}
                    y2={midY + halfCross}
                    stroke={crossColor}
                    strokeWidth={LINE_WIDTH}
                    strokeLinecap="round"
                  />
                  <line
                    x1={midX - halfCross}
                    y1={midY + halfCross}
                    x2={midX + halfCross}
                    y2={midY - halfCross}
                    stroke={crossColor}
                    strokeWidth={LINE_WIDTH}
                    strokeLinecap="round"
                  />
                </g>
              );
            }
            return null;
          })
        )}

        {Array.from({ length: rows + 1 }, (_, rowIndex) =>
          Array.from({ length: cols + 1 }, (_col, colIndex) => (
            <circle
              key={`dot-${rowIndex}-${colIndex}`}
              cx={x(colIndex)}
              cy={y(rowIndex)}
              r={DOT_SIZE / 2}
              fill={isDotConnected(board, colIndex, rowIndex) ? connectedDotColor : unconnectedDotColor}
            />
          ))
        )}

        {board.squares.map((row, rowIndex) =>
          row.map((_square, colIndex) => {
            const clue = clues[rowIndex]?.[colIndex];
            if (clue === undefined || clue < 0) return null;
            return (
              <text
                key={`clue-${rowIndex}-${colIndex}`}
                className="clue"
                data-clue={`${rowIndex}-${colIndex}`}
                x={x(colIndex) + squareSize / 2}
                y={y(rowIndex) + squareSize / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={squareSize * 0.38}
                fontWeight="600"
                fill={CLUE_COLOR}
              >
                {clue}
              </text>
            );
          })
        )}
      </g>

      <g>
        {board.horEdges.map((edges, rowIndex) =>
          edges.map((_edge, colIndex) => (
            <polygon
              key={`hor-hit-${rowIndex}-${colIndex}`}
              className="edge-hit"
              data-hor-edge={`${rowIndex}-${colIndex}`}
              points={horizontalClickArea(rowIndex, colIndex)}
              fill="transparent"
              pointerEvents="all"
              onClick={() => handleHorEdgeClick(rowIndex, colIndex)}
            />
          ))
        )}
        {board.vertEdges.map((edges, rowIndex) =>
          edges.map((_edge, colIndex) => (
            <polygon
              key={`vert-hit-${rowIndex}-${colIndex}`}
              className="edge-hit"
              data-vert-edge={`${rowIndex}-${colIndex}`}
              points={verticalClickArea(rowIndex, colIndex)}
              fill="transparent"
              pointerEvents="all"
              onClick={() => handleVertEdgeClick(rowIndex, colIndex)}
            />
          ))
        )}
      </g>
    </StyledSvg>
  );
}

export default SlitherlinkBoardSvg;
