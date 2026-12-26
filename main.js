// Electron main process: window + SmartSpectra IPC bridge.
// The SDK's native pipeline runs here; the renderer owns the camera
// MediaStream and the game. See @smartspectra/node-sdk docs (Electron path).
const { app, BrowserWindow, session } = require('electron');
const path = require('path');
const { bindSmartSpectraIpc } = require('@smartspectra/node-sdk/main');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: '#0b1026',
    webPreferences: {
      preload: require.resolve('@smartspectra/node-sdk/preload'),
      contextIsolation: true,
      sandbox: true,
    },
  });

  // Camera permission: video only, only for our bundled file:// page.
  // The game never asks for the microphone and never records video.
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const isOurPage = details.requestingUrl.startsWith('file://');
    const isVideoOnly = permission === 'media' && details.mediaTypes?.includes('video') && !details.mediaTypes?.includes('audio');
    callback(Boolean(isOurPage && isVideoOnly));
  });

  bindSmartSpectraIpc(win);
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
