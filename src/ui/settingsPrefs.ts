/**
 * The player's settings that are not part of a tower: sound levels, the
 * mute, reduced motion, the steady clock and the passers-by. They are kept
 * on the device, never in a save, so they never travel with a shared tower
 * or touch the simulation. A missing, foreign or unreadable field reads as
 * its default.
 *
 * Every game that uses the shared Settings dialog keeps them under
 * {@link SETTINGS_KEY}; `sharedSettings` shares that key (with the
 * appearance and screen saver keys) between the games in one desktop shell.
 *
 * Cost: one storage read and one JSON parse per load, one write per save.
 */

/** Where the settings are kept. */
export const SETTINGS_KEY = "vc.prefs";

export interface Prefs {
  /** Force reduced motion even when the device does not ask for it. */
  reducedMotion?: boolean;
  /** Color-blind redundant cues (default on; only gates optional markers). */
  colorblindCue?: boolean;
  /** An even pace all day instead of the 1994 clock's slow lunch rush and
   *  fast night. Presentation only: never saved with a tower. */
  steadyClock?: boolean;
  /** Modern's decorative passers-by. Absent means off; only an explicit
   *  `true` shows them. */
  passersBy?: boolean;
  /** The master mute. */
  muted?: boolean;
  /** Music loudness 0..1. */
  musicVolume?: number;
  /** Ambience loudness 0..1. */
  ambienceVolume?: number;
  /** Action-jingle loudness 0..1. */
  sfxVolume?: number;
}

const FLAGS = ["reducedMotion", "colorblindCue", "steadyClock", "passersBy", "muted"] as const;
const LEVELS = ["musicVolume", "ambienceVolume", "sfxVolume"] as const;

/** The settings in `raw` (the stored JSON), field by field: anything that is
 *  not a known field of the right type is left out. */
export function readPrefs(raw: string | null | undefined): Prefs {
  if (!raw) return {};
  let p: unknown;
  try {
    p = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!p || typeof p !== "object" || Array.isArray(p)) return {};
  const src = p as Record<string, unknown>;
  const out: Prefs = {};
  for (const flag of FLAGS) if (typeof src[flag] === "boolean") out[flag] = src[flag];
  for (const level of LEVELS) {
    const v = volumeOrNull(src[level]);
    if (v !== null) out[level] = v;
  }
  return out;
}

/** The settings kept in `storage`, or none when it is missing or blocked. */
export function loadPrefs(storage: Pick<Storage, "getItem"> | null = safeStorage()): Prefs {
  try {
    return readPrefs(storage?.getItem(SETTINGS_KEY));
  } catch {
    return {};
  }
}

/** Keep `p` in `storage`. A full or blocked storage is ignored: the settings
 *  then hold for this visit. */
export function savePrefs(p: Prefs, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(p));
  } catch {
    // The settings hold for this visit.
  }
}

/** A stored volume is kept only when it is a finite number; out-of-range
 *  finite values clamp into 0..1, everything else is dropped (the default). */
function volumeOrNull(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.max(0, Math.min(1, v));
}

/** Reduced motion is on when the device asks for it or the player turned it on. */
export function reducedMotionActive(prefs: Prefs, deviceAsks: boolean): boolean {
  return deviceAsks || prefs.reducedMotion === true;
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
