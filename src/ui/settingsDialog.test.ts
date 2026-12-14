import { afterEach, describe, expect, it, vi } from "vitest";
import { openSettingsDialog, type SettingsControls, type SettingsState } from "./settingsDialog";
import { ModalShell } from "./uiModal";

const STATE: SettingsState = {
  volumes: { music: 0.5, ambience: 0.25, sfx: 1 },
  reducedMotion: false,
  reducedMotionForced: false,
  steadyClock: false,
  steadyClockFixed: null,
  passersBy: null,
  autoBridge: null,
};

function controls(over: Partial<SettingsControls> = {}): SettingsControls {
  return {
    setVolume: vi.fn(),
    toggleReducedMotion: vi.fn(() => true),
    toggleSteadyClock: vi.fn(() => true),
    togglePassersBy: vi.fn(() => true),
    toggleAutoBridge: vi.fn(async () => true),
    ...over,
  };
}

function open(state: Partial<SettingsState> = {}, c = controls()) {
  document.body.innerHTML = `<dialog id="modal"></dialog>`;
  const dialog = document.getElementById("modal") as HTMLDialogElement;
  const shell = new ModalShell(dialog, { gameStopped: () => false, toast: vi.fn() });
  const box = openSettingsDialog(shell, { ...STATE, ...state }, c, { about: "Game v1.2.3" });
  return { box, dialog, c, q: <T extends Element = HTMLInputElement>(s: string) => box.querySelector<T>(s)! };
}

const flip = (input: HTMLInputElement) => {
  input.checked = !input.checked;
  input.dispatchEvent(new Event("change"));
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the Settings dialog", () => {
  it("opens titled Settings with the three sliders at the live levels and their percents", () => {
    const { box, q } = open();
    expect(box.querySelector(".win-title")!.textContent).toContain("Settings");
    for (const [id, label, value, shown] of [
      ["vol-music", "Music", "50", "50%"],
      ["vol-ambience", "Ambience", "25", "25%"],
      ["vol-sfx", "Effects", "100", "100%"],
    ]) {
      const input = q(`#${id}`);
      expect([input.type, input.min, input.max, input.value]).toEqual(["range", "0", "100", value]);
      expect(q(`label[for="${id}"]`).textContent).toBe(label);
      const readout = q(`[data-vol-val="${id}"]`);
      expect(readout.textContent).toBe(shown);
      expect(readout.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("sets a level on every input tick and follows it with the percent", () => {
    const { q, c } = open();
    const music = q("#vol-music");
    music.value = "30";
    music.dispatchEvent(new Event("input"));
    expect(c.setVolume).toHaveBeenCalledWith("music", 0.3);
    expect(q("[data-vol-val='vol-music']").textContent).toBe("30%");
  });

  it("draws every switch as role=switch described by its note", () => {
    const { q } = open({ passersBy: false, autoBridge: true });
    for (const id of ["reduce-motion", "steady-clock", "passers-by", "auto-bridge"]) {
      const input = q(`#set-${id}`);
      expect(input.getAttribute("role")).toBe("switch");
      expect(input.getAttribute("aria-describedby")).toBe(`note-${id}`);
      expect(q(`#note-${id}`)).not.toBeNull();
    }
  });

  it("shows each switch as the game answers, not as it was pressed", () => {
    const c = controls({ toggleSteadyClock: vi.fn(() => false) });
    const { q } = open({}, c);
    const clock = q("#set-steady-clock");
    flip(clock);
    expect(c.toggleSteadyClock).toHaveBeenCalledOnce();
    expect(clock.checked).toBe(false);
    const motion = q("#set-reduce-motion");
    flip(motion);
    expect(motion.checked).toBe(true);
  });

  it("holds reduced motion on and greyed when the device asks for it", () => {
    const { q } = open({ reducedMotionForced: true });
    const input = q("#set-reduce-motion");
    expect(input.checked).toBe(true);
    expect(input.disabled).toBe(true);
    expect(input.closest("label")!.textContent).toBe("Reduced motion (system)");
  });

  it("holds the steady clock on and greyed with the game's line when the game always runs it", () => {
    const { q } = open({ steadyClock: false, steadyClockFixed: "This game always runs an even pace." });
    const input = q("#set-steady-clock");
    expect(input.checked).toBe(true);
    expect(input.disabled).toBe(true);
    expect(q("#note-steady-clock").textContent!.trim()).toBe("This game always runs an even pace.");
  });

  it("leaves the passers-by switch and the Building section out where the tower has none", () => {
    const { box } = open();
    expect(box.querySelector("#set-passers-by")).toBeNull();
    expect(box.querySelector("#set-auto-bridge")).toBeNull();
    expect([...box.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["Sound", "Motion and pace"]);
  });

  it("switches the passers-by and the tower's bridging where the tower has them", async () => {
    const c = controls({ toggleAutoBridge: vi.fn(async () => false) });
    const { q, box } = open({ passersBy: false, autoBridge: true }, c);
    expect(box.querySelector("h3:last-of-type")!.textContent).toBe("Building");
    flip(q("#set-passers-by"));
    expect(c.togglePassersBy).toHaveBeenCalledOnce();
    expect(q("#set-passers-by").checked).toBe(true);
    const bridge = q("#set-auto-bridge");
    expect(bridge.checked).toBe(true);
    flip(bridge);
    await vi.waitFor(() => expect(c.toggleAutoBridge).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(q("#set-auto-bridge").checked).toBe(false));
  });

  it("puts the bridging switch back and passes the fault on when the game refuses it", async () => {
    const fault = new Error("refused");
    const c = controls({ toggleAutoBridge: vi.fn(async () => Promise.reject(fault)) });
    const { q } = open({ autoBridge: true }, c);
    const kept = process.listeners("unhandledRejection");
    process.removeAllListeners("unhandledRejection");
    const passed: unknown[] = [];
    process.on("unhandledRejection", (reason) => passed.push(reason));
    try {
      flip(q("#set-auto-bridge"));
      expect(q("#set-auto-bridge").checked).toBe(false);
      await vi.waitFor(() => expect(passed).toEqual([fault]));
      expect(q("#set-auto-bridge").checked).toBe(true);
    } finally {
      process.removeAllListeners("unhandledRejection");
      for (const l of kept) process.on("unhandledRejection", l);
    }
  });

  it("puts the game's line above the Close row, which closes the dialog", () => {
    const { dialog, q } = open();
    const version = q<HTMLElement>(".set-version");
    expect(version.textContent).toBe("Game v1.2.3");
    const close = q<HTMLButtonElement>("[data-act='close']");
    expect(version.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    close.click();
    expect(dialog.open).toBe(false);
  });
});
