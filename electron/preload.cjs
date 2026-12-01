const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('veilidPlatform', {
  platform: 'windows',
  isDesktop: true,
});
