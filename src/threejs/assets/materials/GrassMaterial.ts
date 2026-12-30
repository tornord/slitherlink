import * as THREE from "three";
import grassBaseColorUrl from "./grass/grass-base-color.jpeg";
import grassDisplacementUrl from "./grass/grass-displacement.jpeg";
import grassNormalMapUrl from "./grass/grass-normal-map.jpeg";

const textureLoader = new THREE.TextureLoader();
const GRASS_TEXTURE_REPEAT = 3;

const baseColor = textureLoader.load(grassBaseColorUrl);
baseColor.colorSpace = THREE.SRGBColorSpace;
const normalMap = textureLoader.load(grassNormalMapUrl);
const displacementMap = textureLoader.load(grassDisplacementUrl);

for (const texture of [baseColor, normalMap, displacementMap]) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(GRASS_TEXTURE_REPEAT, GRASS_TEXTURE_REPEAT);
}

// Lambert has no specular term, which keeps the grass matte; it still supports
// the normal and displacement maps.
export const GRASS_MATERIAL = new THREE.MeshLambertMaterial({
  map: baseColor,
  normalMap,
  displacementMap,
  displacementScale: 0,
});
