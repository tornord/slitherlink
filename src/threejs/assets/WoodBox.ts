import * as THREE from 'three';
import { METAL_MATERIAL } from './materials/MetalMaterial';
import { Prop } from './parts';
import { ROPE_MATERIAL } from './materials/RopeMaterial';

/** Low poly lidded wooden box standing on y = 0 */
export class WoodBox extends Prop {
  constructor({ width = 4, height = 2.8, depth = 3.4, rope = true } = {}) {
    super();
    this.name = 'WoodBox';

    const W = width;
    const H = height;
    const D = depth;
    const t = 0.14;
    const rows = 4;
    const rowH = (H - t) / rows;

    // walls
    for (let i = 0; i < rows; i++) {
      const y = rowH * (i + 0.5);
      for (const s of [-1, 1]) {
        this.plank(W - 0.1, rowH - 0.035, t, 0, y, s * (D / 2 - t));
        this.plank(t, rowH - 0.035, D - 0.3, s * (W / 2 - t), y, 0);
      }
    }
    // lid and the two battens on it
    const boards = 6;
    for (let i = 0; i < boards; i++) {
      this.plank(W + 0.08, t, D / boards - 0.035, 0, H - t / 2, -D / 2 + (D / boards) * (i + 0.5));
    }
    for (const x of [-W * 0.34, W * 0.34]) this.plank(0.28, 0.12, D * 0.9, x, H + 0.06, 0);

    // corner posts, iron feet and nails
    const nail = new THREE.OctahedronGeometry(0.05);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx * (W / 2 - 0.1);
        const z = sz * (D / 2 - 0.1);
        this.plank(0.24, H - t, 0.24, x, (H - t) / 2, z);

        this.metalBox(0.42, 0.14, 0.04, x - sx * 0.08, 0.07, z + sz * 0.13);
        this.metalBox(0.14, 0.42, 0.04, x + sx * 0.06, 0.21, z + sz * 0.135);
        this.metalBox(0.04, 0.14, 0.42, x + sx * 0.13, 0.07, z - sz * 0.08);
        this.metalBox(0.04, 0.42, 0.14, x + sx * 0.135, 0.21, z + sz * 0.06);

        for (let i = 0; i < rows; i++) {
          this.part(nail, METAL_MATERIAL).position.set(x, rowH * (i + 0.5), z + sz * 0.13);
        }
      }
    }

    // rope handles on the left and right sides
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.02);
      const loop = new THREE.TorusGeometry(D * 0.17, 0.08, 5, 8, Math.PI);
      const mesh = this.part(loop.rotateZ(Math.PI).rotateY(Math.PI / 2), ROPE_MATERIAL);
      mesh.position.set(x, H * 0.62, 0);
      mesh.rotation.z = s * 0.25; // hangs slightly away from the wall
      for (const z of [-D * 0.17, D * 0.17]) this.metalBox(0.16, 0.24, 0.24, x, H * 0.62, z);
    }

    // coil of rope on the lid
    if (rope) {
      const radius = Math.min(W, D) * 0.2;
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.TorusGeometry(radius - (i % 2) * 0.05, 0.09, 5, 14).rotateX(Math.PI / 2);
        this.part(ring, ROPE_MATERIAL).position.set(0, H + 0.09 + i * 0.15, 0);
      }
    }
  }
}
