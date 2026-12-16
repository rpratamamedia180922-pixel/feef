import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('database startup preserves corrupt user data and fails explicitly', (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'feef-db-safety-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const databasePath = path.join(dataDir, 'ibofip_qsr.db');
  const originalBytes = Buffer.from('preserve this damaged database');
  fs.writeFileSync(databasePath, originalBytes);

  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', '-e', "import('./server/db.ts')"],
    {
      cwd: process.cwd(),
      env: { ...process.env, FEEF_DATA_DIR: dataDir },
      encoding: 'utf8',
    },
  );
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /SQLITE_NOTADB|SQLITE_CORRUPT|database disk image is malformed/);
  assert.deepEqual(fs.readFileSync(databasePath), originalBytes);
});
