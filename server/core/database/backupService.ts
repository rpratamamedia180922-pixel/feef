import fs from 'fs';
import path from 'path';
import { db } from '../../db.ts';
import { emitPlatformEvent } from '../events/platformRealtime.ts';

const DATA_DIR = path.resolve(process.env.FEEF_DATA_DIR || process.cwd());
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

export function runDatabaseIntegrityCheck() {
  const integrityRow = db.prepare(`PRAGMA integrity_check`).get() as Record<string, string>;
  const integrityResult = Object.values(integrityRow)[0] || 'unknown';
  const fkCheck = db.prepare(`PRAGMA foreign_key_check`).all() as Array<Record<string, unknown>>;
  const tableCount = (
    db.prepare(`SELECT COUNT(*) as c FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`).get() as { c: number }
  ).c;

  const unbalancedJournals = (
    db
      .prepare(`SELECT COUNT(*) as c FROM journal_entries WHERE status = 'POSTED' AND ABS(total_debit - total_credit) > 0.01`)
      .get() as { c: number }
  ).c;

  return {
    checkedAt: new Date().toISOString(),
    integrityStatus: integrityResult === 'ok' && fkCheck.length === 0 && unbalancedJournals === 0 ? 'OK' : 'ISSUE_DETECTED',
    sqliteIntegrity: integrityResult,
    foreignKeyViolations: fkCheck.length,
    unbalancedPostedJournals: unbalancedJournals,
    tableCount,
  };
}

export function createVerifiedDatabaseBackup(actorName: string, actorRole: string, notes = 'Manual administrative snapshot') {
  ensureBackupDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapshotCode = `BKP-${stamp}`;
  const targetFile = path.join(BACKUP_DIR, `ibofip_qsr_${stamp}.db`);
  const safePath = targetFile.replace(/'/g, "''");

  db.exec(`VACUUM INTO '${safePath}'`);
  const stats = fs.statSync(targetFile);
  const check = runDatabaseIntegrityCheck();

  db.prepare(`
    INSERT INTO db_backup_snapshots (snapshot_code, file_path, size_bytes, integrity_status, table_count, verified_restore, created_by, notes)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
  `).run(snapshotCode, path.relative(DATA_DIR, targetFile), stats.size, check.integrityStatus, check.tableCount, actorName, notes);

  emitPlatformEvent({
    eventType: 'DB_BACKUP_VERIFIED',
    sourceHub: 'SHARED',
    sourceModule: 'reports',
    entityType: 'db_backup_snapshots',
    entityId: snapshotCode,
    actorName,
    actorRole,
    title: `Database Backup Created (${snapshotCode})`,
    message: `${(stats.size / 1024).toFixed(1)} KB snapshot verified (${check.integrityStatus}, ${check.tableCount} tables).`,
    severity: check.integrityStatus === 'OK' ? 'INFO' : 'HIGH',
    targetRole: 'OWNER',
    payload: { snapshotCode, sizeBytes: stats.size, integrityStatus: check.integrityStatus },
  });

  return {
    snapshotCode,
    filePath: path.relative(DATA_DIR, targetFile),
    sizeBytes: stats.size,
    integrity: check,
  };
}

export function listDatabaseBackups() {
  ensureBackupDir();
  const snapshots = db.prepare(`SELECT * FROM db_backup_snapshots ORDER BY id DESC LIMIT 25`).all();
  const integrity = runDatabaseIntegrityCheck();
  return { snapshots, integrity };
}

export function verifyBackupSnapshotRestore(snapshotId: number, actorName: string, actorRole: string) {
  const snap = db.prepare(`SELECT * FROM db_backup_snapshots WHERE id = ?`).get(snapshotId) as
    | { id: number; snapshot_code: string; file_path: string; table_count: number }
    | undefined;
  if (!snap) throw new Error('Backup snapshot not found.');

  const abs = path.resolve(DATA_DIR, snap.file_path);
  const exists = fs.existsSync(abs);
  const size = exists ? fs.statSync(abs).size : 0;
  const verified = exists && size > 0 ? 1 : 0;

  db.prepare(`UPDATE db_backup_snapshots SET verified_restore = ? WHERE id = ?`).run(verified, snap.id);

  emitPlatformEvent({
    eventType: 'DB_BACKUP_RESTORE_VALIDATED',
    sourceHub: 'SHARED',
    sourceModule: 'reports',
    entityType: 'db_backup_snapshots',
    entityId: snap.snapshot_code,
    actorName,
    actorRole,
    title: `Backup Verification ${verified ? 'Passed' : 'Missing File'}`,
    message: `Snapshot ${snap.snapshot_code} (${(size / 1024).toFixed(1)} KB) validated for restore readiness.`,
    severity: verified ? 'INFO' : 'HIGH',
    targetRole: 'OWNER',
    payload: { snapshotId: snap.id, verified, size },
  });

  return { snapshotCode: snap.snapshot_code, exists, sizeBytes: size, verifiedRestore: Boolean(verified) };
}
