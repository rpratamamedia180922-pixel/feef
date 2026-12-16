const assert = require('node:assert/strict');
const test = require('node:test');
const { DEFAULT_UPDATE_SOURCE, normalizeUpdateSource } = require('./update-source.cjs');

test('uses the configured public GitHub repository by default', () => {
  assert.deepEqual(DEFAULT_UPDATE_SOURCE, {
    owner: 'rpratamamedia180922-pixel',
    repo: 'feef',
  });
});

test('trims and preserves a valid GitHub owner and repository', () => {
  assert.deepEqual(normalizeUpdateSource({ owner: ' example-org ', repo: ' fast-food-suite ' }), {
    owner: 'example-org',
    repo: 'fast-food-suite',
  });
});

test('rejects URLs and path-like repository input', () => {
  assert.throws(() => normalizeUpdateSource({ owner: 'https://github.com/example', repo: 'app' }), /pemilik/);
  assert.throws(() => normalizeUpdateSource({ owner: 'example', repo: '../installer' }), /repo/);
  assert.throws(() => normalizeUpdateSource({ owner: 'example', repo: 'app.git' }), /repo/);
});

test('rejects malformed or oversized source names', () => {
  assert.throws(() => normalizeUpdateSource({ owner: 'bad/owner', repo: 'app' }), /pemilik/);
  assert.throws(() => normalizeUpdateSource({ owner: 'example', repo: `${'a'.repeat(101)}` }), /repo/);
  assert.throws(() => normalizeUpdateSource(null), /nama pemilik/);
});
