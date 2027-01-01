import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('content/articles');
const entries = [];
function collect(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (fs.existsSync(path.join(full, 'index.md')))
      entries.push({ name: path.relative(root, full).replaceAll('\\', '/'), full });
    collect(full);
  }
}
collect(root);
const problems = [];
if (entries.length < 27) problems.push(`expected at least 27 article pages, found ${entries.length}`);
for (const entry of entries) {
  const source = fs.readFileSync(path.join(entry.full, 'index.md'), 'utf8').replace(/^\uFEFF/, '');
  const marker = source.startsWith('+++') ? '+++' : '---';
  const frontMatter = source.split(marker, 3)[1] || '';
  if (!/^draft\s*[=:]\s*true\s*$/m.test(frontMatter)) problems.push(`${entry.name}: article is not a draft`);
}

if (process.argv.includes('--output')) {
  const output = path.resolve(process.argv[process.argv.indexOf('--output') + 1] || 'public');
  if (!fs.existsSync(path.join(output, 'articles', 'index.html')))
    problems.push('Objectives landing page is missing');
  for (const entry of entries) {
    if (fs.existsSync(path.join(output, 'articles', entry.name, 'index.html')))
      problems.push(`${entry.name}: draft article was published`);
  }
  const htmlFiles = [];
  function walk(dir) {
    for (const child of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, child.name);
      if (child.isDirectory()) walk(full);
      else if (child.name.endsWith('.html')) htmlFiles.push(full);
    }
  }
  walk(output);
  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8');
    for (const entry of entries) {
      if (html.includes(`href="/articles/${entry.name}/`))
        problems.push(`${path.relative(output, file)}: link to draft ${entry.name}`);
    }
  }
}
console.log(`${entries.length} article drafts checked; ${problems.length} publication problems`);
for (const problem of problems) console.error(problem);
if (problems.length) process.exitCode = 1;
