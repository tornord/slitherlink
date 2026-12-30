import * as THREE from "three";

import { METAL_MATERIAL } from "./materials/MetalMaterial";
import { Prop } from "./parts";
import { WOOD_MATERIAL } from "./materials/WoodMaterial";

/** Low poly bucket standing on y = 0. `handleAngle` tilts the handle (0 = upright). */
export class Bucket extends Prop {
  constructor({ height = 1.8, width = 1.7, handleAngle = Math.PI * 0.36 } = {}) {
    super();
    this.name = "Bucket";

    const staves = 12;
    const R = width / 2;
    const radiusAt = (y: number) => R * (0.82 + (0.18 * y) / height);
    const step = (Math.PI * 2) / staves;

    for (let i = 0; i < staves; i++) {
      const ear = i === 3 || i === 9; // two taller staves on the +X and -X sides
      const top = ear ? height * 1.22 : height;
      // Staves meet at their edges so there are no gaps between the planks.
      this.stave(
        [[0, radiusAt(0)], [height, radiusAt(height)], ...(ear ? [[top, radiusAt(top)] as [number, number]] : [])],
        (i - 0.5) * step,
        (i + 0.5) * step,
        R * 0.13
      );
    }
    this.disc(radiusAt(height * 0.15) - R * 0.1, height * 0.15, height * 0.07, 4);

    for (const t of [0.1, 0.7]) {
      const y0 = t * height;
      const y1 = y0 + height * 0.1;
      this.hoop(y0, y1, radiusAt(y0), radiusAt(y1), staves);
    }

    // swinging handle, pivoting on the ears
    const handle = new THREE.Group();
    handle.position.y = height * 1.1;
    handle.rotation.x = handleAngle;
    this.add(handle);

    const reach = radiusAt(handle.position.y) + 0.07;
    const rise = height * 0.45;
    for (const side of [-1, 1]) {
      this.metalBox(0.07, rise, 0.1, side * reach, rise / 2, 0, handle);
      this.metalBox(0.14, 0.14, 0.14, side * reach, 0, 0, handle); // pin
    }
    this.metalBox(reach * 2, 0.07, 0.07, 0, rise, 0, handle);
    const grip = new THREE.CylinderGeometry(0.11, 0.11, reach * 1.2, 7).rotateZ(Math.PI / 2);
    this.part(this.grain(grip, 0), WOOD_MATERIAL, handle).position.y = rise;
    for (const side of [-1, 1]) {
      const cap = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 7).rotateZ(Math.PI / 2);
      this.part(cap, METAL_MATERIAL, handle).position.set(side * reach * 0.6, rise, 0);
    }
  }
}
