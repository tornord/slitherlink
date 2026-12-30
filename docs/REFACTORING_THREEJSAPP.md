# Refactoring `ThreeJsApp.tsx`

## 1. Can it be better structured?

Yes. The one large `useEffect` currently does two unrelated jobs:

| Puzzle (moves to `SlitherlinkBoardThreeJs`) | Standard three.js (stays in `ThreeJsApp`) |
| ------------------------------------------- | ----------------------------------------- |
| Grid, clues, crosses                        | Scene, lights, grass ground               |
| Towers, walls, courtyards                   | Camera, `OrbitControls`                   |
| `updateBoard`                               | Renderer, render on demand, resize        |
| Hitboxes and raycasting                     | Model loading and animation mixers        |
| Click and hover handling                    | lil-gui, React state, local storage       |

## 2. Design

`SlitherlinkBoardThreeJs` is a plain class that extends `THREE.Group`, not a React component. It goes into the scene like any other object. I haven't seen the code of your `SlitherlinkBoardSvg` component (only the two functions imported from it), so the interface below is based on what the 3D app needs.

| Member                                               | Purpose                                       |
| ---------------------------------------------------- | --------------------------------------------- |
| `constructor({ clues, seed, board, onBoardChange })` | Builds all meshes and shows the initial board |
| `setBoard(board)`                                    | Shows a new board (click, undo, reset)        |
| `connect(canvas, camera)`                            | Starts listening for clicks and hover         |
| `dispose()`                                          | Removes listeners and frees GPU resources     |

Data flows one way, much like a controlled React component:

```
click -> board.click() -> onBoardChange(next, previous) -> React state and move history
React `board` state -> useEffect -> boardView.setBoard(board) -> requestRender()
```

The class knows nothing about React, local storage, move history or the renderer.

## 3. Implementing `SlitherlinkBoardThreeJs`

Create `SlitherlinkBoardThreeJs.ts` in the same folder as `ThreeJsApp.tsx`, so the relative imports keep working.

### 3.1 Coordinates: one helper instead of `worldX` / `worldZ`

`place(object, x, y, height)` takes board coordinates, converts them to world coordinates, positions the object and adds it to the group. Squares are at `(col + 0.5, row + 0.5)`, dots at `(col, row)`, horizontal edges at `(col + 0.5, row)` and vertical edges at `(col, row + 0.5)`.

```ts
/** Adds an object at board coordinates (x to the right, y downwards, in squares) */
private place<T extends THREE.Object3D>(object: T, x: number, y: number, height = 0): T {
  // Board y runs top-to-bottom, so it maps to world -Z to keep the same orientation
  object.position.set(x - this.cols / 2, height, this.rows / 2 - y);
  this.add(object);
  return object;
}
```

### 3.2 One helper instead of many nested loops

```ts
/** Creates a [rows][cols] array, calling `create` once per cell */
function createMatrix<T>(rows: number, cols: number, create: (col: number, row: number) => T): T[][] {
  return Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => create(col, row)));
}
```

Note the sizes: dots are `(rows + 1) x (cols + 1)`, horizontal edges `(rows + 1) x cols`, vertical edges `rows x (cols + 1)`, squares `rows x cols`.

### 3.3 Interaction

- `connect` holds the raycaster and the three pointer listeners, and stores a function that removes them again.
- A press that moves more than 5 pixels is treated as a camera drag.
- `click` clones the board, cycles the clicked square or edge, updates the view at once and then reports the change. Updating at once replaces the old `boardRef.current = nextBoard` trick inside the class.
- `setBoard` does nothing if it gets the board it already shows, so the echo from React costs nothing.
- `setBoard` compares by reference. Always pass a new board (`clone()`), never one you changed in place.

### 3.4 Disposal

Every geometry, material and texture the class creates goes through `track()`, so `dispose()` can free them all. Courtyards use their own `dispose()`. For towers and walls only the geometries are disposed, because their materials may be shared.

### 3.5 Complete file

```ts
import * as THREE from "three";
import { INSIDE_SQUARE, isDotConnected, SlitherlinkBoard } from "../../common";
import { getNextEdgeState, getNextSquareState } from "../SlitherlinkBoardSvg";
import { CourtYard } from "./assets/CourtYard";
import { Tower } from "./assets/Tower";
import { Wall } from "./assets/Wall";

type BoardHitData = {
  kind: "square" | "horEdge" | "vertEdge";
  row: number;
  col: number;
};

export type SlitherlinkBoardThreeJsOptions = {
  /** Clue per square, a negative number means "no clue" */
  clues: number[][];
  seed: string | number;
  board: SlitherlinkBoard;
  /** Called after the player changed the board by clicking */
  onBoardChange: (next: SlitherlinkBoard, previous: SlitherlinkBoard) => void;
};

const GRID_Y = 0.03;
const CROSS_Y = 0.035;
const CLUE_Y = 0.04;
/** Pointer travel in pixels above which a press is a camera drag, not a click */
const CLICK_TOLERANCE = 5;

/** Creates a [rows][cols] array, calling `create` once per cell */
function createMatrix<T>(rows: number, cols: number, create: (col: number, row: number) => T): T[][] {
  return Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => create(col, row)));
}

/** The interactive Slitherlink board. One square is 1x1 world units, centered at the origin. */
export class SlitherlinkBoardThreeJs extends THREE.Group {
  private readonly rows: number;
  private readonly cols: number;
  private readonly seed: string | number;
  private readonly onBoardChange: SlitherlinkBoardThreeJsOptions["onBoardChange"];
  private board: SlitherlinkBoard;

  private readonly towers: Tower[][];
  private readonly horWalls: Wall[][];
  private readonly vertWalls: Wall[][];
  private readonly horCrosses: THREE.Group[][];
  private readonly vertCrosses: THREE.Group[][];
  private readonly courtYards: (CourtYard | null)[][];
  private readonly hitboxes: THREE.Mesh[] = [];

  /** Geometries, materials and textures created by this class */
  private readonly resources: { dispose(): void }[] = [];
  private disconnect: (() => void) | null = null;

  constructor({ clues, seed, board, onBoardChange }: SlitherlinkBoardThreeJsOptions) {
    super();
    this.name = "board";
    this.rows = clues.length;
    this.cols = clues[0]?.length ?? 0;
    this.seed = seed;
    this.board = board;
    this.onBoardChange = onBoardChange;

    const { rows, cols } = this;

    this.createGrid();
    this.createClues(clues);

    this.towers = createMatrix(rows + 1, cols + 1, (x, y) =>
      this.place(new Tower({ height: 0.48, width: 0.28 }), x, y)
    );
    this.horWalls = createMatrix(rows + 1, cols, (x, y) => this.place(this.createWall(), x + 0.5, y));
    this.vertWalls = createMatrix(rows, cols + 1, (x, y) => {
      const wall = this.place(this.createWall(), x, y + 0.5);
      wall.rotation.y = Math.PI / 2;
      return wall;
    });

    const createCross = this.crossFactory();
    this.horCrosses = createMatrix(rows + 1, cols, (x, y) => this.place(createCross(), x + 0.5, y, CROSS_Y));
    this.vertCrosses = createMatrix(rows, cols + 1, (x, y) => this.place(createCross(), x, y + 0.5, CROSS_Y));

    // Courtyards are created the first time a square is marked as inside
    this.courtYards = createMatrix<CourtYard | null>(rows, cols, () => null);

    this.createHitboxes();
    this.update();
  }

  /** Shows the given board, for example after undo or reset */
  setBoard(board: SlitherlinkBoard): void {
    if (board === this.board) return;
    this.board = board;
    this.update();
  }

  /** Starts listening for clicks on the canvas */
  connect(canvas: HTMLCanvasElement, camera: THREE.Camera): void {
    this.disconnect?.();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown: { pointerId: number; x: number; y: number } | null = null;

    const getHit = (event: PointerEvent): BoardHitData | null => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(this.hitboxes, false)[0];
      return hit ? (hit.object.userData as BoardHitData) : null;
    };

    const handlePointerDown = (event: PointerEvent): void => {
      pointerDown = event.button === 0 ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY } : null;
    };

    const handlePointerUp = (event: PointerEvent): void => {
      const down = pointerDown;
      pointerDown = null;
      if (!down || down.pointerId !== event.pointerId || event.button !== 0) return;
      if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > CLICK_TOLERANCE) return;

      const hit = getHit(event);
      if (hit) this.click(hit);
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (pointerDown !== null) return;
      canvas.style.cursor = getHit(event) ? "pointer" : "";
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointermove", handlePointerMove);

    this.disconnect = () => {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.style.cursor = "";
    };
  }

  dispose(): void {
    this.disconnect?.();
    this.disconnect = null;
    for (const courtYard of this.courtYards.flat()) courtYard?.dispose();
    for (const piece of [...this.towers.flat(), ...this.horWalls.flat(), ...this.vertWalls.flat()]) {
      piece.traverse((child) => {
        if (child instanceof THREE.Mesh) child.geometry.dispose();
      });
    }
    for (const resource of this.resources) resource.dispose();
  }

  // ---------- interaction ----------

  private click({ kind, row, col }: BoardHitData): void {
    const previous = this.board;
    const next = previous.clone();
    if (kind === "square") {
      next.squares[row][col] = getNextSquareState(next.squares[row][col]);
    } else if (kind === "horEdge") {
      next.horEdges[row][col] = getNextEdgeState(next.horEdges[row][col]);
    } else {
      next.vertEdges[row][col] = getNextEdgeState(next.vertEdges[row][col]);
    }
    // Update right away, so that a fast second click sees the new state
    this.setBoard(next);
    this.onBoardChange(next, previous);
  }

  private update(): void {
    const { board } = this;

    this.courtYards.forEach((row, y) =>
      row.forEach((existing, x) => {
        const inside = board.squares[y][x] === INSIDE_SQUARE;
        const courtYard = existing ?? (inside ? this.createCourtYard(x, y) : null);
        this.courtYards[y][x] = courtYard;
        if (courtYard) courtYard.visible = inside;
      })
    );
    this.towers.forEach((row, y) => row.forEach((tower, x) => (tower.visible = isDotConnected(board, x, y))));
    this.horWalls.forEach((row, y) =>
      row.forEach((wall, x) => {
        wall.visible = board.horEdges[y][x] === 1;
        this.horCrosses[y][x].visible = board.horEdges[y][x] === -1;
      })
    );
    this.vertWalls.forEach((row, y) =>
      row.forEach((wall, x) => {
        wall.visible = board.vertEdges[y][x] === 1;
        this.vertCrosses[y][x].visible = board.vertEdges[y][x] === -1;
      })
    );
  }

  // ---------- construction ----------

  /** Adds an object at board coordinates (x to the right, y downwards, in squares) */
  private place<T extends THREE.Object3D>(object: T, x: number, y: number, height = 0): T {
    // Board y runs top-to-bottom, so it maps to world -Z to keep the same orientation
    object.position.set(x - this.cols / 2, height, this.rows / 2 - y);
    this.add(object);
    return object;
  }

  private track<T extends { dispose(): void }>(resource: T): T {
    this.resources.push(resource);
    return resource;
  }

  private createWall(): Wall {
    return new Wall({ height: 0.32, length: 0.8 });
  }

  private createCourtYard(col: number, row: number): CourtYard {
    return this.place(new CourtYard(`${this.seed}-${col},${row}`), col + 0.5, row + 0.5);
  }

  private overlayMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
    return this.track(
      new THREE.MeshBasicMaterial({
        color,
        opacity,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.MultiplyBlending,
        premultipliedAlpha: true,
        depthWrite: false,
      })
    );
  }

  private createGrid(): void {
    const geometry = this.track(new THREE.PlaneGeometry(1, 0.08).rotateX(-Math.PI / 2));
    const material = this.overlayMaterial(0x1f4d24, 0.3);
    const addLine = (x: number, y: number) => this.place(new THREE.Mesh(geometry, material), x, y, GRID_Y);

    createMatrix(this.rows + 1, this.cols, (x, y) => addLine(x + 0.5, y));
    createMatrix(this.rows, this.cols + 1, (x, y) => {
      addLine(x, y + 0.5).rotation.y = Math.PI / 2;
    });
  }

  private crossFactory(): () => THREE.Group {
    const geometry = this.track(new THREE.PlaneGeometry(0.26, 0.06).rotateX(-Math.PI / 2));
    const material = this.overlayMaterial(0xff0000, 0.8);
    return () => {
      const cross = new THREE.Group();
      for (const angle of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(geometry, material);
        bar.rotation.y = angle;
        cross.add(bar);
      }
      return cross;
    };
  }

  private createClues(clues: number[][]): void {
    const geometry = this.track(new THREE.PlaneGeometry(0.36, 0.36).rotateX(-Math.PI / 2).rotateY(Math.PI));
    const materials = new Map<number, THREE.MeshBasicMaterial>();

    clues.forEach((row, y) =>
      row.forEach((clue, x) => {
        if (clue < 0) return;
        const material = materials.get(clue) ?? this.createClueMaterial(clue);
        materials.set(clue, material);
        this.place(new THREE.Mesh(geometry, material), x + 0.5, y + 0.5, CLUE_Y).name = `clue-${y}-${x}`;
      })
    );
  }

  private createClueMaterial(clue: number): THREE.MeshBasicMaterial {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create clue canvas context");
    context.fillStyle = "#1f4d24";
    context.font = "bold 84px Arial, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(clue), 64, 68);

    const texture = this.track(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    return this.track(
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
  }

  private createHitboxes(): void {
    const material = this.track(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, visible: false }));
    const square = this.track(new THREE.BoxGeometry(1, 0.002, 1));
    const edge = this.track(new THREE.BoxGeometry(1, 0.004, 0.3));

    const addHitbox = (x: number, y: number, height: number, data: BoardHitData): void => {
      const hitbox = this.place(new THREE.Mesh(data.kind === "square" ? square : edge, material), x, y, height);
      hitbox.rotation.y = data.kind === "vertEdge" ? Math.PI / 2 : 0;
      hitbox.userData = data;
      hitbox.name = `${data.kind}-hitbox-${data.row}-${data.col}`;
      this.hitboxes.push(hitbox);
    };

    createMatrix(this.rows, this.cols, (col, row) =>
      addHitbox(col + 0.5, row + 0.5, 0.001, { kind: "square", row, col })
    );
    createMatrix(this.rows + 1, this.cols, (col, row) =>
      addHitbox(col + 0.5, row, 0.003, { kind: "horEdge", row, col })
    );
    createMatrix(this.rows, this.cols + 1, (col, row) =>
      addHitbox(col, row + 0.5, 0.003, { kind: "vertEdge", row, col })
    );
  }
}
```

## 4. Changing `ThreeJsApp.tsx`

Line numbers refer to your **original** file. Work **from the bottom up** (step 4.1 first), so the numbers above stay valid. If you prefer, skip to section 5 and replace the whole file.

### 4.1 Cleanup (lines 551-564): replace

```tsx
return () => {
  disposed = true;
  window.removeEventListener("resize", handleResize);
  window.cancelAnimationFrame(animationFrame);
  controls.removeEventListener("change", requestRender);
  controls.dispose();
  boardView.dispose();
  boardViewRef.current = null;
  requestRenderRef.current = () => {};
  groundGeometry.dispose();
  gui.destroy();
  void renderer.dispose();
};
```

On line 565, change `}, []);` to `}, [puzzle, seed]);`.

### 4.2 Render functions (lines 517-549): two small edits

In `requestRender`, stop rendering after cleanup:

```tsx
if (disposed || animationFrame !== 0) return;
```

Just above `controls.addEventListener("change", requestRender);` add:

```tsx
requestRenderRef.current = requestRender;
```

### 4.3 Raycasting and pointer events (lines 439-494): delete

This removes `raycaster`, `pointer`, `pointerDown`, `getHit`, the three handlers and their `addEventListener` calls. They now live in `connect`.

### 4.4 After `controls.enableDamping = true;` (line 427): add

```tsx
// Board clicks
boardView.connect(canvas, camera);
```

### 4.5 Model loading (lines 380-412): replace

This stops a late model load from touching a disposed app and drops the unused material check.

```tsx
gltfLoader.load("model.glb", (gltf) => {
  if (disposed) return;
  const model = gltf.scene;
  const mixer = new THREE.AnimationMixer(model);

  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.name === "Ground") {
        child.receiveShadow = true;
      } else {
        child.castShadow = true;
      }
    }
  });

  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = true;
    action.play();
  }

  if (gltf.animations.length > 0) mixers.push(mixer);
  scene.add(model);
  requestRender();
});
```

### 4.6 Textures and material (lines 361-375): delete

`useColorMap`, `colorsMaterial` and the color map loading have no visible effect, since `child.material = colorsMaterial` is commented out. Keep line 377 (`const mixers`).

### 4.7 The puzzle (lines 103-359): replace

Everything from the `rows` / `cols` constants to the last hitbox loop becomes:

```tsx
// The interactive puzzle
const boardView = new SlitherlinkBoardThreeJs({
  clues: puzzle.clues,
  seed,
  board: boardRef.current,
  onBoardChange: (next, previous) => {
    const move = getMove(previous, next);
    if (move) {
      setMoveHistory((history) => pushMove(history, move));
    }
    boardRef.current = next;
    setBoard(next);
    requestRender();
  },
});
boardViewRef.current = boardView;
scene.add(boardView);
```

### 4.8 Top of the effect (lines 58-82): replace lines 59-82

The GUI is now created after the canvas check and destroyed in cleanup, so it can no longer pile up. `textureLoader` is gone.

```tsx
// Canvas
const canvas = ref.current;
if (!canvas) return;

// Debug
const gui = new dat.GUI();
let disposed = false;

// Scene
const scene = new THREE.Scene();

// GLTF loader
const gltfLoader = new GLTFLoader();
```

### 4.9 Refs and sync effect (lines 51-56): extend

```tsx
const boardRef = useRef(board);
boardRef.current = board;
const boardViewRef = useRef<SlitherlinkBoardThreeJs | null>(null);
const requestRenderRef = useRef<() => void>(() => {});

useEffect(() => {
  window.localStorage.setItem(MOVE_HISTORY_STORAGE_KEY, JSON.stringify({ seed, moveHistory }));
}, [seed, moveHistory]);

// Keeps the 3D board in sync with React state (clicks, and later undo or reset)
useEffect(() => {
  boardViewRef.current?.setBoard(board);
  requestRenderRef.current();
}, [board]);
```

### 4.10 Helpers (lines 37-43): delete

`createTower` and `createWall` are now part of the class.

### 4.11 Imports (lines 3-20): replace

```tsx
import {
  createBoardFromMoveHistory,
  getMove,
  getOrCreateSeed,
  loadMoveHistory,
  MOVE_HISTORY_STORAGE_KEY,
} from "../App";
import { generateUniquePuzzle, type Move, pushMove } from "../../common";
import { useEffect, useRef, useState } from "react";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GRASS_MATERIAL } from "./assets/materials/GrassMaterial";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SlitherlinkBoardThreeJs } from "./SlitherlinkBoardThreeJs";
import styled from "@emotion/styled";
import { WebGPURenderer } from "three/webgpu";
```

`dat`, `THREE` (lines 1-2) stay.

## 5. Complete new `ThreeJsApp.tsx`

```tsx
import * as dat from "lil-gui";
import * as THREE from "three";
import {
  createBoardFromMoveHistory,
  getMove,
  getOrCreateSeed,
  loadMoveHistory,
  MOVE_HISTORY_STORAGE_KEY,
} from "../App";
import { generateUniquePuzzle, type Move, pushMove } from "../../common";
import { useEffect, useRef, useState } from "react";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GRASS_MATERIAL } from "./assets/materials/GrassMaterial";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SlitherlinkBoardThreeJs } from "./SlitherlinkBoardThreeJs";
import styled from "@emotion/styled";
import { WebGPURenderer } from "three/webgpu";

const StyledApp = styled.div(
  () => `
    .webgl
    {
        position: fixed;
        top: 0;
        left: 0;
        outline: none;

        // background: #11e8bb; /* Old browsers */
        background: linear-gradient(to bottom, #e3e9ec 0%, #a099a4 100%);
    }
  `
);

export function ThreeJsApp() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seed] = useState(() => getOrCreateSeed());
  const [puzzle] = useState(() => generateUniquePuzzle(seed));
  const [moveHistory, setMoveHistory] = useState<Move[]>(() => loadMoveHistory(seed));
  const [board, setBoard] = useState(() => createBoardFromMoveHistory(moveHistory));
  const boardRef = useRef(board);
  boardRef.current = board;
  const boardViewRef = useRef<SlitherlinkBoardThreeJs | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});

  useEffect(() => {
    window.localStorage.setItem(MOVE_HISTORY_STORAGE_KEY, JSON.stringify({ seed, moveHistory }));
  }, [seed, moveHistory]);

  // Keeps the 3D board in sync with React state (clicks, and later undo or reset)
  useEffect(() => {
    boardViewRef.current?.setBoard(board);
    requestRenderRef.current();
  }, [board]);

  useEffect(() => {
    // Canvas
    const canvas = ref.current;
    if (!canvas) return;

    // Debug
    const gui = new dat.GUI();
    let disposed = false;

    // Scene
    const scene = new THREE.Scene();

    // GLTF loader
    const gltfLoader = new GLTFLoader();

    // Light
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x404040, 1.5);
    hemiLight.position.set(0, 1, 0);
    scene.add(hemiLight);

    const spotLight = new THREE.SpotLight(0xffffff, 600);
    spotLight.position.set(0, 10, 0);
    spotLight.castShadow = true;
    spotLight.shadow.radius = 5;
    spotLight.shadow.blurSamples = 25;
    scene.add(spotLight);
    // scene.add(new THREE.SpotLightHelper(spotLight, 1));

    // Grass ground
    const groundGeometry = new THREE.PlaneGeometry(10, 10);
    const ground = new THREE.Mesh(groundGeometry, GRASS_MATERIAL);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // The interactive puzzle
    const boardView = new SlitherlinkBoardThreeJs({
      clues: puzzle.clues,
      seed,
      board: boardRef.current,
      onBoardChange: (next, previous) => {
        const move = getMove(previous, next);
        if (move) {
          setMoveHistory((history) => pushMove(history, move));
        }
        boardRef.current = next;
        setBoard(next);
        requestRender();
      },
    });
    boardViewRef.current = boardView;
    scene.add(boardView);

    const mixers: THREE.AnimationMixer[] = []; // Array of mixers in case of many models

    // Model
    gltfLoader.load("model.glb", (gltf) => {
      if (disposed) return;
      const model = gltf.scene;
      const mixer = new THREE.AnimationMixer(model);

      model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          if (child.name === "Ground") {
            child.receiveShadow = true;
          } else {
            child.castShadow = true;
          }
        }
      });

      for (const clip of gltf.animations) {
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = true;
        action.play();
      }

      if (gltf.animations.length > 0) mixers.push(mixer);
      scene.add(model);
      requestRender();
    });

    // Window sizes
    const sizes = { width: window.innerWidth, height: window.innerHeight };

    // Base camera
    const camera = new THREE.PerspectiveCamera(45, sizes.width / sizes.height, 0.1, 100);
    camera.position.x = 12;
    camera.position.y = 6;
    camera.position.z = -12;
    scene.add(camera);
    gui.add(camera.position, "x", -20, 20, 0.01).onChange(requestRender);

    // Controls
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;

    // Board clicks
    boardView.connect(canvas, camera);

    // Renderer: HayBale uses node materials, which require the WebGPU renderer
    // (it falls back to a WebGL 2 backend when WebGPU is unavailable).
    const renderer = new WebGPURenderer({ canvas: canvas, antialias: true });
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.setClearColor(0x000000, 0.0);
    // renderer.toneMapping = THREE.LinearToneMapping;
    // renderer.toneMappingExposure = 1;

    const handleResize = (): void => {
      // Update sizes
      sizes.width = window.innerWidth;
      sizes.height = window.innerHeight;

      // Update camera
      camera.aspect = sizes.width / sizes.height;
      camera.updateProjectionMatrix();

      // Update renderer
      renderer.setSize(sizes.width, sizes.height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      requestRender();
    };
    window.addEventListener("resize", handleResize);

    // Render on demand: WebGPURenderer is expensive enough that a continuous
    // animation loop keeps the CPU busy even when nothing changes.
    const clock = new THREE.Clock();
    let animationFrame = 0;
    let rendererReady = false;

    function requestRender(): void {
      if (disposed || animationFrame !== 0) return;
      animationFrame = window.requestAnimationFrame(render);
    }

    function render(): void {
      animationFrame = 0;
      if (!rendererReady) return;

      const elapsedTime = clock.getElapsedTime();

      // Update controls (damping fires "change", which requests another frame)
      controls.update();

      // Update animation mixers
      for (const mixer of mixers) {
        mixer.setTime(elapsedTime);
      }

      // Render
      renderer.render(scene, camera);
      // WebGPURenderer starts an internal animation loop from render(); stop it
      // again so nothing keeps running until the next requested frame.
      (renderer as unknown as { _animation?: { stop(): void } })._animation?.stop();

      if (mixers.length > 0) requestRender();
    }

    requestRenderRef.current = requestRender;
    controls.addEventListener("change", requestRender);
    void renderer.init().then(() => {
      rendererReady = true;
      requestRender();
    });

    return () => {
      disposed = true;
      window.removeEventListener("resize", handleResize);
      window.cancelAnimationFrame(animationFrame);
      controls.removeEventListener("change", requestRender);
      controls.dispose();
      boardView.dispose();
      boardViewRef.current = null;
      requestRenderRef.current = () => {};
      groundGeometry.dispose();
      gui.destroy();
      void renderer.dispose();
    };
  }, [puzzle, seed]);

  return (
    <StyledApp>
      <canvas ref={ref} className="webgl"></canvas>
    </StyledApp>
  );
}
```

## 6. What behaves differently

The puzzle should look and play as before. The differences:

- Grid, clues and hitboxes are now children of the `board` group instead of the scene. The group sits at the origin, so positions are unchanged.
- Cleanup is more complete: GUI, controls, board resources and ground geometry are released.
- Callbacks that finish after unmounting (model load, renderer start) no longer schedule a render.
- The effect lists `puzzle` and `seed` as dependencies. Neither changes today. If you add "new puzzle", the whole scene is rebuilt.

## 7. How to check it

I type-checked both files in strict mode against stand-in versions of the modules you didn't upload (`common`, `../App`, the assets and so on). I haven't run them in a browser, so please check:

1. A saved game loads with the same towers, walls, crosses and courtyards.
2. Clicking a square and an edge cycles through all states.
3. Dragging rotates the camera without changing the board.
4. The pointer cursor appears over clickable areas.
5. A reload keeps the moves.
6. Resizing the window redraws correctly.
