import * as THREE from "three";
import {
  abs,
  atan,
  color,
  cross,
  dFdx,
  dFdy,
  faceDirection,
  float,
  length,
  mix,
  mx_noise_float as mxNoiseFloat,
  normalLocal,
  normalView,
  positionLocal,
  positionView,
  sign,
  sin,
  smoothstep,
  vec3,
} from "three/tsl";
import { MeshStandardNodeMaterial, type Node } from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { ROPE_MATERIAL } from "./materials/RopeMaterial";

// The procedural straw pattern is scaled up: its fine noise aliases (flickers)
// when the bale is small on screen or the scene is zoomed out.
const HAY_PATTERN_SCALE = 6;

export interface HayBaleOptions {
  shape?: "square" | "round";
  /** Size along X (for round bales this is the axis of the roll) */
  length?: number;
  /** Size along Y (diameter for round bales) */
  height?: number;
  /** Size along Z (square bales only) */
  width?: number;
  /** Same seed gives the same bale */
  seed?: number;
}

/** Hay bale sitting on y = 0, centred on X and Z. Needs WebGPURenderer. */
export class HayBale extends THREE.Group {
  private readonly resources: { dispose(): void }[] = [];

  constructor(options: HayBaleOptions = {}) {
    super();
    this.name = "HayBale";

    const { shape = "square", length: L = 1, height: H = 1, seed = 1 } = options;
    const round = shape === "round";
    const W = round ? H : (options.width ?? 1);
    const unit = Math.min(L, H, W);

    // ---------- body ----------
    let body: THREE.BufferGeometry;
    if (round) {
      const R = H / 2;
      const b = unit * 0.1; // edge rounding
      const profile = [new THREE.Vector2(0, -L / 2)];
      for (let i = 0; i <= 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
        profile.push(new THREE.Vector2(R - b + Math.cos(a) * b, -L / 2 + b + Math.sin(a) * b));
      }
      for (let i = 1; i < 24; i++) profile.push(new THREE.Vector2(R, -L / 2 + b + ((L - 2 * b) * i) / 24));
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * (Math.PI / 2);
        profile.push(new THREE.Vector2(R - b + Math.cos(a) * b, L / 2 - b + Math.sin(a) * b));
      }
      profile.push(new THREE.Vector2(0, L / 2));
      body = new THREE.LatheGeometry(profile, 64).rotateZ(-Math.PI / 2);
    } else {
      body = new RoundedBoxGeometry(L, H, W, 10, unit * 0.14);
    }

    // Lumpy surface. It depends only on position, so seams stay closed.
    const pos = body.getAttribute("position");
    const p = new THREE.Vector3();
    const k = 7 / unit;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const n =
        Math.sin(p.x * k + seed) * Math.sin(p.y * k * 1.3 + seed * 2) +
        Math.sin(p.z * k * 1.7 + seed * 3) * Math.sin((p.x + p.y) * k * 0.8);
      p.multiplyScalar(1 + n * 0.012);
      pos.setXYZ(i, p.x, p.y, p.z);
    }

    this.addMesh(body, this.strawMaterial(round, unit, seed), H / 2);

    // ---------- twine ----------
    for (const side of [-1, 1]) {
      const points: THREE.Vector3[] = [];
      for (let i = 0; i < 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        // round: circle. square: superellipse that hugs the rounded box
        const e = round ? 1 : 0.2;
        const y = Math.sign(c) * Math.abs(c) ** e * (H / 2) * 1.012;
        if (round) {
          const z = Math.sign(s) * Math.abs(s) ** e * (W / 2) * 1.012;
          points.push(new THREE.Vector3(side * L * 0.24, y, z));
        } else {
          // Square bales: rotated 90 degrees from the round layout (seen from
          // above), so the twine loops around the X/Y cross-section, spaced
          // along Z.
          const x = Math.sign(s) * Math.abs(s) ** e * (L / 2) * 1.012;
          points.push(new THREE.Vector3(x, y, side * W * 0.24));
        }
      }
      const curve = new THREE.CatmullRomCurve3(points, true);
      this.addMesh(new THREE.TubeGeometry(curve, 192, unit * 0.036, 6, true), ROPE_MATERIAL, H / 2);
    }
  }

  private addMesh(geometry: THREE.BufferGeometry, material: THREE.Material, y: number): void {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    this.add(mesh);
    this.resources.push(geometry);
  }

  private strawMaterial(round: boolean, unit: number, seed: number): MeshStandardNodeMaterial {
    const material = new MeshStandardNodeMaterial({ metalness: 0 });
    const p = positionLocal.div(unit * HAY_PATTERN_SCALE); // pattern scales with the bale
    const offset = vec3(seed * 7.13, seed * 3.71, seed * 5.29);
    const noise = (scale: Node<"vec3">) => mxNoiseFloat(p.mul(scale).add(offset));

    // Fibres: stretched noise. Square bales run along Z, round bales wrap around X.
    const stretch = round ? vec3(38, 3, 3) : vec3(34, 34, 3);
    const warp = noise(vec3(3, 3, 3)).mul(0.04);
    const q = p.add(warp);
    const fibreA = mxNoiseFloat(q.mul(stretch).add(offset));
    const fibreB = mxNoiseFloat(q.mul(stretch.mul(1.9)).add(offset.mul(2)));
    let fibres = fibreA.mul(0.65).add(fibreB.mul(0.35));

    // Cut ends: stalk ends on square bales, a rolled spiral on round ones
    const endMask = smoothstep(0.6, 0.9, abs(round ? normalLocal.x : normalLocal.z));
    let ends;
    if (round) {
      const radius = length(p.yz);
      const angle = atan(p.z, p.y);
      const spiral = sin(
        radius
          .mul(48)
          .add(angle)
          .add(noise(vec3(9, 9, 9)).mul(2.5))
      );
      ends = spiral.mul(0.35).add(noise(vec3(30, 30, 30)).mul(0.6));
    } else {
      ends = noise(vec3(30, 30, 8));
    }
    fibres = mix(fibres, ends, endMask);

    // Colour variation
    const tone = smoothstep(-0.5, 0.55, fibres);
    let albedo = mix(color(0x6e4a17), color(0xc99a3b), smoothstep(0, 0.55, tone));
    albedo = mix(albedo, color(0xf0d382), smoothstep(0.55, 1, tone));
    const bleached = smoothstep(0.05, 0.6, noise(vec3(2.2, 2.2, 2.2)));
    albedo = mix(albedo, albedo.mul(vec3(1.2, 1.18, 1.12)), bleached);
    const green = smoothstep(0.15, 0.6, noise(vec3(3.5, 3.5, 3.5)).negate());
    albedo = mix(albedo, albedo.mul(vec3(0.75, 0.95, 0.6)), green.mul(0.6));
    const grounded = smoothstep(-0.05, 0.6, positionLocal.y.add(unit * 0.5).div(unit));
    material.colorNode = albedo.mul(mix(float(0.6), float(1), grounded));

    material.roughnessNode = mix(float(0.98), float(0.68), tone);
    material.normalNode = bump(fibres.mul(unit * 0.012));
    return material;
  }

  dispose(): void {
    for (const r of this.resources) r.dispose();
  }
}

/**
 * Three square bales stacked in a triangle: two on the ground and one on top
 * in the middle, with a little yaw and spacing so the pile looks loose.
 */
export function createSquareHayBaleStack(scale = 1): THREE.Group {
  const options = { length: 1, height: 1, width: 2 } as const;
  const groundOffset = options.length / 2 + 0.22;
  const layout: { x: number; y: number; z: number; rotation: number }[] = [
    { x: -groundOffset, y: 0, z: -0.06, rotation: -0.16 },
    { x: groundOffset, y: 0, z: 0.07, rotation: 0.1 },
    { x: 0, y: options.height + 0.02, z: 0.01, rotation: 0.04 },
  ];
  const stack = new THREE.Group();
  stack.name = "SquareHayBaleStack";
  for (const { x, y, z, rotation } of layout) {
    const bale = new HayBale(options);
    bale.position.set(x, y, z);
    bale.rotation.y = rotation;
    stack.add(bale);
  }
  stack.scale.setScalar(scale);
  return stack;
}

/**
 * Three round bales stacked in an equilateral triangle as seen from the
 * camera: two beside each other on the ground and one centred on top, with
 * their circular ends facing +Z.
 */
export function createRoundHayBaleStack(scale = 1): THREE.Group {
  const options = { shape: "round", length: 2, height: 1.1 } as const;
  const groundOffset = options.height / 2;
  const topY = (Math.sqrt(3) / 2) * options.height;
  const positions: [number, number][] = [
    [-groundOffset, 0],
    [groundOffset, 0],
    [0, topY],
  ];
  const stack = new THREE.Group();
  stack.name = "RoundHayBaleStack";
  for (const [x, y] of positions) {
    const bale = new HayBale(options);
    bale.position.set(x, y, 0);
    bale.rotation.y = Math.PI / 2; // circular ends face the camera
    stack.add(bale);
  }
  stack.scale.setScalar(scale);
  return stack;
}

/** Bump mapping from a procedural height (screen space derivatives) */
function bump(height: Node<"float">): Node<"vec3"> {
  const dpdx = dFdx(positionView);
  const dpdy = dFdy(positionView);
  const r1 = cross(dpdy, normalView);
  const r2 = cross(normalView, dpdx);
  const det = dpdx.dot(r1).mul(faceDirection);
  const grad = sign(det).mul(r1.mul(dFdx(height)).add(r2.mul(dFdy(height))));
  return abs(det).mul(normalView).sub(grad).normalize();
}
