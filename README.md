# Slitherlink

A generator for Slitherlink (Loop the Loop) puzzles with exactly one solution.

## Rules

- Draw horizontal or vertical lines between adjacent dots to form **one closed loop**.
- The loop never crosses or branches.
- A number (0–3) says how many sides of that cell belong to the loop.
- Cells without a number may have any number of sides.

## How it works

1. **Generate** a random closed loop on an N×N grid.
2. **Add clues** until no other loop satisfies them. Each new clue goes in a cell where an alternative solution disagrees with the original loop.
3. **Minimize** (optional) by removing clues that are not needed for uniqueness.

If two loops give the same number in every cell, no set of clues can separate them, and a new loop is generated.

## Uniqueness check

The solver searches for up to two solutions. A puzzle is valid only if it finds exactly one.

It treats each edge as on or off, with these constraints:

- Every dot has 0 or 2 edges on.
- Every clue is satisfied.
- All edges that are on form a single, non-empty loop.

## Components

| Component      | Input               | Output                |
| -------------- | ------------------- | --------------------- |
| Loop generator | Grid size N         | Solution loop         |
| Solver         | N and clues         | 0, 1, or 2+ solutions |
| Clue generator | N and solution loop | Clues, or failure     |

## Limitations

- Generation slows down as the grid grows.
- A unique solution does not guarantee that the puzzle can be solved without guessing.
- Puzzles are not graded by difficulty.
