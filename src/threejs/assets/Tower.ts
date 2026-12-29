import * as THREE from "three";

import { TOWER_WALL_MATERIAL } from "./materials/WallMaterial";

const { PI, sin, cos } = Math;

const WINDOW_INNER_MATERIAL = new THREE.MeshStandardMaterial({
  color: 0x3b2a1a,
  roughness: 1,
  metalness: 0,
});

// With the material's 2x repeat, this gives the same ~0.4 world-unit texture
// tile size as the revolved tower body.
const TOWER_UV_SCALE = 1.25;

const scaleExtrudeUvs = (geometry: THREE.BufferGeometry): void => {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * TOWER_UV_SCALE, uv.getY(i) * TOWER_UV_SCALE);
  }
  uv.needsUpdate = true;
};

const rotateButtressFrontUvs = (geometry: THREE.BufferGeometry): void => {
  const uv = geometry.attributes.uv;
  const normal = geometry.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    if (normal.getZ(i) < 0.5) continue;
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, 1 - v, u);
  }
  uv.needsUpdate = true;
};

const normalizeBoxUvs = (geometry: THREE.BoxGeometry, w: number, h: number, d: number): void => {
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
    uv.setXY(i, uv.getX(i) * uScale * TOWER_UV_SCALE, uv.getY(i) * vScale * TOWER_UV_SCALE);
  }
  uv.needsUpdate = true;
};

/**
 * Stone tower, geometry only. Base sits on y = 0, the front faces +Z.
 *  height - ground to the top of the battlements
 *  width  - diameter of the battlement ring (widest part of the tower)
 *  door   - adds an arched doorway with a ramp (the ramp sticks out past `width`)
 */
export class Tower extends THREE.Group {
  constructor({
    height = 10,
    width = 5,
    door = false,
    segments = 32,
  }: { height?: number; width?: number; door?: boolean; segments?: number } = {}) {
    super();
    this.name = "Tower";

    const H = height;
    const R = width / 2;
    const baseR = R * 0.86;
    const topR = R * 0.78;
    const bodyH = H * 0.73;
    const radiusAt = (y: number) => baseR + (topR - baseR) * (y / bodyH);

    const add = (geometry: THREE.BufferGeometry, name: string) => {
      const mesh = new THREE.Mesh(geometry, TOWER_WALL_MATERIAL);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      this.add(mesh);
      return mesh;
    };

    // Revolve a profile one edge at a time, so that corners stay sharp
    const revolve = (profile: [number, number][], name: string) => {
      for (let i = 0; i < profile.length - 1; i++) {
        const points = [profile[i], profile[i + 1]].map(([r, y]) => new THREE.Vector2(r, y));
        const geometry = new THREE.LatheGeometry(points, segments);
        const uv = geometry.attributes.uv;
        const radius = (points[0].x + points[1].x) / 2;
        const circumference = 2 * PI * radius;
        if (circumference > 0) {
          const vScale = points[0].distanceTo(points[1]) / circumference;
          for (let j = 0; j < uv.count; j++) {
            uv.setY(j, uv.getY(j) * vScale);
          }
          uv.needsUpdate = true;
        }
        add(geometry, name);
      }
    };

    // Body, with a low plinth
    revolve([[0, 0], [baseR, 0], [topR, bodyH], [0, bodyH]], "body");
    revolve([[baseR, 0], [baseR * 1.035, 0], [baseR * 1.025, H * 0.035], [radiusAt(H * 0.045), H * 0.045]], "plinth");

    // Flared collar and parapet ring
    const ringY = H * 0.79;
    const ringTop = H * 0.895;
    const innerR = R * 0.76;
    const floorY = H * 0.835;
    revolve([[topR, bodyH], [R * 0.9, H * 0.775], [R * 0.9, ringY]], "collar");
    revolve([[R * 0.9, ringY], [R, ringY], [R, ringTop], [innerR, ringTop], [innerR, floorY], [0, floorY]], "parapet");

    // Corbels (small brackets under the parapet)
    const corbels = 16;
    const corbelGeo = new THREE.BoxGeometry(R * 0.13, H * 0.045, R * 0.17);
    normalizeBoxUvs(corbelGeo, R * 0.13, H * 0.045, R * 0.17);
    for (let i = 0; i < corbels; i++) {
      const a = (i / corbels) * PI * 2;
      const corbel = add(corbelGeo, "corbel");
      corbel.position.set(sin(a) * R * 0.87, H * 0.767, cos(a) * R * 0.87);
      corbel.rotation.y = a;
    }

    // Merlons (curved teeth on top of the parapet)
    const merlons = 9;
    const half = (PI / merlons) * 0.6;
    const merlonShape = new THREE.Shape();
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      const a = -half + (2 * half * i) / steps;
      merlonShape[i ? "lineTo" : "moveTo"](sin(a) * R, -cos(a) * R);
    }
    for (let i = steps; i >= 0; i--) {
      const a = -half + (2 * half * i) / steps;
      merlonShape.lineTo(sin(a) * innerR, -cos(a) * innerR);
    }
    const merlonGeo = new THREE.ExtrudeGeometry(merlonShape, { depth: H - ringTop, bevelEnabled: false });
    scaleExtrudeUvs(merlonGeo);
    merlonGeo.rotateX(-PI / 2);
    for (let i = 0; i < merlons; i++) {
      const merlon = add(merlonGeo, "merlon");
      merlon.position.y = ringTop;
      merlon.rotation.y = (i / merlons) * PI * 2;
    }

    // Sloped buttresses at the foot
    const bh = H * 0.24;
    const side = new THREE.Shape();
    side.moveTo(baseR * 0.85, 0);
    side.lineTo(R * 1.04, 0);
    side.lineTo(R * 0.98, H * 0.08);
    side.lineTo(radiusAt(bh) + R * 0.03, bh);
    side.lineTo(radiusAt(bh) - R * 0.12, bh);
    side.closePath();
    const buttressGeo = new THREE.ExtrudeGeometry(side, { depth: R * 0.3, bevelEnabled: false });
    scaleExtrudeUvs(buttressGeo);
    buttressGeo.translate(0, 0, -R * 0.15);
    buttressGeo.rotateY(-PI / 2); // profile now points along +Z
    rotateButtressFrontUvs(buttressGeo);
    for (const deg of [50, 130, 230, 310]) {
      add(buttressGeo, "buttress").rotation.y = THREE.MathUtils.degToRad(deg);
    }

    // Arched openings: a raised stone frame around a shallow panel
    const arch = <T extends THREE.Shape | THREE.Path>(path: T, w: number, h: number, y0 = 0): T => {
      const r = w / 2;
      path.moveTo(-r, y0);
      path.lineTo(r, y0);
      path.lineTo(r, y0 + h - r);
      path.absarc(0, y0 + h - r, r, 0, PI, false);
      path.lineTo(-r, y0);
      return path;
    };

    const opening = (angle: number, y: number, w: number, h: number, name: string) => {
      const t = w * 0.22; // frame thickness
      const frame = arch(new THREE.Shape(), w + 2 * t, h + 2 * t, -t);
      frame.holes.push(arch(new THREE.Path(), w, h));

      const group = new THREE.Group();
      group.name = name;
      const parts: [THREE.Shape, number, THREE.Material][] = [
        [frame, R * 0.14, TOWER_WALL_MATERIAL],
        [arch(new THREE.Shape(), w, h), R * 0.08, WINDOW_INNER_MATERIAL],
      ];
      for (const [shape, depth, material] of parts) {
        const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
        scaleExtrudeUvs(geometry);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
      const r = radiusAt(y + h / 2) - R * 0.07; // sink the back into the wall
      group.position.set(sin(angle) * r, y, cos(angle) * r);
      group.rotation.y = angle;
      this.add(group);
    };

    const windowAngles = door ? [-65, 65, 180] : [-28, 28, 152, 208];
    for (const deg of windowAngles) {
      opening(THREE.MathUtils.degToRad(deg), H * 0.46, R * 0.16, H * 0.1, "window");
    }

    if (door) {
      const sill = H * 0.3;
      const doorW = R * 0.42;
      opening(0, sill, doorW, H * 0.18, "door");

      const z0 = radiusAt(sill) - R * 0.1;
      const z1 = R * 1.55;
      // Solid wedge running from the door sill down to the ground
      const wedge = (x: number, thickness: number, lift: number, name: string) => {
        const s = new THREE.Shape();
        s.moveTo(z0, 0);
        s.lineTo(z1, 0);
        s.lineTo(z1, lift);
        s.lineTo(z0, sill + lift);
        s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
        scaleExtrudeUvs(g);
        g.rotateY(-PI / 2);
        g.translate(x + thickness / 2, 0, 0);
        add(g, name);
      };

      wedge(0, doorW * 1.25, 0, "ramp");
      const railX = doorW * 0.74;
      const railLift = H * 0.045;
      const postGeo = new THREE.BoxGeometry(R * 0.15, H * 0.035, R * 0.13);
      normalizeBoxUvs(postGeo, R * 0.15, H * 0.035, R * 0.13);
      for (const x of [-railX, railX]) {
        wedge(x, R * 0.11, railLift, "rail");
        for (let i = 0; i < 4; i++) {
          const k = (i + 0.5) / 4;
          add(postGeo, "post").position.set(x, sill * (1 - k) + railLift + H * 0.008, z0 + (z1 - z0) * k);
        }
      }
    }
  }
}
