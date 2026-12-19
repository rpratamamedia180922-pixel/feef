const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { NsisUpdater } = require('electron-updater');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT_UPDATE_SOURCE, normalizeUpdateSource } = require('./update-source.cjs');
const { getSourceStatus, pullSourceUpdate } = require('./source-update.cjs');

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
    throw new Error('Pengaturan sumber pembaruan rusak. Kembalikan ke repo bawaan lalu coba lagi.');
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
    message: 'Gagal memeriksa pembaruan. Cek koneksi internet dan pengaturan sumber rilis.',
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
    if (['checking', 'downloading'].includes(updateStatus.stage)) {
      throw new Error('Tunggu proses pembaruan selesai sebelum mengganti sumber.');
    }
    const source = normalizeUpdateSource(input);
    writeUpdateSource(source);
    desktopUpdater?.removeAllListeners();
    desktopUpdater = undefined;
    desktopUpdaterSource = undefined;
    publishUpdateStatus({ stage: 'idle', message: 'Pengaturan sumber disimpan.' });
    return { source };
  });

  ipcMain.handle('rasaops-updates:check', async (event) => {
    assertTrustedUpdateRequest(event);
    const source = readUpdateSource();

    if (source.mode === 'source') {
      try {
        publishUpdateStatus({ stage: 'checking', message: 'Mengecek commit terbaru di GitHub...' });
        const result = await getSourceStatus(source.localPath, source.branch);
        if (result.updateAvailable) {
          publishUpdateStatus({
            stage: 'available',
            version: `${result.remoteShortSha} (${result.behind} commit baru)`,
            message: `Ada ${result.behind} commit baru di ${source.owner}/${source.repo}#${source.branch}. Lokal ${result.localShortSha}, remote ${result.remoteShortSha}.`,
            sourceMode: 'source',
            localPath: result.localPath,
            branch: result.branch,
            localSha: result.localShortSha,
            remoteSha: result.remoteShortSha,
            behind: result.behind,
            ahead: result.ahead,
            remoteMessage: result.remoteMessage,
          });
        } else {
          const aheadNote = result.ahead > 0 ? ` Lokal lebih maju ${result.ahead} commit.` : '';
          publishUpdateStatus({
            stage: 'current',
            message: `Sumber lokal sudah sesuai dengan ${source.owner}/${source.repo}#${source.branch} (${result.localShortSha}).${aheadNote}`,
            sourceMode: 'source',
            localPath: result.localPath,
            branch: result.branch,
            localSha: result.localShortSha,
            remoteSha: result.remoteShortSha,
            behind: result.behind,
            ahead: result.ahead,
            remoteMessage: result.remoteMessage,
          });
        }
        return { ok: true, mode: 'source', result };
      } catch (error) {
        console.error('[updater] Source check failed:', error);
        const message =
          error instanceof Error && error.message
            ? error.message
            : 'Gagal mengecek pembaruan sumber. Periksa folder lokal, branch, dan koneksi Git.';
        publishUpdateStatus({ stage: 'error', message, sourceMode: 'source' });
        throw new Error(message);
      }
    }

    if (!app.isPackaged) {
      throw new Error('Cek pembaruan rilis hanya tersedia di aplikasi Windows yang sudah terpasang.');
    }

    try {
      publishUpdateStatus({ stage: 'checking' });
      await getDesktopUpdater(source).checkForUpdates();
    } catch (error) {
      reportUpdateError(error);
      throw new Error('Gagal mengecek pembaruan. Cek koneksi internet dan sumber rilis, lalu coba lagi.');
    }
  });

  ipcMain.handle('rasaops-updates:pull-source', async (event) => {
    assertTrustedUpdateRequest(event);
    const source = readUpdateSource();
    if (source.mode !== 'source') {
      throw new Error('Tarik pembaruan hanya tersedia pada mode folder sumber.');
    }
    if (updateStatus.stage !== 'available') {
      throw new Error('Belum ada pembaruan yang siap ditarik. Cek pembaruan dulu.');
    }

    try {
      publishUpdateStatus({ stage: 'downloading', percent: 0, message: 'Menarik perubahan dari GitHub...', sourceMode: 'source' });
      const result = await pullSourceUpdate(source.localPath, source.branch);
      publishUpdateStatus({
        stage: 'downloaded',
        version: result.head,
        message: `Sumber lokal diperbarui ke commit ${result.head}. Restart aplikasi atau dev server untuk memuat perubahan.`,
        sourceMode: 'source',
        localPath: result.localPath,
        branch: result.branch,
        localSha: result.head,
        remoteSha: result.head,
      });
      return { ok: true, result };
    } catch (error) {
      console.error('[updater] Source pull failed:', error);
      const message = error instanceof Error && error.message ? error.message : 'Gagal menarik pembaruan sumber.';
      publishUpdateStatus({ stage: 'error', message, sourceMode: 'source' });
      throw new Error(message);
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
        reject(new Error('Layanan aplikasi lokal tidak merespons dalam 30 detik.'));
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
        reject(new Error(`Layanan aplikasi lokal berhenti sebelum siap (kode ${code ?? 'tidak diketahui'}).`));
      } else if (!isQuitting) {
        dialog.showErrorBox('RasaOps Business Suite', 'Layanan aplikasi lokal berhenti tiba-tiba. Aplikasi akan ditutup.');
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
