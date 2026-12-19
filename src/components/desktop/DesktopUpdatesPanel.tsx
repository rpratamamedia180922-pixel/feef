import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Download, FolderGit2, GitBranch, RefreshCw, ShieldAlert } from 'lucide-react';
import { SectionCard } from '../ui';
import type { DesktopUpdateMode, DesktopUpdateSource, DesktopUpdateStatus } from '../../types/desktop';

const DEFAULT_SOURCE: DesktopUpdateSource = {
  owner: 'rpratamamedia180922-pixel',
  repo: 'feef',
  mode: 'release',
  branch: 'main',
  localPath: '',
};

const INITIAL_STATUS: DesktopUpdateStatus = {
  stage: 'idle',
  message: 'Belum pernah dicek.',
};

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Gagal memeriksa pembaruan. Cek koneksi internet dan pengaturan sumber.';
}

function getStatusMessage(status: DesktopUpdateStatus, mode: DesktopUpdateMode) {
  switch (status.stage) {
    case 'checking':
      return mode === 'source'
        ? (status.message ?? 'Mengecek commit terbaru di GitHub...')
        : 'Mengecek rilis di GitHub...';
    case 'current':
      return status.message ?? (mode === 'source'
        ? 'Sumber lokal sudah paling baru.'
        : 'Aplikasi sudah versi terbaru.');
    case 'available':
      return status.message ?? (mode === 'source'
        ? `Ada pembaruan sumber${status.version ? ` (${status.version})` : ''}.`
        : `Versi ${status.version ?? 'baru'} tersedia.`);
    case 'downloading':
      return status.message ?? (mode === 'source'
        ? 'Menarik perubahan dari GitHub...'
        : `Mengunduh pembaruan... ${Math.round(status.percent ?? 0)}%`);
    case 'downloaded':
      return status.message ?? (mode === 'source'
        ? `Sumber lokal sudah diperbarui${status.version ? ` ke ${status.version}` : ''}. Restart aplikasi atau dev server untuk memuat perubahan.`
        : `Versi ${status.version ?? 'baru'} sudah diunduh. Restart aplikasi untuk memasang.`);
    case 'error':
      return status.message ?? 'Gagal memeriksa pembaruan. Cek koneksi internet dan pengaturan sumber.';
    default:
      return status.message ?? 'Belum pernah dicek.';
  }
}

export function DesktopUpdatesPanel() {
  const [owner, setOwner] = useState(DEFAULT_SOURCE.owner);
  const [repo, setRepo] = useState(DEFAULT_SOURCE.repo);
  const [mode, setMode] = useState<DesktopUpdateMode>(DEFAULT_SOURCE.mode);
  const [branch, setBranch] = useState(DEFAULT_SOURCE.branch);
  const [localPath, setLocalPath] = useState(DEFAULT_SOURCE.localPath);
  const [version, setVersion] = useState('');
  const [isPackaged, setIsPackaged] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [status, setStatus] = useState(INITIAL_STATUS);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    const desktop = window.rasaOpsDesktop;
    if (!desktop) {
      setSettingsLoading(false);
      return;
    }

    const unsubscribe = desktop.onUpdateStatus(setStatus);
    desktop.getUpdateSettings()
      .then((settings) => {
        setOwner(settings.source.owner);
        setRepo(settings.source.repo);
        setMode(settings.source.mode ?? 'release');
        setBranch(settings.source.branch ?? 'main');
        setLocalPath(settings.source.localPath ?? '');
        setVersion(settings.version);
        setIsPackaged(settings.isPackaged);
        setStatus(settings.status);
      })
      .catch((error: unknown) => {
        setFeedback({ tone: 'error', message: getErrorMessage(error) });
      })
      .finally(() => setSettingsLoading(false));

    return unsubscribe;
  }, []);

  const handleSaveSource = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const desktop = window.rasaOpsDesktop;
    if (!desktop) return;

    setSaving(true);
    setFeedback(null);
    try {
      const result = await desktop.saveUpdateSource({
        owner: owner.trim(),
        repo: repo.trim(),
        mode,
        branch: branch.trim() || 'main',
        localPath: localPath.trim(),
      });
      setOwner(result.source.owner);
      setRepo(result.source.repo);
      setMode(result.source.mode);
      setBranch(result.source.branch);
      setLocalPath(result.source.localPath);
      setStatus({ stage: 'idle', message: 'Sumber disimpan. Siap dicek.' });
      setFeedback({ tone: 'success', message: 'Pengaturan sumber disimpan.' });
    } catch (error) {
      setFeedback({ tone: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleResetSource = async () => {
    const desktop = window.rasaOpsDesktop;
    if (!desktop) return;

    setSaving(true);
    setFeedback(null);
    try {
      const result = await desktop.saveUpdateSource(DEFAULT_SOURCE);
      setOwner(result.source.owner);
      setRepo(result.source.repo);
      setMode(result.source.mode);
      setBranch(result.source.branch);
      setLocalPath(result.source.localPath);
      setStatus({ stage: 'idle', message: 'Sumber dikembalikan ke bawaan.' });
      setFeedback({ tone: 'success', message: 'Sumber dikembalikan ke repo bawaan.' });
    } catch (error) {
      setFeedback({ tone: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const runUpdateAction = async (action: 'check' | 'download' | 'install' | 'pull') => {
    const desktop = window.rasaOpsDesktop;
    if (!desktop) return;

    setBusyAction(true);
    setFeedback(null);
    try {
      if (action === 'check') await desktop.checkForUpdates();
      if (action === 'download') await desktop.downloadUpdate();
      if (action === 'install') await desktop.installUpdate();
      if (action === 'pull') await desktop.pullSourceUpdate();
    } catch (error) {
      setStatus((prev) => ({ ...prev, stage: 'error', message: getErrorMessage(error), sourceMode: mode }));
    } finally {
      setBusyAction(false);
    }
  };

  const desktopAvailable = Boolean(window.rasaOpsDesktop);
  const statusMessage = getStatusMessage(status, mode);
  const isError = status.stage === 'error';
  const updateInProgress = busyAction || status.stage === 'checking' || status.stage === 'downloading';
  const canCheck = desktopAvailable && !busyAction && status.stage !== 'checking' && status.stage !== 'downloading'
    && (mode === 'source' || isPackaged);
  const isSourceMode = mode === 'source';

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-3 py-2 text-sm ${
            feedback.tone === 'error'
              ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
              : 'border-green-300 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950/40 dark:text-green-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <SectionCard
        title="Sumber pembaruan"
        subtitle="Cek pembaruan dari GitHub Releases atau langsung dari folder sumber Git lokal."
      >
        <form
          onSubmit={handleSaveSource}
          aria-busy={settingsLoading || saving}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="update-mode" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Mode cek pembaruan
            </label>
            <select
              id="update-mode"
              value={mode}
              onChange={(event) => setMode(event.target.value as DesktopUpdateMode)}
              disabled={settingsLoading || saving || updateInProgress}
              className="min-h-10 w-full rounded-md border border-slate-400 bg-white px-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="release">Rilis GitHub (installer/tag)</option>
              <option value="source">Folder sumber lokal (git, tanpa tag)</option>
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="update-owner" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                Pemilik atau organisasi GitHub
              </label>
              <input
                id="update-owner"
                name="owner"
                autoComplete="off"
                maxLength={39}
                pattern="[A-Za-z0-9]([A-Za-z0-9-]{0,37}[A-Za-z0-9])?"
                required
                value={owner}
                onChange={(event) => setOwner(event.target.value)}
                disabled={settingsLoading || saving || updateInProgress}
                className="min-h-10 w-full rounded-md border border-slate-400 bg-white px-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="update-repo" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                Nama repo
              </label>
              <input
                id="update-repo"
                name="repo"
                autoComplete="off"
                maxLength={100}
                pattern="[A-Za-z0-9][A-Za-z0-9._-]*"
                required
                value={repo}
                onChange={(event) => setRepo(event.target.value)}
                disabled={settingsLoading || saving || updateInProgress}
                className="min-h-10 w-full rounded-md border border-slate-400 bg-white px-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="update-branch" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                Branch GitHub
              </label>
              <div className="relative">
                <GitBranch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input
                  id="update-branch"
                  name="branch"
                  autoComplete="off"
                  maxLength={120}
                  required
                  value={branch}
                  onChange={(event) => setBranch(event.target.value)}
                  disabled={settingsLoading || saving || updateInProgress}
                  placeholder="main"
                  className="min-h-10 w-full rounded-md border border-slate-400 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="update-local-path" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                Folder lokal sumber {isSourceMode ? <span className="text-red-700 dark:text-red-400">*</span> : <span className="font-normal text-slate-500">(opsional)</span>}
              </label>
              <div className="relative">
                <FolderGit2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input
                  id="update-local-path"
                  name="localPath"
                  autoComplete="off"
                  maxLength={500}
                  required={isSourceMode}
                  value={localPath}
                  onChange={(event) => setLocalPath(event.target.value)}
                  disabled={settingsLoading || saving || updateInProgress}
                  placeholder="C:\\path\\ke\\repo"
                  className="min-h-10 w-full rounded-md border border-slate-400 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {isSourceMode
              ? 'Mode ini membandingkan commit lokal dengan remote GitHub (git fetch), tanpa tag atau rilis. Pastikan repo dan folder sumber memang milik Anda.'
              : 'Mode ini mengambil pembaruan dari GitHub Releases. Gunakan repo yang Anda percaya, karena sumber rilis menentukan installer yang dipasang.'}
          </p>

          {!desktopAvailable && (
            <p className="text-sm text-amber-900 dark:text-amber-200">
              Pengaturan pembaruan hanya tersedia di aplikasi desktop Windows.
            </p>
          )}
          {desktopAvailable && !isPackaged && !isSourceMode && (
            <p className="text-sm text-amber-900 dark:text-amber-200">
              Cek pembaruan rilis hanya aktif di aplikasi yang sudah terpasang. Untuk mode pengembangan, pakai mode folder sumber lokal.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!desktopAvailable || settingsLoading || saving || updateInProgress}
              className="min-h-10 rounded-md bg-blue-700 px-3.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {saving ? 'Menyimpan sumber...' : 'Simpan sumber'}
            </button>
            <button
              type="button"
              onClick={handleResetSource}
              disabled={!desktopAvailable || settingsLoading || saving || updateInProgress}
              className="min-h-10 rounded-md border border-slate-400 px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Kembalikan repo bawaan
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title="Status aplikasi" subtitle={version ? `Versi terpasang: ${version}` : 'Versi desktop akan muncul setelah aplikasi siap.'}>
        <div role={isError ? 'alert' : 'status'} aria-live="polite" aria-atomic="true" className="flex items-start gap-2 text-sm text-slate-800 dark:text-slate-100">
          {status.stage === 'downloaded' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-700 dark:text-green-400" aria-hidden="true" />
          ) : isError ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
          ) : (
            <RefreshCw className={`mt-0.5 h-4 w-4 shrink-0 ${status.stage === 'checking' ? 'animate-spin' : ''}`} aria-hidden="true" />
          )}
          <p>{statusMessage}</p>
        </div>

        {isSourceMode && (status.localSha || status.remoteSha) && (
          <div className="mt-3 grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200 sm:grid-cols-2">
            <div><span className="font-semibold">Branch:</span> {status.branch ?? branch}</div>
            <div><span className="font-semibold">Folder:</span> <span className="break-all">{(status.localPath ?? localPath) || '-'}</span></div>
            <div><span className="font-semibold">Commit lokal:</span> {status.localSha ?? '-'}</div>
            <div><span className="font-semibold">Commit remote:</span> {status.remoteSha ?? '-'}</div>
            {status.remoteMessage && <div className="sm:col-span-2"><span className="font-semibold">Pesan remote:</span> {status.remoteMessage}</div>}
            {(status.behind !== undefined || status.ahead !== undefined) && (
              <div className="sm:col-span-2"><span className="font-semibold">Selisih:</span> {status.behind ?? 0} commit tertinggal, {status.ahead ?? 0} commit lebih maju</div>
            )}
          </div>
        )}

        {status.stage === 'downloading' && !isSourceMode && (
          <progress
            className="mt-3 h-2 w-full accent-blue-700"
            max={100}
            value={Math.max(0, Math.min(100, status.percent ?? 0))}
            aria-label="Kemajuan unduh pembaruan"
          />
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => runUpdateAction('check')}
            disabled={!canCheck}
            className="min-h-10 rounded-md border border-slate-400 px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Periksa pembaruan
          </button>

          {!isSourceMode && status.stage === 'available' && (
            <button
              type="button"
              onClick={() => runUpdateAction('download')}
              disabled={busyAction}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-blue-700 px-3.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh pembaruan
            </button>
          )}

          {!isSourceMode && status.stage === 'downloaded' && (
            <>
              <p className="basis-full text-sm text-slate-600 dark:text-slate-300">
                Simpan pekerjaan Anda sebelum memasang. Aplikasi akan ditutup dan dibuka ulang setelah Anda melanjutkan.
              </p>
              <button
                type="button"
                onClick={() => runUpdateAction('install')}
                disabled={busyAction}
                className="min-h-10 rounded-md bg-blue-700 px-3.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Mulai ulang dan pasang
              </button>
            </>
          )}

          {isSourceMode && status.stage === 'available' && (
            <button
              type="button"
              onClick={() => runUpdateAction('pull')}
              disabled={busyAction}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-blue-700 px-3.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Tarik pembaruan
            </button>
          )}

          {isSourceMode && status.stage === 'downloaded' && (
            <p className="basis-full text-sm text-slate-600 dark:text-slate-300">
              Perubahan sudah ditarik. Restart aplikasi atau dev server untuk memuatnya.
            </p>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
