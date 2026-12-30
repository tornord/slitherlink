import { MeshStandardNodeMaterial } from "three/webgpu";

export const METAL_MATERIAL = new MeshStandardNodeMaterial({
  color: 0x3d4144,
  roughness: 0.55,
  metalness: 0.8,
  flatShading: true,
});
