declare module "logic-solver" {
  export type Term = string | object;
  export interface Solution {
    getTrueVars(): string[];
  }
  export class Solver {
    require(t: Term): void;
    forbid(t: Term): void;
    solve(): Solution | null;
  }
  export function or(terms: Term[]): object;
  export function not(t: Term): Term;
  const _default: { Solver: typeof Solver; or: typeof or; not: typeof not };
  export default _default;
}
