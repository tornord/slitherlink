import * as dat from "lil-gui";
import * as THREE from "three";
import {
  createBoardFromMoveHistory,
  getMove,
  getOrCreateSeed,
  loadMoveHistory,
  MOVE_HISTORY_STORAGE_KEY,
} from "../App";
import { generateUniquePuzzle, INSIDE_SQUARE, isDotConnected, type Move, pushMove, SlitherlinkBoard } from "../../common";
import { getNextEdgeState, getNextSquareState } from "../SlitherlinkBoardSvg";
import { useEffect, useRef, useState } from "react";
import { CourtYard } from "./assets/CourtYard";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GRASS_MATERIAL } from "./assets/materials/GrassMaterial";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import styled from "@emotion/styled";
import { Tower } from "./assets/Tower";
import { Wall } from "./assets/Wall";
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

function createTower(): Tower {
  return new Tower({ height: 0.48, width: 0.28 });
}

function createWall(): Wall {
  return new Wall({ height: 0.32, length: 0.8 });
}

export function ThreeJsApp() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seed] = useState(() => getOrCreateSeed());
  const [puzzle] = useState(() => generateUniquePuzzle(seed));
  const [moveHistory, setMoveHistory] = useState<Move[]>(() => loadMoveHistory(seed));
  const [board, setBoard] = useState(() => createBoardFromMoveHistory(moveHistory));
  const boardRef = useRef(board);
  boardRef.current = board;

  useEffect(() => {
    window.localStorage.setItem(MOVE_HISTORY_STORAGE_KEY, JSON.stringify({ seed, moveHistory }));
  }, [seed, moveHistory]);

  useEffect(() => {
    // const params = { backgroundColor: 0xb7bad7 };

    // Debug
    const gui = new dat.GUI();

    // Canvas
    const canvas = ref.current;
    if (!canvas) return;

    // Scene
    const scene = new THREE.Scene();

    // Scene background
    // scene.background = new THREE.Color(params.backgroundColor);
    // gui.addColor(params, "backgroundColor").onChange(() => {
    //   scene.background = new THREE.Color(params.backgroundColor);
    // });

    // Texture loader
    const textureLoader = new THREE.TextureLoader();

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

    // One square is 1x1 world units, centered at the origin.
    const rows = puzzle.clues.length;
    const cols = puzzle.clues[0]?.length ?? 0;
    const worldX = (x: number): number => x - cols / 2;
    // Board y runs top-to-bottom, so map it to world -Z to keep the same orientation.
    const worldZ = (y: number): number => rows / 2 - y;

    const gridY = 0.03;
    const gridWidth = 0.08;
    const gridGeometry = new THREE.PlaneGeometry(1, gridWidth);
    gridGeometry.rotateX(-Math.PI / 2);
    const gridMaterial = new THREE.MeshBasicMaterial({
      color: 0x1f4d24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.3,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: true,
      depthWrite: false,
    });
    const grid = new THREE.Group();
    grid.name = "board-grid";
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x < cols; x++) {
        const gridLine = new THREE.Mesh(gridGeometry, gridMaterial);
        gridLine.position.set(worldX(x + 0.5), gridY, worldZ(y));
        grid.add(gridLine);
      }
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x <= cols; x++) {
        const gridLine = new THREE.Mesh(gridGeometry, gridMaterial);
        gridLine.position.set(worldX(x), gridY, worldZ(y + 0.5));
        gridLine.rotation.y = Math.PI / 2;
        grid.add(gridLine);
      }
    }
    scene.add(grid);

    const crossMaterial = new THREE.MeshBasicMaterial({
      color: 0xff0000,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: true,
      depthWrite: false,
    });
    const crossGeometry = new THREE.PlaneGeometry(0.26, 0.06);
    crossGeometry.rotateX(-Math.PI / 2);
    const createCross = (): THREE.Group => {
      const cross = new THREE.Group();
      const barA = new THREE.Mesh(crossGeometry, crossMaterial);
      barA.rotation.y = Math.PI / 4;
      const barB = new THREE.Mesh(crossGeometry, crossMaterial);
      barB.rotation.y = -Math.PI / 4;
      cross.add(barA, barB);
      return cross;
    };

    const clueGeometry = new THREE.PlaneGeometry(0.36, 0.36);
    clueGeometry.rotateX(-Math.PI / 2);
    clueGeometry.rotateY(Math.PI);
    const clueMaterials = new Map<number, THREE.MeshBasicMaterial>();
    const createClueMaterial = (clue: number): THREE.MeshBasicMaterial => {
      const clueCanvas = document.createElement("canvas");
      clueCanvas.width = 128;
      clueCanvas.height = 128;
      const context = clueCanvas.getContext("2d");
      if (!context) throw new Error("Could not create clue canvas context");
      context.clearRect(0, 0, 128, 128);
      context.fillStyle = "#1f4d24";
      context.font = "bold 84px Arial, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(clue), 64, 68);
      const texture = new THREE.CanvasTexture(clueCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    };
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const clue = puzzle.clues[y][x];
        if (clue < 0) continue;
        let material = clueMaterials.get(clue);
        if (!material) {
          material = createClueMaterial(clue);
          clueMaterials.set(clue, material);
        }
        const clueMesh = new THREE.Mesh(clueGeometry, material);
        clueMesh.position.set(worldX(x + 0.5), 0.04, worldZ(y + 0.5));
        clueMesh.name = `clue-${y}-${x}`;
        scene.add(clueMesh);
      }
    }

    const boardGroup = new THREE.Group();
    boardGroup.name = "board";
    scene.add(boardGroup);

    const courtYards: (CourtYard | null)[][] = Array.from({ length: rows }, () =>
      Array<CourtYard | null>(cols).fill(null)
    );

    const addCourtYard = (col: number, row: number): CourtYard => {
      const courtYard = new CourtYard(`${seed}-${col},${row}`);
      courtYard.position.set(worldX(col + 0.5), 0, worldZ(row + 0.5));
      boardGroup.add(courtYard);
      return courtYard;
    };

    const towerMeshes: Tower[][] = [];
    for (let y = 0; y <= rows; y++) {
      const row: Tower[] = [];
      for (let x = 0; x <= cols; x++) {
        const tower = createTower();
        tower.position.set(worldX(x), 0, worldZ(y));
        boardGroup.add(tower);
        row.push(tower);
      }
      towerMeshes.push(row);
    }

    const horWallMeshes: Wall[][] = [];
    for (let y = 0; y <= rows; y++) {
      const row: Wall[] = [];
      for (let x = 0; x < cols; x++) {
        const wall = createWall();
        wall.position.set(worldX(x + 0.5), 0, worldZ(y));
        boardGroup.add(wall);
        row.push(wall);
      }
      horWallMeshes.push(row);
    }

    const vertWallMeshes: Wall[][] = [];
    for (let y = 0; y < rows; y++) {
      const row: Wall[] = [];
      for (let x = 0; x <= cols; x++) {
        const wall = createWall();
        wall.position.set(worldX(x), 0, worldZ(y + 0.5));
        wall.rotation.y = Math.PI / 2;
        boardGroup.add(wall);
        row.push(wall);
      }
      vertWallMeshes.push(row);
    }

    const horCrossMeshes: THREE.Group[][] = [];
    for (let y = 0; y <= rows; y++) {
      const row: THREE.Group[] = [];
      for (let x = 0; x < cols; x++) {
        const cross = createCross();
        cross.position.set(worldX(x + 0.5), 0.035, worldZ(y));
        boardGroup.add(cross);
        row.push(cross);
      }
      horCrossMeshes.push(row);
    }

    const vertCrossMeshes: THREE.Group[][] = [];
    for (let y = 0; y < rows; y++) {
      const row: THREE.Group[] = [];
      for (let x = 0; x <= cols; x++) {
        const cross = createCross();
        cross.position.set(worldX(x), 0.035, worldZ(y + 0.5));
        boardGroup.add(cross);
        row.push(cross);
      }
      vertCrossMeshes.push(row);
    }

    const updateBoard = (currentBoard: SlitherlinkBoard): void => {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const inside = currentBoard.squares[y][x] === INSIDE_SQUARE;
          let courtYard = courtYards[y][x];
          if (inside && courtYard === null) {
            courtYard = addCourtYard(x, y);
            courtYards[y][x] = courtYard;
          }
          if (courtYard !== null) courtYard.visible = inside;
        }
      }
      for (let y = 0; y <= rows; y++) {
        for (let x = 0; x <= cols; x++) {
          towerMeshes[y][x].visible = isDotConnected(currentBoard, x, y);
        }
      }
      for (let y = 0; y <= rows; y++) {
        for (let x = 0; x < cols; x++) {
          horWallMeshes[y][x].visible = currentBoard.horEdges[y][x] === 1;
          horCrossMeshes[y][x].visible = currentBoard.horEdges[y][x] === -1;
        }
      }
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x <= cols; x++) {
          vertWallMeshes[y][x].visible = currentBoard.vertEdges[y][x] === 1;
          vertCrossMeshes[y][x].visible = currentBoard.vertEdges[y][x] === -1;
        }
      }
    };
    updateBoard(boardRef.current);

    type BoardHitData = {
      kind: "square" | "horEdge" | "vertEdge";
      row: number;
      col: number;
    };

    const hitboxes: THREE.Mesh[] = [];
    const hitboxMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    hitboxMaterial.visible = false;
    const squareHitboxGeometry = new THREE.BoxGeometry(1, 0.002, 1);
    const edgeHitboxGeometry = new THREE.BoxGeometry(1, 0.004, 0.3);
    const addHitbox = (geometry: THREE.BoxGeometry, x: number, y: number, z: number, data: BoardHitData): void => {
      const hitbox = new THREE.Mesh(geometry, hitboxMaterial);
      hitbox.position.set(x, y, z);
      hitbox.rotation.y = data.kind === "vertEdge" ? Math.PI / 2 : 0;
      hitbox.userData = data;
      hitbox.name = `${data.kind}-hitbox-${data.row}-${data.col}`;
      hitboxes.push(hitbox);
      scene.add(hitbox);
    };

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        addHitbox(squareHitboxGeometry, worldX(x + 0.5), 0.001, worldZ(y + 0.5), {
          kind: "square",
          row: y,
          col: x,
        });
      }
    }
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x < cols; x++) {
        addHitbox(edgeHitboxGeometry, worldX(x + 0.5), 0.003, worldZ(y), {
          kind: "horEdge",
          row: y,
          col: x,
        });
      }
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x <= cols; x++) {
        addHitbox(edgeHitboxGeometry, worldX(x), 0.003, worldZ(y + 0.5), {
          kind: "vertEdge",
          row: y,
          col: x,
        });
      }
    }

    // Textures & material
    const useColorMap = false;
    const colorsMaterial = new THREE.MeshStandardMaterial({
      depthTest: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    if (useColorMap) {
      const colorMapTexture = textureLoader.load("colormap.jpg");
      colorMapTexture.flipY = false;
      colorMapTexture.colorSpace = THREE.SRGBColorSpace;
      colorsMaterial.map = colorMapTexture;
    } else {
      colorsMaterial.color = new THREE.Color(0x00388eb9);
    }

    const mixers: THREE.AnimationMixer[] = []; // Array of mixers in case of many models

    // Model
    gltfLoader.load("model.glb", (gltf) => {
      const model = gltf.scene;
      const mixer = new THREE.AnimationMixer(model);

      if (colorsMaterial) {
        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            if (child.name === "Ground") {
              child.receiveShadow = true;
            } else {
              child.castShadow = true;
            }
          }
          // child.material = colorsMaterial;
        });
      }

      const actions: THREE.AnimationAction[] = [];
      for (let i = 0; i < gltf.animations.length; i++) {
        const clip = gltf.animations[i];
        // const n = clip.name.toLowerCase();
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = true;
        action.enabled = true;
        action.play();
        actions.push(action);
      }

      if (actions.length > 0) mixers.push(mixer);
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

    // Renderer: HayBale uses node materials, which require the WebGPU renderer
    // (it falls back to a WebGL 2 backend when WebGPU is unavailable).
    const renderer = new WebGPURenderer({ canvas: canvas, antialias: true });
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.setClearColor(0x000000, 0.0);
    // renderer.toneMapping = THREE.LinearToneMapping;
    // renderer.toneMappingExposure = 1;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown: { pointerId: number; x: number; y: number } | null = null;

    const getHit = (event: PointerEvent): THREE.Intersection | null => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObjects(hitboxes, false)[0] ?? null;
    };

    const handlePointerDown = (event: PointerEvent): void => {
      pointerDown =
        event.button === 0
          ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
          : null;
    };

    const handlePointerUp = (event: PointerEvent): void => {
      const down = pointerDown;
      pointerDown = null;
      if (!down || down.pointerId !== event.pointerId || event.button !== 0) return;
      if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return;

      const hit = getHit(event);
      if (!hit) return;
      const { kind, row, col } = hit.object.userData as BoardHitData;
      const previousBoard = boardRef.current;
      const nextBoard = previousBoard.clone();
      if (kind === "square") {
        nextBoard.squares[row][col] = getNextSquareState(nextBoard.squares[row][col]);
      } else if (kind === "horEdge") {
        nextBoard.horEdges[row][col] = getNextEdgeState(nextBoard.horEdges[row][col]);
      } else {
        nextBoard.vertEdges[row][col] = getNextEdgeState(nextBoard.vertEdges[row][col]);
      }
      const move = getMove(previousBoard, nextBoard);
      if (move) {
        setMoveHistory((history) => pushMove(history, move));
      }
      boardRef.current = nextBoard;
      setBoard(nextBoard);
      updateBoard(nextBoard);
      requestRender();
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (pointerDown !== null) return;
      canvas.style.cursor = getHit(event) ? "pointer" : "";
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointermove", handlePointerMove);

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
      if (animationFrame !== 0) return;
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

    controls.addEventListener("change", requestRender);
    void renderer.init().then(() => {
      rendererReady = true;
      requestRender();
    });

    return () => {
      window.removeEventListener("resize", handleResize);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointermove", handlePointerMove);
      controls.removeEventListener("change", requestRender);
      window.cancelAnimationFrame(animationFrame);
      for (const row of courtYards) {
        for (const courtYard of row) {
          courtYard?.dispose();
        }
      }
      void renderer.dispose();
    };
  }, []);

  return (
    <StyledApp>
      <canvas ref={ref} className="webgl"></canvas>
    </StyledApp>
  );
}
