const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

let mainWindow;
let serverProcess;

// Espera a que el servidor esté en línea (útil para evitar cargar antes de tiempo)
function waitForServer(url, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    (function check() {
      http.get(url, () => resolve())
        .on('error', () => {
          if (Date.now() - start > timeout) {
            reject(new Error('Timeout esperando servidor'));
          } else {
            setTimeout(check, 200);
          }
        });
    })();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      // preload: path.join(__dirname, 'preload.js'), // Descomentar si usas preload.js
    },
  });

  waitForServer('http://localhost:3000/buscar.html')
    .then(() => {
      mainWindow.loadURL('http://localhost:3000/buscar.html');
    })
    .catch(err => {
      console.error('Error al cargar la página:', err);
      mainWindow.loadURL('data:text/html,<h1>Error cargando el servidor</h1>');
    });
}

app.whenReady().then(() => {
  // Inicia tu servidor Node.js
  serverProcess = spawn('node', [path.join(__dirname, 'server.js')], {
    stdio: 'inherit',
    shell: true
  });

  serverProcess.on('error', (err) => {
    console.error('Error arrancando el servidor:', err);
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('quit', () => {
  if (serverProcess) serverProcess.kill(); // Mata el proceso del servidor al cerrar app
});
