import { describe, expect, it, vi } from "vitest";
import {
  APPEARANCE_KEY,
  SAVER_KEY,
  SharedSettings,
  SHELL_SETTINGS_PATH,
  UNSENT_KEY,
  type SettingsFetch,
} from "./sharedSettings";
import { SETTINGS_KEY } from "./settingsPrefs";

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
}

/** A shell that keeps settings: answers GET with `held`, keeps every PUT
 *  (answering `putStatus`, 204 by default). */
function shell(held: Record<string, string> | null, status = 200, putStatus = 204) {
  const puts: Record<string, string>[] = [];
  const fetcher = vi.fn<SettingsFetch>(async (_path, init) => {
    if (init?.method === "PUT") {
      puts.push(JSON.parse(String(init.body)));
      return { status: putStatus, ok: putStatus >= 200 && putStatus < 300, json: async () => null };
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

  it("keeps a change the shell refused over the shell's older copy next time, and sends it again", async () => {
    // This game changes a setting, the shell cannot keep it (it answers 503), and the
    // game closes. The next open must not let the shell's older copy undo the change.
    const local = memory({ [APPEARANCE_KEY]: "skyline" });
    const first = shell({ [APPEARANCE_KEY]: "skyline" }, 200, 503);
    const s = await SharedSettings.open(local, { inShell: true, fetcher: first.fetcher });
    s.setItem(APPEARANCE_KEY, "high_contrast");
    await s.settled();
    expect(first.puts).toEqual([{ [APPEARANCE_KEY]: "high_contrast" }]);

    const second = shell({ [APPEARANCE_KEY]: "skyline" });
    const again = await SharedSettings.open(local, { inShell: true, fetcher: second.fetcher });
    await again.settled();
    expect(again.getItem(APPEARANCE_KEY)).toBe("high_contrast");
    expect(second.puts).toEqual([{ [APPEARANCE_KEY]: "high_contrast" }]);
  });

  it("owes a change when the send throws, and only the keys this game changed win", async () => {
    const local = memory();
    const broken = vi.fn<SettingsFetch>(async (_p, init) => {
      if (init?.method === "PUT") throw new Error("gone");
      return { status: 200, ok: true, json: async () => ({}) };
    });
    const s = await SharedSettings.open(local, { inShell: true, fetcher: broken });
    s.setItem(SETTINGS_KEY, JSON.stringify({ muted: true }));
    await s.settled();

    // Meanwhile the other game set a scheme and turned the music down.
    const later = shell({
      [APPEARANCE_KEY]: "skyline",
      [SETTINGS_KEY]: JSON.stringify({ muted: false, musicVolume: 0.2 }),
    });
    const again = await SharedSettings.open(local, { inShell: true, fetcher: later.fetcher });
    await again.settled();
    expect(JSON.parse(again.getItem(SETTINGS_KEY)!)).toEqual({ muted: true, musicVolume: 0.2 });
    expect(again.getItem(APPEARANCE_KEY)).toBe("skyline");
    expect(later.puts).toHaveLength(1);
    expect(JSON.parse(later.puts[0][SETTINGS_KEY])).toEqual({ muted: true, musicVolume: 0.2 });
  });

  it("owes a change made while the shell could not be asked at open, and sends it the next time", async () => {
    const local = memory();
    const offline = vi.fn<SettingsFetch>(async () => {
      throw new Error("offline");
    });
    const s = await SharedSettings.open(local, { inShell: true, fetcher: offline });
    s.setItem(APPEARANCE_KEY, "high_contrast");
    await s.settled();

    const back = shell({ [APPEARANCE_KEY]: "skyline" });
    const again = await SharedSettings.open(local, { inShell: true, fetcher: back.fetcher });
    await again.settled();
    expect(again.getItem(APPEARANCE_KEY)).toBe("high_contrast");
    expect(back.puts).toEqual([{ [APPEARANCE_KEY]: "high_contrast" }]);
  });

  it("sends an owed key the shell already holds, so the note clears, and owes nothing for a foreign one", async () => {
    const local = memory({ [APPEARANCE_KEY]: "skyline", [UNSENT_KEY]: JSON.stringify([APPEARANCE_KEY]) });
    const same = shell({ [APPEARANCE_KEY]: "skyline" });
    const s = await SharedSettings.open(local, { inShell: true, fetcher: same.fetcher });
    await s.settled();
    expect(same.puts).toEqual([{ [APPEARANCE_KEY]: "skyline" }]);
    expect(local.map.get(UNSENT_KEY)).toBe("[]");

    const foreign = memory({ [APPEARANCE_KEY]: "skyline", [UNSENT_KEY]: JSON.stringify(["not.shared"]) });
    const quiet = shell({ [APPEARANCE_KEY]: "skyline" });
    await (await SharedSettings.open(foreign, { inShell: true, fetcher: quiet.fetcher })).settled();
    expect(quiet.puts).toEqual([]);
  });

  it("owes nothing once a send is kept, so the shell's copy wins again", async () => {
    const local = memory();
    const refusing = shell({}, 200, 503);
    const s = await SharedSettings.open(local, { inShell: true, fetcher: refusing.fetcher });
    s.setItem(APPEARANCE_KEY, "high_contrast");
    await s.settled();

    const keeping = shell({});
    const again = await SharedSettings.open(local, { inShell: true, fetcher: keeping.fetcher });
    await again.settled();
    expect(keeping.puts).toEqual([{ [APPEARANCE_KEY]: "high_contrast" }]);

    // The other game changes the scheme afterwards: this game takes it.
    const other = shell({ [APPEARANCE_KEY]: "standard" });
    const third = await SharedSettings.open(local, { inShell: true, fetcher: other.fetcher });
    await third.settled();
    expect(third.getItem(APPEARANCE_KEY)).toBe("standard");
    expect(other.puts).toEqual([]);
  });

  it("still owes a change made while an earlier send was answered", async () => {
    // The first send is kept, the second is refused: the second change is still owed.
    const local = memory();
    let puts = 0;
    const fetcher = vi.fn<SettingsFetch>(async (_p, init) => {
      if (init?.method === "PUT") {
        puts++;
        return puts === 1
          ? { status: 204, ok: true, json: async () => null }
          : { status: 503, ok: false, json: async () => null };
      }
      return { status: 200, ok: true, json: async () => ({}) };
    });
    const s = await SharedSettings.open(local, { inShell: true, fetcher });
    s.setItem(APPEARANCE_KEY, "skyline");
    s.setItem(APPEARANCE_KEY, "high_contrast");
    await s.settled();

    const stale = shell({ [APPEARANCE_KEY]: "skyline" });
    const again = await SharedSettings.open(local, { inShell: true, fetcher: stale.fetcher });
    await again.settled();
    expect(again.getItem(APPEARANCE_KEY)).toBe("high_contrast");
  });

  it("owes a change made while the shell could not be asked, and never notes one on the web", async () => {
    const local = memory();
    const down = shell(null, 500);
    const s = await SharedSettings.open(local, { inShell: true, fetcher: down.fetcher });
    s.setItem(APPEARANCE_KEY, "high_contrast");
    await s.settled();
    expect(down.puts).toEqual([]);

    const up = shell({ [APPEARANCE_KEY]: "skyline" });
    const again = await SharedSettings.open(local, { inShell: true, fetcher: up.fetcher });
    await again.settled();
    expect(again.getItem(APPEARANCE_KEY)).toBe("high_contrast");
    expect(up.puts).toEqual([{ [APPEARANCE_KEY]: "high_contrast" }]);

    const web = memory();
    const page = await SharedSettings.open(web, { inShell: false });
    page.setItem(APPEARANCE_KEY, "skyline");
    expect(web.map.has(UNSENT_KEY)).toBe(false);
  });
});
