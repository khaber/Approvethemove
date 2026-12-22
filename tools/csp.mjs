// Content-Security-Policy for every page in docs/. GitHub Pages can't send
// custom headers, so each page carries the policy in a <meta> tag, with a hash
// for each inline <script> and <style>.
//   node tools/csp.mjs           check (CI)
//   node tools/csp.mjs --write   recompute after editing inline code
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pages } from './site.mjs';

const write = process.argv.includes('--write');
const META = /<meta http-equiv="Content-Security-Policy" content="[^"]*">\n/;
const ANCHOR = '<meta name="viewport" content="width=device-width, initial-scale=1">\n';

const hashes = (html, tag) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))]
    .filter(([, attributes]) => !/\bsrc=|application\/ld\+json/.test(attributes))
    .map(([, , code]) => ` 'sha256-${createHash('sha256').update(code).digest('base64')}'`)
    .join('');

const policy = (html) =>
  [
    "default-src 'none'",
    `script-src 'self'${hashes(html, 'script')}`,
    `style-src 'self'${hashes(html, 'style')}`,
    "img-src 'self' data:",
    "font-src 'self'",
    "manifest-src 'self'",
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join('; ');

const problems = [];
for (const { name, file } of pages()) {
  const html = readFileSync(file, 'utf8');
  if (/<[a-z][^>]*\s(on[a-z]+|style)="/i.test(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ''))) {
    problems.push(`${name}: inline event handler or style attribute, which the policy blocks`);
  }
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy(html)}">\n`;
  const current = html.match(META)?.[0];
  if (current === meta) continue;
  if (!write) {
    problems.push(`${name}: policy ${current ? 'is out of date' : 'is missing'}; run: npm run csp`);
  } else if (current) {
    writeFileSync(file, html.replace(META, () => meta));
  } else if (html.includes(ANCHOR)) {
    writeFileSync(file, html.replace(ANCHOR, () => ANCHOR + meta));
  } else {
    problems.push(`${name}: no viewport tag to place the policy after`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`CSP ok on ${pages().length} pages`);
