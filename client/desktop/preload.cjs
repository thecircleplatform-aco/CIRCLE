const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('circleDesktop', {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
});
