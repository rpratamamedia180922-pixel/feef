const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

function runGit(args, cwd, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      {
        cwd,
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = String(stderr || error.message || '').trim();
          const err = new Error(detail || 'Perintah git gagal.');
          err.cause = error;
          reject(err);
          return;
        }
        resolve(String(stdout || '').trim());
      },
    );
  });
}

async function assertSourceRepo(localPath) {
  const resolved = path.resolve(localPath);
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new Error('Folder lokal sumber tidak ditemukan. Periksa path yang dikonfigurasi.');
  }
  if (!stat.isDirectory()) {
    throw new Error('Path sumber harus berupa folder.');
  }

  const inside = await runGit(['-C', resolved, 'rev-parse', '--is-inside-work-tree'], process.cwd(), 10000).catch(() => '');
  if (inside !== 'true') {
    throw new Error('Folder yang dipilih bukan repo Git.');
  }
  return resolved;
}

async function getSourceStatus(localPath, branch) {
  const cwd = await assertSourceRepo(localPath);

  const [localSha, localMessage, branchName] = await Promise.all([
    runGit(['-C', cwd, 'rev-parse', 'HEAD'], process.cwd(), 10000),
    runGit(['-C', cwd, 'log', '-1', '--format=%s'], process.cwd(), 10000).catch(() => ''),
    runGit(['-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD'], process.cwd(), 10000).catch(() => ''),
  ]);

  // Fetch latest from origin for the configured branch (no tags required).
  await runGit(['-C', cwd, 'fetch', '--no-tags', 'origin', branch], process.cwd(), 60000);

  const remoteRef = `origin/${branch}`;
  const remoteSha = await runGit(['-C', cwd, 'rev-parse', remoteRef], process.cwd(), 10000);
  const remoteMessage = await runGit(['-C', cwd, 'log', '-1', '--format=%s', remoteRef], process.cwd(), 10000).catch(() => '');

  let behind = 0;
  let ahead = 0;
  try {
    const counts = await runGit(['-C', cwd, 'rev-list', '--left-right', '--count', `HEAD...${remoteRef}`], process.cwd(), 10000);
    const parts = counts.split(/\s+/).map((n) => Number.parseInt(n, 10) || 0);
    ahead = parts[0] || 0;
    behind = parts[1] || 0;
  } catch {
    // Fallback: if counting fails, compare SHAs.
    behind = localSha === remoteSha ? 0 : 1;
  }

  return {
    localPath: cwd,
    branch,
    currentBranch: branchName,
    localSha,
    localShortSha: localSha.slice(0, 7),
    localMessage,
    remoteSha,
    remoteShortSha: remoteSha.slice(0, 7),
    remoteMessage,
    behind,
    ahead,
    updateAvailable: behind > 0,
  };
}

async function pullSourceUpdate(localPath, branch) {
  const cwd = await assertSourceRepo(localPath);

  // Ensure we don't discard local work unexpectedly.
  const dirty = await runGit(['-C', cwd, 'status', '--porcelain'], process.cwd(), 10000);
  if (dirty.trim()) {
    throw new Error('Folder sumber memiliki perubahan lokal yang belum di-commit. Simpan/stash perubahan dulu sebelum menarik pembaruan.');
  }

  const currentBranch = await runGit(['-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD'], process.cwd(), 10000);
  if (currentBranch !== branch) {
    throw new Error(`Branch lokal saat ini (${currentBranch}) berbeda dari branch yang dikonfigurasi (${branch}). Pindah ke branch ${branch} terlebih dahulu.`);
  }

  await runGit(['-C', cwd, 'fetch', '--no-tags', 'origin', branch], process.cwd(), 60000);
  const output = await runGit(['-C', cwd, 'pull', '--ff-only', 'origin', branch], process.cwd(), 120000);
  const head = await runGit(['-C', cwd, 'rev-parse', 'HEAD'], process.cwd(), 10000);
  return { localPath: cwd, branch, head: head.slice(0, 7), output };
}

module.exports = { getSourceStatus, pullSourceUpdate, assertSourceRepo, runGit };
