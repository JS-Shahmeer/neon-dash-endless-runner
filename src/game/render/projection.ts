/**
 * Pseudo-3D projection. The camera sits behind the runner; the track converges
 * toward a vanishing point on the horizon. Relative z = 0 is the runner's plane,
 * which projects to scale 1 near the bottom of the screen.
 */
export const FOCAL = 9;

export type Viewport = {
  width: number;
  height: number;
  horizonY: number;
  /** Screen y of the track surface at the runner's plane. */
  groundY: number;
  /** Lane spacing in px at the runner's plane. */
  laneWidth: number;
  /** Pixels per world unit of height at the runner's plane. */
  unitHeight: number;
  centerX: number;
};

export function makeViewport(width: number, height: number): Viewport {
  const laneWidth = Math.min(width * 0.3, height * 0.17);
  return {
    width,
    height,
    horizonY: height * 0.36,
    groundY: height * 0.8,
    laneWidth,
    unitHeight: laneWidth * 0.78,
    centerX: width / 2,
  };
}

/** Perspective scale for a point `rel` units ahead of the runner. */
export function scaleAt(rel: number) {
  return FOCAL / (Math.max(rel, -FOCAL + 0.5) + FOCAL);
}

export type Projected = { x: number; y: number; s: number };

/**
 * Projects a world point into screen space. Writes into `out` to avoid
 * allocating in the render loop.
 */
export function project(
  vp: Viewport,
  rel: number,
  laneX: number,
  height: number,
  cameraX: number,
  out: Projected,
): Projected {
  const s = scaleAt(rel);
  out.s = s;
  out.x = vp.centerX + (laneX - cameraX) * vp.laneWidth * s;
  out.y = vp.horizonY + (vp.groundY - vp.horizonY) * s - height * vp.unitHeight * s;
  return out;
}
