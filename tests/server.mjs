// Serves docs/ the way GitHub Pages does: folder index files and the custom 404.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { docs } from '../tools/site.mjs';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

createServer((request, response) => {
  let path = join(docs, normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)));
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  const found = path.startsWith(docs) && existsSync(path);
  const file = found ? path : join(docs, '404.html');
  response.writeHead(found ? 200 : 404, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  response.end(readFileSync(file));
}).listen(4173, '127.0.0.1');
