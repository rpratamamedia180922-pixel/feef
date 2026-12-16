const DEFAULT_UPDATE_SOURCE = Object.freeze({
  owner: 'rpratamamedia180922-pixel',
  repo: 'feef',
});

function normalizeUpdateSource(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Isi nama pemilik GitHub dan repo.');
  }

  const owner = typeof value.owner === 'string' ? value.owner.trim() : '';
  const repo = typeof value.repo === 'string' ? value.repo.trim() : '';

  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner)) {
    throw new TypeError('Nama pemilik atau organisasi GitHub tidak valid.');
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

  return { owner, repo };
}

module.exports = { DEFAULT_UPDATE_SOURCE, normalizeUpdateSource };
