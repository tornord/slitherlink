import * as THREE from "three";
import wallBaseColorUrl from "./wall/wall-base-color.jpeg";
import wallDisplacementUrl from "./wall/wall-displacement.jpeg";
import wallNormalMapUrl from "./wall/wall-normal-map.jpeg";
import wallRoughnessUrl from "./wall/wall-roughness.jpeg";

const textureLoader = new THREE.TextureLoader();

const createWallMaterial = (repeat: number): THREE.MeshStandardMaterial => {
  const baseColor = textureLoader.load(wallBaseColorUrl);
  baseColor.colorSpace = THREE.SRGBColorSpace;

  const normalMap = textureLoader.load(wallNormalMapUrl);
  const displacementMap = textureLoader.load(wallDisplacementUrl);
  const roughnessMap = textureLoader.load(wallRoughnessUrl);

  for (const texture of [baseColor, normalMap, displacementMap, roughnessMap]) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
  }

  return new THREE.MeshStandardMaterial({
    map: baseColor,
    normalMap,
    displacementMap,
    roughnessMap,
    displacementScale: 0.003,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
  });
};

export const WALL_MATERIAL = createWallMaterial(4.2);
export const TOWER_WALL_MATERIAL = createWallMaterial(3);
