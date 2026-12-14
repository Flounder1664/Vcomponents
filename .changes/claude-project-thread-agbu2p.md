---
package: minor
---
- `windows/settingsDialog` is the Settings dialog, moved here from the web
  game so every game shows the same one: `openSettingsDialog`, `settingsView`
  and `settingsTemplate`. A game that always runs an even pace shows the
  steady clock on and greyed with its own line (`steadyClockFixed`).
- `windows/settingsPrefs` reads and writes the settings the dialog shows
  (`loadPrefs`, `savePrefs`, `readPrefs`, `reducedMotionActive`) under
  `SETTINGS_KEY` (`vc.prefs`).
- `windows/sharedSettings` shares the settings, the appearance scheme and the
  screen saver's choices between the games in one desktop shell, through the
  shell's `/api/settings` on each game's own host (`SharedSettings`,
  `SHARED_KEYS`, `APPEARANCE_KEY`, `SAVER_KEY`, `SHELL_SETTINGS_PATH`).
