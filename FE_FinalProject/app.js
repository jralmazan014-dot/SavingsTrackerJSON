const root = document.getElementById('root');
let CURRENT = { path: '/dashboard', params: new URLSearchParams() };

function parseHash() {
  const raw = location.hash.slice(1) || '/dashboard';
  const [path, query] = raw.split('?');
  return { path: path || '/dashboard', params: new URLSearchParams(query || '') };
}
function go(hash) { if (location.hash === hash) renderRoute(true); else location.hash = hash; }

function closeModals() {
  document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove());
  document.body.classList.remove('modal-open');
  document.body.style.removeProperty('overflow');
  document.body.style.removeProperty('padding-right');
}

function draw(html, title) {
  closeModals();
  document.body.className = 'app';
  document.title = title + ' \u00b7 Savings Tracker';
  root.innerHTML = html;
}

/* Draws the page for the current hash. fetchData = true when the person just arrived (not after a button press). */
function renderRoute(fetchData) {
  const { path, params } = parseHash();
  CURRENT = { path, params };
  const scrollId = UI.scrollTo || params.get('scroll');
  UI.scrollTo = null;
  let m;

  if (path === '/' || path === '/dashboard') {
    const hp = HIST_PERIODS.includes(params.get('hp')) ? params.get('hp') : 'all';
    draw(viewDashboard(hp), 'Dashboard');
    bindDashboard();
    applyMissionFilter();
    if (fetchData) refreshMissions();
  } else if ((m = /^\/transactions\/(\d+)\/edit$/.exec(path))) {
    const tx = getOwned('transactions', m[1]);
    if (!tx || tx.goal_id) { flash("Goal payments can't be edited. Use Undo in the Achieved section instead.", 'info'); go('#/dashboard'); return; }
    draw(viewEdit('transaction', tx), 'Edit Transaction');
  } else if ((m = /^\/goals\/(\d+)\/edit$/.exec(path))) {
    const goal = getOwned('goals', m[1]);
    if (!goal) { go('#/dashboard'); return; }
    draw(viewEdit('goal', goal), 'Edit Goal');
  } else { location.hash = '#/dashboard'; return; }

  if (scrollId && document.getElementById(scrollId)) document.getElementById(scrollId).scrollIntoView();
  else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => renderRoute(true));

/* ---------- missions: load the todos from JSONPlaceholder, then redraw only the missions area ---------- */
function redrawMissions() {
  const area = document.getElementById('mission-area');
  if (!area || CURRENT.path !== '/dashboard') return;
  area.innerHTML = missionsAreaHtml();
  const greet = document.getElementById('greet');
  if (greet) greet.innerHTML = greetHtml();
  applyMissionFilter();
}
async function refreshMissions() {
  UI.msStatus = 'loading';
  redrawMissions();
  await syncMissionsFromApi();
  redrawMissions();
}

function applyMissionFilter() {
  const q = UI.msSearch.trim().toLowerCase(), filter = UI.msFilter;
  let visible = 0;
  document.querySelectorAll('.mission-card').forEach((el) => {
    const show = (!q || el.dataset.text.includes(q)) && (filter === 'all' || filter === el.dataset.status);
    el.classList.toggle('d-none', !show);
    if (show) visible++;
  });
  const none = document.getElementById('ms-nomatch');
  if (none) none.classList.toggle('d-none', !((q || filter !== 'all') && visible === 0 && document.querySelector('.mission-card')));
}

/* Task details: GET /todos/:id (shows loading and error messages). */
async function openTodoDetails(missionId, todoId) {
  const mission = findMission(missionId), todo = mission ? mission.todos.find((t) => t.id === todoId) : null;
  const body = document.getElementById('todo-detail-body'), modalEl = document.getElementById('todoModal');
  if (!todo || !body) return;
  const row = (k, v) => '<tr><th>' + k + '</th><td>' + v + '</td></tr>';
  const local = '<div class="detail-section">In your savings tracker</div><table class="detail-table">' +
    row('Task', esc(todo.task)) + row('Mission', esc(mission.title)) + row('XP', '+' + todo.xp) + row('Status', todo.completed ? 'Done' : 'Open') + '</table>';
  body.innerHTML = '<div class="api-status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Loading details...</div>' + local;
  if (window.bootstrap) bootstrap.Modal.getOrCreateInstance(modalEl).show();
  if (!isServerTodo(todo)) {
    body.innerHTML = '<p class="small text-muted">This task was created in this app, so JSONPlaceholder has no record of it.</p>' + local;
    return;
  }
  try {
    const record = await Api.getTodo(todo.todo_id);
    body.innerHTML = '<div class="detail-section">Original record from JSONPlaceholder (GET /todos/' + record.id + ')</div><table class="detail-table">' +
      row('Todo id', record.id) + row('Original title', esc(record.title)) + row('Completed on the server', record.completed ? 'Yes' : 'No') +
      row('User id', record.userId) + '</table>' + local;
  } catch (err) {
    body.innerHTML = '<div class="alert alert-warning py-2">Could not load the details: ' + esc(err.message) + '</div>' + local;
  }
}

/* ---------- form validation with clear messages (no page reload) ---------- */
function clearErrors(form) {
  form.querySelectorAll('.field-error').forEach((e) => e.remove());
  form.querySelectorAll('.is-invalid-field').forEach((e) => e.classList.remove('is-invalid-field'));
}
function showError(input, message) {
  input.classList.add('is-invalid-field');
  const div = document.createElement('div');
  div.className = 'field-error'; div.setAttribute('role', 'alert'); div.textContent = message;
  input.insertAdjacentElement('afterend', div);
}
function validateForm(form) {
  clearErrors(form);
  let firstBad = null;
  form.querySelectorAll('input, select, textarea').forEach((el) => {
    if (!el.name || el.disabled || el.type === 'hidden' || el.type === 'checkbox') return;
    const label = el.dataset.label || el.placeholder || 'This field';
    const value = el.value.trim();
    let message = '';
    if (el.required && !value) message = label + ' is required.';
    else if (value && el.minLength > 0 && value.length < el.minLength) message = label + ' must be at least ' + el.minLength + ' characters.';
    else if (value && el.type === 'number' && el.min !== '' && Number(value) < Number(el.min))
      message = Number(el.min) > 0 ? label + ' must be greater than 0.' : label + ' must be ' + el.min + ' or more.';
    else if (value && el.type === 'number' && el.max && Number(value) > Number(el.max)) message = label + ' cannot be more than ' + el.max + '.';
    if (message) { showError(el, message); firstBad = firstBad || el; }
  });
  if (firstBad) firstBad.focus();
  return !firstBad;
}

async function runAction(name, values, ctx, buttons) {
  (buttons || []).forEach((b) => { b.disabled = true; });
  let result;
  try { result = await Actions[name](values, ctx); }
  catch (err) { console.error(err); flash('Something went wrong: ' + err.message, 'danger'); result = { stay: true }; }
  (buttons || []).forEach((b) => { b.disabled = false; });
  if (!result) return;
  if (result.go) go(result.go);
  else { UI.scrollTo = result.scroll || null; renderRoute(false); }
}

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form');
  if (!form || !form.dataset.action || !Actions[form.dataset.action]) return;
  e.preventDefault();
  if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) return;
  if (!validateForm(form)) return;
  const fd = new FormData(form), values = {}, multi = {};
  for (const [k, v] of fd.entries()) { values[k] = v; (multi[k] = multi[k] || []).push(v); }
  runAction(form.dataset.action, values, { id: form.dataset.id, todo: form.dataset.todo, multi }, Array.from(form.querySelectorAll('button')));
});

/* clear a field's error as soon as the person edits it; live search */
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.classList && el.classList.contains('is-invalid-field')) {
    el.classList.remove('is-invalid-field');
    const next = el.nextElementSibling;
    if (next && next.classList.contains('field-error')) next.remove();
  }
  if (el.id === 'ms-search') { UI.msSearch = el.value; applyMissionFilter(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'ms-filter') { UI.msFilter = e.target.value; applyMissionFilter(); }
});

/* ---------- clicks (buttons that are not forms) ---------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-click], .left-toggle, #hist-more');
  if (!el) return;
  if (el.classList.contains('left-toggle')) { el.closest('.goal-item').querySelector('.left-info').classList.toggle('d-none'); return; }
  if (el.id === 'hist-more') {
    const open = el.textContent === el.dataset.less;
    document.querySelectorAll('.hist-extra').forEach((r) => r.classList.toggle('d-none', open));
    el.textContent = open ? el.dataset.more : el.dataset.less;
    return;
  }
  const act = el.dataset.click;
  if (act === 'toggleTodo') runAction('toggleTodo', {}, { id: el.dataset.id, todo: el.dataset.todo, multi: {} }, [el]);
  else if (act === 'todoDetails') openTodoDetails(el.dataset.id, el.dataset.todo);
  else if (act === 'loadMissions') refreshMissions();
});

/* ---------- dashboard behaviour (hide total, account / pool / task / progress modals) ---------- */
function bindDashboard() {
  const amt = document.getElementById('total-amount'), eye = document.getElementById('toggle-total');
  let hidden = false;
  try { hidden = localStorage.getItem('hideTotal') === '1'; } catch (err) { /* ignore */ }
  const applyHidden = (h) => {
    amt.textContent = h ? currencySymbol() + ' \u2022\u2022\u2022\u2022\u2022\u2022' : amt.dataset.text;
    document.getElementById('eye-use').setAttribute('href', h ? '#i-eye-off' : '#i-eye');
  };
  applyHidden(hidden);
  eye.addEventListener('click', () => {
    hidden = !hidden; applyHidden(hidden);
    try { localStorage.setItem('hideTotal', hidden ? '1' : '0'); } catch (err) { /* ignore */ }
  });

  document.getElementById('txModal').addEventListener('show.bs.modal', (e) => {      // account modal
    const b = e.relatedTarget; if (!b) return;
    document.getElementById('tx-title').textContent = 'Edit ' + b.dataset.name;
    ['txForm', 'renameForm', 'deleteForm'].forEach((id) => { document.getElementById(id).dataset.id = b.dataset.id; });
    document.getElementById('rename-input').value = b.dataset.name;
    document.getElementById('txForm').reset();
    clearErrors(document.getElementById('txForm'));
  });

  document.getElementById('todoEditModal').addEventListener('show.bs.modal', (e) => {   // edit task modal
    const b = e.relatedTarget; if (!b) return;
    const form = document.getElementById('todoEditForm');
    form.dataset.id = b.dataset.id; form.dataset.todo = b.dataset.todo;
    document.getElementById('todo-edit-task').value = b.dataset.task;
    document.getElementById('todo-edit-xp').value = b.dataset.xp;
    clearErrors(form);
  });

  document.getElementById('missionEditModal').addEventListener('show.bs.modal', (e) => {   // edit mission modal
    const b = e.relatedTarget; if (!b) return;
    const form = document.getElementById('missionEditForm');
    form.dataset.id = b.dataset.id;
    document.getElementById('me-title').value = b.dataset.title; document.getElementById('me-category').value = b.dataset.category;
    document.getElementById('me-unit').value = b.dataset.unit; document.getElementById('me-target').value = b.dataset.target;
    document.getElementById('me-xp').value = b.dataset.xp;
    clearErrors(form);
  });

  document.getElementById('progressModal').addEventListener('show.bs.modal', (e) => {   // update progress modal
    const b = e.relatedTarget; if (!b) return;
    const form = document.getElementById('progressForm');
    form.dataset.id = b.dataset.id;
    document.getElementById('progress-title').textContent = b.dataset.title;
    document.getElementById('progress-unit').textContent = b.dataset.unit;
    document.getElementById('progress-current').value = b.dataset.current;
    clearErrors(form);
  });

  const form = document.getElementById('poolForm'), modal = document.getElementById('poolModal');   // pool modal
  const checks = Array.from(form.querySelectorAll('.pool-check')), submit = document.getElementById('pool-submit'), sumEl = document.getElementById('pool-sum');
  let left = 0;
  const row = (c) => c.closest('.pool-row'), amtOf = (c) => row(c).querySelector('.pool-amt');
  const otherTotal = (except) => checks.reduce((t, c) => t + (c !== except && c.checked ? parseFloat(amtOf(c).value) || 0 : 0), 0);
  function update() {
    let sum = 0, n = 0;
    checks.forEach((c) => {
      const a = amtOf(c);
      a.disabled = !c.checked; row(c).querySelector('.pool-max').disabled = !c.checked;
      if (c.checked) { n++; sum += parseFloat(a.value) || 0; } else a.value = '';
    });
    if (!sumEl) return;
    const ok = n > 0 && sum > 0 && sum <= left + 0.005;
    sumEl.textContent = n ? 'Pooling ' + peso(sum) + ' of ' + peso(left) + ' needed' : '';
    sumEl.className = 'small fw-semibold mt-3 ' + (ok ? 'text-success' : 'text-danger');
    submit.disabled = !ok;
  }
  checks.forEach((c) => {
    c.addEventListener('change', () => { if (c.checked) amtOf(c).focus(); update(); });
    amtOf(c).addEventListener('input', update);
    row(c).querySelector('.pool-max').addEventListener('click', () => {
      const room = Math.max(0, left - otherTotal(c));
      amtOf(c).value = Math.min(room, parseFloat(c.dataset.balance)).toFixed(2); update();
    });
  });
  modal.addEventListener('show.bs.modal', (e) => {
    const b = e.relatedTarget; if (!b) return;
    left = parseFloat(b.dataset.left);
    form.dataset.id = b.dataset.id;
    document.getElementById('pool-name').textContent = b.dataset.name;
    const t = document.getElementById('pool-left'); if (t) t.textContent = peso(left);
    checks.forEach((c) => { c.checked = false; }); update(); clearErrors(form);
  });
}

/* ---------- start ---------- */
root.innerHTML = '<p class="p-4 text-center text-muted">Loading your savings tracker...</p>';
initData().then(() => renderRoute(true));
