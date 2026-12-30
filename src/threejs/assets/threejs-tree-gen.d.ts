declare module "threejs-tree-gen" {
  import type * as THREE from "three";

  export type TreeRecipe = Record<string, unknown> & { species: string };

  export interface GeneratedTree extends THREE.Group {
    stats: { leaves: number; triangles: number };
    recipe: TreeRecipe;
    dispose(): void;
  }

  export function rules(input: Record<string, unknown>): TreeRecipe;
  export function createTree(recipe: TreeRecipe): GeneratedTree;
  export function createMeshLOD(tree: THREE.Group, factor: number): GeneratedTree;
}

declare module "threejs-tree-gen/webgpu" {
  export function upgradeTreeToWebGPU(
    tree: import("three").Group,
    options?: { meshlet?: boolean; wind?: boolean }
  ): unknown;
}
