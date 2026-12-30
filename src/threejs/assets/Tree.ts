import * as THREE from "three";
import { createMeshLOD, createTree, rules } from "threejs-tree-gen";
import { upgradeTreeToWebGPU } from "threejs-tree-gen/webgpu";

// TreeGen Studio's "Mobile · low poly" geometry preset (first LOD factor).
const MOBILE_LOD_FACTOR = 0.028;
const TEXTURE_SIZE = 128;
const TREE_HEIGHT = 12;
const TREE_BRANCHES = 12;

/** Procedural European Beech, built for WebGPURenderer. */
export class Tree extends THREE.Group {
  private readonly source: ReturnType<typeof createTree>;
  private readonly mesh: ReturnType<typeof createMeshLOD>;

  constructor({ seed = 334 }: { seed?: number } = {}) {
    super();
    this.name = "Tree";

    const recipe = rules({
      species: "European Beech",
      seed,
      height: TREE_HEIGHT,
      branches: TREE_BRANCHES,
      resolution: TEXTURE_SIZE,
    });
    this.source = createTree(recipe);
    upgradeTreeToWebGPU(this.source);
    this.mesh = createMeshLOD(this.source, MOBILE_LOD_FACTOR);
    this.add(this.mesh);
  }

  dispose(): void {
    this.mesh.dispose();
    this.source.dispose();
    this.clear();
  }
}
