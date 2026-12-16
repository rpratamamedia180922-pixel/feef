import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { SectionCard } from '../ui';
import type { DesktopUpdateSource, DesktopUpdateStatus } from '../../types/desktop';

const DEFAULT_SOURCE: DesktopUpdateSource = {
  owner: 'rpratamamedia180922-pixel',
  repo: 'feef',
};

const INITIAL_STATUS: DesktopUpdateStatus = {
  stage: 'idle',
  message: 'Belum ada pemeriksaan pembaruan.',
};

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Pembaruan gagal. Periksa koneksi internet dan sumber rilis, lalu coba lagi.';
}

function getStatusMessage(status: DesktopUpdateStatus) {
  switch (status.stage) {
    case 'checking':
      return 'Sedang memeriksa rilis GitHub.';
    case 'current':
      return 'Aplikasi sudah menggunakan versi terbaru.';
    case 'available':
      return `Pembaruan versi ${status.version ?? 'baru'} tersedia.`;
    case 'downloading':
      return `Mengunduh pembaruan. ${Math.round(status.percent ?? 0)}% selesai.`;
    case 'downloaded':
      return `Pembaruan versi ${status.version ?? 'baru'} siap dipasang. Mulai ulang aplikasi untuk melanjutkan.`;
    case 'error':
      return status.message ?? 'Pembaruan gagal. Periksa koneksi internet dan sumber rilis, lalu coba lagi.';
    default:
      return status.message ?? 'Belum ada pemeriksaan pembaruan.';
  }
}

export function DesktopUpdatesPanel() {
  const [owner, setOwner] = useState(DEFAULT_SOURCE.owner);
  const [repo, setRepo] = useState(DEFAULT_SOURCE.repo);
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
      const result = await desktop.saveUpdateSource({ owner: owner.trim(), repo: repo.trim() });
      setOwner(result.source.owner);
      setRepo(result.source.repo);
      setStatus({ stage: 'idle', message: 'Sumber tersimpan. Periksa pembaruan untuk melanjutkan.' });
      setFeedback({ tone: 'success', message: 'Sumber pembaruan berhasil disimpan.' });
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
      setStatus({ stage: 'idle', message: 'Sumber bawaan tersimpan. Periksa pembaruan untuk melanjutkan.' });
      setFeedback({ tone: 'success', message: 'Sumber pembaruan dikembalikan ke repo bawaan.' });
    } catch (error) {
      setFeedback({ tone: 'error', message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const runUpdateAction = async (action: 'check' | 'download' | 'install') => {
    const desktop = window.rasaOpsDesktop;
    if (!desktop) return;

    setBusyAction(true);
    setFeedback(null);
    try {
      if (action === 'check') await desktop.checkForUpdates();
      if (action === 'download') await desktop.downloadUpdate();
      if (action === 'install') await desktop.installUpdate();
    } catch (error) {
      setStatus({ stage: 'error', message: getErrorMessage(error) });
    } finally {
      setBusyAction(false);
    }
  };

  const desktopAvailable = Boolean(window.rasaOpsDesktop);
  const statusMessage = getStatusMessage(status);
  const isError = status.stage === 'error';
  const updateInProgress = busyAction || ['checking', 'downloading', 'downloaded'].includes(status.stage);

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
        subtitle="Pembaruan diambil dari GitHub Releases melalui koneksi HTTPS."
      >
        <form
          onSubmit={handleSaveSource}
          aria-busy={settingsLoading || saving}
          className="space-y-4"
        >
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

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Gunakan repo publik yang Anda percayai. Mengganti sumber berarti mempercayai pemilik repo tersebut untuk menerbitkan installer aplikasi.
          </p>

          {!desktopAvailable && (
            <p className="text-sm text-amber-900 dark:text-amber-200">
              Pengaturan pembaruan hanya tersedia di aplikasi desktop Windows.
            </p>
          )}
          {desktopAvailable && !isPackaged && (
            <p className="text-sm text-amber-900 dark:text-amber-200">
              Pemeriksaan pembaruan aktif setelah aplikasi dipasang, bukan saat berjalan dalam mode pengembangan.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!desktopAvailable || settingsLoading || saving || updateInProgress}
              className="min-h-10 rounded-md bg-blue-700 px-3.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {saving ? 'Menyimpan sumber…' : 'Simpan sumber'}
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

        {status.stage === 'downloading' && (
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
            disabled={!desktopAvailable || !isPackaged || busyAction || status.stage === 'checking' || status.stage === 'downloading'}
            className="min-h-10 rounded-md border border-slate-400 px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Periksa pembaruan
          </button>
          {status.stage === 'available' && (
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
          {status.stage === 'downloaded' && (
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
        </div>
      </SectionCard>
    </div>
  );
}
