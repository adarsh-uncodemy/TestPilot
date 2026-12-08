const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TL = { full: 'Full Test', performance: 'Performance Test', security: 'Security Scan', functionality: 'Functionality Test' };
const api = (u, o) => fetch(u, o).then(r => r.json());
const ago = d => { const s = (Date.now() - new Date(d)) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; };
const pill = s => `<span class="pill ${s}">${s[0].toUpperCase() + s.slice(1)}</span>`;
let timer;

const testForm = () => `<form class="card start" id="runForm"><h3>⚡ Start a New Test</h3>
  <div class="row"><input name="url" placeholder="Enter website URL (e.g. https://example.com)" required>
  <select name="type">${Object.entries(TL).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
  <button class="btn">Run Test ▶</button></div><p class="err" id="err"></p></form>`;

function bindForm() {
  const f = document.getElementById('runForm'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    const r = await api('/api/tests', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: f.url.value, type: f.type.value }) });
    if (r.error) return document.getElementById('err').textContent = r.error;
    location.hash = '#/test/' + r.id;
  };
}

async function dashboard() {
  const [s, tests] = await Promise.all([api('/api/stats'), api('/api/tests')]);
  const max = Math.max(1, ...s.last7.map(d => d.count));
  const pts = s.last7.map((d, i) => `${i * 50},${100 - d.count / max * 90}`).join(' ');
  const healthy = s.total === 0 || s.rate >= 80;
  view.innerHTML = `
  <section class="hero card"><div><h1>Test<span>Pilot</span></h1><p>Automate website testing and generate test reports.</p><small>Fast • Smart • Reliable</small></div><div class="robot">🤖</div></section>
  ${testForm()}
  <section class="stats">
    <div class="card s-blue"><span>Total Tests</span><h2>${s.total}</h2></div>
    <div class="card s-green"><span>Passed Tests</span><h2>${s.passed}</h2></div>
    <div class="card s-orange"><span>Failed Tests</span><h2>${s.failed}</h2></div>
    <div class="card s-purple"><span>Avg. Response Time</span><h2>${s.avg}s</h2></div>
  </section>
  <section class="grid3">
    <div class="card"><h3>📊 Test Results Overview <small>Last 7 Days</small></h3>
      <div class="overview"><svg viewBox="0 0 120 120" width="150"><circle cx="60" cy="60" r="54" fill="none" stroke="#1b2a4a" stroke-width="10"/>
        <circle cx="60" cy="60" r="54" fill="none" stroke="#18e0d0" stroke-width="10" stroke-linecap="round" stroke-dasharray="${s.rate * 3.393} 339.3" transform="rotate(-90 60 60)"/>
        <text x="60" y="62" text-anchor="middle" fill="#fff" font-size="22" font-weight="700">${s.rate}%</text>
        <text x="60" y="78" text-anchor="middle" fill="#9fb0d0" font-size="8">Success Rate</text></svg>
        <ul class="legend"><li><i class="g"></i>Passed <b>${s.passed}</b></li><li><i class="r"></i>Failed <b>${s.failed}</b></li><li><i class="b"></i>Running <b>${s.running}</b></li></ul></div>
      <svg viewBox="-5 0 310 110" class="line"><polyline points="${pts}" fill="none" stroke="#18b6e0" stroke-width="2"/></svg>
      <div class="days">${s.last7.map(d => `<span>${d.label}</span>`).join('')}</div></div>
    <div class="card"><h3>🕒 Recent Tests <a href="#/history">View All →</a></h3>
      ${tests.slice(0, 4).map(t => `<a class="recent" href="#/test/${t.id}"><div>🌐</div><div><b>${TL[t.type]}</b><small>${esc(t.url)}</small></div>${pill(t.status)}<small>${ago(t.createdAt)}</small></a>`).join('') || '<p class="muted">No tests yet. Run your first test above.</p>'}</div>
    <div><div class="card"><h3>⚡ Quick Actions</h3><div class="qa"><a href="#/new">▶<br>New Test</a><a href="#/reports">📄<br>View Reports</a><a href="#/settings">⚙<br>Settings</a><a href="#/about">ℹ<br>Help</a></div></div>
      <div class="card good ${healthy ? '' : 'bad'}">${healthy ? '🛡 <b>Your Website is in Good Shape!</b><small>No major issues found.</small>' : '⚠ <b>Attention needed</b><small>Several tests are failing.</small>'}</div></div>
  </section>`;
  bindForm();
}

async function list(title, q, onlyDone) {
  let tests = await api('/api/tests');
  if (onlyDone) tests = tests.filter(t => t.status !== 'running');
  if (q) tests = tests.filter(t => (t.url + TL[t.type]).toLowerCase().includes(q.toLowerCase()));
  view.innerHTML = `<div class="card"><h3>${title}</h3><table><tr><th>Test</th><th>URL</th><th>Status</th><th>Response</th><th>When</th></tr>
  ${tests.map(t => `<tr onclick="location.hash='#/test/${t.id}'"><td>${TL[t.type]}</td><td>${esc(t.url)}</td><td>${pill(t.status)}</td><td>${t.responseTime != null ? t.responseTime.toFixed(2) + 's' : '-'}</td><td>${ago(t.createdAt)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing here yet.</td></tr>'}</table></div>`;
}

async function detail(id) {
  const t = await api('/api/tests/' + id);
  if (t.error) return view.innerHTML = '<div class="card">Test not found.</div>';
  view.innerHTML = `<div class="card"><h3>${TL[t.type]} ${pill(t.status)}</h3>
  <p class="muted">${esc(t.url)} · ${new Date(t.createdAt).toLocaleString()}${t.responseTime != null ? ' · ' + t.responseTime.toFixed(2) + 's' : ''}</p>
  ${t.status === 'running' ? '<p>⏳ Test is running...</p>' : `<table><tr><th>Check</th><th>Result</th><th>Info</th></tr>
  ${t.details.map(d => `<tr><td>${esc(d.name)}</td><td>${pill(d.passed ? 'passed' : 'failed')}</td><td>${esc(d.info)}</td></tr>`).join('')}</table>`}
  <p><a class="btn" href="#/new">Run another test</a> <button class="btn ghost" onclick="window.print()">Print / Save PDF</button></p></div>`;
  if (t.status === 'running') timer = setTimeout(() => detail(id), 1500);
}

const page = (title, text) => view.innerHTML = `<div class="card"><h3>${title}</h3><p class="muted">${text}</p></div>`;

function route() {
  clearTimeout(timer);
  const [path, qs] = (location.hash.slice(2) || '').split('?'); const q = new URLSearchParams(qs).get('q') || '';
  const [name, id] = path.split('/');
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.dataset.r === name));
  if (name === 'new') { view.innerHTML = testForm(); bindForm(); }
  else if (name === 'history') list('Test History', q, false);
  else if (name === 'reports') list('Reports', q, true);
  else if (name === 'test') detail(id);
  else if (name === 'settings') page('Settings', 'Tests run from your own computer. Data is saved in data/tests.json.');
  else if (name === 'about') page('About', 'TestPilot checks the performance, security and basic functionality of any website and keeps a report of every run.');
  else dashboard();
}
document.getElementById('search').onkeydown = e => { if (e.key === 'Enter') location.hash = '#/history?q=' + encodeURIComponent(e.target.value); };
window.onhashchange = route; route();
