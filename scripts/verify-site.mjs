import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'dist');
const allowLocal = process.argv.includes('--allow-local');
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.html')) files.push(full);
  }
}
walk(root);
const problems = [];
const checked = new Set();
for (const file of files) {
  const html = fs.readFileSync(file, 'utf8');
  const pageUrl = '/' + path.relative(root, file).replaceAll('\\', '/').replace(/index\.html$/, '');
  const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
  if (canonical?.startsWith('https://example.org/')) problems.push(`${pageUrl}: placeholder canonical URL`);
  if (!allowLocal && canonical && /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(canonical))
    problems.push(`${pageUrl}: local preview URL in production build`);
  if (pageUrl === '/') {
    for (const property of ['og:image', 'twitter:image']) {
      const value = property === 'og:image'
        ? /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1]
        : /<meta name="twitter:image" content="([^"]+)"/.exec(html)?.[1];
      if (!value) problems.push(`/: missing ${property}`);
      else if (!fs.existsSync(path.join(root, new URL(value).pathname.slice(1))))
        problems.push(`/: ${property} points to a missing image`);
    }
  }
  for (const image of html.matchAll(/<img\b[^>]*>/gs)) {
    if (!/\balt\s*=/.test(image[0])) problems.push(`${pageUrl}: image without alt text`);
  }
  const pattern = /\b(?:href|src)\s*=\s*["']([^"']+)["']/g;
  for (const match of html.matchAll(pattern)) {
    const value = match[1];
    if (/^(?:https?:|mailto:|tel:|data:|javascript:|\/\/)/i.test(value)) continue;
    let url;
    try { url = new URL(value, 'https://local.invalid' + pageUrl); }
    catch { problems.push(`${pageUrl}: malformed URL ${value}`); continue; }
    const decoded = decodeURIComponent(url.pathname);
    const target = path.resolve(root, '.' + decoded);
    if (!target.startsWith(root + path.sep) && target !== root) {
      problems.push(`${pageUrl}: URL escapes build: ${value}`);
      continue;
    }
    const candidate = fs.existsSync(target) && fs.statSync(target).isDirectory()
      ? path.join(target, 'index.html') : target;
    const key = `${pageUrl}|${value}`;
    if (checked.has(key)) continue;
    checked.add(key);
    if (!fs.existsSync(candidate)) {
      problems.push(`${pageUrl}: missing ${value}`);
      continue;
    }
    if (url.hash && candidate.endsWith('.html')) {
      const id = decodeURIComponent(url.hash.slice(1));
      const targetHtml = fs.readFileSync(candidate, 'utf8');
      if (!targetHtml.includes(`id="${id}"`) && !targetHtml.includes(`id='${id}'`))
        problems.push(`${pageUrl}: missing anchor ${value}`);
    }
  }
}
console.log(`${files.length} HTML pages; ${checked.size} internal references; ${problems.length} problems`);
for (const problem of problems.slice(0, 150)) console.log(problem);
if (problems.length > 150) console.log(`... ${problems.length - 150} more`);
process.exitCode = problems.length ? 1 : 0;
