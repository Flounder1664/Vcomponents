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

  private constructor(
    private readonly local: SettingsStorage | null,
    private readonly fetcher: SettingsFetch | null,
  ) {}

  /** The page's storage, shared with the shell when it keeps settings. Never rejects. */
  static async open(local: SettingsStorage | null, opts: SharedSettingsOptions): Promise<SharedSettings> {
    const fetcher = opts.fetcher ?? ((path, init) => fetch(path, init));
    if (!opts.inShell) return new SharedSettings(local, null);
    let kept: Record<string, string>;
    try {
      const answer = await fetcher(SHELL_SETTINGS_PATH, { cache: "no-store" });
      if (answer.status !== 200) return new SharedSettings(local, null);
      kept = shellValues(await answer.json());
    } catch {
      return new SharedSettings(local, null);
    }
    const settings = new SharedSettings(local, fetcher);
    let filled = false;
    for (const key of SHARED_KEYS) {
      const mine = settings.read(key);
      const theirs = kept[key] ?? null;
      const merged = fold(theirs, mine);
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
    if (this.fetcher && SHARED_KEYS.includes(key)) this.send();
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

  /** Sends every shared key the page holds, after the last send: the shell
   *  keeps whole values, so the newest send is the whole truth. */
  private send(): void {
    const fetcher = this.fetcher;
    if (!fetcher) return;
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

/** The shell's value folded over the page's: the shell's wins; when both are
 *  JSON objects, field by field, so a field only the page has is kept. Null
 *  when neither has one. */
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
