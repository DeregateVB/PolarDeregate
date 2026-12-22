# Switchover to your own browser (P3)

The local process (server, one-copy check, watchdog, self-update, phone alarm) is `tools/watchdog.js`; Tampermonkey gets `polarlogix-loader.user.js` once and never again. Until step 5 the copy in the Claude app keeps working; the moment your browser's copy reports, the other finishes its pass and rests, and the switches move over by themselves.

Only you can do these steps:

1. Install Tampermonkey in the browser that will stay open (Opera GX: opera extensions store or Chrome Web Store) and, if the browser asks, allow user scripts (extensions page, Tampermonkey, "Allow user scripts").
2. Tampermonkey, Dashboard, "+": delete the sample text, paste the whole of `polarlogix-loader.user.js`, save. If "Polarlogix Dispatch Advisor" (the full script) is in the list, switch it off.
3. Run in PowerShell (not inside the Claude app: Windows keeps the app's own writes to the Startup folder private to it):
   `powershell -ExecutionPolicy Bypass -File D:\ClaudeCOde\tools\install-autostart.ps1 -OwnBrowser`
   It prints a phone topic. Keep it to yourself: whoever knows it can read and send these messages.
4. Phone: install the app "ntfy", "+", enter that topic. The messages say only "Please sign in to the game again" and the like, never names.
5. Restart the PC. (This also ends the old history server, which holds port 8765.) The game opens by itself after about 8 minutes, or open https://polarlogix.de/play at once and sign in with "stay signed in".
6. Opera GX: exclude polarlogix.de from tab snoozing and turn the RAM/CPU limiter off for this browser, else a hidden tab is put to sleep. Keep the tab in a window of its own.

You see that it works: the panel in your browser says "This copy acts now", the one in the Claude app "Resting: another copy acts". Back again: switch the loader off in Tampermonkey; after 5 minutes the other copy takes over.

How it behaves: no sign of life for 8 minutes: the browser is opened again, at most 3 times 10 minutes apart, then the phone rings. Signed out: the phone rings at once, one time in 6 hours; it never signs in by itself. A new version is taken only if its tests pass on this PC; in the browser it is on trial for 4 minutes, and without life sign the last good one is back and the new one is never tried again. Log: `history/watchdog.log`.
