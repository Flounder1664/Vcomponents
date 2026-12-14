/**
 * The Settings dialog (`windows/settingsDialog`) opened in the package's
 * modal over made-up values that live only on this page: a game where the
 * player picks every switch, and one that always runs an even pace, draws no
 * passers-by and keeps its tower's bridging. Each switch answers at once and
 * a line says what changed; nothing is kept anywhere.
 */
import { html, render, type TemplateResult } from "lit-html";
import { ref } from "lit-html/directives/ref.js";
import { openSettingsDialog, type SettingsState, type VolumeKind } from "../lib/ui/settingsDialog.js";
import { ModalShell } from "../lib/ui/uiModal.js";

const NAMES: Record<VolumeKind, string> = { music: "Music", ambience: "Ambience", sfx: "Effects" };

/** The two games' starting values. */
const EVERY_ROW: SettingsState = {
  volumes: { music: 0.6, ambience: 0.4, sfx: 0.8 },
  reducedMotion: false,
  reducedMotionForced: false,
  steadyClock: false,
  steadyClockFixed: null,
  passersBy: true,
  autoBridge: false,
};
const FIXED_PACE: SettingsState = {
  ...EVERY_ROW,
  steadyClockFixed: "This game always runs an even pace.",
  passersBy: null,
  autoBridge: null,
};

/** The two buttons, the line saying what changed, and the dialog. */
export function settingsDialogDemo(): TemplateResult {
  let shell: ModalShell | null = null;
  let line: HTMLElement | null = null;
  const say = (text: string) => {
    if (line) render(html`${text}`, line);
  };
  const made = (el?: Element) => {
    if (el instanceof HTMLDialogElement && !shell)
      shell = new ModalShell(el, { gameStopped: () => false, toast: () => undefined });
  };
  const open = (start: SettingsState, about: string) => {
    if (!shell) return;
    const now = { ...start, volumes: { ...start.volumes } };
    const flip = (name: string, on: boolean) => {
      say(`${name} ${on ? "on" : "off"}.`);
      return on;
    };
    openSettingsDialog(
      shell,
      now,
      {
        setVolume: (kind, level) => say(`${NAMES[kind]} at ${Math.round(level * 100)}%.`),
        toggleReducedMotion: () => flip("Reduced motion", (now.reducedMotion = !now.reducedMotion)),
        toggleSteadyClock: () => flip("Steady clock", (now.steadyClock = !now.steadyClock)),
        togglePassersBy: () => flip("Passers-by", (now.passersBy = !now.passersBy)),
        toggleAutoBridge: async () => flip("Bridging", (now.autoBridge = !now.autoBridge)),
      },
      { about },
    );
  };
  return html`<div class="g-row">
      <button type="button" class="btn" @click=${() => open(EVERY_ROW, "Every row, v1.0")}>Settings…</button>
      <button type="button" class="btn" @click=${() => open(FIXED_PACE, "An even pace, v1.0")}>
        Settings (fixed pace)…
      </button>
      <span class="g-settings-said" role="status" ${ref((el) => (line = (el as HTMLElement) ?? null))}
        >Open the window.</span
      >
    </div>
    <dialog id="modal" ${ref(made)}></dialog>`;
}
