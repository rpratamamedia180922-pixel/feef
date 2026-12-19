const assert = require('node:assert/strict');
const test = require('node:test');
const { DEFAULT_UPDATE_SOURCE, normalizeUpdateSource } = require('./update-source.cjs');

test('uses the configured public GitHub repository by default', () => {
  assert.deepEqual(DEFAULT_UPDATE_SOURCE, {
    owner: 'rpratamamedia180922-pixel',
    repo: 'feef',
    mode: 'release',
    branch: 'main',
    localPath: '',
  });
});

test('trims and preserves a valid GitHub owner and repository (backward compatible defaults)', () => {
  assert.deepEqual(normalizeUpdateSource({ owner: ' example-org ', repo: ' fast-food-suite ' }), {
    owner: 'example-org',
    repo: 'fast-food-suite',
    mode: 'release',
    branch: 'main',
    localPath: '',
  });
});

test('normalizes source mode with local folder and branch', () => {
  assert.deepEqual(
    normalizeUpdateSource({
      owner: 'example-org',
      repo: 'feef',
      mode: 'source',
      branch: 'dev',
      localPath: ' C:\\Projects\\feef ',
    }),
    {
      owner: 'example-org',
      repo: 'feef',
      mode: 'source',
      branch: 'dev',
      localPath: 'C:\\Projects\\feef',
    },
  );
});

test('requires localPath when mode is source', () => {
  assert.throws(
    () => normalizeUpdateSource({ owner: 'example-org', repo: 'feef', mode: 'source', branch: 'main', localPath: '' }),
    /Folder lokal sumber wajib diisi/,
  );
});

test('rejects invalid branch names', () => {
  assert.throws(() => normalizeUpdateSource({ owner: 'example-org', repo: 'feef', mode: 'source', branch: 'main..dev', localPath: 'C:/x' }), /branch/);
  assert.throws(() => normalizeUpdateSource({ owner: 'example-org', repo: 'feef', mode: 'source', branch: 'main bad', localPath: 'C:/x' }), /branch/);
});

test('rejects URLs and path-like repository input', () => {
  assert.throws(() => normalizeUpdateSource({ owner: 'https://github.com/example', repo: 'app' }), /pemilik/);
  assert.throws(() => normalizeUpdateSource({ owner: 'example', repo: '../installer' }), /repo/);
  assert.throws(() => normalizeUpdateSource({ owner: 'example', repo: 'app.git' }), /repo/);
});

test('rejects malformed or oversized source names', () => {
  assert.throws(() => normalizeUpdateSource({ owner: 'bad/owner', repo: 'app' }), /pemilik/i);
  assert.throws(() => normalizeUpdateSource({ owner: 'example', repo: `${'a'.repeat(101)}` }), /repo/);
  assert.throws(() => normalizeUpdateSource(null), /pemilik/i);
});
