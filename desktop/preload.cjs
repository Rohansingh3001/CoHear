const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  load: () => ipcRenderer.invoke("load"),
  save: (data) => ipcRenderer.invoke("save", data),
  report: (data) => ipcRenderer.invoke("report", data),
  checkUpdate: () => ipcRenderer.invoke("check-update"),
  openUpdate: (url) => ipcRenderer.invoke("open-update", url),
});
