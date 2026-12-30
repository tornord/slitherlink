import * as THREE from "three";
import { useEffect, useRef } from "react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import styled from "@emotion/styled";
import { WebGPURenderer } from "three/webgpu";

import { createRoundHayBaleStack, createSquareHayBaleStack, HayBale } from "./assets/HayBale";
import { GRASS_MATERIAL } from "./assets/materials/GrassMaterial";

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

export function HayBaleTestPage() {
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

    // Grass ground (same as ThreeJsApp.tsx)
    const groundGeometry = new THREE.PlaneGeometry(10, 10);
    const ground = new THREE.Mesh(groundGeometry, GRASS_MATERIAL);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Hay bale stacks, one for each shape option
    const squareStack = createSquareHayBaleStack();
    squareStack.position.x = -1.7;
    scene.add(squareStack);

    const roundStack = createRoundHayBaleStack();
    roundStack.position.x = 1.7;
    scene.add(roundStack);

    // Window sizes
    const sizes = { width: window.innerWidth, height: window.innerHeight };

    // Camera
    const camera = new THREE.PerspectiveCamera(45, sizes.width / sizes.height, 0.1, 100);
    camera.position.set(0, 3, 9);
    scene.add(camera);

    // Controls
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = true;
    controls.minDistance = 1;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI / 2;
    controls.update();

    // Renderer: HayBale uses node materials, so it needs the WebGPU renderer
    // (which falls back to a WebGL 2 backend when WebGPU is unavailable).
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

    // Render on demand: only redraw when the camera or viewport changes.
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

    return () => {
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("change", requestRender);
      THREE.DefaultLoadingManager.onLoad = previousOnLoad;
      window.cancelAnimationFrame(animationFrame);
      controls.dispose();
      for (const stack of [squareStack, roundStack]) {
        stack.traverse((child) => {
          if (child instanceof HayBale) child.dispose();
        });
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
