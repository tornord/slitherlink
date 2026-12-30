import * as THREE from "three";
import { WALL_MATERIAL } from "./materials/WallMaterial";

// Scale each BoxGeometry face's UVs by its world-space dimensions so textures
// have the same density on differently sized wall pieces.
const createWallBoxGeometry = (w: number, h: number, d: number): THREE.BoxGeometry => {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.attributes.uv;
  const faceScales: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let i = 0; i < uv.count; i++) {
    const [uScale, vScale] = faceScales[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
  return geometry;
};

/**
 * Crenellated wall, geometry only. Base sits on y = 0, centred on the origin,
 * running along the X axis.
 *  height    - ground to the top of the battlements
 *  length    - size along X
 *  thickness - size of the main body along Z
 */
export class Wall extends THREE.Group {
  constructor({
    height = 7,
    length = 8,
    thickness = height * 0.22,
  }: { height?: number; length?: number; thickness?: number } = {}) {
    super();
    this.name = "Wall";

    const H = height;
    const L = length;
    const T = thickness;

    const box = (w: number, h: number, d: number, x: number, y: number, z: number, name: string) => {
      const mesh = new THREE.Mesh(createWallBoxGeometry(w, h, d), WALL_MATERIAL);
      mesh.position.set(x, y + h / 2, z); // y is the bottom of the box
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      this.add(mesh);
      return mesh;
    };

    const bodyH = H * 0.6;
    const deckTop = H * 0.68;
    const parapetTop = H * 0.84;
    const deckD = T * 1.3;
    const parapetT = T * 0.24;

    box(L, H * 0.06, T * 1.12, 0, 0, 0, "plinth");
    box(L, bodyH, T, 0, 0, 0, "body");
    box(L, deckTop - bodyH, deckD, 0, bodyH, 0, "ledge");

    // Corbels under the ledge
    const corbels = Math.max(2, Math.round(L / (H * 0.13)));
    for (let i = 0; i < corbels; i++) {
      const x = -L / 2 + ((i + 0.5) * L) / corbels;
      for (const s of [-1, 1]) {
        // Overlap slightly into the ledge so the top edge cannot leave a gap.
        box((L / corbels) * 0.35, H * 0.05 + H * 0.003, T * 0.14, x, bodyH - H * 0.05, s * T * 0.56, "corbel");
      }
    }

    // Parapets and merlons on both faces, with a walkway between them
    const merlons = Math.max(2, Math.round(L / (H * 0.23)));
    const pitch = L / (merlons - 0.4); // a merlon sits flush with each end
    const merlonW = pitch * 0.6;
    for (const s of [-1, 1]) {
      const z = (s * (deckD - parapetT)) / 2;
      box(L, parapetTop - deckTop, parapetT, 0, deckTop, z, "parapet");
      const capHeight = H * 0.025;
      for (let i = 0; i < merlons; i++) {
        const x = -L / 2 + merlonW / 2 + i * pitch;
        // Stop the merlon inside the cap instead of ending on the same plane,
        // which would make the two top faces z-fight.
        box(merlonW, H - capHeight / 2 - parapetTop, parapetT, x, parapetTop, z, "merlon");
        box(merlonW * 1.08, capHeight, parapetT * 1.2, x, H - capHeight, z, "cap");
      }
    }
  }
}
