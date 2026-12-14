import { describe, expect, it } from "vitest";
import { loadPrefs, readPrefs, reducedMotionActive, savePrefs, SETTINGS_KEY } from "./settingsPrefs";

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
}

describe("the settings kept on the device", () => {
  it("reads every known field of the right type", () => {
    const raw = JSON.stringify({
      reducedMotion: true,
      colorblindCue: false,
      steadyClock: true,
      passersBy: true,
      muted: true,
      musicVolume: 0.25,
      ambienceVolume: 0,
      sfxVolume: 1,
    });
    expect(readPrefs(raw)).toEqual({
      reducedMotion: true,
      colorblindCue: false,
      steadyClock: true,
      passersBy: true,
      muted: true,
      musicVolume: 0.25,
      ambienceVolume: 0,
      sfxVolume: 1,
    });
  });

  it("drops foreign fields and wrong types, and clamps finite levels into 0..1", () => {
    const raw = JSON.stringify({ muted: "yes", musicVolume: 3, sfxVolume: -1, ambienceVolume: "0.5", other: 1 });
    expect(readPrefs(raw)).toEqual({ musicVolume: 1, sfxVolume: 0 });
  });

  it("reads nothing from missing, broken or non-object JSON", () => {
    for (const raw of [null, "", "{", "[]", "7", "null"]) expect(readPrefs(raw)).toEqual({});
  });

  it("saves under the shared key and loads back what it saved", () => {
    const store = memory();
    savePrefs({ muted: true, musicVolume: 0.5 }, store);
    expect(JSON.parse(store.map.get(SETTINGS_KEY)!)).toEqual({ muted: true, musicVolume: 0.5 });
    expect(loadPrefs(store)).toEqual({ muted: true, musicVolume: 0.5 });
  });

  it("reads defaults from a storage that throws, and ignores a save that throws", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(loadPrefs(blocked)).toEqual({});
    expect(() => savePrefs({ muted: true }, blocked)).not.toThrow();
    expect(loadPrefs(null)).toEqual({});
  });

  it("turns reduced motion on when the device asks or the player did", () => {
    expect(reducedMotionActive({}, false)).toBe(false);
    expect(reducedMotionActive({}, true)).toBe(true);
    expect(reducedMotionActive({ reducedMotion: true }, false)).toBe(true);
    expect(reducedMotionActive({ reducedMotion: false }, true)).toBe(true);
  });
});
