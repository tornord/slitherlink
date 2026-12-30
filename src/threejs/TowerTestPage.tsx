import * as THREE from "three";
import { useEffect, useRef } from "react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import styled from "@emotion/styled";

import { GRASS_MATERIAL } from "./assets/materials/GrassMaterial";
import { Tower } from "./assets/Tower";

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

// Same options as createTower() in ThreeJsApp.tsx.
function createTower(): Tower {
  return new Tower({ height: 0.48, width: 0.28 });
}

export function TowerTestPage() {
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

    // Tower
    const tower = createTower();
    scene.add(tower);

    // Window sizes
    const sizes = { width: window.innerWidth, height: window.innerHeight };

    // Camera framed on the (small) tower
    const camera = new THREE.PerspectiveCamera(45, sizes.width / sizes.height, 0.01, 100);
    camera.position.set(0.55, 0.4, 0.75);
    scene.add(camera);

    // Controls
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.24, 0);
    controls.enableDamping = true;
    controls.minDistance = 0.2;
    controls.maxDistance = 5;
    controls.maxPolarAngle = Math.PI / 2;
    controls.update();

    // Renderer
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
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
    const render = () => {
      animationFrame = 0;
      controls.update();
      renderer.render(scene, camera);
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
    requestRender();

    return () => {
      controls.removeEventListener("change", requestRender);
      THREE.DefaultLoadingManager.onLoad = previousOnLoad;
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <StyledApp>
      <canvas ref={ref} className="webgl"></canvas>
    </StyledApp>
  );
}
