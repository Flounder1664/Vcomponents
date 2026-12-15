---
package: patch
---
- `SharedSettings` no longer loses a change the desktop shell did not keep. A send that fails or gets any answer but a 2xx leaves its key owed under `vc.settings.unsent`, and the next `SharedSettings.open` lets the page's value win for that key (field by field) and sends it again, instead of folding the shell's older copy over it. A change made while the shell could not be asked is owed the same way. The note clears once the newest send is kept.
