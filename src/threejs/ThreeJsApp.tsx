import * as dat from "lil-gui";
import * as THREE from "three";
import {
  createBoardFromMoveHistory,
  getMove,
  getOrCreateSeed,
  loadHistory,
  saveHistory,
} from "../App";
import { createGroundMaterial, GROUND_COLORS } from "./assets/materials/GroundMaterial";
import { generateUniquePuzzle, pushMove } from "../../common";
import { useEffect, useRef, useState } from "react";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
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

const StyledBoardLink = styled.a`
  position: fixed;
  top: 12px;
  left: 12px;
  z-index: 1;
  padding: 8px 16px;
  border: 1px solid #2b2b2b;
  border-radius: 4px;
  background: #ffffff;
  color: #2b2b2b;
  font-size: 16px;
  text-decoration: none;

  &:hover {
    background: #f0ede6;
  }
`;

export function ThreeJsApp() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seed] = useState(() => getOrCreateSeed());
  const [puzzle] = useState(() => generateUniquePuzzle(seed));
  const [history, setHistory] = useState(() => loadHistory(seed));
  const [board, setBoard] = useState(() => createBoardFromMoveHistory(history.moveHistory));
  const boardRef = useRef(board);
  boardRef.current = board;
  const boardViewRef = useRef<SlitherlinkBoardThreeJs | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});

  useEffect(() => {
    saveHistory(seed, history);
  }, [seed, history]);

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
    const groundMaterial = createGroundMaterial({ color: GROUND_COLORS.grass });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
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
          setHistory((current) => ({
            ...current,
            moveHistory: pushMove(current.moveHistory, move),
          }));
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
    // Orbit around a point just above the ground and stop at the horizon, so
    // the camera can never be orbited below y = 0.2.
    controls.target.set(0, 0.2, 0);
    controls.maxPolarAngle = Math.PI / 2;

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
      groundMaterial.dispose();
      gui.destroy();
      void renderer.dispose();
    };
  }, [puzzle, seed]);

  return (
    <StyledApp>
      <canvas ref={ref} className="webgl"></canvas>
      <StyledBoardLink href={`/?seed=${encodeURIComponent(seed)}`}>2D</StyledBoardLink>
    </StyledApp>
  );
}
