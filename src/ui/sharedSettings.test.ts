import { describe, expect, it, vi } from "vitest";
import { APPEARANCE_KEY, SAVER_KEY, SharedSettings, SHELL_SETTINGS_PATH, type SettingsFetch } from "./sharedSettings";
import { SETTINGS_KEY } from "./settingsPrefs";

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
}

/** A shell that keeps settings: answers GET with `held`, keeps every PUT. */
function shell(held: Record<string, string> | null, status = 200) {
  const puts: Record<string, string>[] = [];
  const fetcher = vi.fn<SettingsFetch>(async (_path, init) => {
    if (init?.method === "PUT") {
      puts.push(JSON.parse(String(init.body)));
      return { status: 204, ok: true, json: async () => null };
    }
    return { status, ok: status === 200, json: async () => held };
  });
  return { fetcher, puts };
}

describe("settings shared through a desktop shell", () => {
  it("asks nothing outside a shell and writes only the page's storage", async () => {
    const { fetcher } = shell({});
    const local = memory();
    const s = await SharedSettings.open(local, { inShell: false, fetcher });
    s.setItem(SETTINGS_KEY, "{}");
    await s.settled();
    expect(fetcher).not.toHaveBeenCalled();
    expect(s.shared).toBe(false);
    expect(local.map.get(SETTINGS_KEY)).toBe("{}");
  });

  it("asks the shell once, on its own host, and takes its values over the page's", async () => {
    const { fetcher, puts } = shell({ [APPEARANCE_KEY]: "high_contrast" });
    const local = memory({ [APPEARANCE_KEY]: "skyline" });
    const s = await SharedSettings.open(local, { inShell: true, fetcher });
    await s.settled();
    expect(fetcher).toHaveBeenCalledWith(SHELL_SETTINGS_PATH, { cache: "no-store" });
    expect(s.getItem(APPEARANCE_KEY)).toBe("high_contrast");
    expect(puts).toEqual([]);
  });

  it("keeps a choice only the page has, and sends it on so the other game gets it", async () => {
    const { fetcher, puts } = shell({});
    const local = memory({ [SAVER_KEY]: '{"saver":"none"}' });
    const s = await SharedSettings.open(local, { inShell: true, fetcher });
    await s.settled();
    expect(s.getItem(SAVER_KEY)).toBe('{"saver":"none"}');
    expect(puts).toEqual([{ [SAVER_KEY]: '{"saver":"none"}' }]);
  });

  it("folds the settings field by field: the shell's fields win, the page's own fields stay", async () => {
    const { fetcher, puts } = shell({ [SETTINGS_KEY]: JSON.stringify({ muted: true, musicVolume: 0.2 }) });
    const local = memory({ [SETTINGS_KEY]: JSON.stringify({ muted: false, steadyClock: true }) });
    const s = await SharedSettings.open(local, { inShell: true, fetcher });
    await s.settled();
    expect(JSON.parse(s.getItem(SETTINGS_KEY)!)).toEqual({ muted: true, musicVolume: 0.2, steadyClock: true });
    expect(JSON.parse(puts[0][SETTINGS_KEY])).toEqual({ muted: true, musicVolume: 0.2, steadyClock: true });
  });

  it("sends every shared key on each change of one, in order, and keeps other keys to the page", async () => {
    const { fetcher, puts } = shell({});
    const local = memory();
    const s = await SharedSettings.open(local, { inShell: true, fetcher });
    s.setItem(APPEARANCE_KEY, "skyline");
    s.setItem(SETTINGS_KEY, '{"muted":true}');
    s.setItem("vc.window.statusbar", "0");
    await s.settled();
    expect(puts).toEqual([
      { [APPEARANCE_KEY]: "skyline" },
      { [APPEARANCE_KEY]: "skyline", [SETTINGS_KEY]: '{"muted":true}' },
    ]);
    expect(local.map.get("vc.window.statusbar")).toBe("0");
  });

  it("shares nothing when the shell keeps no settings or the ask fails", async () => {
    for (const fetcher of [
      shell(null, 404).fetcher,
      vi.fn<SettingsFetch>(async () => {
        throw new Error("offline");
      }),
      vi.fn<SettingsFetch>(async () => ({ status: 200, ok: true, json: async () => Promise.reject(new Error("bad")) })),
    ]) {
      const s = await SharedSettings.open(memory(), { inShell: true, fetcher });
      expect(s.shared).toBe(false);
    }
  });

  it("ignores foreign keys and non-string values in the shell's answer", async () => {
    const { fetcher } = shell({ [APPEARANCE_KEY]: 7 as unknown as string, other: "x" });
    const local = memory();
    const s = await SharedSettings.open(local, { inShell: true, fetcher });
    expect(s.getItem(APPEARANCE_KEY)).toBeNull();
    expect(local.map.has("other")).toBe(false);
  });

  it("keeps working when a send fails", async () => {
    let calls = 0;
    const fetcher = vi.fn<SettingsFetch>(async (_p, init) => {
      if (init?.method === "PUT" && calls++ === 0) throw new Error("gone");
      return { status: init?.method === "PUT" ? 204 : 200, ok: true, json: async () => ({}) };
    });
    const s = await SharedSettings.open(memory(), { inShell: true, fetcher });
    s.setItem(APPEARANCE_KEY, "skyline");
    s.setItem(APPEARANCE_KEY, "standard");
    await expect(s.settled()).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
