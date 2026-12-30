import * as THREE from "three";
import { createGroundMaterial, GROUND_COLORS } from "./assets/materials/GroundMaterial";
import { getNextEdgeState, getNextSquareState } from "../SlitherlinkBoardSvg";
import { INSIDE_SQUARE, isDotConnected, SlitherlinkBoard, UNKNOWN_SQUARE } from "../../common";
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
const SQUARE_GROUND_Y = 0.005;
/** Pointer travel in pixels above which a press is a camera drag, not a click */
const CLICK_TOLERANCE = 5;

/** Creates a [rows][cols] array, calling `create` once per cell */
function createMatrix<T>(rows: number, cols: number, create: (col: number, row: number) => T): T[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_col, col) => create(col, row))
  );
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
  private readonly squareGrounds: THREE.Mesh[][];
  private readonly unknownGroundMaterial: ReturnType<typeof createGroundMaterial>;
  private readonly outsideGroundMaterial: ReturnType<typeof createGroundMaterial>;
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
    this.unknownGroundMaterial = this.track(createGroundMaterial({ color: GROUND_COLORS.unknown }));
    this.outsideGroundMaterial = this.track(createGroundMaterial({ color: GROUND_COLORS.grass }));
    this.squareGrounds = this.createSquareGrounds();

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

    this.squareGrounds.forEach((row, y) =>
      row.forEach((ground, x) => {
        const state = board.squares[y][x];
        ground.visible = state !== INSIDE_SQUARE;
        ground.material =
          state === UNKNOWN_SQUARE ? this.unknownGroundMaterial : this.outsideGroundMaterial;
      })
    );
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

  /** One ground per square: gray for unknown and green for outside. */
  private createSquareGrounds(): THREE.Mesh[][] {
    const geometry = this.track(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    return createMatrix(this.rows, this.cols, (col, row) => {
      const ground = this.place(
        new THREE.Mesh(geometry, this.outsideGroundMaterial),
        col + 0.5,
        row + 0.5,
        SQUARE_GROUND_Y
      );
      ground.name = `square-ground-${row}-${col}`;
      ground.receiveShadow = true;
      return ground;
    });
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
    context.clearRect(0, 0, 128, 128);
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
