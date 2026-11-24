// Verifies docs/conformance/matrix.phase1.json: row counts, vocabulary, and the frozen Phase 1 status column.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const rows = JSON.parse(readFileSync('docs/conformance/matrix.phase1.json', 'utf8'));
const vocab = new Set(['PASS', 'PASS-MOCK', 'PARTIAL', 'FAIL', 'UNVERIFIED', 'CONFLICT']);
const expected = { SE: 12, DP: 27, ES: 17, PG: 6, BE: 7, SC: 13, X: 3, MK: 14 };

const counts = {};
rows.forEach((r) => { const p = r.id.startsWith('ES-DP') ? 'ES' : r.id.split('-')[0]; counts[p] = (counts[p] || 0) + 1; });
const bad = rows.filter((r) => !vocab.has(r.status));
const dupes = rows.length - new Set(rows.map((r) => r.id)).size;
const byStatus = rows.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});

const frozen = createHash('sha256').update(rows.map((r) => `${r.id}=${r.status}`).join('\n')).digest('hex');
const lockPath = 'docs/conformance/phase1.sha256';
if (!existsSync(lockPath)) writeFileSync(lockPath, frozen + '\n');
const locked = readFileSync(lockPath, 'utf8').trim();

console.log('total rows:', rows.length, '| expected 99');
console.log('per group :', JSON.stringify(counts), '| expected', JSON.stringify(expected));
console.log('bad status:', bad.length, '| duplicate ids:', dupes);
console.log('phase1 distribution:', JSON.stringify(byStatus));
console.log('phase1 status-column sha256:', frozen);
console.log(frozen === locked ? 'FROZEN: matches phase1.sha256' : 'FROZEN VIOLATION: phase1 statuses changed!');
process.exit(frozen === locked && !bad.length && !dupes && rows.length === 99 ? 0 : 1);
