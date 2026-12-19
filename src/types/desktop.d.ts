export type DesktopUpdateMode = 'release' | 'source';

export interface DesktopUpdateSource {
  owner: string;
  repo: string;
  mode: DesktopUpdateMode;
  branch: string;
  localPath: string;
}

export type DesktopUpdateStage =
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface DesktopUpdateStatus {
  stage: DesktopUpdateStage;
  version?: string;
  percent?: number;
  message?: string;
  sourceMode?: DesktopUpdateMode;
  localPath?: string;
  branch?: string;
  localSha?: string;
  remoteSha?: string;
  behind?: number;
  ahead?: number;
  remoteMessage?: string;
}

export interface DesktopUpdateSettings {
  source: DesktopUpdateSource;
  version: string;
  isPackaged: boolean;
  status: DesktopUpdateStatus;
}

export interface RasaOpsDesktopBridge {
  getUpdateSettings(): Promise<DesktopUpdateSettings>;
  saveUpdateSource(source: DesktopUpdateSource): Promise<{ source: DesktopUpdateSource }>;
  checkForUpdates(): Promise<void>;
  downloadUpdate(): Promise<void>;
  installUpdate(): Promise<void>;
  pullSourceUpdate(): Promise<void>;
  onUpdateStatus(callback: (status: DesktopUpdateStatus) => void): () => void;
}

declare global {
  interface Window {
    rasaOpsDesktop?: RasaOpsDesktopBridge;
  }
}

export {};
