// Serves the original design prototype on http://localhost:5192/ for side-by-side comparison with the app. It needs
// the design-tool export in design/, which is kept locally and is not part of the repository.
// It loads React from unpkg, so it needs internet, and it keeps its data in that page's own localStorage.
// /__seed serves data/demo/state.json so the prototype can be given the demo list (see CLAUDE.md).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'design');
const PORT = Number(process.env.PORT) || 5192;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
http.createServer((req, res) => {
  if (req.url === '/__seed') return fs.readFile(path.join(ROOT, '..', 'data', 'demo', 'state.json'), (err, buf) => { res.writeHead(err ? 404 : 200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(err ? '{}' : buf); });
  const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(404); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Design reference: http://localhost:${PORT}/Timeline%20Focus%20v5%20LCARS%20Mobile.dc.html`));
