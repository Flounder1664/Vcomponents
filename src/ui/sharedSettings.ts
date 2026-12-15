/**
 * One set of settings for every game in a desktop shell: change one, and the
 * other game opens with it. Each game in the shell has its own origin, so its
 * own `localStorage`; the shell keeps one copy of the shared keys and answers
 * every game on the game's own host at {@link SHELL_SETTINGS_PATH}:
 *
 * - `GET` answers 200 with a JSON object of key to string (the keys it holds,
 *   which may be none), or anything else when the shell keeps no settings.
 * - `PUT` takes the same object, every shared key the game holds, and
 *   answers 204.
 *
 * {@link SharedSettings.open} asks once as the game starts and folds the
 * shell's copy into the page's storage. The shell's copy wins wherever it has
 * a value; a value only the page has (a choice made before the shell kept
 * settings) is kept and sent on. A JSON object is folded field by field, so
 * neither game's earlier choice is lost to the other's defaults. Afterwards
 * the page reads its own storage as before, and every write of a shared key
 * is sent to the shell as well, so the next game to open reads it.
 *
 * A change the shell did not keep (it answered anything but a 2xx, the
 * request failed, or the shell could not be asked when the game opened) is
 * still owed: the page notes its key at {@link UNSENT_KEY}, and the next
 * {@link SharedSettings.open} lets the page's value win for that key (field
 * by field, as above) and sends it again, so the shell's older copy never
 * undoes it. The note clears once the newest send is kept.
 *
 * Outside a shell (or when it refuses, or the request fails) nothing is
 * shared: the page's storage alone, as before.
 *
 * Cost: one local request as the game starts, and one small local request per
 * change of a shared setting (none for any other key).
 */
import { SETTINGS_KEY } from "./settingsPrefs";

/** Where the appearance scheme is kept (`schemes`' `loadScheme`/`saveScheme`). */
export const APPEARANCE_KEY = "vc.appearance";
/** Where the screen saver's choices are kept (`screenSaver/saverPrefs`). */
export const SAVER_KEY = "vc.screensaver";
/** The keys every game in a shell shares. */
export const SHARED_KEYS: readonly string[] = [SETTINGS_KEY, APPEARANCE_KEY, SAVER_KEY];
/** Where a game asks the shell for the shared settings, on its own host. */
export const SHELL_SETTINGS_PATH = "/api/settings";
/** Where the page notes the shared keys it changed that the shell has not kept yet. */
export const UNSENT_KEY = "vc.settings.unsent";

/** The part of `fetch` the shell requests use. */
export type SettingsFetch = (path: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

/** The storage calls the settings modules make. */
export type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

/** What {@link SharedSettings.open} needs. */
export interface SharedSettingsOptions {
  /** Whether to ask a shell at all: false on the web, so no request is made. */
  readonly inShell: boolean;
  readonly fetcher?: SettingsFetch;
}

/** The page's storage, with every write of a shared key also sent to the shell. */
export class SharedSettings implements SettingsStorage {
  private sending: Promise<unknown> = Promise.resolve();
  /** How many sends were started: only the newest one's answer clears {@link owed}. */
  private sends = 0;
  /** The shared keys changed here that the shell has not kept yet. */
  private readonly owed: Set<string>;

  private constructor(
    private readonly local: SettingsStorage | null,
    private readonly fetcher: SettingsFetch | null,
    /** Whether this page runs in a shell, so changes are owed to it. */
    private readonly inShell: boolean,
  ) {
    this.owed = inShell ? owedKeys(this.read(UNSENT_KEY)) : new Set();
  }

  /** The page's storage, shared with the shell when it keeps settings. Never rejects. */
  static async open(local: SettingsStorage | null, opts: SharedSettingsOptions): Promise<SharedSettings> {
    const fetcher = opts.fetcher ?? ((path, init) => fetch(path, init));
    if (!opts.inShell) return new SharedSettings(local, null, false);
    let kept: Record<string, string>;
    try {
      const answer = await fetcher(SHELL_SETTINGS_PATH, { cache: "no-store" });
      if (answer.status !== 200) return new SharedSettings(local, null, true);
      kept = shellValues(await answer.json());
    } catch {
      return new SharedSettings(local, null, true);
    }
    const settings = new SharedSettings(local, fetcher, true);
    let filled = settings.owed.size > 0;
    for (const key of SHARED_KEYS) {
      const mine = settings.read(key);
      const theirs = kept[key] ?? null;
      const merged = settings.owed.has(key) ? fold(mine, theirs) : fold(theirs, mine);
      if (merged === null) continue;
      if (merged !== mine) settings.write(key, merged);
      if (merged !== theirs) filled = true;
    }
    if (filled) settings.send();
    return settings;
  }

  /** Whether writes are shared with a shell. */
  get shared(): boolean {
    return this.fetcher !== null;
  }

  getItem(key: string): string | null {
    return this.read(key);
  }

  setItem(key: string, value: string): void {
    this.write(key, value);
    if (!this.inShell || !SHARED_KEYS.includes(key)) return;
    this.owe(key);
    this.send();
  }

  /** Resolves once every change sent so far has been answered (for tests and
   *  a page about to leave). Never rejects. */
  settled(): Promise<void> {
    return this.sending.then(() => undefined);
  }

  private read(key: string): string | null {
    try {
      return this.local?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): void {
    try {
      this.local?.setItem(key, value);
    } catch {
      // A full or blocked storage: the shell's copy still holds it.
    }
  }

  /** Notes a key the shell has not kept yet, before it is sent, so a page
   *  that closes before the answer still owes it. */
  private owe(key: string): void {
    if (this.owed.has(key)) return;
    this.owed.add(key);
    this.write(UNSENT_KEY, JSON.stringify([...this.owed]));
  }

  /** Clears the owed keys once the newest send is kept: it carried every
   *  shared key's whole value, so nothing older is still owed. */
  private kept(send: number): void {
    if (send !== this.sends || this.owed.size === 0) return;
    this.owed.clear();
    this.write(UNSENT_KEY, "[]");
  }

  /** Sends every shared key the page holds, after the last send: the shell
   *  keeps whole values, so the newest send is the whole truth. */
  private send(): void {
    const fetcher = this.fetcher;
    if (!fetcher) return;
    const send = ++this.sends;
    const body: Record<string, string> = {};
    for (const key of SHARED_KEYS) {
      const v = this.read(key);
      if (v !== null) body[key] = v;
    }
    const text = JSON.stringify(body);
    this.sending = this.sending
      .then(() =>
        fetcher(SHELL_SETTINGS_PATH, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: text,
          keepalive: true,
        }),
      )
      .then((answer) => {
        if (answer.ok) this.kept(send);
      })
      .catch(() => undefined);
  }
}

/** The shared keys in the shell's answer whose values are strings. */
function shellValues(answer: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return out;
  for (const key of SHARED_KEYS) {
    const v = (answer as Record<string, unknown>)[key];
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

/** The shared keys a page noted as owed, from {@link UNSENT_KEY}'s value. */
function owedKeys(text: string | null): Set<string> {
  const out = new Set<string>();
  if (text === null) return out;
  try {
    const v: unknown = JSON.parse(text);
    if (Array.isArray(v)) for (const key of v) if (typeof key === "string" && SHARED_KEYS.includes(key)) out.add(key);
  } catch {
    // A damaged note owes nothing: the shell's copy wins, as before notes.
  }
  return out;
}

/** One value folded over another: the first wins (the shell's, or the page's
 *  for a key it still owes); when both are JSON objects, field by field, so a
 *  field only the second has is kept. Null when neither has one. */
function fold(theirs: string | null, mine: string | null): string | null {
  if (theirs === null) return mine;
  if (mine === null) return theirs;
  const a = objectOf(theirs);
  const b = objectOf(mine);
  if (!a || !b) return theirs;
  const merged = JSON.stringify({ ...b, ...a });
  if (merged === mine) return mine;
  return merged === theirs ? theirs : merged;
}

function objectOf(text: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
