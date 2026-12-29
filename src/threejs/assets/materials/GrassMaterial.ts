import * as THREE from "three";
import grassBaseColorUrl from "./grass/grass-base-color.jpeg";
import grassDisplacementUrl from "./grass/grass-displacement.jpeg";
import grassNormalMapUrl from "./grass/grass-normal-map.jpeg";
import grassRoughnessUrl from "./grass/grass-roughness.jpeg";

const textureLoader = new THREE.TextureLoader();
const GRASS_TEXTURE_REPEAT = 3;

const baseColor = textureLoader.load(grassBaseColorUrl);
baseColor.colorSpace = THREE.SRGBColorSpace;
const normalMap = textureLoader.load(grassNormalMapUrl);
const displacementMap = textureLoader.load(grassDisplacementUrl);
const roughnessMap = textureLoader.load(grassRoughnessUrl);

for (const texture of [baseColor, normalMap, displacementMap, roughnessMap]) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(GRASS_TEXTURE_REPEAT, GRASS_TEXTURE_REPEAT);
}

export const GRASS_MATERIAL = new THREE.MeshStandardMaterial({
  map: baseColor,
  normalMap,
  displacementMap,
  roughnessMap,
  displacementScale: 0,
  roughness: 1,
  metalness: 0,
});
