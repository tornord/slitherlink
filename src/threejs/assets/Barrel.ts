import { Prop } from "./parts";

/** Low poly barrel standing on y = 0. `width` is the diameter at the belly. */
export class Barrel extends Prop {
  constructor({ height = 5, width = 3.6, staves = 16 } = {}) {
    super();
    this.name = "Barrel";

    const R = width / 2;
    const radiusAt = (t: number) => R * (0.8 + 0.2 * Math.sin(Math.PI * t));
    const rings = [0, 0.18, 0.38, 0.62, 0.82, 1].map((t): [number, number] => [t * height, radiusAt(t)]);
    // radius on the flat segments, so the hoops sit flush
    const onRings = (y: number) => {
      const i = Math.max(
        1,
        rings.findIndex(([ry]) => ry >= y)
      );
      const [y0, r0] = rings[i - 1];
      const [y1, r1] = rings[i];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    };

    const step = (Math.PI * 2) / staves;
    for (let i = 0; i < staves; i++) {
      // Staves meet at their edges so there are no gaps between the planks.
      this.stave(rings, (i - 0.5) * step, (i + 0.5) * step, R * 0.09);
    }

    for (const t of [0.04, 0.23, 0.71, 0.89]) {
      const y0 = t * height;
      const y1 = y0 + height * 0.055;
      this.hoop(y0, y1, onRings(y0), onRings(y1), staves);
    }

    const inner = R * 0.73;
    this.disc(inner, height * 0.965, height * 0.04, staves); // lid
    this.disc(inner, height * 0.08, height * 0.04, 5); // floor
    this.plank(R * 0.16, height * 0.02, R * 0.16, 0, height * 0.97, R * 0.45); // bung
  }
}
