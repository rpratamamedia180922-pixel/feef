const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

let backendProcess;
let mainWindow;
let isQuitting = false;

app.setName('feef-desktop');

function startBackend() {
  const appRoot = app.getAppPath();
  const backendPath = path.join(appRoot, '.desktop-build', 'server.mjs');
  const dataPath = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataPath, { recursive: true });

  return new Promise((resolve, reject) => {
    let settled = false;
    const startupTimeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('The local application service did not start within 30 seconds.'));
      }
    }, 30_000);

    backendProcess = spawn(process.execPath, [backendPath], {
      cwd: dataPath,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: 'production',
        APP_ROOT: appRoot,
        FEEF_DATA_DIR: dataPath,
        HOST: '127.0.0.1',
        PORT: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
    });

    backendProcess.stdout.on('data', (chunk) => process.stdout.write(`[backend] ${chunk}`));
    backendProcess.stderr.on('data', (chunk) => process.stderr.write(`[backend] ${chunk}`));
    backendProcess.once('message', (message) => {
      if (message?.type !== 'server-ready' || settled) return;
      settled = true;
      clearTimeout(startupTimeout);
      resolve(`http://127.0.0.1:${message.port}`);
    });
    backendProcess.once('error', (error) => {
      clearTimeout(startupTimeout);
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
    backendProcess.once('exit', (code) => {
      clearTimeout(startupTimeout);
      if (!settled) {
        settled = true;
        reject(new Error(`The local application service exited before startup (code ${code ?? 'unknown'}).`));
      } else if (!isQuitting) {
        dialog.showErrorBox('FEEF Desktop', 'The local application service stopped unexpectedly.');
        app.quit();
      }
    });
  });
}

function createWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (new URL(targetUrl).origin !== new URL(url).origin) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.on('closed', () => {
    mainWindow = undefined;
  });
  mainWindow.loadURL(url);
}

async function shutdownBackend() {
  if (!backendProcess || backendProcess.exitCode !== null || backendProcess.signalCode !== null) return;

  const child = backendProcess;
  await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      child.kill();
      resolve();
    }, 5_000);
    child.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });

    if (child.connected) {
      child.send({ type: 'shutdown' }, (error) => {
        if (error) child.kill();
      });
    } else {
      child.kill();
    }
  });
  backendProcess = undefined;
}

app.whenReady().then(async () => {
  if (process.platform !== 'win32') {
    dialog.showErrorBox('FEEF Desktop', 'This desktop application is supported on Windows only.');
    app.quit();
    return;
  }

  try {
    createWindow(await startBackend());
  } catch (error) {
    dialog.showErrorBox(
      'FEEF Desktop could not start',
      error instanceof Error ? error.message : String(error),
    );
    app.quit();
  }
});

app.on('before-quit', (event) => {
  if (isQuitting) return;
  event.preventDefault();
  isQuitting = true;
  shutdownBackend().finally(() => app.quit());
});
