/* SprintNest — a Jira-style tracker in plain HTML, CSS and JS.
   Data lives in localStorage, so it works offline and needs no server. */
(function () {
  'use strict';

  const D = window.NEST_DATA;
  const KEY = 'sprintnest.v1';
  const VIEW_KEY = 'sprintnest.view';

  /* ------------------------------------------------------------------ *
   *  Small helpers
   * ------------------------------------------------------------------ */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const clone = o => JSON.parse(JSON.stringify(o));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => new Date(s + 'T00:00:00');
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const fmtDate = s => s ? parse(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function relTime(ts) {
    const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return 'just now';
    const m = Math.round(s / 60); if (m < 60) return m + 'm ago';
    const h = Math.round(m / 60); if (h < 24) return h + 'h ago';
    const d = Math.round(h / 24); if (d < 30) return d + 'd ago';
    return fmtDate(iso(new Date(ts)));
  }

  const hashHue = str => { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

  /* ------------------------------------------------------------------ *
   *  State
   * ------------------------------------------------------------------ */
  let S = load();
  let view = (function () {
    try { const v = localStorage.getItem(VIEW_KEY); if (['board', 'backlog', 'dashboard'].includes(v)) return v; } catch (e) {}
    return 'board';
  })();
  const filters = { q: '', assignees: new Set(), type: '', priority: '' };
  let flashId = null;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.issues) && Array.isArray(d.sprints)) return normalize(d);
      }
    } catch (e) { /* fall through to seed */ }
    return D.makeSeed();
  }

  function normalize(d) {
    d.project = d.project || { name: 'My Project', key: 'NEST' };
    d.activity = Array.isArray(d.activity) ? d.activity : [];
    d.theme = d.theme === 'light' ? 'light' : 'dark';
    let max = 0;
    d.issues.forEach((i, idx) => {
      i.id = i.id || uid('i');
      i.num = +i.num || idx + 1;
      max = Math.max(max, i.num);
      i.key = i.key || `${d.project.key}-${i.num}`;
      i.title = String(i.title || 'Untitled');
      i.type = D.TYPES.some(t => t.id === i.type) ? i.type : 'task';
      i.priority = D.PRIORITIES.some(p => p.id === i.priority) ? i.priority : 'medium';
      i.status = D.STATUSES.some(s => s.id === i.status) ? i.status : 'todo';
      i.labels = Array.isArray(i.labels) ? i.labels : [];
      i.subtasks = Array.isArray(i.subtasks) ? i.subtasks : [];
      i.comments = Array.isArray(i.comments) ? i.comments : [];
      i.points = +i.points || 0;
      i.order = +i.order || idx;
      i.sprintId = i.sprintId || null;
      i.createdAt = i.createdAt || Date.now();
      i.updatedAt = i.updatedAt || i.createdAt;
    });
    d.counter = Math.max(+d.counter || 0, max);
    return d;
  }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function log(text) { S.activity.unshift({ id: uid('a'), text, at: Date.now() }); S.activity = S.activity.slice(0, 40); }

  const activeSprint = () => S.sprints.find(s => s.state === 'active') || null;
  const getIssue = id => S.issues.find(i => i.id === id);
  const getSprint = id => S.sprints.find(s => s.id === id);
  const userOf = id => D.USERS.find(u => u.id === id);
  const userName = id => (userOf(id) || {}).name || 'Unassigned';
  const statusOf = id => D.STATUSES.find(s => s.id === id) || D.STATUSES[0];
  const prioOf = id => D.PRIORITIES.find(p => p.id === id) || D.PRIORITIES[2];
  const pointsOf = list => list.reduce((a, i) => a + (+i.points || 0), 0);
  const nextOrder = status => S.issues.filter(i => i.status === status).reduce((m, i) => Math.max(m, i.order), -1) + 1;
  const byOrder = (a, b) => (a.order - b.order) || (a.createdAt - b.createdAt);

  function matches(i) {
    const q = filters.q.trim().toLowerCase();
    if (q) {
      const hay = [i.key, i.title, i.labels.join(' '), userName(i.assignee)].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.assignees.size && !filters.assignees.has(i.assignee || 'none')) return false;
    if (filters.type && i.type !== filters.type) return false;
    if (filters.priority && i.priority !== filters.priority) return false;
    return true;
  }
  const filtersActive = () => !!(filters.q || filters.assignees.size || filters.type || filters.priority);

  /* ------------------------------------------------------------------ *
   *  Little UI pieces (icons, avatars, chips)
   * ------------------------------------------------------------------ */
  function typeIcon(t) {
    const c = { task: '#4c9aff', story: '#22c55e', bug: '#ef4444', epic: '#8b5cf6' }[t] || '#4c9aff';
    const g = {
      task: '<path d="M4.5 8.2l2.3 2.3 4.7-4.9" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      story: '<path d="M5 3.8h6v8.4l-3-2.1-3 2.1z" fill="#fff"/>',
      bug: '<circle cx="8" cy="8" r="3.2" fill="#fff"/>',
      epic: '<path d="M9.2 2.8L4.8 8.6h2.9l-.9 4.6 4.5-6H8.4z" fill="#fff"/>'
    }[t] || '';
    const name = (D.TYPES.find(x => x.id === t) || {}).name || t;
    return `<svg class="ti" viewBox="0 0 16 16" role="img" aria-label="${esc(name)}"><title>${esc(name)}</title><rect width="16" height="16" rx="4" fill="${c}"/>${g}</svg>`;
  }

  function prioIcon(p) {
    const pr = prioOf(p);
    const path = {
      critical: 'M3 9.5l5-4 5 4M3 13.5l5-4 5 4',
      high: 'M3 10.5l5-4.5 5 4.5',
      medium: 'M3 6.5h10M3 10.5h10',
      low: 'M3 6.5l5 4.5 5-4.5'
    }[p] || 'M3 6.5h10M3 10.5h10';
    return `<svg class="pi" viewBox="0 0 16 16" role="img" aria-label="${pr.name} priority"><title>${pr.name} priority</title><path d="${path}" fill="none" stroke="${pr.color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  function avatar(id, cls = '') {
    const u = userOf(id);
    if (!u) return `<span class="avatar none ${cls}" title="Unassigned">?</span>`;
    const ini = u.name.split(' ').map(w => w[0]).join('').slice(0, 2);
    return `<span class="avatar ${cls}" style="--c:${u.color}" title="${esc(u.name)}">${esc(ini)}</span>`;
  }

  const labelChip = l => `<span class="lbl-chip" style="--h:${hashHue(l)}">${esc(l)}</span>`;

  function dueChip(i) {
    if (!i.due) return '';
    const d = diffDays(today(), i.due);
    const cls = i.status === 'done' ? '' : d < 0 ? 'over' : d <= 2 ? 'soon' : '';
    return `<span class="due ${cls}" title="Due ${esc(i.due)}"><svg viewBox="0 0 16 16"><rect x="2.5" y="3.5" width="11" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2.5 6.8h11M5.5 2v3M10.5 2v3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>${fmtDate(i.due)}</span>`;
  }

  /* ------------------------------------------------------------------ *
   *  Toasts, confetti, modals
   * ------------------------------------------------------------------ */
  function toast(msg, action) {
    const box = $('#toasts');
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="toast-btn">${esc(action.label)}</button>` : ''}`;
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    const kill = () => { t.classList.remove('in'); setTimeout(() => t.remove(), 250); };
    const timer = setTimeout(kill, action ? 6000 : 3200);
    if (action) $('.toast-btn', t).addEventListener('click', () => { clearTimeout(timer); action.fn(); kill(); });
  }

  const cv = $('#confetti');
  const cx = cv.getContext && cv.getContext('2d');
  let parts = [], raf = 0;
  function celebrate(x, y) {
    if (!cx || reduceMotion()) return;
    if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
    const colors = ['#7c83ff', '#2dd4bf', '#f59e0b', '#ec4899', '#34d399', '#60a5fa'];
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 6;
      parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 4, g: 0.22 + Math.random() * 0.1,
        w: 5 + Math.random() * 5, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        life: 1, c: colors[i % colors.length]
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    cx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(p => p.life > 0 && p.y < cv.height + 20);
    parts.forEach(p => {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr; p.life -= 0.012;
      cx.save(); cx.globalAlpha = Math.max(p.life, 0); cx.translate(p.x, p.y); cx.rotate(p.r);
      cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); cx.restore();
    });
    if (parts.length) raf = requestAnimationFrame(tick);
    else { raf = 0; cx.clearRect(0, 0, cv.width, cv.height); }
  }
  function celebrateIssue(id) {
    const el = $(`.card[data-id="${id}"], .row[data-id="${id}"]`, $('#view-' + view));
    if (el) { const r = el.getBoundingClientRect(); celebrate(r.left + r.width / 2, r.top + r.height / 2); }
    else celebrate(innerWidth / 2, innerHeight / 3);
  }

  let modalStack = [];
  function openModal(html, opts = {}) {
    const ov = document.createElement('div');
    ov.className = 'overlay ' + (opts.cls || '');
    ov.innerHTML = html;
    $('#modal-root').appendChild(ov);
    const api = {
      el: ov.firstElementChild,
      get closed() { return ov._closed === true; },
      close(result) {
        if (ov._closed) return;
        ov._closed = true;
        ov.classList.remove('show'); ov.classList.add('closing');
        setTimeout(() => ov.remove(), 190);
        modalStack = modalStack.filter(m => m !== api);
        if (opts.onClose) opts.onClose(result);
      }
    };
    ov.addEventListener('mousedown', e => { if (e.target === ov) api.close(false); });
    ov.addEventListener('click', e => { if (e.target.closest('[data-close]')) api.close(false); });
    modalStack.push(api);
    requestAnimationFrame(() => ov.classList.add('show'));
    return api;
  }

  function confirmBox({ title, text, ok = 'Confirm', danger = false }) {
    return new Promise(resolve => {
      const m = openModal(`
        <div class="modal small" role="alertdialog" aria-modal="true">
          <div class="modal-head"><h3>${esc(title)}</h3></div>
          <div class="modal-body single"><p>${esc(text)}</p></div>
          <div class="modal-foot"><span class="spacer"></span>
            <button class="btn" data-close>Cancel</button>
            <button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>
          </div>
        </div>`, { onClose: r => resolve(r === true) });
      $('[data-ok]', m.el).addEventListener('click', () => m.close(true));
      $('[data-ok]', m.el).focus();
    });
  }

  /* ------------------------------------------------------------------ *
   *  Rendering
   * ------------------------------------------------------------------ */
  function render(animate) {
    document.documentElement.dataset.theme = S.theme;
    $('#proj-name').textContent = S.project.name;
    $('#proj-key').textContent = `Software project · ${S.project.key}`;
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $$('.view').forEach(v => {
      v.hidden = v.id !== 'view-' + view;
      if (v.hidden) v.innerHTML = ''; // no stale DOM in views that are not showing
    });
    if (view === 'board') renderBoard(animate);
    else if (view === 'backlog') renderBacklog(animate);
    else renderDashboard();
    updateBadges();
    flashId = null;
  }

  function enter(el, animate) {
    el.classList.remove('enter');
    if (animate && !reduceMotion()) { void el.offsetWidth; el.classList.add('enter'); }
  }

  function updateBadges() {
    const sp = activeSprint();
    const b = $('#badge-board'), k = $('#badge-backlog');
    const open = sp ? S.issues.filter(i => i.sprintId === sp.id && i.status !== 'done').length : 0;
    b.textContent = open || ''; b.hidden = !open;
    const bl = S.issues.filter(i => !i.sprintId).length;
    k.textContent = bl || ''; k.hidden = !bl;
  }

  function filterBar() {
    const people = D.USERS.map(u => {
      const on = filters.assignees.has(u.id);
      return `<button class="fav ${on ? 'on' : ''}" data-act="toggle-assignee" data-id="${u.id}" title="${esc(u.name)}">${avatar(u.id)}</button>`;
    }).join('');
    const none = filters.assignees.has('none');
    const typeOpts = `<option value="">All types</option>` + D.TYPES.map(t => `<option value="${t.id}" ${filters.type === t.id ? 'selected' : ''}>${t.name}</option>`).join('');
    const prioOpts = `<option value="">All priorities</option>` + D.PRIORITIES.map(p => `<option value="${p.id}" ${filters.priority === p.id ? 'selected' : ''}>${p.name}</option>`).join('');
    return `<div class="filters">
      <div class="favs">${people}<button class="fav ${none ? 'on' : ''}" data-act="toggle-assignee" data-id="none" title="Unassigned">${avatar(null)}</button></div>
      <select data-filter="type" aria-label="Filter by type">${typeOpts}</select>
      <select data-filter="priority" aria-label="Filter by priority">${prioOpts}</select>
      ${filtersActive() ? `<button class="link" data-act="clear-filters">Clear filters</button>` : ''}
    </div>`;
  }

  /* ---------- Board ---------- */
  function cardHtml(i, idx) {
    const subs = i.subtasks.length ? `<span class="mini" title="Subtasks"><svg viewBox="0 0 16 16"><path d="M3.5 8.4l3 3 6-6.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>${i.subtasks.filter(s => s.done).length}/${i.subtasks.length}</span>` : '';
    const cms = i.comments.length ? `<span class="mini" title="Comments"><svg viewBox="0 0 16 16"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>${i.comments.length}</span>` : '';
    const lbls = i.labels.length ? `<div class="card-labels">${i.labels.slice(0, 3).map(labelChip).join('')}</div>` : '';
    return `<article class="card ${flashId === i.id ? 'pop' : ''}" draggable="true" data-id="${i.id}" style="--i:${idx}" tabindex="0">
      ${lbls}
      <h4 class="card-title">${esc(i.title)}</h4>
      <div class="card-meta">
        <div class="left">${typeIcon(i.type)}<span class="key">${esc(i.key)}</span>${prioIcon(i.priority)}${dueChip(i)}${subs}${cms}</div>
        <div class="right"><span class="pts-badge" title="Story points">${i.points || '–'}</span>${avatar(i.assignee)}</div>
      </div>
    </article>`;
  }

  function renderBoard(animate) {
    const el = $('#view-board');
    const sp = activeSprint();
    if (!sp) {
      el.innerHTML = `<div class="empty">
        <svg viewBox="0 0 120 90" class="empty-art"><rect x="8" y="14" width="30" height="62" rx="8"/><rect x="45" y="14" width="30" height="40" rx="8"/><rect x="82" y="14" width="30" height="52" rx="8"/></svg>
        <h2>No active sprint</h2>
        <p>Plan a sprint in the backlog and start it — your board will appear here.</p>
        <button class="btn primary" data-act="goto" data-view="backlog">Go to backlog</button>
      </div>`;
      enter(el, animate);
      return;
    }
    const all = S.issues.filter(i => i.sprintId === sp.id);
    const total = pointsOf(all), done = pointsOf(all.filter(i => i.status === 'done'));
    const pct = total ? Math.round(done / total * 100) : 0;
    const left = diffDays(today(), sp.end);
    const leftTxt = left > 0 ? `${left} day${left === 1 ? '' : 's'} left` : left === 0 ? 'Ends today' : `${-left} day${left === -1 ? '' : 's'} overdue`;

    const cols = D.STATUSES.map(st => {
      const colAll = all.filter(i => i.status === st.id);
      const items = colAll.filter(matches).sort(byOrder);
      return `<section class="col" style="--c:${st.color}">
        <header class="col-head">
          <span class="dot"></span><h3>${st.name}</h3>
          <span class="col-count">${colAll.length}</span>
          <span class="col-pts">${pointsOf(colAll)} pts</span>
          <button class="icon-btn sm" data-act="new-issue" data-status="${st.id}" title="Create issue in ${st.name}" aria-label="Create issue in ${st.name}">+</button>
        </header>
        <div class="col-list" data-status="${st.id}">
          ${items.map((i, n) => cardHtml(i, n)).join('')}
        </div>
      </section>`;
    }).join('');

    el.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Board</h1>
          <p class="sub"><span class="chip">${esc(sp.name)}</span> ${fmtDate(sp.start)} – ${fmtDate(sp.end)} · ${leftTxt}</p>
          ${sp.goal ? `<p class="goal"><b>Goal:</b> ${esc(sp.goal)}</p>` : ''}
        </div>
        <div class="head-actions">
          <div class="progress" title="${done} of ${total} points done">
            <div class="progress-top"><span>${pct}% complete</span><span>${done}/${total} pts</span></div>
            <div class="bar"><i style="--w:${pct}%"></i></div>
          </div>
          <button class="btn" data-act="complete-sprint" data-id="${sp.id}">Complete sprint</button>
        </div>
      </div>
      ${filterBar()}
      <div class="board">${cols}</div>`;
    enter(el, animate);
  }

  /* ---------- Backlog ---------- */
  function moveOptions(cur) {
    return `<option value="" ${!cur ? 'selected' : ''}>Backlog</option>` +
      S.sprints.filter(s => s.state !== 'closed').map(s => `<option value="${s.id}" ${cur === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  }

  function rowHtml(i) {
    const st = statusOf(i.status);
    return `<div class="row ${flashId === i.id ? 'pop' : ''}" draggable="true" data-id="${i.id}">
      ${typeIcon(i.type)}<span class="key">${esc(i.key)}</span>
      <span class="row-title">${esc(i.title)}</span>
      <span class="row-labels">${i.labels.slice(0, 2).map(labelChip).join('')}</span>
      <span class="status-pill" style="--c:${st.color}">${st.name}</span>
      ${prioIcon(i.priority)}${dueChip(i)}
      <span class="pts-badge">${i.points || '–'}</span>${avatar(i.assignee)}
      <select class="row-move" data-id="${i.id}" title="Move to sprint" aria-label="Move ${esc(i.key)} to">${moveOptions(i.sprintId)}</select>
    </div>`;
  }

  function sprintBlock(sp) {
    const all = S.issues.filter(i => sp ? i.sprintId === sp.id : !i.sprintId);
    const items = all.filter(matches).sort((a, b) => a.num - b.num);
    const pts = pointsOf(all);
    const act = activeSprint();
    let head;
    if (sp) {
      const label = { active: 'Active', planned: 'Planned' }[sp.state];
      let btns = '';
      if (sp.state === 'planned') {
        btns = `<button class="btn sm" data-act="start-sprint" data-id="${sp.id}" ${act ? 'disabled title="Complete the active sprint first"' : ''}>Start sprint</button>
                <button class="icon-btn sm" data-act="edit-sprint" data-id="${sp.id}" title="Edit sprint" aria-label="Edit sprint">✎</button>
                <button class="icon-btn sm" data-act="delete-sprint" data-id="${sp.id}" title="Delete sprint" aria-label="Delete sprint">🗑</button>`;
      } else {
        btns = `<button class="btn sm" data-act="complete-sprint" data-id="${sp.id}">Complete sprint</button>
                <button class="icon-btn sm" data-act="edit-sprint" data-id="${sp.id}" title="Edit sprint" aria-label="Edit sprint">✎</button>`;
      }
      head = `<div class="bl-head">
        <div class="bl-title"><h3>${esc(sp.name)}</h3><span class="badge ${sp.state}">${label}</span><span class="muted">${fmtDate(sp.start)} – ${fmtDate(sp.end)}</span></div>
        <div class="bl-meta"><span class="pill">${all.length} issue${all.length === 1 ? '' : 's'}</span><span class="pill pts">${pts} pts</span>${btns}</div>
      </div>${sp.goal ? `<p class="goal"><b>Goal:</b> ${esc(sp.goal)}</p>` : ''}`;
    } else {
      head = `<div class="bl-head">
        <div class="bl-title"><h3>Backlog</h3><span class="muted">Ideas and work not yet planned</span></div>
        <div class="bl-meta"><span class="pill">${all.length} issue${all.length === 1 ? '' : 's'}</span><span class="pill pts">${pts} pts</span></div>
      </div>`;
    }
    const sid = sp ? sp.id : '';
    return `<section class="bl-block ${sp ? sp.state : 'backlog'}">
      ${head}
      <div class="bl-list" data-sprint="${sid}" data-droppable="1">
        ${items.length ? items.map(rowHtml).join('') : `<div class="bl-empty">${all.length && filtersActive() ? 'No issues match your filters.' : sp ? 'Drag issues here to plan this sprint.' : 'The backlog is empty — nice!'}</div>`}
      </div>
      <form class="quick-add" data-sprint="${sid}">
        <input placeholder="+ Quick add to ${esc(sp ? sp.name : 'Backlog')} — type a title and press Enter" maxlength="140" aria-label="Quick add issue">
      </form>
    </section>`;
  }

  function renderBacklog(animate) {
    const el = $('#view-backlog');
    const active = S.sprints.filter(s => s.state === 'active');
    const planned = S.sprints.filter(s => s.state === 'planned');
    const closed = S.sprints.filter(s => s.state === 'closed');
    const closedHtml = closed.length ? `<details class="closed"><summary>Completed sprints (${closed.length})</summary>
      ${closed.map(s => {
        const its = S.issues.filter(i => i.sprintId === s.id);
        return `<div class="closed-row"><b>${esc(s.name)}</b><span>${fmtDate(s.start)} – ${fmtDate(s.end)}</span><span>${its.length} issue${its.length === 1 ? '' : 's'} · ${pointsOf(its)} pts delivered</span></div>`;
      }).join('')}</details>` : '';
    el.innerHTML = `
      <div class="page-head">
        <div><h1>Backlog</h1><p class="sub">Plan your sprints. Drag issues between lists, or use the dropdown on each row.</p></div>
        <div class="head-actions">
          <button class="btn" data-act="new-sprint">+ New sprint</button>
          <button class="btn primary" data-act="new-issue" data-sprint="">+ Create issue</button>
        </div>
      </div>
      ${filterBar()}
      <div class="bl">
        ${active.map(sprintBlock).join('')}
        ${planned.map(sprintBlock).join('')}
        ${sprintBlock(null)}
        ${closedHtml}
      </div>`;
    enter(el, animate);
  }

  /* ---------- Dashboard ---------- */
  function burndown(sp) {
    const items = S.issues.filter(i => i.sprintId === sp.id);
    const total = pointsOf(items);
    const n = Math.max(diffDays(sp.start, sp.end), 1);
    const t = today();
    const pts = [];
    for (let d = 0; d <= n; d++) {
      const date = addDays(sp.start, d);
      const ideal = total - total * d / n;
      let actual = null;
      if (date <= t) actual = total - pointsOf(items.filter(i => i.doneAt && i.doneAt <= date));
      pts.push({ date, ideal, actual });
    }
    return { total, n, pts, t };
  }

  function burndownSvg(sp) {
    const b = burndown(sp);
    if (!b.total) return `<div class="chart-empty">Add story points to the sprint's issues to see a burndown chart.</div>`;
    const W = 640, H = 270, L = 40, R = 18, T = 14, B = 34;
    const x = d => L + (W - L - R) * d / b.n;
    const y = v => T + (H - T - B) * (1 - v / b.total);
    let grid = '';
    for (let k = 0; k <= 4; k++) {
      const v = b.total * k / 4;
      grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" class="axis">${Math.round(v)}</text>`;
    }
    const step = Math.ceil(b.n / 7);
    let xl = '';
    b.pts.forEach((p, d) => { if (d % step === 0 || d === b.n) xl += `<text x="${x(d)}" y="${H - 10}" text-anchor="middle" class="axis">${fmtDate(p.date)}</text>`; });
    const ideal = b.pts.map((p, d) => `${d ? 'L' : 'M'}${x(d).toFixed(1)} ${y(p.ideal).toFixed(1)}`).join(' ');
    const act = b.pts.map((p, d) => ({ p, d })).filter(o => o.p.actual != null);
    const actPath = act.map((o, k) => `${k ? 'L' : 'M'}${x(o.d).toFixed(1)} ${y(o.p.actual).toFixed(1)}`).join(' ');
    const area = act.length > 1 ? `${actPath} L${x(act[act.length - 1].d).toFixed(1)} ${y(0)} L${x(act[0].d).toFixed(1)} ${y(0)} Z` : '';
    const dots = act.map((o, k) => `<circle class="dot" cx="${x(o.d).toFixed(1)}" cy="${y(o.p.actual).toFixed(1)}" r="3.6" style="animation-delay:${400 + k * 60}ms"/>`).join('');
    const ti = b.pts.findIndex(p => p.date === b.t);
    const todayLine = ti >= 0 ? `<line x1="${x(ti)}" x2="${x(ti)}" y1="${T}" y2="${H - B}" class="today"/><text x="${x(ti)}" y="${T + 10}" text-anchor="middle" class="axis today-t">today</text>` : '';
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sprint burndown chart">
      <defs><linearGradient id="bdfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c83ff" stop-opacity=".35"/><stop offset="1" stop-color="#7c83ff" stop-opacity="0"/></linearGradient></defs>
      ${grid}${xl}${todayLine}
      <path d="${ideal}" class="ideal"/>
      ${area ? `<path d="${area}" fill="url(#bdfill)" class="area"/>` : ''}
      <path d="${actPath}" class="actual" pathLength="1"/>
      ${dots}
    </svg>`;
  }

  function donutSvg(data, total) {
    const R = 15.9155;
    let off = 0;
    const segs = total ? data.filter(d => d.n > 0).map(d => {
      const len = d.n / total * 100;
      const s = `<circle class="seg" cx="21" cy="21" r="${R}" fill="none" stroke="${d.color}" stroke-width="5" stroke-dasharray="${len.toFixed(2)} ${(100 - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`;
      off += len; return s;
    }).join('') : '';
    return `<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Issues by status">
      <circle cx="21" cy="21" r="${R}" fill="none" class="donut-bg" stroke-width="5"/>
      <g transform="rotate(-90 21 21)">${segs}</g>
      <text x="21" y="20" text-anchor="middle" class="donut-n">${total}</text>
      <text x="21" y="26" text-anchor="middle" class="donut-l">issues</text>
    </svg>`;
  }

  function renderDashboard() {
    const el = $('#view-dashboard');
    const I = S.issues, total = I.length;
    const byStatus = D.STATUSES.map(s => ({ ...s, n: I.filter(i => i.status === s.id).length }));
    const doneN = byStatus.find(s => s.id === 'done').n;
    const inProg = byStatus.filter(s => s.id === 'progress' || s.id === 'review').reduce((a, s) => a + s.n, 0);
    const bugs = I.filter(i => i.type === 'bug' && i.status !== 'done').length;
    const overdue = I.filter(i => i.due && i.status !== 'done' && i.due < today()).length;
    const sp = activeSprint();

    const openByPrio = D.PRIORITIES.map(p => ({ ...p, n: I.filter(i => i.priority === p.id && i.status !== 'done').length }));
    const maxP = Math.max(1, ...openByPrio.map(p => p.n));
    const prioBars = openByPrio.map((p, k) => `<div class="hbar"><span class="hb-l">${prioIcon(p.id)}${p.name}</span>
      <div class="hb-track"><i style="--w:${p.n / maxP * 100}%;--c:${p.color};animation-delay:${k * 80}ms"></i></div><b>${p.n}</b></div>`).join('');

    const people = D.USERS.concat([{ id: null, name: 'Unassigned', color: '#8c93b8' }]).map(u => {
      const mine = I.filter(i => (i.assignee || null) === u.id);
      return { u, open: pointsOf(mine.filter(i => i.status !== 'done')), done: pointsOf(mine.filter(i => i.status === 'done')) };
    }).filter(p => p.open + p.done > 0);
    const maxW = Math.max(1, ...people.map(p => p.open + p.done));
    const workload = people.map((p, k) => `<div class="hbar"><span class="hb-l">${avatar(p.u.id)}${esc(p.u.name.split(' ')[0])}</span>
      <div class="hb-track"><i class="stack" style="--w:${(p.open + p.done) / maxW * 100}%;--d:${p.done / (p.open + p.done) * 100}%;animation-delay:${k * 80}ms"></i></div><b>${p.open + p.done}</b></div>`).join('');

    const legend = byStatus.map(s => `<li><i style="background:${s.color}"></i>${s.name}<b>${s.n}</b></li>`).join('');
    const feed = S.activity.slice(0, 8).map(a => `<li><i></i><span>${esc(a.text)}</span><em>${relTime(a.at)}</em></li>`).join('') || '<li class="muted">Nothing yet.</li>';

    el.innerHTML = `
      <div class="page-head"><div><h1>Dashboard</h1><p class="sub">${esc(S.project.name)} at a glance.</p></div></div>
      <div class="stats">
        <div class="stat s1"><span>Total issues</span><b class="count" data-to="${total}">0</b></div>
        <div class="stat s2"><span>In progress</span><b class="count" data-to="${inProg}">0</b></div>
        <div class="stat s3"><span>Completed</span><b class="count" data-to="${doneN}">0</b><small>${total ? Math.round(doneN / total * 100) : 0}% of all issues</small></div>
        <div class="stat s4"><span>Open bugs</span><b class="count" data-to="${bugs}">0</b><small>${overdue} overdue issue${overdue === 1 ? '' : 's'}</small></div>
      </div>
      <div class="grid2">
        <div class="panel wide">
          <div class="panel-head"><h3>Sprint burndown</h3>${sp ? `<span class="chip">${esc(sp.name)}</span>` : ''}</div>
          ${sp ? burndownSvg(sp) : '<div class="chart-empty">Start a sprint to see its burndown.</div>'}
          ${sp ? `<div class="key-line"><span><i class="k-ideal"></i>Ideal</span><span><i class="k-actual"></i>Remaining points</span></div>` : ''}
        </div>
        <div class="panel">
          <div class="panel-head"><h3>Status</h3></div>
          <div class="donut-wrap">${donutSvg(byStatus, total)}<ul class="legend">${legend}</ul></div>
        </div>
      </div>
      <div class="grid3">
        <div class="panel"><div class="panel-head"><h3>Open issues by priority</h3></div>${prioBars}</div>
        <div class="panel"><div class="panel-head"><h3>Workload</h3><span class="muted small">points · <i class="sw-done"></i>done</span></div>${workload || '<p class="muted">No assigned work yet.</p>'}</div>
        <div class="panel"><div class="panel-head"><h3>Recent activity</h3></div><ul class="feed">${feed}</ul></div>
      </div>`;
    animateCounters(el);
  }

  function animateCounters(root) {
    $$('.count', root).forEach(c => {
      const to = +c.dataset.to || 0;
      if (reduceMotion() || !to) { c.textContent = to; return; }
      const t0 = performance.now(), dur = 800;
      const step = now => {
        const p = Math.min((now - t0) / dur, 1);
        c.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /* ------------------------------------------------------------------ *
   *  Actions on data
   * ------------------------------------------------------------------ */
  function applyStatus(issue, prev) {
    if (issue.status === 'done' && prev !== 'done') issue.doneAt = today();
    if (issue.status !== 'done' && prev === 'done') issue.doneAt = null;
  }

  function createIssue(f) {
    const n = ++S.counter;
    const issue = Object.assign({
      id: uid('i'), num: n, key: `${S.project.key}-${n}`,
      title: '', desc: '', type: 'task', priority: 'medium', status: 'todo',
      assignee: null, points: 0, labels: [], due: '', sprintId: null,
      subtasks: [], comments: [], createdAt: Date.now(), updatedAt: Date.now(), doneAt: null
    }, f);
    issue.order = nextOrder(issue.status);
    if (issue.status === 'done') issue.doneAt = today();
    S.issues.push(issue);
    log(`${issue.key} created`);
    return issue;
  }

  function moveIssue(id, status, ids) {
    const it = getIssue(id); if (!it) return;
    const prev = it.status;
    it.status = status; it.updatedAt = Date.now();
    applyStatus(it, prev);
    ids.forEach((x, k) => { const o = getIssue(x); if (o) o.order = k; });
    if (prev !== status) log(`${it.key} moved to ${statusOf(status).name}`);
    save(); flashId = id; render(false);
    if (status === 'done' && prev !== 'done') {
      celebrateIssue(id);
      toast(`${it.key} is done. Nice work!`);
    }
  }

  function moveToSprint(id, sprintId) {
    const it = getIssue(id); if (!it || (it.sprintId || null) === (sprintId || null)) return;
    it.sprintId = sprintId || null; it.updatedAt = Date.now();
    const sp = sprintId ? getSprint(sprintId) : null;
    log(`${it.key} moved to ${sp ? sp.name : 'Backlog'}`);
    save(); flashId = id; render(false);
    toast(`${it.key} moved to ${sp ? sp.name : 'Backlog'}`);
  }

  function deleteIssue(id) {
    const idx = S.issues.findIndex(i => i.id === id); if (idx < 0) return;
    const [it] = S.issues.splice(idx, 1);
    log(`${it.key} deleted`); save(); render(false);
    toast(`${it.key} deleted`, {
      label: 'Undo', fn: () => {
        S.issues.splice(Math.min(idx, S.issues.length), 0, it);
        log(`${it.key} restored`); save(); flashId = it.id; render(false);
      }
    });
  }

  async function completeSprint(id) {
    const sp = getSprint(id); if (!sp) return;
    const its = S.issues.filter(i => i.sprintId === id);
    const done = its.filter(i => i.status === 'done'), open = its.filter(i => i.status !== 'done');
    const ok = await confirmBox({
      title: `Complete ${sp.name}?`,
      text: `${done.length} finished issue${done.length === 1 ? '' : 's'} will stay in this sprint's history. ${open.length} unfinished issue${open.length === 1 ? '' : 's'} will move back to the backlog.`,
      ok: 'Complete sprint'
    });
    if (!ok) return;
    open.forEach(i => { i.sprintId = null; i.updatedAt = Date.now(); });
    sp.state = 'closed'; sp.closedAt = today();
    log(`${sp.name} completed`); save(); render(true);
    celebrate(innerWidth / 2, innerHeight / 3);
    toast(`${sp.name} completed — ${pointsOf(done)} points delivered`);
  }

  async function deleteSprint(id) {
    const sp = getSprint(id); if (!sp) return;
    const ok = await confirmBox({ title: `Delete ${sp.name}?`, text: 'Its issues will move back to the backlog.', ok: 'Delete sprint', danger: true });
    if (!ok) return;
    S.issues.forEach(i => { if (i.sprintId === id) i.sprintId = null; });
    S.sprints = S.sprints.filter(s => s.id !== id);
    log(`${sp.name} deleted`); save(); render(false);
    toast(`${sp.name} deleted`);
  }

  /* ------------------------------------------------------------------ *
   *  Issue modal (create + edit)
   * ------------------------------------------------------------------ */
  function selectOpts(list, sel) {
    return list.map(o => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
  }

  function openIssue(id, preset = {}) {
    const existing = id ? getIssue(id) : null;
    if (id && !existing) return;
    const sp = activeSprint();
    const d = existing ? clone(existing) : {
      title: '', desc: '', type: preset.type || 'task', priority: 'medium', status: preset.status || 'todo',
      assignee: null, points: 0, labels: [], due: '',
      sprintId: ('sprintId' in preset) ? preset.sprintId : (sp ? sp.id : null),
      subtasks: [], comments: []
    };

    const pointList = [0, 1, 2, 3, 5, 8, 13, 21];
    if (!pointList.includes(d.points)) pointList.push(d.points);
    pointList.sort((a, b) => a - b);
    const sprintOpts = `<option value="">Backlog</option>` + S.sprints
      .filter(s => s.state !== 'closed' || s.id === d.sprintId)
      .map(s => `<option value="${s.id}" ${s.id === d.sprintId ? 'selected' : ''}>${esc(s.name)}${s.state === 'active' ? ' (active)' : ''}</option>`).join('');

    const m = openModal(`
      <div class="modal issue-modal" role="dialog" aria-modal="true" aria-label="${existing ? 'Edit issue' : 'Create issue'}">
        <div class="modal-head">
          <div class="crumb"><span id="crumb-icon">${typeIcon(d.type)}</span><span>${existing ? esc(existing.key) : 'Create issue'}</span></div>
          <button class="icon-btn" data-close aria-label="Close">×</button>
        </div>
        <div class="modal-body">
          <div class="im-main">
            <input id="f-title" class="title-input" placeholder="What needs to be done?" maxlength="140" value="${esc(d.title)}" autocomplete="off">
            <label class="lbl" for="f-desc">Description</label>
            <textarea id="f-desc" rows="5" placeholder="Add more details…">${esc(d.desc)}</textarea>

            <div class="lbl-row"><label class="lbl" for="sub-input">Subtasks</label><span id="sub-progress" class="muted small"></span></div>
            <div id="subtasks"></div>
            <form id="sub-form" class="inline-form"><input id="sub-input" placeholder="Add a subtask and press Enter" maxlength="120" autocomplete="off"><button class="btn sm" type="submit">Add</button></form>

            <label class="lbl" for="cm-input">Comments</label>
            <div id="comments"></div>
            <form id="cm-form" class="cm-form">
              <textarea id="cm-input" rows="2" placeholder="Write a comment… (Ctrl+Enter to post)"></textarea>
              <button class="btn sm primary" type="submit">Comment</button>
            </form>
          </div>
          <aside class="im-side">
            <div class="field"><label for="f-status">Status</label><select id="f-status">${selectOpts(D.STATUSES, d.status)}</select></div>
            <div class="field"><label for="f-assignee">Assignee</label><select id="f-assignee"><option value="">Unassigned</option>${selectOpts(D.USERS, d.assignee)}</select></div>
            <div class="field"><label for="f-type">Type</label><select id="f-type">${selectOpts(D.TYPES, d.type)}</select></div>
            <div class="field"><label for="f-priority">Priority</label><select id="f-priority">${selectOpts(D.PRIORITIES, d.priority)}</select></div>
            <div class="field"><label for="f-points">Story points</label><select id="f-points">${pointList.map(p => `<option value="${p}" ${p === d.points ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
            <div class="field"><label for="f-sprint">Sprint</label><select id="f-sprint">${sprintOpts}</select></div>
            <div class="field"><label for="f-due">Due date</label><input id="f-due" type="date" value="${esc(d.due)}"></div>
            <div class="field"><label for="f-labels">Labels</label><input id="f-labels" placeholder="frontend, urgent" value="${esc(d.labels.join(', '))}"></div>
            ${existing ? `<p class="muted small meta">Created ${relTime(existing.createdAt)}<br>Updated ${relTime(existing.updatedAt)}</p>` : ''}
          </aside>
        </div>
        <div class="modal-foot">
          ${existing ? '<button class="btn danger ghost" data-del>Delete</button>' : ''}
          <span class="spacer"></span>
          <button class="btn" data-close>Cancel</button>
          <button class="btn primary" data-save>${existing ? 'Save changes' : 'Create issue'}</button>
        </div>
      </div>`, { cls: 'issue' });

    const el = m.el;
    const q = s => $(s, el);

    const renderSubs = () => {
      const done = d.subtasks.filter(s => s.done).length;
      q('#sub-progress').textContent = d.subtasks.length ? `${done}/${d.subtasks.length} done` : '';
      q('#subtasks').innerHTML = (d.subtasks.length ? `<div class="sub-bar"><i style="width:${done / d.subtasks.length * 100}%"></i></div>` : '') +
        d.subtasks.map(s => `<div class="sub ${s.done ? 'done' : ''}" data-sid="${s.id}"><label><input type="checkbox" ${s.done ? 'checked' : ''}><span>${esc(s.t)}</span></label><button type="button" class="x" data-del-sub aria-label="Remove subtask">×</button></div>`).join('');
    };
    const renderComments = () => {
      q('#comments').innerHTML = d.comments.length ? d.comments.map(c => `
        <div class="cm" data-cid="${c.id}">${avatar(c.by)}
          <div class="cm-body"><div class="cm-head"><b>${esc(userName(c.by))}</b><span class="muted small">${relTime(c.at)}</span><button type="button" class="x" data-del-cm aria-label="Delete comment">×</button></div>
          <p>${esc(c.text)}</p></div></div>`).join('') : '<p class="muted small">No comments yet.</p>';
    };
    renderSubs(); renderComments();

    q('#f-type').addEventListener('change', e => { q('#crumb-icon').innerHTML = typeIcon(e.target.value); });

    q('#sub-form').addEventListener('submit', e => {
      e.preventDefault();
      const inp = q('#sub-input'), t = inp.value.trim();
      if (!t) return;
      d.subtasks.push({ id: uid('s'), t, done: false });
      inp.value = ''; renderSubs();
    });
    q('#subtasks').addEventListener('change', e => {
      const row = e.target.closest('.sub'); if (!row) return;
      const s = d.subtasks.find(x => x.id === row.dataset.sid);
      if (s) { s.done = e.target.checked; renderSubs(); }
    });
    q('#subtasks').addEventListener('click', e => {
      if (!e.target.closest('[data-del-sub]')) return;
      const row = e.target.closest('.sub');
      d.subtasks = d.subtasks.filter(x => x.id !== row.dataset.sid); renderSubs();
    });

    const postComment = () => {
      const inp = q('#cm-input'), text = inp.value.trim();
      if (!text) return;
      d.comments.push({ id: uid('c'), by: D.USERS[0].id, text, at: Date.now() });
      inp.value = ''; renderComments();
    };
    q('#cm-form').addEventListener('submit', e => { e.preventDefault(); postComment(); });
    q('#comments').addEventListener('click', e => {
      if (!e.target.closest('[data-del-cm]')) return;
      const row = e.target.closest('.cm');
      d.comments = d.comments.filter(c => c.id !== row.dataset.cid); renderComments();
    });

    const doSave = () => {
      if (m.closed) return; // ignore double-clicks while the modal animates out
      const title = q('#f-title').value.trim();
      if (!title) {
        const t = q('#f-title'); t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); t.focus();
        return;
      }
      const f = {
        title,
        desc: q('#f-desc').value.trim(),
        status: q('#f-status').value,
        assignee: q('#f-assignee').value || null,
        type: q('#f-type').value,
        priority: q('#f-priority').value,
        points: +q('#f-points').value || 0,
        sprintId: q('#f-sprint').value || null,
        due: q('#f-due').value || '',
        labels: q('#f-labels').value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 5),
        subtasks: d.subtasks,
        comments: d.comments
      };
      let target, becameDone = false;
      if (existing) {
        const prev = existing.status;
        const prevSprint = existing.sprintId;
        Object.assign(existing, f, { updatedAt: Date.now() });
        if (prev !== f.status) { applyStatus(existing, prev); existing.order = nextOrder(f.status); log(`${existing.key} moved to ${statusOf(f.status).name}`); }
        else if (prevSprint !== f.sprintId) log(`${existing.key} moved to ${f.sprintId ? getSprint(f.sprintId).name : 'Backlog'}`);
        else log(`${existing.key} updated`);
        becameDone = prev !== 'done' && f.status === 'done';
        target = existing;
      } else {
        target = createIssue(f);
        becameDone = f.status === 'done';
      }
      save(); m.close(); flashId = target.id; render(false);
      toast(existing ? `${target.key} saved` : `${target.key} created`);
      if (becameDone) celebrateIssue(target.id);
    };

    q('[data-save]').addEventListener('click', doSave);
    const delBtn = q('[data-del]');
    if (delBtn) delBtn.addEventListener('click', () => { m.close(); deleteIssue(existing.id); });
    el.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (e.target.id === 'cm-input') postComment(); else doSave();
      }
    });
    q('#f-title').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });
    setTimeout(() => q('#f-title').focus(), 60);
  }

  /* ------------------------------------------------------------------ *
   *  Sprint modal (new / edit / start)
   * ------------------------------------------------------------------ */
  function openSprint(id, mode) {
    const sp = id ? getSprint(id) : null;
    const d = sp ? { name: sp.name, goal: sp.goal || '', start: sp.start, end: sp.end } :
      { name: `Sprint ${S.sprints.length + 1}`, goal: '', start: today(), end: addDays(today(), 13) };
    if (mode === 'start') { d.start = today(); if (d.end <= d.start) d.end = addDays(d.start, 13); }
    const titles = { new: 'New sprint', edit: 'Edit sprint', start: 'Start sprint' };
    const m = openModal(`
      <div class="modal small" role="dialog" aria-modal="true">
        <div class="modal-head"><h3>${titles[mode]}</h3><button class="icon-btn" data-close aria-label="Close">×</button></div>
        <form class="modal-body single sprint-form" id="sp-form" novalidate>
          <div class="field"><label for="sp-name">Sprint name</label><input id="sp-name" value="${esc(d.name)}" maxlength="40" required></div>
          <div class="field"><label for="sp-goal">Goal <span class="muted">(optional)</span></label><textarea id="sp-goal" rows="2" maxlength="160" placeholder="What should this sprint achieve?">${esc(d.goal)}</textarea></div>
          <div class="two">
            <div class="field"><label for="sp-start">Start</label><input id="sp-start" type="date" value="${esc(d.start)}"></div>
            <div class="field"><label for="sp-end">End</label><input id="sp-end" type="date" value="${esc(d.end)}"></div>
          </div>
          <p class="err" id="sp-err" hidden></p>
        </form>
        <div class="modal-foot"><span class="spacer"></span>
          <button class="btn" data-close>Cancel</button>
          <button class="btn primary" data-ok>${mode === 'start' ? 'Start sprint' : 'Save'}</button>
        </div>
      </div>`);
    const q = s => $(s, m.el);
    const fail = msg => { const e = q('#sp-err'); e.textContent = msg; e.hidden = false; };
    const submit = () => {
      if (m.closed) return;
      const name = q('#sp-name').value.trim(), start = q('#sp-start').value, end = q('#sp-end').value;
      if (!name) return fail('Please give the sprint a name.');
      if (!start || !end) return fail('Please pick a start and end date.');
      if (end <= start) return fail('The end date must be after the start date.');
      const goal = q('#sp-goal').value.trim();
      if (mode === 'new') {
        S.sprints.push({ id: uid('s'), name, goal, start, end, state: 'planned' });
        log(`${name} created`);
      } else {
        if (mode === 'start' && activeSprint()) return fail('Another sprint is already active.');
        Object.assign(sp, { name, goal, start, end });
        if (mode === 'start') { sp.state = 'active'; log(`${name} started`); } else log(`${name} updated`);
      }
      save(); m.close();
      if (mode === 'start') { view = 'board'; try { localStorage.setItem(VIEW_KEY, view); } catch (e) {} render(true); celebrate(innerWidth / 2, 140); toast(`${name} started. Let's go!`); }
      else { render(false); toast(`${name} saved`); }
    };
    q('[data-ok]').addEventListener('click', submit);
    q('#sp-form').addEventListener('submit', e => { e.preventDefault(); submit(); });
    setTimeout(() => q('#sp-name').select(), 60);
  }

  /* ------------------------------------------------------------------ *
   *  Backup: export / import / reset
   * ------------------------------------------------------------------ */
  function exportData() {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sprintnest-backup-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast('Backup downloaded');
  }

  async function importData(file) {
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.issues) || !Array.isArray(data.sprints)) throw new Error('shape');
      const ok = await confirmBox({ title: 'Replace current data?', text: `This will replace everything with the backup (${data.issues.length} issues, ${data.sprints.length} sprints).`, ok: 'Import', danger: true });
      if (!ok) return;
      S = normalize(data); save(); render(true); toast('Backup imported');
    } catch (e) { toast('That file is not a valid SprintNest backup.'); }
  }

  async function resetData() {
    const ok = await confirmBox({ title: 'Reset to demo data?', text: 'All your issues and sprints will be replaced with the sample project.', ok: 'Reset', danger: true });
    if (!ok) return;
    S = D.makeSeed(); filters.q = ''; filters.assignees.clear(); filters.type = ''; filters.priority = '';
    $('#search').value = ''; save(); render(true); toast('Demo data restored');
  }

  /* ------------------------------------------------------------------ *
   *  Events
   * ------------------------------------------------------------------ */
  function setView(v) {
    view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch (e) {}
    $('#content').scrollTop = 0;
    render(true);
  }

  function handleAct(a) {
    const id = a.dataset.id;
    switch (a.dataset.act) {
      case 'goto': setView(a.dataset.view); break;
      case 'new-issue': {
        const preset = { status: a.dataset.status || 'todo' };
        if ('sprint' in a.dataset) preset.sprintId = a.dataset.sprint || null;
        openIssue(null, preset); break;
      }
      case 'complete-sprint': completeSprint(id); break;
      case 'start-sprint':
        if (activeSprint()) { toast('Complete the active sprint first.'); break; }
        openSprint(id, 'start'); break;
      case 'new-sprint': openSprint(null, 'new'); break;
      case 'edit-sprint': openSprint(id, 'edit'); break;
      case 'delete-sprint': deleteSprint(id); break;
      case 'toggle-assignee':
        if (filters.assignees.has(id)) filters.assignees.delete(id); else filters.assignees.add(id);
        render(false); break;
      case 'clear-filters':
        filters.q = ''; filters.assignees.clear(); filters.type = ''; filters.priority = '';
        $('#search').value = ''; render(false); break;
      case 'theme':
        S.theme = S.theme === 'dark' ? 'light' : 'dark'; save(); render(false); break;
      case 'export': exportData(); break;
      case 'import': $('#import-file').click(); break;
      case 'reset': resetData(); break;
    }
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (a) { if (!a.disabled) handleAct(a); return; }
    const item = e.target.closest('.card, .row');
    if (item && !e.target.closest('select, input, button, a')) openIssue(item.dataset.id);
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-filter]')) { filters[t.dataset.filter] = t.value; render(false); }
    else if (t.matches('.row-move')) moveToSprint(t.dataset.id, t.value || null);
    else if (t.id === 'import-file' && t.files[0]) { importData(t.files[0]); t.value = ''; }
  });

  document.addEventListener('submit', e => {
    const f = e.target.closest('.quick-add');
    if (!f) return;
    e.preventDefault();
    const inp = $('input', f), title = inp.value.trim();
    if (!title) return;
    const sid = f.dataset.sprint || null;
    const it = createIssue({ title, sprintId: sid });
    save(); flashId = it.id; render(false);
    toast(`${it.key} created`);
    const again = document.querySelector(`.quick-add[data-sprint="${sid || ''}"] input`);
    if (again) again.focus();
  });

  $('#search').addEventListener('input', e => { filters.q = e.target.value; render(false); });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (modalStack.length) { modalStack[modalStack.length - 1].close(false); return; }
      if (document.activeElement === $('#search')) { $('#search').blur(); }
      return;
    }
    if (modalStack.length || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable) return;
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('card')) { openIssue(e.target.dataset.id); return; }
    switch (e.key.toLowerCase()) {
      case 'c': e.preventDefault(); openIssue(null, view === 'backlog' ? { sprintId: null } : {}); break;
      case '/': e.preventDefault(); $('#search').focus(); break;
      case '1': setView('board'); break;
      case '2': setView('backlog'); break;
      case '3': setView('dashboard'); break;
      case 't': S.theme = S.theme === 'dark' ? 'light' : 'dark'; save(); render(false); break;
    }
  });

  /* ---------- Drag and drop (board columns + backlog lists) ---------- */
  let dragId = null;
  const ph = document.createElement('div');
  ph.className = 'ph';

  function afterElement(list, y) {
    let best = null, off = -Infinity;
    list.querySelectorAll('.card:not(.dragging)').forEach(c => {
      const b = c.getBoundingClientRect();
      const o = y - b.top - b.height / 2;
      if (o < 0 && o > off) { off = o; best = c; }
    });
    return best;
  }
  function markOver(el) {
    $$('.over').forEach(x => { if (x !== el) x.classList.remove('over'); });
    if (el) el.classList.add('over');
  }
  function cleanupDrag() {
    dragId = null; ph.remove();
    $$('.dragging').forEach(x => x.classList.remove('dragging'));
    $$('.over').forEach(x => x.classList.remove('over'));
  }

  document.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('.card, .row');
    if (!el) return;
    dragId = el.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragId); } catch (err) {}
    ph.style.height = el.offsetHeight + 'px';
    setTimeout(() => el.classList.add('dragging'), 0);
  });

  document.addEventListener('dragover', e => {
    if (!dragId) return;
    const list = e.target.closest && e.target.closest('.col-list');
    if (list) {
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      markOver(list.parentElement);
      const after = afterElement(list, e.clientY);
      if (after) { if (ph.nextElementSibling !== after || ph.parentNode !== list) list.insertBefore(ph, after); }
      else if (list.lastElementChild !== ph) list.appendChild(ph);
      return;
    }
    const bl = e.target.closest && e.target.closest('.bl-list');
    if (bl && bl.dataset.droppable === '1') { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; markOver(bl); }
  });

  document.addEventListener('dragleave', e => {
    if (dragId && !e.relatedTarget) { $$('.over').forEach(x => x.classList.remove('over')); ph.remove(); }
  });

  document.addEventListener('drop', e => {
    if (!dragId) return;
    const list = e.target.closest && e.target.closest('.col-list');
    if (list) {
      e.preventDefault();
      const status = list.dataset.status, ids = [];
      let placed = false;
      Array.from(list.children).forEach(n => {
        if (n === ph) { ids.push(dragId); placed = true; }
        else if (n.classList.contains('card') && n.dataset.id !== dragId) ids.push(n.dataset.id);
      });
      if (!placed) ids.push(dragId);
      const id = dragId; cleanupDrag(); moveIssue(id, status, ids);
      return;
    }
    const bl = e.target.closest && e.target.closest('.bl-list');
    if (bl && bl.dataset.droppable === '1') {
      e.preventDefault();
      const id = dragId; cleanupDrag(); moveToSprint(id, bl.dataset.sprint || null);
    }
  });
  document.addEventListener('dragend', cleanupDrag);

  /* ------------------------------------------------------------------ *
   *  Boot
   * ------------------------------------------------------------------ */
  render(true);
})();
