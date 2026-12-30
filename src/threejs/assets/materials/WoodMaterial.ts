import { attribute, color, mix, mx_noise_float, smoothstep, vec3 } from "three/tsl";
import { MeshStandardNodeMaterial } from "three/webgpu";

export const WOOD_MATERIAL = new MeshStandardNodeMaterial({
  roughness: 0.95,
  metalness: 0,
  flatShading: true,
});

const grain = attribute("grain", "vec3");
const streaks = mx_noise_float(grain.mul(vec3(0.6, 9, 9)));
const patches = mx_noise_float(grain.mul(vec3(0.5, 1.5, 1.5)));
const t = smoothstep(-0.15, 0.25, streaks.add(patches.mul(0.6)));
WOOD_MATERIAL.colorNode = mix(color(0x4a3120), color(0x7c5734), t);
