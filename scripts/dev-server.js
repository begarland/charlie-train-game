// Local stand-in for Vercel: serves public/ and routes /api/* to the same handler.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import handler from '../api/index.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const root = new URL('../public/', import.meta.url).pathname;
const port = process.env.PORT || 3000;

http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://local').pathname;
  if (path.startsWith('/join/')) req.url = '/api' + path;   // same as the rewrite in vercel.json
  if (path.startsWith('/api') || path.startsWith('/join/')) return handler(req, res);
  const file = join(root, normalize(path.endsWith('/') ? path + 'index.html' : path));
  try {
    const data = await readFile(file.startsWith(root) ? file : join(root, 'index.html'));
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, () => console.log(`Word Trains on http://localhost:${port}`));
