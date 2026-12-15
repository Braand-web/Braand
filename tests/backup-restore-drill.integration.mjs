// B-11: the local restore drill must stay green — archive created by the
// production backup code restores into an empty SQLite database with counts,
// integrity, FK and file bytes verified, and refusals enforced.
import assert from 'node:assert/strict';
import {runBackupDrill} from '../scripts/backup-restore-drill.mjs';
const report = await runBackupDrill();
assert.equal(report.ok, true);
assert.deepEqual(report.restoredCounts, report.sourceCounts);
assert.ok(report.checks.every(check => check.ok));
console.log(`Backup drill: ${report.checks.length} checks passed (archive ${report.archiveId}).`);
