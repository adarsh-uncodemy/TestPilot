// Real website checks. Each check -> { name, passed, info }
const UA = { 'User-Agent': 'TestPilot/1.0' };

async function load(url) {
  const t0 = Date.now();
  const res = await fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(15000) });
  const buf = Buffer.from(await res.arrayBuffer());
  return { res, buf, text: buf.toString('utf8'), secs: (Date.now() - t0) / 1000 };
}

const performance = ({ res, buf, secs }) => [
  { name: 'Response time < 3s', passed: secs < 3, info: secs.toFixed(2) + 's' },
  { name: 'Page size < 3 MB', passed: buf.length < 3e6, info: Math.round(buf.length / 1024) + ' KB' },
  { name: 'Compression enabled', passed: res.headers.has('content-encoding'), info: res.headers.get('content-encoding') || 'none' },
];

const security = ({ res }) => {
  const out = [{ name: 'Uses HTTPS', passed: res.url.startsWith('https://'), info: res.url.split(':')[0] }];
  for (const [name, key] of [['HSTS header', 'strict-transport-security'], ['Content-Security-Policy', 'content-security-policy'],
    ['X-Frame-Options', 'x-frame-options'], ['X-Content-Type-Options', 'x-content-type-options']])
    out.push({ name, passed: res.headers.has(key), info: res.headers.has(key) ? 'present' : 'missing' });
  return out;
};

async function functionality({ res, text }) {
  const out = [{ name: 'HTTP status 200', passed: res.status === 200, info: String(res.status) }];
  const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  out.push({ name: 'Page has <title>', passed: !!title, info: title ? title[1].trim().slice(0, 60) : 'missing' });
  const links = [...new Set([...text.matchAll(/href=["']([^"'#]+)["']/gi)].map(m => m[1]))].slice(0, 10);
  const results = await Promise.all(links.map(async l => {
    try {
      const u = new URL(l, res.url);
      if (!/^https?:$/.test(u.protocol)) return false;
      const r = await fetch(u, { method: 'HEAD', headers: UA, signal: AbortSignal.timeout(6000) });
      return r.status >= 400;
    } catch { return true; }
  }));
  const broken = results.filter(Boolean).length;
  out.push({ name: 'No broken links (first 10)', passed: broken === 0, info: broken + ' broken' });
  return out;
}

async function runChecks(url, type) {
  let page;
  try { page = await load(url); }
  catch (e) {
    return { status: 'failed', responseTime: null, details: [{ name: 'Site reachable', passed: false, info: String(e.cause?.code || e.message).slice(0, 120) }] };
  }
  const map = { performance: [performance], security: [security], functionality: [functionality], full: [performance, security, functionality] };
  let details = [];
  for (const fn of map[type]) details = details.concat(await fn(page));
  return { status: details.every(d => d.passed) ? 'passed' : 'failed', responseTime: page.secs, details };
}
module.exports = { runChecks };
