// The files GitHub Pages serves, shared by the tools and the tests.
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const docs = fileURLToPath(new URL('../docs/', import.meta.url));

export const files = () =>
  readdirSync(docs, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => relative(docs, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();

export const pages = () =>
  files()
    .filter((name) => name.endsWith('.html'))
    .map((name) => ({ name, file: join(docs, name), url: '/' + name.replace(/(^|\/)index\.html$/, '$1') }));
