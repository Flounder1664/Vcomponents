---
package: minor
---
- `TowerEngine.onHoldEmpty`: a touch held still on empty space (past 600 ms)
  and lifted without dragging asks the game to put the tool away; returning
  true swallows the lift and closes a build press as a cancel. A drag after
  the hold still drives the tool, and a hold over a room still peeks.
- The selected elevator's extend arrows take a 44 px touch target after a
  touch press, reaching away from the shaft so a tap on the shaft never
  extends it.
- The game stylesheet turns off the iOS text-selection loupe, press-and-hold
  callout, tap flash and double-tap zoom on the page, and keeps text fields
  selectable.
- A `prepare` script builds `lib/` when npm installs the package from a git
  commit, so a game can depend on a fork's commit before a release.
