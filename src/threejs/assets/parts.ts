import * as THREE from "three";

import { METAL_MATERIAL } from "./materials/MetalMaterial";
import { WOOD_MATERIAL } from "./materials/WoodMaterial";

/**
 * Shared helpers for the small low-poly props. Uses the shared WebGPU node
 * materials so all props have the same wood and metal look.
 */
export class Prop extends THREE.Group {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private seed = 1;

  /** Deterministic random number in [0, 1), for small per-prop variation. */
  protected random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  protected part(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parent: THREE.Object3D = this
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    this.geometries.add(geometry);
    return mesh;
  }

  /** Adds a "grain" attribute whose X axis follows the grain direction. */
  protected grain(geometry: THREE.BufferGeometry, axis: number): THREE.BufferGeometry {
    const position = geometry.getAttribute("position");
    const grain = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      for (let k = 0; k < 3; k++) {
        grain[i * 3 + k] = position.getComponent(i, (axis + k) % 3);
      }
    }
    geometry.setAttribute("grain", new THREE.BufferAttribute(grain, 3));
    return geometry;
  }

  /** Wooden plank. Grain follows its longest side. */
  protected plank(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = this
  ): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const lengthAxis = [w, h, d].indexOf(Math.max(w, h, d));
    this.grain(geometry, lengthAxis);
    const mesh = this.part(geometry, WOOD_MATERIAL, parent);
    mesh.position.set(x, y, z);
    return mesh;
  }

  /** Small metal box, used for nails, brackets, handles and hoops. */
  protected metalBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = this
  ): THREE.Mesh {
    const mesh = this.part(new THREE.BoxGeometry(w, h, d), METAL_MATERIAL, parent);
    mesh.position.set(x, y, z);
    return mesh;
  }

  /** One curved wooden stave around the Y axis between two angles. */
  protected stave(
    rings: [number, number][],
    angleStart: number,
    angleEnd: number,
    thickness: number
  ): THREE.Mesh {
    const points: THREE.Vector2[] = rings.map(([y, r]) => new THREE.Vector2(r, y));
    for (let i = rings.length - 1; i >= 0; i--) {
      const [y, r] = rings[i];
      points.push(new THREE.Vector2(Math.max(r - thickness, 0.01), y));
    }
    points.push(points[0].clone());
    const geometry = new THREE.LatheGeometry(points, 1, angleStart, angleEnd - angleStart);
    this.grain(geometry, 1);
    return this.part(geometry, WOOD_MATERIAL);
  }

  /** Metal band following the Y profile from (y0, r0) to (y1, r1). */
  protected hoop(y0: number, y1: number, r0: number, r1: number, segments: number): THREE.Mesh {
    const t = Math.max(0.03, ((r0 + r1) / 2) * 0.035);
    const points = [
      new THREE.Vector2(r0 + t, y0),
      new THREE.Vector2(r1 + t, y1),
      new THREE.Vector2(r1 - t, y1),
      new THREE.Vector2(r0 - t, y0),
      new THREE.Vector2(r0 + t, y0),
    ];
    return this.part(new THREE.LatheGeometry(points, segments), METAL_MATERIAL);
  }

  /** Flat wooden disc (lid, floor) centred at y. */
  protected disc(radius: number, y: number, thickness: number, segments: number): THREE.Mesh {
    const geometry = new THREE.CylinderGeometry(radius, radius, thickness, segments);
    this.grain(geometry, 0);
    const mesh = this.part(geometry, WOOD_MATERIAL);
    mesh.position.y = y;
    return mesh;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    this.geometries.clear();
  }
}
