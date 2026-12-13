import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const sourceRoot = path.resolve(process.argv[2] || '../HHC2026');
const sourceDir = path.join(sourceRoot, 'world/objectives');
const output = path.resolve(process.argv[3] || 'static/resources/agent-objective-evidence.json');
const records = fs.readdirSync(sourceDir).filter(name => name.endsWith('.json')).sort().map(name => {
  const bytes = fs.readFileSync(path.join(sourceDir, name));
  const record = JSON.parse(bytes.toString('utf8'));
  const technical = record.history.find(entry => entry.to === 'technical_success');
  const completed = record.history.find(entry => entry.to === 'verified_complete');
  const imported = technical?.note === 'Imported from authoritative CTF badge completion';
  return {
    objectiveId: record.objectiveId,
    state: record.state,
    updatedAt: record.updatedAt,
    evidenceClass: imported ? 'badge_import' : 'technical_result_and_badge',
    technicalMethod: imported ? null : technical?.evidence?.method || null,
    completionMethod: completed?.evidence?.method || null,
    sourceFile: `world/objectives/${name}`,
    sourceSha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  };
});
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify({
  description: 'Derived from the HHC2026 objective lifecycle records. A badge import does not establish an independently executed solve.',
  records,
}, null, 2) + '\n');
console.log(`${records.length} records: ${records.filter(r => r.evidenceClass === 'technical_result_and_badge').length} technical results, ${records.filter(r => r.evidenceClass === 'badge_import').length} badge imports`);
