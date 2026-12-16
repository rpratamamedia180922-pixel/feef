const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { NsisUpdater } = require('electron-updater');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT_UPDATE_SOURCE, normalizeUpdateSource } = require('./update-source.cjs');

let backendProcess;
let mainWindow;
let isQuitting = false;
let desktopUpdater;
let desktopUpdaterSource;
let updateStatus = { stage: 'idle' };

const UPDATE_STATUS_CHANNEL = 'rasaops-updates:status';

app.setName('feef-desktop');

function getUpdateSourcePath() {
  return path.join(app.getPath('userData'), 'update-source.json');
}

function readUpdateSource() {
  try {
    return normalizeUpdateSource(JSON.parse(fs.readFileSync(getUpdateSourcePath(), 'utf8')));
  } catch (error) {
    if (error && error.code === 'ENOENT') return DEFAULT_UPDATE_SOURCE;
    console.error('[updater] Unable to read update source:', error);
    throw new Error('Sumber pembaruan tidak dapat dibaca. Kembalikan repo bawaan untuk mencoba lagi.');
  }
}

function writeUpdateSource(source) {
  const sourcePath = getUpdateSourcePath();
  const temporaryPath = `${sourcePath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(source, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, sourcePath);
}

function publishUpdateStatus(status) {
  updateStatus = status;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(UPDATE_STATUS_CHANNEL, status);
  }
}

function reportUpdateError(error) {
  console.error('[updater] Update operation failed:', error);
  publishUpdateStatus({
    stage: 'error',
    message: 'Pembaruan gagal. Periksa koneksi internet dan sumber rilis, lalu coba lagi.',
  });
}

function getDesktopUpdater(source) {
  const sourceKey = `${source.owner}/${source.repo}`;
  if (desktopUpdater && desktopUpdaterSource === sourceKey) return desktopUpdater;

  desktopUpdater?.removeAllListeners();
  desktopUpdater = new NsisUpdater({
    provider: 'github',
    owner: source.owner,
    repo: source.repo,
    private: false,
    protocol: 'https',
  });
  desktopUpdater.autoDownload = false;
  desktopUpdater.autoInstallOnAppQuit = false;
  desktopUpdater.allowPrerelease = false;
  desktopUpdater.allowDowngrade = false;
  desktopUpdater.on('checking-for-update', () => publishUpdateStatus({ stage: 'checking' }));
  desktopUpdater.on('update-available', (info) =>
    publishUpdateStatus({ stage: 'available', version: info.version }),
  );
  desktopUpdater.on('update-not-available', () => publishUpdateStatus({ stage: 'current' }));
  desktopUpdater.on('download-progress', (progress) =>
    publishUpdateStatus({ stage: 'downloading', percent: progress.percent }),
  );
  desktopUpdater.on('update-downloaded', (info) =>
    publishUpdateStatus({ stage: 'downloaded', version: info.version }),
  );
  desktopUpdater.on('error', reportUpdateError);
  desktopUpdaterSource = sourceKey;
  return desktopUpdater;
}

function assertTrustedUpdateRequest(event) {
  if (
    !mainWindow ||
    mainWindow.isDestroyed() ||
    event.sender !== mainWindow.webContents ||
    event.senderFrame !== mainWindow.webContents.mainFrame
  ) {
    throw new Error('Permintaan pembaruan harus berasal dari jendela utama aplikasi.');
  }
}

function registerUpdateIpc() {
  ipcMain.handle('rasaops-updates:get-settings', (event) => {
    assertTrustedUpdateRequest(event);
    return {
      source: readUpdateSource(),
      version: app.getVersion(),
      isPackaged: app.isPackaged,
      status: updateStatus,
    };
  });

  ipcMain.handle('rasaops-updates:save-source', (event, input) => {
    assertTrustedUpdateRequest(event);
    if (['checking', 'downloading', 'downloaded'].includes(updateStatus.stage)) {
      throw new Error('Selesaikan pembaruan yang sedang berjalan sebelum mengganti sumber.');
    }
    const source = normalizeUpdateSource(input);
    writeUpdateSource(source);
    desktopUpdater?.removeAllListeners();
    desktopUpdater = undefined;
    desktopUpdaterSource = undefined;
    publishUpdateStatus({ stage: 'idle', message: 'Sumber pembaruan berhasil disimpan.' });
    return { source };
  });

  ipcMain.handle('rasaops-updates:check', async (event) => {
    assertTrustedUpdateRequest(event);
    if (!app.isPackaged) {
      throw new Error('Pemeriksaan pembaruan hanya tersedia pada aplikasi Windows yang sudah dipasang.');
    }

    try {
      publishUpdateStatus({ stage: 'checking' });
      await getDesktopUpdater(readUpdateSource()).checkForUpdates();
    } catch (error) {
      reportUpdateError(error);
      throw new Error('Pembaruan gagal diperiksa. Periksa koneksi internet dan sumber rilis, lalu coba lagi.');
    }
  });

  ipcMain.handle('rasaops-updates:download', async (event) => {
    assertTrustedUpdateRequest(event);
    if (!app.isPackaged || !desktopUpdater || updateStatus.stage !== 'available') {
      throw new Error('Periksa pembaruan terlebih dahulu sebelum mengunduh.');
    }

    try {
      await desktopUpdater.downloadUpdate();
    } catch (error) {
      reportUpdateError(error);
      throw new Error('Pembaruan gagal diunduh. Periksa koneksi internet, lalu coba lagi.');
    }
  });

  ipcMain.handle('rasaops-updates:install', (event) => {
    assertTrustedUpdateRequest(event);
    if (!app.isPackaged || !desktopUpdater || updateStatus.stage !== 'downloaded') {
      throw new Error('Unduh pembaruan terlebih dahulu sebelum memasangnya.');
    }

    desktopUpdater.quitAndInstall(false, true);
  });
}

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
        dialog.showErrorBox('RasaOps Business Suite', 'Layanan aplikasi lokal berhenti secara tidak terduga.');
        app.quit();
      }
    });
  });
}

function createWindow(url) {
  const appRoot = app.getAppPath();
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    title: 'RasaOps | Manajemen Bisnis Restoran',
    icon: path.join(appRoot, 'assets', 'rasaops.ico'),
    webPreferences: {
      preload: path.join(appRoot, 'electron', 'preload.cjs'),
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
    dialog.showErrorBox('RasaOps', 'Aplikasi desktop ini hanya mendukung Windows.');
    app.quit();
    return;
  }

  try {
    registerUpdateIpc();
    createWindow(await startBackend());
  } catch (error) {
    dialog.showErrorBox(
      'RasaOps tidak dapat dimulai',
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
