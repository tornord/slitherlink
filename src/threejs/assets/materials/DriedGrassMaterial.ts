import * as THREE from "three";
import driedGrassBaseColorUrl from "./dried-grass/dried-grass-base-color.jpeg";
import driedGrassDisplacementUrl from "./dried-grass/dried-grass-displacement.jpeg";
import driedGrassNormalMapUrl from "./dried-grass/dried-grass-normal-map.jpeg";
import driedGrassRoughnessUrl from "./dried-grass/dried-grass-roughness.jpeg";

const textureLoader = new THREE.TextureLoader();
const DRIED_GRASS_TEXTURE_REPEAT = 0.75;

const baseColor = textureLoader.load(driedGrassBaseColorUrl);
baseColor.colorSpace = THREE.SRGBColorSpace;
const normalMap = textureLoader.load(driedGrassNormalMapUrl);
const displacementMap = textureLoader.load(driedGrassDisplacementUrl);
const roughnessMap = textureLoader.load(driedGrassRoughnessUrl);

for (const texture of [baseColor, normalMap, displacementMap, roughnessMap]) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(DRIED_GRASS_TEXTURE_REPEAT, DRIED_GRASS_TEXTURE_REPEAT);
}

export const DRIED_GRASS_MATERIAL = new THREE.MeshStandardMaterial({
  map: baseColor,
  normalMap,
  displacementMap,
  roughnessMap,
  displacementScale: 0.03,
  roughness: 1,
  metalness: 0,
});
