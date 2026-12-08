const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  platform: process.platform,
  isElectron: true,
  signInWithGoogle: (clientId, clientSecret) => ipcRenderer.invoke("auth:google", clientId, clientSecret),
});
