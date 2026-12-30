import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";

import { WOOD_MATERIAL } from "./materials/WoodMaterial";

type V3 = [number, number, number];

/** Low poly medieval market stall. Sits on y = 0, front faces +Z. Needs WebGPURenderer. */
export class MarketStall extends THREE.Group {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private seed: number;

  constructor({ seed = 1 }: { seed?: number } = {}) {
    super();
    this.name = "MarketStall";
    this.seed = seed;

    this.buildFrame();
    this.buildAwning();
    this.buildProduce();
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }

  // ---------- materials ----------

  private matte(hex: number, side: THREE.Side = THREE.FrontSide): MeshStandardNodeMaterial {
    const m = new MeshStandardNodeMaterial({ color: hex, roughness: 1, metalness: 0, flatShading: true, side });
    this.materials.push(m);
    return m;
  }

  // ---------- helpers ----------

  private random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = this): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** Wooden box. Grain follows its longest side. */
  private plank(size: V3, position: V3, parent: THREE.Object3D = this): THREE.Mesh {
    const g = new THREE.BoxGeometry(...size);
    const pos = g.getAttribute("position");
    const long = size.indexOf(Math.max(...size));
    const offset = this.random() * 50; // so no two planks match
    const grain = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      for (let k = 0; k < 3; k++) grain[i * 3 + k] = pos.getComponent(i, (long + k) % 3) + offset;
    }
    g.setAttribute("grain", new THREE.BufferAttribute(grain, 3));
    this.geometries.push(g);
    const mesh = this.mesh(g, WOOD_MATERIAL, parent);
    mesh.position.set(...position);
    return mesh;
  }

  /** Square beam between two points */
  private beam(a: V3, b: V3, thickness: number): void {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const dir = to.clone().sub(from);
    const mesh = this.plank([thickness, dir.length(), thickness], [0, 0, 0]);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  }

  // ---------- structure ----------

  private buildFrame(): void {
    // counter top and lower shelf, made of separate boards
    for (let i = 0; i < 5; i++) this.plank([7.8, 0.18, 0.44], [0, 2.45, -0.45 + i * 0.47]);
    for (let i = 0; i < 3; i++) this.plank([7.2, 0.14, 0.46], [0, 0.82, 0.55 + i * 0.49]);

    // closed back of the counter, vertical boards
    for (let i = 0; i < 14; i++) {
      this.plank([0.48, 2.36 - this.random() * 0.08, 0.14], [-3.25 + i * 0.5, 1.18, 0.15]);
    }

    // front legs and side supports
    for (const x of [-3.5, 3.5]) {
      this.beam([x, 0, 1.95], [x, 2.36, 1.65], 0.3);
      this.plank([0.2, 0.22, 2], [x, 0.66, 0.95]);
      this.plank([0.2, 0.22, 2], [x, 2.25, 0.7]);
    }

    // tall posts (50% thicker)
    this.beam([-3.4, 0, -0.25], [-3.4, 5.5, -0.25], 0.42);
    this.beam([3.4, 0, 1.15], [3.4, 5.4, 1.15], 0.45);
    for (const x of [-3.4, 0, 3.4]) this.beam([x, 0, -1.7], [x, 5.6, -1.7], 0.39);

    // roof beams
    this.plank([8.7, 0.22, 0.22], [0, 5.25, 1.95]);
    this.plank([8.7, 0.22, 0.22], [0, 6.65, -0.3]);
    this.plank([8.3, 0.2, 0.2], [0, 5.5, -1.95]);
    for (const x of [-3.4, 3.4]) {
      this.beam([x, 5.1, -1.95], [x, 5.1, 2], 0.2);
      this.beam([x, 5.1, -0.3], [x, 6.6, -0.3], 0.2);
      const z = x < 0 ? -0.25 : 1.15;
      this.beam([x, 4.3, z], [x, 5.15, z + 0.75], 0.16); // diagonal brace
    }
  }

  private buildAwning(): void {
    const red = this.matte(0xa8433a, THREE.DoubleSide);
    const white = this.matte(0xd9d0b8, THREE.DoubleSide);
    // side profile as [z, y], from the back edge over the ridge to the front
    const profile = [
      [-2.2, 5.58],
      [-1.25, 6.0],
      [-0.3, 6.8],
      [0.85, 5.9],
      [2.1, 5.4],
    ];
    const stripes = 13;
    const stripeW = 8.6 / stripes;
    const hem = Array.from({ length: stripes * 2 + 1 }, () => this.random());

    for (let s = 0; s < stripes; s++) {
      const x0 = -4.3 + s * stripeW;
      const xs = [x0, x0 + stripeW / 2, x0 + stripeW];
      const verts: number[] = [];
      const quad = (a: V3, b: V3, c: V3, d: V3) => verts.push(...a, ...b, ...c, ...a, ...c, ...d);

      for (let i = 0; i < profile.length - 1; i++) {
        const [z0, y0] = profile[i];
        const [z1, y1] = profile[i + 1];
        quad([x0, y0, z0], [x0, y1, z1], [xs[2], y1, z1], [xs[2], y0, z0]);
      }
      // hanging flap with a ragged hem
      const [z, y] = profile[profile.length - 1];
      for (let h = 0; h < 2; h++) {
        const low = (j: number): V3 => [xs[j], y - 0.55 - hem[s * 2 + j] * 0.3, z + 0.08];
        quad([xs[h], y, z], low(h), low(h + 1), [xs[h + 1], y, z]);
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      g.computeVertexNormals();
      this.geometries.push(g);
      this.mesh(g, s % 2 ? white : red);
    }
  }

  // ---------- produce ----------

  private buildProduce(): void {
    const appleGeo = new THREE.IcosahedronGeometry(0.17, 1);
    const pearGeo = new THREE.LatheGeometry(
      [
        [0, -0.18],
        [0.13, -0.14],
        [0.17, -0.03],
        [0.09, 0.11],
        [0.06, 0.2],
        [0, 0.23],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      7
    );
    const cabbageGeo = new THREE.DodecahedronGeometry(0.27);
    const carrotGeo = new THREE.ConeGeometry(0.09, 0.55, 6).rotateX(Math.PI / 2);
    this.geometries.push(appleGeo, pearGeo, cabbageGeo, carrotGeo);

    const apple: Food = { geo: appleGeo, mat: this.matte(0xa9352b), step: 0.32 };
    const pear: Food = { geo: pearGeo, mat: this.matte(0x8a9a3a), step: 0.34 };
    const cabbage: Food = { geo: cabbageGeo, mat: this.matte(0x6f9a57), step: 0.5 };
    const carrot: Food = { geo: carrotGeo, mat: this.matte(0xd0701f), step: 0.2 };

    type Food = { geo: THREE.BufferGeometry; mat: THREE.Material; step: number };

    const crate = (food: Food, position: V3, w = 1.9, d = 1.05, turn = 0, maxCount?: number) => {
      const h = 0.62;
      const group = new THREE.Group();
      group.name = "Crate";
      group.position.set(...position);
      group.rotation.y = turn;
      this.add(group);

      this.plank([w, 0.08, d], [0, 0.04, 0], group);
      for (const y of [0.18, 0.47]) {
        for (const s of [-1, 1]) {
          this.plank([w, 0.22, 0.07], [0, y, (s * d) / 2], group);
          this.plank([0.07, 0.22, d], [(s * w) / 2, y, 0], group);
        }
      }
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) this.plank([0.14, h, 0.14], [(x * w) / 2, h / 2, (z * d) / 2], group);
      }

      // one visible layer of produce, heaped a little in the middle
      const long = food === carrot;
      const stepZ = long ? 0.5 : food.step;
      const nx = Math.floor((w - 0.1) / food.step);
      const nz = Math.max(1, Math.floor((d - 0.05) / stepZ));
      const spots: { x: number; z: number }[] = [];
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < nz; j++) {
          spots.push({ x: (i - (nx - 1) / 2) * food.step, z: (j - (nz - 1) / 2) * stepZ });
        }
      }
      // Keep the vegetables nearest the middle of the crate for a looser fill.
      spots.sort((a, b) => a.x * a.x + a.z * a.z - (b.x * b.x + b.z * b.z));
      for (const { x, z } of spots.slice(0, maxCount)) {
        const mesh = this.mesh(food.geo, food.mat, group);
        // Fewer vegetables, but each one is bigger so the crate still looks full.
        mesh.scale.setScalar(1.8);
        const heap = 0.14 * (1 - Math.abs((2 * x) / w));
        mesh.position.set(x + (this.random() - 0.5) * 0.04, 0.55 + heap + this.random() * 0.07, z);
        if (long) mesh.rotation.y = (this.random() - 0.5) * 0.4;
        else mesh.rotation.set(this.random() * 0.5 - 0.25, this.random() * 6, this.random() * 0.5 - 0.25);
      }
    };

    // on the counter
    crate(pear, [-2.2, 2.54, 0.75], 1.9, 1.05, 0, 6);
    crate(cabbage, [-0.15, 2.54, 0.15], 1.6, 0.95, 0, 2);
    crate(apple, [1.95, 2.54, 0.8], 1.9, 1.05, 0, 6);
    // on the lower shelf
    crate(carrot, [-1.7, 0.89, 1.15], 2.2, 1.15, 0, 8);
    crate(apple, [1.5, 0.89, 1.15], 2.4, 1.15, 0, 8);
    // on the ground beside the stall
    crate(cabbage, [4.65, 0.04, 0.3], 1.5, 1.1, 0.35, 2);

    // a few loose ones
    for (const [food, x, y, z] of [
      [apple, 0.55, 2.71, 1.35],
      [apple, 0.9, 2.71, 1.1],
      [apple, 3.05, 2.71, 1.6],
      [pear, -1.0, 2.72, 1.3],
      [apple, -0.15, 1.06, 1.6],
      [pear, 0.1, 1.07, 1.1],
    ] as [Food, number, number, number][]) {
      this.mesh(food.geo, food.mat).position.set(x, y, z);
    }
  }
}
