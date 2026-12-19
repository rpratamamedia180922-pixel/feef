const DEFAULT_UPDATE_SOURCE = Object.freeze({
  owner: 'rpratamamedia180922-pixel',
  repo: 'feef',
  mode: 'release',
  branch: 'main',
  localPath: '',
});

const UPDATE_MODES = new Set(['release', 'source']);

function normalizeBranchName(value) {
  const branch = typeof value === 'string' ? value.trim() : '';
  if (!branch || branch.length > 120) {
    throw new TypeError('Nama branch tidak valid.');
  }
  // Disallow shell/path/control chars and common git-invalid sequences.
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch) || branch.includes('..') || branch.endsWith('/') || branch.endsWith('.lock')) {
    throw new TypeError('Nama branch tidak valid.');
  }
  return branch;
}

function normalizeLocalPath(value, mode) {
  const localPath = typeof value === 'string' ? value.trim() : '';
  if (!localPath) {
    if (mode === 'source') {
      throw new TypeError('Folder lokal sumber wajib diisi untuk mode sumber.');
    }
    return '';
  }
  if (localPath.length > 500) {
    throw new TypeError('Path folder lokal sumber terlalu panjang.');
  }
  // Minimal safety: block control chars and embedded nulls.
  if (/[\u0000-\u001f]/.test(localPath)) {
    throw new TypeError('Path folder lokal sumber tidak valid.');
  }
  return localPath;
}

function normalizeUpdateSource(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Nama pemilik dan repo GitHub belum diisi.');
  }

  const owner = typeof value.owner === 'string' ? value.owner.trim() : '';
  const repo = typeof value.repo === 'string' ? value.repo.trim() : '';
  const mode = typeof value.mode === 'string' ? value.mode.trim() : DEFAULT_UPDATE_SOURCE.mode;
  const branch = value.branch === undefined || value.branch === '' ? DEFAULT_UPDATE_SOURCE.branch : normalizeBranchName(value.branch);

  if (!UPDATE_MODES.has(mode)) {
    throw new TypeError('Mode pembaruan tidak valid.');
  }

  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner)) {
    throw new TypeError('Nama pemilik/organisasi GitHub tidak valid.');
  }

  if (
    repo.length > 100 ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(repo) ||
    repo === '.' ||
    repo === '..' ||
    repo.toLowerCase().endsWith('.git')
  ) {
    throw new TypeError('Nama repo GitHub tidak valid.');
  }

  const localPath = normalizeLocalPath(value.localPath, mode);

  return { owner, repo, mode, branch, localPath };
}

module.exports = { DEFAULT_UPDATE_SOURCE, normalizeUpdateSource, normalizeBranchName, normalizeLocalPath };
