// TestPilot backend: plain Node.js, zero dependencies. Run: node server.js
const http = require('http'), fs = require('fs'), path = require('path');
const { runChecks } = require('./runner');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DB = path.join(__dirname, 'data', 'tests.json');
const TYPES = ['full', 'performance', 'security', 'functionality'];
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

fs.mkdirSync(path.dirname(DB), { recursive: true });
let tests = [];
try { tests = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch {}
tests.forEach(t => { if (t.status === 'running') t.status = 'failed'; }); // interrupted by restart
const save = () => fs.writeFileSync(DB, JSON.stringify(tests, null, 2));

function stats() {
  const total = tests.length, passed = tests.filter(t => t.status === 'passed').length;
  const failed = tests.filter(t => t.status === 'failed').length, running = tests.filter(t => t.status === 'running').length;
  const times = tests.filter(t => t.responseTime != null).map(t => t.responseTime);
  const last7 = [...Array(7)].map((_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const key = d.toDateString();
    return { label: d.toLocaleDateString('en', { weekday: 'short' }), count: tests.filter(t => new Date(t.createdAt).toDateString() === key).length };
  });
  return { total, passed, failed, running, avg: times.length ? +(times.reduce((a, b) => a + b) / times.length).toFixed(1) : 0,
    rate: total ? Math.round(passed / total * 100) : 0, last7 };
}

const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise(ok => { let d = ''; req.on('data', c => { d += c; if (d.length > 1e5) req.destroy(); });
  req.on('end', () => { try { ok(JSON.parse(d)); } catch { ok({}); } }); });

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/api/stats') return json(res, 200, stats());
  if (pathname === '/api/tests' && req.method === 'GET') return json(res, 200, [...tests].reverse());
  if (pathname === '/api/tests' && req.method === 'POST') {
    const b = await readBody(req);
    let url = String(b.url || '').trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch { return json(res, 400, { error: 'Please enter a valid URL' }); }
    const type = TYPES.includes(b.type) ? b.type : 'full';
    const t = { id: Date.now().toString(36), url, type, status: 'running', responseTime: null, details: [], createdAt: new Date().toISOString() };
    tests.push(t); save();
    runChecks(url, type).then(r => Object.assign(t, r)).catch(e => { t.status = 'failed'; t.details = [{ name: 'Test error', passed: false, info: e.message }]; }).finally(save);
    return json(res, 202, t);
  }
  const m = pathname.match(/^\/api\/tests\/(\w+)$/);
  if (m) { const t = tests.find(x => x.id === m[1]); return t ? json(res, 200, t) : json(res, 404, { error: 'Not found' }); }

  // static files
  const file = path.join(PUB, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`TestPilot running at http://localhost:${PORT}`));
