import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";

import { METAL_MATERIAL } from "./materials/MetalMaterial";
import { Prop } from "./parts";
import { ROPE_MATERIAL } from "./materials/RopeMaterial";
import { WOOD_MATERIAL } from "./materials/WoodMaterial";

const stone = new MeshStandardNodeMaterial({ color: 0x77705a, roughness: 1, metalness: 0, flatShading: true });
const bottomMaterial = new MeshStandardNodeMaterial({ color: 0x2c1b10, roughness: 1, metalness: 0, flatShading: true });

/** Low poly medieval well standing on y = 0. The roller runs along X. */
export class Well extends Prop {
  constructor() {
    super();
    this.name = "Well";

    const R = 2; // outer radius of the stone wall
    this.stoneWall(R);
    this.woodwork(R + 0.2);
    this.hanging();
  }

  /** One curved block of the ring wall */
  private brick(rIn: number, rOut: number, a0: number, a1: number, y: number, h: number): void {
    const shape = new THREE.Shape();
    const at = (r: number, a: number) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    const am = (a0 + a1) / 2;
    shape.setFromPoints([at(rOut, a0), at(rOut, am), at(rOut, a1), at(rIn, a1), at(rIn, am), at(rIn, a0)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2).translate(0, y, 0);
    this.part(g, stone);
  }

  private stoneWall(R: number): void {
    const rows = 5;
    const rowH = 0.42;
    const count = 16;
    const step = (Math.PI * 2) / count;

    for (let row = 0; row <= rows; row++) {
      const cap = row === rows;
      const out = cap ? R + 0.08 : R;
      const inner = cap ? R - 0.5 : R - 0.42;
      for (let i = 0; i < count; i++) {
        const a = (i + (row % 2) * 0.5) * step;
        const jitter = (this.random() - 0.5) * 0.05;
        this.brick(inner, out + jitter, a + 0.01, a + step - 0.01, row * rowH, (cap ? 0.34 : rowH) - 0.03);
      }
    }

    // recessed core, so there are no holes between the bricks
    const core = [
      [R - 0.07, 0],
      [R - 0.07, rows * rowH],
      [R - 0.36, rows * rowH],
      [R - 0.36, 0],
    ];
    for (let i = 0; i < 3; i++) {
      const points = core.slice(i, i + 2).map(([r, y]) => new THREE.Vector2(r, y));
      this.part(new THREE.LatheGeometry(points, 32), stone);
    }

    // dark brown floor at the bottom of the well
    const bottom = this.part(new THREE.CylinderGeometry(R - 0.3, R - 0.3, 0.08, 32), bottomMaterial);
    bottom.position.y = 0.12;
  }

  /** Square timber between two points */
  private beam(a: [number, number, number], b: [number, number, number], thickness: number): void {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const mesh = this.plank(thickness, dir.length(), thickness, 0, 0, 0);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  }

  private woodwork(postX: number): void {
    const tieY = 5.55;
    const ridgeY = 7.15;
    const eaveZ = 1.9;

    for (const s of [-1, 1]) {
      const x = s * postX;
      this.beam([x, 0, 0], [x, ridgeY - 0.1, 0], 0.44);
      this.plank(0.42, 0.42, eaveZ * 2, x + s * 0.12, tieY, 0); // tie beam

      for (const z of [-1, 1]) {
        this.beam([x, tieY - 1.15, 0], [x, tieY - 0.1, z * 1.15], 0.24); // brace
        this.beam([x, ridgeY, 0], [x, tieY + 0.1, z * eaveZ], 0.26); // rafter
      }
      // iron bolt on the post
      this.part(new THREE.OctahedronGeometry(0.1), METAL_MATERIAL).position.set(x + s * 0.25, 3.75, 0);
    }

    // roof: four overlapping boards on each side
    const rise = ridgeY - tieY;
    const run = eaveZ + 0.2;
    const slope = Math.atan2(rise, run);
    const boardW = Math.hypot(rise, run) / 4;
    for (const z of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const d = (i + 0.5) * boardW; // distance down from the ridge
        const length = postX * 2 + 1.2 + this.random() * 0.12;
        const board = this.plank(length, 0.11, boardW + 0.07, 0, 0, 0);
        board.position.set(0, ridgeY + 0.27 - Math.sin(slope) * d, z * Math.cos(slope) * d);
        board.rotation.x = z * (slope - 0.04); // tilted a bit so the edges overlap
      }
    }

    // roller with a crank pin on the left
    const roller = new THREE.CylinderGeometry(0.24, 0.24, postX * 2, 8).rotateZ(Math.PI / 2);
    this.part(this.grain(roller, 0), WOOD_MATERIAL).position.y = 3.75;
    const pin = new THREE.CylinderGeometry(0.09, 0.09, 1, 6).rotateZ(Math.PI / 2);
    this.part(this.grain(pin, 0), WOOD_MATERIAL).position.set(-postX - 0.55, 3.75, 0);
  }

  /** Rope coil, hanging rope and bucket */
  private hanging(): void {
    for (let i = 0; i < 6; i++) {
      const loop = new THREE.TorusGeometry(0.27, 0.05, 4, 8).rotateY(Math.PI / 2);
      this.part(loop, ROPE_MATERIAL).position.set(-0.25 + i * 0.09, 3.75, 0);
    }

    const bottom = 1.9;
    const h = 0.8;
    const top = bottom + h;
    const handleR = 0.42;
    const knot = top + handleR;

    const rope = new THREE.CylinderGeometry(0.035, 0.035, 3.5 - knot, 4);
    this.part(rope, ROPE_MATERIAL).position.set(0, (3.5 + knot) / 2, 0.02);

    // bucket: thick open wall and a floor
    const profile = [
      [0, 0],
      [0.33, 0],
      [0.45, h],
      [0.39, h],
      [0.29, 0.1],
      [0, 0.1],
    ];
    for (let i = 0; i < profile.length - 1; i++) {
      const points = profile.slice(i, i + 2).map(([r, y]) => new THREE.Vector2(r, y));
      this.part(new THREE.LatheGeometry(points, 10), METAL_MATERIAL).position.y = bottom;
    }
    const handle = new THREE.TorusGeometry(handleR, 0.03, 4, 10, Math.PI);
    this.part(handle, METAL_MATERIAL).position.y = top;
  }
}
