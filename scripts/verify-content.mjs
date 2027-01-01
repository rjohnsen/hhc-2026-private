import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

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
if (articles.length !== 24) failures.push(`expected 24 objective reports, found ${articles.length}`);
const recorded = read('content/methodology/recorded-playthrough.md');
const videoIds = [...recorded.matchAll(/playthrough-video id="([A-Za-z0-9_-]{11})"/g)].map(match => match[1]);
const expectedVideoIds = ['uQ7YNRyTfRU', 'yEGty31M0ek', 'OLrMrzXBodk', 'H5AcCrcxNsw', 'vgCCd6LVwb0'];
if (JSON.stringify(videoIds) !== JSON.stringify(expectedVideoIds))
  failures.push('recorded playthrough must embed all five supplied videos in order');
if (hintIds.length !== 79 || new Set(hintIds).size !== 79)
  failures.push(`expected 79 distinct hint links, found ${hintIds.length} links and ${new Set(hintIds).size} identifiers`);

const achievementIds = [...read('content/field-guide/achievements.md').matchAll(/badge\?section=achievement&id=(achievement[A-Za-z0-9]+)/g)].map(match => match[1]);
if (achievementIds.length !== 30 || new Set(achievementIds).size !== 30)
  failures.push(`expected 30 distinct achievement links, found ${achievementIds.length} links and ${new Set(achievementIds).size} identifiers`);

const ledger = JSON.parse(read('static/resources/agent-objective-evidence.json'));
const imports = ledger.records.filter(record => record.evidenceClass === 'badge_import');
if (ledger.records.length !== 14 || imports.length !== 6)
  failures.push('agent evidence ledger must contain 14 records, including six badge imports');
const reverification = JSON.parse(read('static/resources/agent-technical-reverification.json'));
const expectedImports = new Set(imports.map(record => record.objectiveId));
if (reverification.records.length !== 6 || new Set(reverification.records.map(record => record.objectiveId)).size !== 6)
  failures.push('technical reverification ledger must have six distinct records');
for (const record of reverification.records) {
  if (!expectedImports.has(record.objectiveId)) failures.push(`unexpected reverification objective: ${record.objectiveId}`);
  if (!/^[a-f0-9]{64}$/.test(record.sourceSha256 || '')) failures.push(`${record.objectiveId}: missing source digest`);
  const evidencePath = path.join('static', (record.publishedEvidence || '').replace(/^\//, ''));
  if (!record.publishedEvidence?.startsWith('/resources/technical-evidence/') || !fs.existsSync(evidencePath)) {
    failures.push(`${record.objectiveId}: missing published technical evidence`);
    continue;
  }
  const raw = fs.readFileSync(evidencePath);
  const evidence = JSON.parse(raw);
  if (evidence.objectiveId !== record.objectiveId) failures.push(`${record.objectiveId}: mismatched evidence identity`);
  if (record.evidenceClass.startsWith('fresh-')) {
    if (evidence.technicalVerified !== true) failures.push(`${record.objectiveId}: fresh run is not technically verified`);
    if (createHash('sha256').update(raw).digest('hex') !== record.sourceSha256) failures.push(`${record.objectiveId}: published evidence differs from source digest`);
  }
}

const menuRefs = new Set([...read('hugo.toml').matchAll(/^\s*pageRef\s*=\s*"([^"]+)"/gm)].map(match => match[1]));
function checkPublicNavigation(directory = 'content') {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { checkPublicNavigation(file); continue; }
    // Objective writeups are reached from the Objectives index, not each main-menu dropdown.
    if (file.startsWith(path.join('content', 'articles') + path.sep) && file !== path.join('content', 'articles', '_index.md')) continue;
    if (!entry.name.endsWith('.md') || file === path.join('content', '_index.md')) continue;
    const source = read(file).replace(/^\uFEFF/, '');
    const delimiter = source.startsWith('+++') ? '+++' : source.startsWith('---') ? '---' : null;
    const frontMatter = delimiter ? source.split(delimiter, 3)[1] || '' : '';
    if (/^draft\s*[:=]\s*true\s*$/m.test(frontMatter) || /^headless\s*[:=]\s*true\s*$/m.test(frontMatter)) continue;
    const relative = path.relative('content', file).replaceAll(path.sep, '/');
    const pageRef = relative.endsWith('/_index.md') ? relative.slice(0, -10)
      : relative.endsWith('/index.md') ? relative.slice(0, -9)
      : relative.slice(0, -3);
    if (!menuRefs.has(pageRef)) failures.push('public page missing from main menu: ' + pageRef);
  }
}
checkPublicNavigation();
console.log(`${articles.length} objective reports; ${hintIds.length} hint links; ${achievementIds.length} achievement links; ${ledger.records.length} agent records; ${reverification.records.length} technical rechecks; ${failures.length} problems`);
for (const failure of failures) console.error(failure);
process.exitCode = failures.length ? 1 : 0;
