import type { TowerEngine } from "./TowerEngine";
import type { PickAt } from "./towerPick";

/**
 * Touch long-press: the hold timer and its lifecycle, as friend functions
 * taking the engine. A stationary finger held on a facility past
 * {@link LONG_PRESS_MS} "peeks": it raises the inspector card (the touch
 * equivalent of a desktop hover), then the release dismisses it. A finger held
 * on empty space past {@link HOLD_EMPTY_MS} and lifted without dragging asks
 * the game to put the tool away (the touch stand-in for a desktop right-click
 * or Escape); a drag after the hold carries on as a normal drag. Split out of
 * towerInputCamera so the pointer file stays focused on gesture routing; the
 * call sites there are one-liners. All state lives on the engine
 * (longPressTimer / longPressFired / holdEmptyReady / downSx / downSy).
 */

/** How long a touch must hold still on a facility before it peeks. Long enough
 *  that a normal tap (well under 200ms) never crosses it, short enough that the
 *  glance feels responsive. Tunable feel. */
const LONG_PRESS_MS = 450;
/** Travel (screen px, Manhattan) from the press origin that cancels a pending
 *  peek: past this the gesture is a drag/pan, not a hold. Matches the touch tap
 *  slop, so the motion that turns a tap into a drag also cancels the peek. */
const LONG_PRESS_SLOP = 14;
/** How long a touch must hold still on empty space before lifting puts the tool
 *  away. Longer than the peek so a slow tap that places a room or a floor tile
 *  never reads as "put it away": a forgiving margin for a new or older player. */
const HOLD_EMPTY_MS = 600;

/** Arm the hold for a touch press over the given cell/entity. The captured
 *  values are used when the timer fires, so a peek reports the press point, not
 *  wherever a late event lands. No-op off touch or with no peek hook installed,
 *  and only then is the entity picked. */
export function armLongPress(engine: TowerEngine, tile: number, floor: number, pick: PickAt, touch: boolean): void {
  clearLongPress(engine);
  if (!touch || (!engine.onLongPress && !engine.onHoldEmpty)) return;
  // Only a real facility peeks. Empty space and bare floor/lobby tiles raise no
  // card, so a peek there would latch and swallow the release for no gain
  // (stealing a slow tap-place or tap-bulldoze). Mirrors pickedAt's rule. A
  // hold there instead readies the put-away, which waits for the lift.
  const picked = pick();
  if (!picked || picked.kind === "floor" || picked.kind === "lobby") {
    if (engine.onHoldEmpty) armHoldEmpty(engine);
    return;
  }
  if (!engine.onLongPress) return;
  engine.longPressTimer = setTimeout(() => {
    engine.longPressTimer = null;
    engine.longPressFired = true;
    // A fired peek owns the gesture to release: drop the classified gesture so a
    // later move neither pans nor re-drives the tool (pointerMove also guards on
    // longPressFired, this keeps the two consistent).
    engine.gesture = null;
    engine.onLongPress?.(tile, floor, pick);
  }, LONG_PRESS_MS);
}

/** The empty-space hold: at the knee it only marks the press ready. Nothing
 *  happens on screen and the gesture stays the tool's, so a press that then
 *  drags paints, sizes or pans exactly as before. {@link takeHoldEmpty} spends
 *  the mark at the release. */
function armHoldEmpty(engine: TowerEngine): void {
  engine.longPressTimer = setTimeout(() => {
    engine.longPressTimer = null;
    engine.holdEmptyReady = true;
  }, HOLD_EMPTY_MS);
}

/** Cancel a pending hold timer and a readied put-away (a second finger, a drag
 *  past slop, or a release before the knee). Leaves longPressFired alone: a
 *  fired peek is torn down by {@link finishLongPress}, not here. */
export function clearLongPress(engine: TowerEngine): void {
  engine.holdEmptyReady = false;
  if (engine.longPressTimer !== null) {
    clearTimeout(engine.longPressTimer);
    engine.longPressTimer = null;
  }
}

/** True while a hold is pending or a put-away is readied: the finger is still
 *  within slop of where it landed, so a move must not drive the tool yet. */
export function holdPending(engine: TowerEngine): boolean {
  return engine.longPressTimer !== null || engine.holdEmptyReady;
}

/** On a move, cancel a pending peek or a readied put-away once the finger
 *  travels past the tap slop from where it landed: it is aiming a tool or
 *  panning, not holding still. */
export function cancelLongPressOnMove(engine: TowerEngine, sx: number, sy: number): void {
  if (engine.longPressTimer === null && !engine.holdEmptyReady) return;
  if (Math.abs(sx - engine.downSx) + Math.abs(sy - engine.downSy) >= LONG_PRESS_SLOP) clearLongPress(engine);
}

/** On a release, cancel any pending peek. If a peek already fired, dismiss it
 *  and return true so the caller swallows the tap/action (a glance never places
 *  or opens the editor); onLongPress already cleared the anchors it fired over. */
export function finishLongPress(engine: TowerEngine): boolean {
  clearLongPress(engine);
  if (!engine.longPressFired) return false;
  engine.longPressFired = false;
  engine.onLongPressEnd?.();
  engine.gesture = null;
  return true;
}

/** On a release, spend a readied empty-space hold: ask the game to put the tool
 *  away and return true when it did, so the caller swallows the release (no tap,
 *  no placement). Clears the mark either way; a game that declines (no tool to
 *  put away) gets the release as an ordinary tap. */
export function takeHoldEmpty(engine: TowerEngine): boolean {
  const ready = engine.holdEmptyReady;
  clearLongPress(engine);
  return ready && engine.onHoldEmpty?.() === true;
}
