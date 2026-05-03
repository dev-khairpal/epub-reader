const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');

function createWindow () {
  const mainWindow = new BrowserWindow({
    width: 1000,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    titleBarStyle: 'hidden', // Modern title bar
    titleBarOverlay: {
      color: '#ffffff',
      symbolColor: '#000000',
      height: 40
    }
  });

  mainWindow.setMenu(null); // Removes the default File, Edit, View, etc. menu bar

  mainWindow.loadFile('index.html');
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('open-file-dialog', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [
      { name: 'EPUB Files', extensions: ['epub'] }
    ]
  });
  if (canceled) {
    return null;
  } else {
    return filePaths[0];
  }
});
