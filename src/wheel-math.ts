/** Geometry for the radio wheel. Slot 0 sits at 12 o'clock and slots run clockwise, like GTA V. */

export interface SlotPosition {
  x: number;
  y: number;
}

export function slotAngle(index: number, count: number): number {
  return -Math.PI / 2 + (index / count) * Math.PI * 2;
}

export function slotPosition(index: number, count: number, radius: number): SlotPosition {
  const a = slotAngle(index, count);
  return { x: Math.cos(a) * radius, y: Math.sin(a) * radius };
}

/** Largest slot diameter that keeps a visible gap between neighbours. */
export function slotDiameter(count: number, radius: number, max: number): number {
  const chord = 2 * radius * Math.sin(Math.PI / count);
  return Math.min(max, chord * 0.84);
}

/**
 * Index of the slot a pointer is aiming at, by direction from the wheel centre.
 * Returns null inside the dead zone so a resting cursor keeps the last pick.
 */
export function slotFromPointer(dx: number, dy: number, count: number, deadZone: number): number | null {
  if (Math.hypot(dx, dy) < deadZone) return null;
  const fromTop = Math.atan2(dy, dx) + Math.PI / 2;
  const turn = ((fromTop % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.round(turn / ((Math.PI * 2) / count)) % count;
}

/** Seconds into a looping broadcast, so every listener hears the same "live" moment. */
export function liveOffset(duration: number, nowMs: number): number {
  if (duration <= 0) return 0;
  return Math.floor((nowMs / 1000) % duration);
}
