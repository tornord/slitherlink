import * as THREE from "three";
import {
  abs,
  cross,
  dFdx,
  dFdy,
  dot,
  faceDirection,
  float,
  fwidth,
  length,
  max,
  min,
  mix,
  mx_noise_float as mxNoiseFloat,
  mx_worley_noise_float as mxWorleyNoiseFloat,
  normalView,
  positionView,
  positionWorld,
  sign,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from "three/tsl";
import { MeshLambertNodeMaterial } from "three/webgpu";

export const GROUND_COLORS = {
  grass: 0x6fa832,
  dryGrass: 0xb6ab35,
  gray: 0x8b8a84,
  unknown: 0x808080,
} as const;

export type GroundMaterialOptions = {
  color?: THREE.ColorRepresentation;
  /** Flock tufts per world unit. Higher gives a finer grain. */
  density?: number;
  /** Strength of the light and dark patches, 0..1 */
  patchiness?: number;
  /** Height of the fuzzy surface, 0 turns the bumps off */
  bumpiness?: number;
};

/**
 * Stylized model-railway flock/felt ground, fully procedural.
 * The pattern follows world X and Z, so neighbouring meshes line up without UVs.
 * Change the colour at any time with `material.baseColor.set(...)`.
 */
export function createGroundMaterial({
  color = GROUND_COLORS.grass,
  density = 28,
  patchiness = 0.6,
  bumpiness = 1,
}: GroundMaterialOptions = {}): MeshLambertNodeMaterial & { baseColor: THREE.Color } {
  const baseColor = new THREE.Color(color);
  const base = uniform(baseColor);
  const p = positionWorld.xz;

  // Fine detail fades out when it gets smaller than a few pixels, to avoid shimmering
  const footprint = length(fwidth(p));
  const detail = float(1).sub(smoothstep(0.35, 1.1, footprint.mul(density)));

  // Large soft patches, like flock sprinkled by hand
  const broad = mxNoiseFloat(p.mul(1.1));
  const medium = mxNoiseFloat(p.mul(3.7).add(vec2(17.3, 5.1)));
  const patches = broad.mul(0.65).add(medium.mul(0.35));

  // Round tufts: two layers of cellular noise
  const warp = vec2(mxNoiseFloat(p.mul(9)), mxNoiseFloat(p.mul(9).add(31.7))).mul(0.025);
  const q = p.add(warp);
  const tuftA = float(1).sub(mxWorleyNoiseFloat(q.mul(density), 1));
  const tuftB = float(1).sub(mxWorleyNoiseFloat(q.mul(density * 1.9).add(vec2(11.2, 47.9)), 1));
  const tufts = tuftA.mul(0.65).add(tuftB.mul(0.35));

  // Short felt fibres lying in two directions
  const fibreA = mxNoiseFloat(
    vec2(dot(q, vec2(0.8, 0.6)).mul(density * 3), dot(q, vec2(-0.6, 0.8)).mul(density * 0.7))
  );
  const fibreB = mxNoiseFloat(
    vec2(dot(q, vec2(0.28, -0.96)).mul(density * 3), dot(q, vec2(0.96, 0.28)).mul(density * 0.7))
  );
  const fibres = max(fibreA, fibreB);

  // All shades are derived from the base colour. Gray stays gray.
  const brightest = max(base.r, max(base.g, base.b));
  const darkest = min(base.r, min(base.g, base.b));
  const saturation = brightest.sub(darkest).div(max(brightest, 0.001));
  const baseVector = vec3(base.r, base.g, base.b);
  // const shadow = baseVector.mul(mix(vec3(0.55), vec3(0.45, 0.6, 0.6), saturation));
  const shadow = baseVector.mul(mix(vec3(0.75), vec3(0.65, 0.78, 0.78), saturation));
  const highlight = baseVector.mul(mix(vec3(1.4), vec3(1.7, 1.45, 0.9), saturation));
  const warm = baseVector.mul(mix(vec3(1.0), vec3(1.3, 1.05, 0.7), saturation));
  const cool = baseVector.mul(mix(vec3(0.85), vec3(0.7, 0.9, 0.85), saturation));

  let albedo = mix(base, warm, smoothstep(0.05, 0.55, patches).mul(patchiness));
  albedo = mix(albedo, cool, smoothstep(0.05, 0.55, patches.negate()).mul(patchiness));
  albedo = mix(
    albedo,
    shadow,
    float(1)
      .sub(smoothstep(0.2, 0.55, tufts))
      .mul(detail)
      .mul(0.8)
  );
  albedo = mix(albedo, highlight, smoothstep(0.62, 0.9, tufts).mul(detail).mul(0.7));
  albedo = mix(albedo, highlight, smoothstep(0.3, 0.7, fibres).mul(detail).mul(0.45));

  const material = new MeshLambertNodeMaterial(); // diffuse only, no specular highlights
  material.colorNode = albedo;

  if (bumpiness > 0) {
    // Bump mapping from the procedural height, using screen space derivatives
    const height = tufts
      .add(fibres.mul(0.3))
      .mul(detail)
      .mul(0.018 * bumpiness);
    const dpdx = dFdx(positionView);
    const dpdy = dFdy(positionView);
    const r1 = cross(dpdy, normalView);
    const r2 = cross(normalView, dpdx);
    const det = dot(dpdx, r1).mul(faceDirection);
    const gradient = r1
      .mul(dFdx(height))
      .add(r2.mul(dFdy(height)))
      .mul(sign(det));
    material.normalNode = normalView.mul(abs(det)).sub(gradient).normalize();
  }

  return Object.assign(material, { baseColor });
}
