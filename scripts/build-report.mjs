// Builds docs/spire-conformance-report.md from:
//   docs/conformance/matrix.phase1.json   (FROZEN Phase 1 statuses, hash in phase1.sha256)
//   docs/conformance/matrix.final.json    (optional: { id, status, evidence })
//   docs/conformance/sections/*.md        (hand-written sections, included in filename order)
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const dir = 'docs/conformance';
const phase1 = JSON.parse(readFileSync(`${dir}/matrix.phase1.json`, 'utf8'));
const finalPath = `${dir}/matrix.final.json`;
const finals = existsSync(finalPath) ? JSON.parse(readFileSync(finalPath, 'utf8')) : null;

const hash = createHash('sha256').update(phase1.map((r) => `${r.id}=${r.status}`).join('\n')).digest('hex');
const locked = readFileSync(`${dir}/phase1.sha256`, 'utf8').trim();
if (hash !== locked) throw new Error('Phase 1 status column was modified: refusing to build the report.');

const finalById = new Map((finals ?? []).map((r) => [r.id, r]));
if (finals) {
  const missing = phase1.filter((r) => !finalById.has(r.id)).map((r) => r.id);
  if (missing.length) throw new Error(`matrix.final.json is missing: ${missing.join(', ')}`);
}

const order = ['PASS', 'PASS-MOCK', 'PARTIAL', 'FAIL', 'UNVERIFIED', 'CONFLICT'];
const count = (rows, key) => order.map((s) => rows.filter((r) => r[key] === s).length);
const merged = phase1.map((r) => ({ ...r, final: finalById.get(r.id)?.status ?? '—', evidenceFinal: finalById.get(r.id)?.evidence ?? '' }));
const esc = (t) => String(t).replace(/\|/g, '\\|').replace(/\n/g, ' ');

const p1c = count(phase1.map((r) => ({ s: r.status })), 's');
const fc = finals ? count(merged.map((r) => ({ s: r.final })), 's') : null;

let md = `# Spire conversational interface: conformance report\n\n`;
md += `Rows: **${phase1.length}** (SE 12, DP 27, ES 17, PG 6, BE 7, SC 13, X 3, MK 14). Phase 1 status column is frozen (sha256 \`${locked.slice(0, 16)}…\`, verified when this report is built).\n\n`;
md += `## Summary\n\n| Status | Phase 1 | Final |\n| --- | ---: | ---: |\n`;
order.forEach((s, i) => (md += `| ${s} | ${p1c[i]} | ${fc ? fc[i] : '—'} |\n`));
md += `| **Total** | **${phase1.length}** | **${finals ? phase1.length : '—'}** |\n\n`;

md += `## Matrix\n\nColumns: ID, requirement, source, Phase 1 status (frozen), final status, evidence (Phase 1 audit → final).\n\n`;
md += `| ID | Requirement | Source | Phase 1 | Final | Evidence |\n| --- | --- | --- | --- | --- | --- |\n`;
for (const r of merged) {
  const ev = r.evidenceFinal ? `**Final:** ${esc(r.evidenceFinal)}<br>**Phase 1:** ${esc(r.evidence)}` : esc(r.evidence);
  md += `| ${r.id} | ${esc(r.title)} | ${r.source} | ${r.status} | ${r.final} | ${ev} |\n`;
}
md += `\n`;

const sectionsDir = `${dir}/sections`;
if (existsSync(sectionsDir)) {
  for (const f of readdirSync(sectionsDir).filter((n) => n.endsWith('.md')).sort()) {
    md += readFileSync(`${sectionsDir}/${f}`, 'utf8').trimEnd() + '\n\n';
  }
}

writeFileSync('docs/spire-conformance-report.md', md);
console.log(`report written: ${merged.length} rows; phase1 ${JSON.stringify(Object.fromEntries(order.map((s, i) => [s, p1c[i]])))}${fc ? `; final ${JSON.stringify(Object.fromEntries(order.map((s, i) => [s, fc[i]])))}` : ''}`);
