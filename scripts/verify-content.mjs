import fs from 'node:fs';
import path from 'node:path';

const failures = [];
const read = file => fs.readFileSync(file, 'utf8');
const articles = fs.readdirSync('content/articles', { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join('content/articles', entry.name, 'index.md')))
  .filter(entry => !['introduction', 'end-game'].includes(entry.name));
const hintIds = [];
for (const entry of articles) {
  const file = path.join('content/articles', entry.name, 'index.md');
  const body = read(file);
  const section = body.split(/^## Hints\s*$/m)[1]?.split(/^## /m)[0];
  if (!section) failures.push(`${file}: missing Hints section`);
  else hintIds.push(...[...section.matchAll(/badge\?section=hint&id=(hint[A-Za-z0-9]+)/g)].map(match => match[1]));
  if (!/^## Customer assessment\s*$/m.test(body)) failures.push(`${file}: missing Customer assessment`);
  if (body.includes('Image not found in PDF export')) failures.push(`${file}: unresolved image placeholder`);
}
if (articles.length !== 22) failures.push(`expected 22 objective reports, found ${articles.length}`);
if (hintIds.length !== 79 || new Set(hintIds).size !== 79)
  failures.push(`expected 79 distinct hint links, found ${hintIds.length} links and ${new Set(hintIds).size} identifiers`);

const achievementIds = [...read('content/field-guide/achievements.md').matchAll(/badge\?section=achievement&id=(achievement[A-Za-z0-9]+)/g)].map(match => match[1]);
if (achievementIds.length !== 30 || new Set(achievementIds).size !== 30)
  failures.push(`expected 30 distinct achievement links, found ${achievementIds.length} links and ${new Set(achievementIds).size} identifiers`);

const ledger = JSON.parse(read('static/resources/agent-objective-evidence.json'));
if (ledger.records.length !== 14 || ledger.records.filter(record => record.evidenceClass === 'badge_import').length !== 6)
  failures.push('agent evidence ledger must contain 14 records, including six badge imports');

console.log(`${articles.length} objective reports; ${hintIds.length} hint links; ${achievementIds.length} achievement links; ${ledger.records.length} agent records; ${failures.length} problems`);
for (const failure of failures) console.error(failure);
process.exitCode = failures.length ? 1 : 0;
