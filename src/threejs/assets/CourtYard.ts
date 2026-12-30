import * as THREE from "three";

import { createGroundMaterial, GROUND_COLORS } from "./materials/GroundMaterial";
import { createRoundHayBaleStack, createSquareHayBaleStack } from "./HayBale";
import { Barrel } from "./Barrel";
import { Bucket } from "./Bucket";
import { MarketStall } from "./MarketStall";
import { Tree } from "./Tree";
import { Well } from "./Well";
import { WoodBox } from "./WoodBox";

const COURT_YARD_GROUND_MATERIAL = createGroundMaterial({ color: GROUND_COLORS.dryGrass });

const ASSET_KINDS = [
  "marketStall",
  "well",
  "barrelBoxBucket",
  "roundHayBales",
  "squareHayBales",
  "barrelStack",
  "standingBarrels",
  "tree",
] as const;

type AssetKind = (typeof ASSET_KINDS)[number];

// Each corner asset may use at most this much of the courtyard's side.
const CORNER_FRACTION = 0.42;
const CORNER_MARGIN = 0.035;

// Per-asset fine-tuning: extra scale applied after the corner fit.
const ASSET_SCALE: Record<AssetKind, number> = {
  marketStall: 0.82,
  well: 0.6,
  barrelBoxBucket: 0.6,
  roundHayBales: 0.55,
  squareHayBales: 0.6,
  barrelStack: 0.54,
  standingBarrels: 0.5,
  tree: 1,
};

const createSeededRandom = (seed: string): (() => number) => {
  let state = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    state = Math.imul(state ^ seed.charCodeAt(i), 3432918353);
    state = (state << 13) | (state >>> 19);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffle = <T>(items: T[], random: () => number): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/** Three barrels lying on their sides, stacked like the round hay bales. */
function createBarrelStack(): THREE.Group {
  const stack = new THREE.Group();
  stack.name = "BarrelStack";

  const left = new Barrel();
  left.rotation.x = Math.PI / 2;
  const bounds = new THREE.Box3().setFromObject(left);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());

  const place = (barrel: Barrel, x: number, y: number): void => {
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(x - center.x, y - center.y, -center.z);
    stack.add(barrel);
  };

  place(left, -size.x / 2, size.y / 2);

  const right = new Barrel();
  place(right, size.x / 2, size.y / 2);

  const top = new Barrel();
  place(top, 0, size.y / 2 + (Math.sqrt(3) / 2) * size.y);

  return stack;
}

/** Three upright barrels standing on the ground, loosely scattered. */
function createStandingBarrels(random: () => number): THREE.Group {
  const group = new THREE.Group();
  group.name = "StandingBarrels";

  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + (random() - 0.5) * 0.5;
    const radius = 2.4 + (random() - 0.5) * 0.5;
    const barrel = new Barrel();
    barrel.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    barrel.rotation.y = random() * Math.PI * 2;
    group.add(barrel);
  }

  return group;
}

/**
 * A 1x1 courtyard: dried grass ground with one to three random assets in
 * random corners, scaled to fit those corners.
 */
export class CourtYard extends THREE.Group {
  private readonly groundGeometry: THREE.PlaneGeometry;

  constructor(seed = "1", size = 1) {
    super();
    this.name = "CourtYard";

    this.groundGeometry = new THREE.PlaneGeometry(size, size);
    const ground = new THREE.Mesh(this.groundGeometry, COURT_YARD_GROUND_MATERIAL);
    ground.name = "CourtYardGround";
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.add(ground);

    const random = createSeededRandom(seed);
    const cornerCount = 1 + Math.floor(random() * 3);
    const corners = shuffle(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as [number, number][],
      random
    ).slice(0, cornerCount);
    const kinds = shuffle([...ASSET_KINDS], random);

    for (let i = 0; i < cornerCount; i++) {
      const corner = corners[i];
      const asset = this.createAsset(kinds[i], random);
      // Turn the asset's +Z front towards the middle of the courtyard.
      asset.rotation.y = Math.atan2(-corner[0], -corner[1]);
      this.fitToCorner(asset, corner, size, ASSET_SCALE[kinds[i]]);
      this.add(asset);
    }
  }

  private createAsset(kind: AssetKind, random: () => number): THREE.Object3D {
    switch (kind) {
      case "marketStall":
        return new MarketStall({ seed: Math.floor(random() * 1000) + 1 });
      case "well":
        return new Well();
      case "barrelBoxBucket": {
        const group = new THREE.Group();
        group.name = "BarrelBoxBucket";
        const barrel = new Barrel();
        barrel.position.x = -4;
        const woodBox = new WoodBox();
        const bucket = new Bucket();
        bucket.position.x = 4;
        group.add(barrel, woodBox, bucket);
        return group;
      }
      case "roundHayBales":
        return createRoundHayBaleStack();
      case "squareHayBales":
        return createSquareHayBaleStack();
      case "barrelStack":
        return createBarrelStack();
      case "standingBarrels":
        return createStandingBarrels(random);
      case "tree":
        return new Tree({ seed: Math.floor(random() * 1000) + 1 });
    }
  }

  private fitToCorner(asset: THREE.Object3D, corner: [number, number], size: number, scale = 1): void {
    const bounds = new THREE.Box3().setFromObject(asset);
    const footprint = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
    asset.scale.multiplyScalar((size * CORNER_FRACTION * scale) / footprint);

    const scaled = new THREE.Box3().setFromObject(asset);
    const limit = size * (0.5 - CORNER_MARGIN);
    asset.position.x += corner[0] * limit - (corner[0] < 0 ? scaled.min.x : scaled.max.x);
    asset.position.z += corner[1] * limit - (corner[1] < 0 ? scaled.min.z : scaled.max.z);
  }

  dispose(): void {
    for (const child of this.children) {
      child.traverse((node) => {
        const disposable = node as { dispose?: () => void };
        if (typeof disposable.dispose === "function") disposable.dispose();
      });
    }
    this.groundGeometry.dispose();
    this.clear();
  }
}
