import * as dat from "lil-gui";
import * as THREE from "three";
import { useEffect, useRef } from "react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import styled from "@emotion/styled";

import { createGroundMaterial, GROUND_COLORS } from "./assets/materials/GroundMaterial";
import { MeshStandardNodeMaterial, WebGPURenderer } from "three/webgpu";

const StyledApp = styled.div(
  () => `
    .webgl
    {
        position: fixed;
        top: 0;
        left: 0;
        outline: none;

        background: linear-gradient(to bottom, #e3e9ec 0%, #a099a4 100%);
    }
  `
);

const BASE_DENSITY = 28;

export function GroundMaterialTestPage() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    // Scene
    const scene = new THREE.Scene();

    // Lights (same as ThreeJsApp.tsx)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x404040, 1.5);
    hemiLight.position.set(0, 1, 0);
    scene.add(hemiLight);

    const spotLight = new THREE.SpotLight(0xffffff, 600);
    spotLight.position.set(0, 10, 0);
    spotLight.castShadow = true;
    spotLight.shadow.radius = 5;
    spotLight.shadow.blurSamples = 25;
    scene.add(spotLight);

    // Ground material: color is live, scale is the inverse of pattern density.
    const params = { color: `#${GROUND_COLORS.grass.toString(16).padStart(6, "0")}`, scale: 1.5 };
    const groundGeometry = new THREE.PlaneGeometry(10, 10);
    let groundMaterial = createGroundMaterial({ color: params.color, density: BASE_DENSITY / params.scale });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Small reference block so the scale of the material is easy to judge.
    const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
    const blockMaterial = new MeshStandardNodeMaterial({ color: 0x9a9a9a, roughness: 1, metalness: 0 });
    const block = new THREE.Mesh(blockGeometry, blockMaterial);
    block.position.set(0, 0.5, 0);
    block.castShadow = true;
    scene.add(block);

    // Window sizes
    const sizes = { width: window.innerWidth, height: window.innerHeight };

    // Camera
    const camera = new THREE.PerspectiveCamera(45, sizes.width / sizes.height, 0.1, 100);
    camera.position.set(7, 6, 9);
    scene.add(camera);

    // Controls
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.5, 0);
    controls.enableDamping = true;
    controls.minDistance = 1;
    controls.maxDistance = 40;
    controls.maxPolarAngle = Math.PI / 2;
    controls.update();

    // Renderer: the ground material is a node material, so it needs the WebGPU
    // renderer (which falls back to a WebGL 2 backend when WebGPU is unavailable).
    const renderer = new WebGPURenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.setClearColor(0x000000, 0.0);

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

    // Render on demand: only redraw when the camera, material color or scale changes.
    let animationFrame = 0;
    let rendererReady = false;

    const render = () => {
      animationFrame = 0;
      if (!rendererReady) return;
      controls.update();
      renderer.render(scene, camera);
      // WebGPURenderer starts an internal animation loop from render(); stop it
      // again so nothing keeps running until the next requested frame.
      (renderer as unknown as { _animation?: { stop(): void } })._animation?.stop();
    };
    function requestRender(): void {
      if (animationFrame !== 0) return;
      animationFrame = window.requestAnimationFrame(render);
    }
    controls.addEventListener("change", requestRender);
    const previousOnLoad = THREE.DefaultLoadingManager.onLoad;
    THREE.DefaultLoadingManager.onLoad = () => {
      previousOnLoad?.();
      requestRender();
    };
    void renderer.init().then(() => {
      rendererReady = true;
      requestRender();
    });

    const gui = new dat.GUI();
    gui.addColor(params, "color").name("color").onChange(() => {
      groundMaterial.baseColor.set(params.color);
      requestRender();
    });
    gui
      .add(params, "scale", 0.25, 4, 0.05)
      .name("material scale")
      .onChange(() => {
        const previousMaterial = groundMaterial;
        groundMaterial = createGroundMaterial({ color: params.color, density: BASE_DENSITY / params.scale });
        ground.material = groundMaterial;
        previousMaterial.dispose();
        requestRender();
      });

    return () => {
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("change", requestRender);
      THREE.DefaultLoadingManager.onLoad = previousOnLoad;
      window.cancelAnimationFrame(animationFrame);
      controls.dispose();
      gui.destroy();
      groundMaterial.dispose();
      groundGeometry.dispose();
      blockGeometry.dispose();
      blockMaterial.dispose();
      void renderer.dispose();
    };
  }, []);

  return (
    <StyledApp>
      <canvas ref={ref} className="webgl"></canvas>
    </StyledApp>
  );
}
