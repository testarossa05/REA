// 렌더러에 최소한의 데스크톱 기능만 노출한다.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('steelDesktop', {
  platform: process.platform,
  saveFile: (name, text) => ipcRenderer.invoke('save-file', { name, text }),
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  quit: () => ipcRenderer.invoke('quit'),
});
