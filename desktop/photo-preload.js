'use strict';

// The bridge of the quick chat's photo window (quick-photo.html): what to show, when the window stands ready, and what
// the page says back.
const { contextBridge, ipcRenderer } = require('electron');

// The app's language for this small window too: the Chinese reserve font in quick-photo.css follows :root:lang(zh).
const lang = (process.argv.find(arg => arg.startsWith('--opencomputer-lang=')) || '').split('=')[1] || '';
if (/^[a-z]{2}$/.test(lang)) {
 const setLang = () => { document.documentElement.lang = lang; };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setLang, { once: true }); else setLang();
}

contextBridge.exposeInMainWorld('photoView', {
 onShow: callback => ipcRenderer.on('photo:show', (event, data) => callback(data)),
 onPlaced: callback => ipcRenderer.on('photo:placed', () => callback()),
 onLeave: callback => ipcRenderer.on('photo:leave', () => callback()),
 size: (width, height) => ipcRenderer.send('photo:size', width, height),
 turned: index => ipcRenderer.send('photo:turned', index),
 close: index => ipcRenderer.send('photo:close', index),
});
