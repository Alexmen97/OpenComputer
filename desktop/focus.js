'use strict';

// Back to the app from the sign-in page in the browser (chatgpt.js and mcp.js through mcp-oauth.js). Windows lets only
// the app in front take the foreground by itself: from behind, a plain focus() only makes the taskbar button flash.
// On Windows the window is minimized for an instant and brought back focused while always-on-top; the always-on-top
// is turned off a moment later, so nothing stays above the other windows and the next click on any window puts that
// window in front again. On macOS and Linux the caller's own path is enough and nothing is done here.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function returnFromBrowser(win, platform = process.platform) {
 if (platform !== 'win32' || !win || win.isDestroyed?.()) return false;
 win.minimize();
 await wait(150);
 if (win.isDestroyed()) return true;
 if (win.isMinimized()) win.restore();
 win.show();
 win.setAlwaysOnTop(true);
 win.focus();
 await wait(250);
 if (!win.isDestroyed()) {
  win.setAlwaysOnTop(false);
  win.webContents?.focus?.();
 }
 return true;
}

module.exports = { returnFromBrowser };
