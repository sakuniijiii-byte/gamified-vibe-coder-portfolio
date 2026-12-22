/** Heat and wanted stars. Pure, so the rules can be tested without the 3D world. */
export const STAR_HEAT = [0, 1, 4, 9, 16, 26, 40] as const;
export const MAX_STARS = STAR_HEAT.length - 1;

export type Wanted = {heat: number; stars: number; unseen: number; x: number; z: number};

export const calm = (): Wanted => ({heat: 0, stars: 0, unseen: 0, x: 0, z: 0});
export const starsFor = (heat: number) => STAR_HEAT.filter(h => h > 0 && heat >= h).length;
/** How far from the last sighting the deputies keep looking. */
export const searchRadius = (stars: number) => 24 + stars * 9;
/** Seconds out of sight before the trail goes cold. */
export const searchTime = (stars: number) => 7 + stars * 4;

/** A reported crime raises the heat and tells the law where you are. */
export function report(w: Wanted, heat: number, x: number, z: number): Wanted {
  const next = Math.min(60, w.heat + heat);
  return {heat: next, stars: starsFor(next), unseen: 0, x, z};
}

/** While seen the trail stays fresh; out of sight it cools, faster once you leave the search area. */
export function pursue(w: Wanted, dt: number, seen: boolean, x: number, z: number): Wanted {
  if (!w.stars) return w;
  if (seen) return {...w, unseen: 0, x, z};
  const away = Math.hypot(x - w.x, z - w.z) > searchRadius(w.stars);
  const unseen = w.unseen + dt * (away ? 1.7 : 1);
  return unseen >= searchTime(w.stars) ? calm() : {...w, unseen};
}
