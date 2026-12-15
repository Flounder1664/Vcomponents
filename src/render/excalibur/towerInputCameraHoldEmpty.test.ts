import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { inputEng, ptr } from "./towerInputCamera.fixture";

/**
 * Touch hold on empty space puts the tool away: the touch stand-in for a
 * desktop right-click or Escape. Driven through bindInput's real handlers with
 * a fake engine whose `onHoldEmpty` is a spy. A hold readies the put-away at
 * the knee, and only a still lift spends it; a drag after the hold, a second
 * finger, a mouse, a canceled pointer or a hold over a room never do.
 */

const OVER_ROOM = { sim: { tower: { getTransport: () => undefined, unitAt: () => ({ id: 1, kind: "office" }) } } };
const OVER_FLOOR = { sim: { tower: { getTransport: () => undefined, unitAt: () => ({ id: 2, kind: "floor" }) } } };
/** Past the empty-space hold (600 ms) and the peek knee (450 ms). */
const HELD = 700;

describe("hold on empty space to put the tool away", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a still hold then lift calls onHoldEmpty and swallows the tap", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { e, handlers } = inputEng({ onHoldEmpty });
    handlers.down(ptr({ touch: true, tile: 8, floor: 3, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    expect(onHoldEmpty).not.toHaveBeenCalled(); // nothing until the lift
    handlers.up(ptr({ touch: true, tile: 8, floor: 3, sx: 401, sy: 300 }));
    expect(onHoldEmpty).toHaveBeenCalledTimes(1);
    expect(e.onTap).not.toHaveBeenCalled();
    expect(e.holdEmptyReady).toBe(false);
    expect(e.gesture).toBeNull();
  });

  it("works on a bare floor tile too, where rooms are built", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { handlers } = inputEng({ ...OVER_FLOOR, onHoldEmpty });
    handlers.down(ptr({ touch: true, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    handlers.up(ptr({ touch: true, sx: 400, sy: 300 }));
    expect(onHoldEmpty).toHaveBeenCalledTimes(1);
  });

  it("a build press it puts away is closed as a cancel, never placed", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { e, handlers } = inputEng({ classifyDown: () => "action", onHoldEmpty });
    handlers.down(ptr({ touch: true, sx: 400, sy: 300 }));
    expect(e.onActionDown).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HELD);
    handlers.up(ptr({ touch: true, sx: 400, sy: 300 }));
    expect(onHoldEmpty).toHaveBeenCalledTimes(1);
    expect(e.onActionCancel).toHaveBeenCalledTimes(1);
    expect(e.onActionUp).not.toHaveBeenCalled();
  });

  it("a slow tap shorter than the hold still taps", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { e, handlers } = inputEng({ onHoldEmpty });
    handlers.down(ptr({ touch: true, tile: 4, floor: 6, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(500); // past the peek knee, short of the put-away
    handlers.up(ptr({ touch: true, tile: 4, floor: 6, sx: 400, sy: 300 }));
    expect(onHoldEmpty).not.toHaveBeenCalled();
    expect(e.onTap).toHaveBeenCalledTimes(1);
  });

  it("a drag after the hold keeps the tool and drives it as usual", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { e, handlers } = inputEng({ classifyDown: () => "action", onHoldEmpty });
    handlers.down(ptr({ touch: true, tile: 5, floor: 5, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    handlers.move(ptr({ touch: true, tile: 9, floor: 5, sx: 440, sy: 300 })); // past slop
    expect(e.onActionMove).toHaveBeenCalledWith(9, 5, expect.any(Function));
    handlers.up(ptr({ touch: true, tile: 9, floor: 5, sx: 440, sy: 300 }));
    expect(onHoldEmpty).not.toHaveBeenCalled();
    expect(e.onActionUp).toHaveBeenCalledWith(9, 5, expect.any(Function));
  });

  it("a within-slop jitter after the hold neither drives the tool nor drops the put-away", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { e, handlers } = inputEng({ classifyDown: () => "action", onHoldEmpty });
    handlers.down(ptr({ touch: true, tile: 5, floor: 5, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    handlers.move(ptr({ touch: true, tile: 6, floor: 5, sx: 406, sy: 302 })); // 8 px < slop
    expect(e.onActionMove).not.toHaveBeenCalled();
    handlers.up(ptr({ touch: true, tile: 6, floor: 5, sx: 406, sy: 302 }));
    expect(onHoldEmpty).toHaveBeenCalledTimes(1);
  });

  it("a game that declines (nothing to put away) gets an ordinary tap", () => {
    const onHoldEmpty = vi.fn(() => false);
    const { e, handlers } = inputEng({ onHoldEmpty });
    handlers.down(ptr({ touch: true, tile: 4, floor: 6, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    handlers.up(ptr({ touch: true, tile: 4, floor: 6, sx: 400, sy: 300 }));
    expect(onHoldEmpty).toHaveBeenCalledTimes(1);
    expect(e.onTap).toHaveBeenCalledTimes(1);
  });

  it("a hold over a room peeks and never puts the tool away", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { e, handlers } = inputEng({ ...OVER_ROOM, onHoldEmpty });
    handlers.down(ptr({ touch: true, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    expect(e.onLongPress).toHaveBeenCalledTimes(1);
    handlers.up(ptr({ touch: true, sx: 400, sy: 300 }));
    expect(onHoldEmpty).not.toHaveBeenCalled();
    expect(e.onLongPressEnd).toHaveBeenCalledTimes(1);
  });

  it("a second finger after the hold turns it into a pinch and keeps the tool", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { handlers } = inputEng({ onHoldEmpty });
    handlers.down(ptr({ touch: true, pointerId: 1, sx: 200, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    handlers.down(ptr({ touch: true, pointerId: 2, sx: 400, sy: 300 })); // pinch-start
    handlers.up(ptr({ touch: true, pointerId: 2, sx: 400, sy: 300 }));
    handlers.up(ptr({ touch: true, pointerId: 1, sx: 200, sy: 300 }));
    expect(onHoldEmpty).not.toHaveBeenCalled();
  });

  it("a canceled pointer never puts the tool away", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { handlers } = inputEng({ onHoldEmpty });
    handlers.down(ptr({ touch: true, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    handlers.cancel(ptr({ touch: true, sx: 400, sy: 300 }));
    expect(onHoldEmpty).not.toHaveBeenCalled();
  });

  it("a mouse hold never puts the tool away", () => {
    const onHoldEmpty = vi.fn(() => true);
    const { e, handlers } = inputEng({ onHoldEmpty });
    handlers.down(ptr({ touch: false, sx: 400, sy: 300 }));
    vi.advanceTimersByTime(HELD);
    handlers.up(ptr({ touch: false, sx: 400, sy: 300 }));
    expect(onHoldEmpty).not.toHaveBeenCalled();
    expect(e.onTap).toHaveBeenCalledTimes(1);
  });
});
