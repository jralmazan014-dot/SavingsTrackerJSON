const UI = {
  flashes: [],
  msStatus: 'idle',
  msMessage: '',
  msSearch: '',
  msFilter: 'all'
};
function flash(message, category) { UI.flashes.push([category || 'info', message]); }

const opt = (value, label, selected) => '<option value="' + esc(value) + '"' + (selected ? ' selected' : '') + '>' + esc(label) + '</option>';
const flashHtml = () => UI.flashes.splice(0).map(([cat, msg]) =>
  '<div class="alert alert-' + esc(cat) + ' alert-dismissible fade show">' + esc(msg) +
  '<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>').join('');

/* ---------- layout: header + nav + main + footer ---------- */
function appLayout(active, inner) {
  const tab = (route, label) => '<a href="#/' + route + '" class="' + (active === route ? 'active' : '') + '">' + label + '</a>';
  return '<header class="app-topbar"><nav class="app-tabs container app-container" aria-label="Main menu">' +
      '<span class="app-brand">Savings Tracker</span>' + tab('dashboard', 'Dashboard') + '</nav></header>' +
    '<div class="app-bg"><span class="blob blob-main"></span><span class="blob c1"></span><span class="blob c2"></span><span class="blob c3"></span>' +
      '<div class="app-greet" id="greet">' + greetHtml() + '</div></div>' +
    '<main class="container app-container app-main pb-4">' + flashHtml() + inner + '</main>' + footerHtml();
}
function footerHtml() {
  return '<footer class="app-footer">Savings Tracker &middot; PBDIT12 Frontend Web Development Final Project &middot; ' +
    'Missions from <a href="https://jsonplaceholder.typicode.com" target="_blank" rel="noopener">JSONPlaceholder</a></footer>';
}

/* ---------- edit pages (transaction / goal) ---------- */
function viewEdit(what, item) {
  let fields;
  if (what === 'transaction') {
    fields =
      '<label class="form-label">Account</label><select name="account_id" class="form-select mb-3">' +
        userAccounts(currentUser().id).map((a) => opt(a.id, a.name, a.id === item.account_id)).join('') + '</select>' +
      '<label class="form-label">Type</label><select name="kind" class="form-select mb-3">' +
        opt('deposit', 'Deposit (+)', item.kind === 'deposit') + opt('withdraw', 'Withdraw (\u2212)', item.kind === 'withdraw') + '</select>' +
      '<label class="form-label">Category</label><select name="category" class="form-select mb-3">' +
        Object.entries(CATEGORIES).map(([k, v]) => opt(k, v, k === item.category)).join('') + '</select>' +
      '<label class="form-label">Amount (' + esc(currencySymbol()) + ')</label>' +
      '<input name="amount" type="number" step="0.01" min="0.01" class="form-control mb-3" value="' + esc(item.amount) + '" required data-label="Amount">' +
      '<label class="form-label">Note</label><input name="note" class="form-control mb-3" value="' + esc(item.note) + '" placeholder="Note">';
  } else {
    fields =
      '<label class="form-label">Goal name</label><input name="name" class="form-control mb-3" value="' + esc(item.name) + '" required data-label="Goal name">' +
      '<label class="form-label">Goal price (' + esc(currencySymbol()) + ')</label>' +
      '<input name="target" type="number" step="0.01" min="0.01" class="form-control mb-3" value="' + esc(item.target) + '" required data-label="Goal price">';
  }
  return appLayout('dashboard',
    '<div class="card shadow-sm mx-auto" style="max-width: 480px;"><div class="card-body">' +
    '<h5 class="card-title">Edit ' + (what === 'transaction' ? 'Transaction' : 'Goal') + '</h5>' +
    '<form data-action="' + (what === 'transaction' ? 'editTransaction' : 'editGoal') + '" data-id="' + item.id + '" novalidate>' + fields +
    '<button class="btn btn-success">Save Changes</button> <a class="btn btn-light" href="#/dashboard">Cancel</a></form></div></div>');
}

/* ---------- dashboard ---------- */
function goalsAreaHtml() {
  const uid = currentUser().id;
  const active = [], achieved = [];
  mine('goals', uid).sort((a, b) => a.id - b.id).forEach((gl) => {
    if (gl.achieved) {
      const parts = goalParts(gl.id);
      achieved.push(Object.assign({}, gl, { parts, spent: round2(parts.reduce((s, p) => s + p.amount, 0)) }));
    } else {
      const pooled = goalPooled(gl.id);
      active.push(Object.assign({}, gl, { pooled, pct: Math.round(Math.max(0, Math.min(100, pooled / gl.target * 100))),
                                           left: round2(gl.target - pooled) }));
    }
  });
  achieved.sort((a, b) => ((b.achieved_at || '') > (a.achieved_at || '') ? 1 : -1));

  const goalItem = (g) =>
    '<div class="mb-4 goal-item"><div class="d-flex flex-wrap justify-content-between align-items-center gap-1"><strong>' + esc(g.name) + '</strong>' +
      '<button type="button" class="left-toggle" title="Click to see how much is left">' + peso(g.pooled) + ' / ' + peso(g.target) + '</button></div>' +
      '<div class="progress my-2"><div class="progress-bar" style="width: ' + g.pct + '%">' + g.pct + '%</div></div>' +
      '<div class="left-info d-none small fw-semibold text-danger">Left to reach: ' + peso(g.left) + '</div>' +
      '<div class="goal-actions d-flex flex-wrap gap-2 mt-2">' +
        '<button type="button" class="btn btn-sm btn-success" data-bs-toggle="modal" data-bs-target="#poolModal" data-id="' + g.id + '" data-name="' + esc(g.name) + '" data-left="' + g.left + '">Pool Money</button>' +
        '<a class="btn btn-sm btn-outline-success" href="#/goals/' + g.id + '/edit">Edit</a>' +
        (g.pooled > 0 ? '<form class="d-flex" data-action="releaseGoal" data-id="' + g.id + '" data-confirm="Return the pooled money to your accounts?"><button class="btn btn-sm btn-outline-secondary">Return Money</button></form>' : '') +
        '<form class="d-flex" data-action="deleteGoal" data-id="' + g.id + '" data-confirm="Delete this goal? Money already pooled goes back to your accounts."><button class="btn btn-sm btn-outline-danger">Delete</button></form>' +
      '</div></div>';

  const achievedItem = (g) =>
    '<div class="achieved-item d-flex flex-wrap justify-content-between align-items-center gap-2"><div><strong>' + esc(g.name) + '</strong>' +
      '<div class="small text-muted">' + esc(fmtDate(g.achieved_at)) + ' &middot; Paid ' + peso(g.spent) + '</div>' +
      '<div class="small text-muted">From: ' + (g.parts.map((p) => (p.type ? icon(ACCOUNT_ICONS[p.type], 'sm') : '') + ' ' + esc(p.name) + ' ' + peso(p.amount)).join(' &middot; ')) + '</div></div>' +
      '<div class="d-flex gap-2">' +
        '<form data-action="unachieveGoal" data-id="' + g.id + '" data-confirm="Undo? The money will go back to the accounts it came from."><button class="btn btn-sm btn-outline-success">Undo</button></form>' +
        '<form data-action="deleteGoal" data-id="' + g.id + '" data-confirm="Delete this achieved goal? Its payment stays in your history."><button class="btn btn-sm btn-outline-danger">Delete</button></form>' +
      '</div></div>';

  return '<section class="card shadow-sm mb-4" id="goals"><div class="card-body">' +
    '<div class="d-flex justify-content-between align-items-center mb-3"><h5 class="card-title mb-0">Savings Goals</h5>' +
      '<button class="btn btn-sm btn-success" data-bs-toggle="collapse" data-bs-target="#goalForm">+ Add Goal</button></div>' +
    '<form id="goalForm" class="collapse ' + (active.length ? '' : 'show') + ' row g-2 mb-3" data-action="addGoal" novalidate>' +
      '<div class="col-12 col-md-5"><input name="name" class="form-control" placeholder="Goal name (e.g., New Laptop)" required data-label="Goal name"></div>' +
      '<div class="col-12 col-md-4"><input name="target" type="number" step="0.01" min="0.01" class="form-control" placeholder="Goal price (' + esc(currencySymbol()) + ')" required data-label="Goal price"></div>' +
      '<div class="col-12 col-md-3"><button class="btn btn-success w-100">Create Goal</button></div></form>' +
    (!active.length ? '<p class="text-muted mb-0">' + (achieved.length ? 'No active goals. Add a new one above!' : 'No goals yet. Create your first goal above!') + '</p>' : '') +
    active.map(goalItem).join('') + '</div></section>' +
    '<section class="card shadow-sm mb-4" id="achieved"><div class="card-body"><h5 class="card-title">Achieved Goals</h5>' +
    (!achieved.length ? '<p class="text-muted mb-0">Nothing here yet. A goal moves here automatically once you have pooled its full price.</p>' : '') +
    achieved.map(achievedItem).join('') + '</div></section>';
}

/* ---------- missions: JSON todos with XP, progress bars and unlocking ---------- */
const STATUS_LABELS = { in_progress: 'In progress', completed: 'Completed', locked: 'Locked' };
const STATUS_BADGES = { in_progress: 'bg-primary-subtle text-primary-emphasis', completed: 'bg-success', locked: 'bg-secondary' };

function metricText(m, value) {
  const n = Number(value).toLocaleString('en-US');
  if (m.metric.unit === 'PHP') return currencySymbol() + n;
  if (m.metric.unit === 'PHP/mo') return currencySymbol() + n + '/mo';
  if (m.metric.unit === 'tasks' && Number(value) === 1) return '1 task';
  return n + ' ' + m.metric.unit;
}

function greetHtml() {
  const p = DB.userProfile;
  return '<p class="hi-small">' + p.totalXp.toLocaleString('en-US') + ' XP earned</p><h1 class="hi-name">Level ' + p.level + '</h1>';
}

function missionsStatusHtml() {
  if (UI.msStatus === 'loading') {
    return '<div class="api-status"><span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Loading missions from JSONPlaceholder...</div>';
  }
  if (UI.msStatus === 'error') {
    return '<div class="alert alert-warning py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">' +
      '<span>Could not load the missions from JSONPlaceholder: ' + esc(UI.msMessage) + ' Missions already saved in this browser are still shown.</span>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" data-click="loadMissions">Try again</button></div>';
  }
  if (UI.msStatus === 'ok') return '<div class="small text-muted mb-2">' + esc(UI.msMessage) + '</div>';
  return '';
}

function missionCardHtml(m, index) {
  const locked = m.status === 'locked';
  const pct = Math.max(0, Math.min(100, Math.round(m.metric.current / m.metric.target * 100)));
  const done = m.todos.filter((t) => t.completed).length;
  const taskPct = m.todos.length ? Math.round(done / m.todos.length * 100) : 0;
  const before = DB.missions.filter((x, i) => i < index);
  const blocker = before[before.length - 1];                 // the mission right before this one
  const off = locked ? ' disabled' : '';
  const todoRow = (t) =>
    '<div class="todo-row d-flex align-items-center gap-2">' +
      '<input type="checkbox" class="form-check-input todo-check" id="chk-' + esc(t.id) + '" data-click="toggleTodo" data-id="' + esc(m.id) + '" data-todo="' + esc(t.id) + '"' + (t.completed ? ' checked' : '') + off + ' aria-label="Mark done">' +
      '<button type="button" class="goal-link flex-fill' + (t.completed ? ' ms-done' : '') + '" data-click="todoDetails" data-id="' + esc(m.id) + '" data-todo="' + esc(t.id) + '" title="View details"><strong>' + esc(t.task) + '</strong></button>' +
      '<span class="badge xp-badge">+' + t.xp + ' XP</span>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" data-bs-toggle="modal" data-bs-target="#todoEditModal" data-id="' + esc(m.id) + '" data-todo="' + esc(t.id) + '" data-task="' + esc(t.task) + '" data-xp="' + t.xp + '"' + off + '>Edit</button>' +
      '<form data-action="deleteTodo" data-id="' + esc(m.id) + '" data-todo="' + esc(t.id) + '" data-confirm="Delete this task?"><button class="btn btn-sm btn-outline-danger"' + off + '>Delete</button></form></div>';
  const text = (m.title + ' ' + m.category + ' ' + m.todos.map((t) => t.task).join(' ')).toLowerCase();

  return '<article class="mission-card' + (locked ? ' is-locked' : '') + '" data-status="' + m.status + '" data-text="' + esc(text) + '">' +
    '<div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2"><div>' +
      '<h6 class="mb-1">' + esc(m.title) + '</h6>' +
      '<span class="badge cat-badge">' + esc(m.category) + '</span> <span class="badge ' + STATUS_BADGES[m.status] + '">' + STATUS_LABELS[m.status] + '</span> ' +
      '<span class="small text-muted">Reward: +' + m.xpReward.toLocaleString('en-US') + ' XP</span></div>' +
    '<div class="d-flex flex-wrap gap-2">' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" data-bs-toggle="modal" data-bs-target="#missionEditModal" data-id="' + esc(m.id) + '" data-title="' + esc(m.title) + '" data-category="' + esc(m.category) + '" data-unit="' + esc(m.metric.unit) + '" data-target="' + m.metric.target + '" data-xp="' + m.xpReward + '">Edit Mission</button>' +
      '<button type="button" class="btn btn-sm btn-outline-success" data-bs-toggle="modal" data-bs-target="#progressModal" data-id="' + esc(m.id) + '" data-current="' + m.metric.current + '" data-unit="' + esc(m.metric.unit) + '" data-title="' + esc(m.title) + '"' + off + '>Update Progress</button>' +
      (m.metric.unit === 'PHP' ? '<form data-action="useTotalSavings" data-id="' + esc(m.id) + '"><button class="btn btn-sm btn-outline-secondary"' + off + '>Use Total Savings</button></form>' : '') +
      '<form data-action="deleteMission" data-id="' + esc(m.id) + '" data-confirm="Delete this mission and its tasks? XP you already earned stays."><button class="btn btn-sm btn-outline-danger">Delete</button></form></div>' +
    '</div>' +
    (locked ? '<div class="lock-note">Locked. Finish ' + (blocker ? '&ldquo;' + esc(blocker.title) + '&rdquo;' : 'the mission before it') + ' to unlock this mission.</div>' : '') +
    '<div class="d-flex justify-content-between small"><span>Progress</span><span><strong>' + metricText(m, m.metric.current) + '</strong> of ' + metricText(m, m.metric.target) + ' (' + pct + '%)</span></div>' +
    '<div class="progress mb-2"><div class="progress-bar" style="width: ' + pct + '%"></div></div>' +
    '<div class="d-flex justify-content-between small text-muted"><span>Tasks</span><span>' + done + ' of ' + m.todos.length + ' done</span></div>' +
    '<div class="progress task-bar mb-2"><div class="progress-bar bg-warning" style="width: ' + taskPct + '%"></div></div>' +
    (m.todos.length ? m.todos.map(todoRow).join('') : '<p class="small text-muted mb-2">No tasks yet. Add the first one below.</p>') +
    '<form class="row g-2 mt-1" data-action="addTodo" data-id="' + esc(m.id) + '" novalidate>' +
      '<div class="col-12 col-md-7"><input name="task" class="form-control form-control-sm" placeholder="New task" maxlength="80" minlength="3" required data-label="Task"' + off + '></div>' +
      '<div class="col-6 col-md-2"><input name="xp" type="number" min="0" step="1" value="100" class="form-control form-control-sm" aria-label="XP" required data-label="XP"' + off + '></div>' +
      '<div class="col-6 col-md-3"><button class="btn btn-sm btn-success w-100"' + off + '>Add Task</button></div></form>' +
  '</article>';
}

function missionsAreaHtml() {
  const p = DB.userProfile, into = p.totalXp % XP_PER_LEVEL;
  return '<div class="level-box mb-3"><div class="d-flex justify-content-between"><strong>Level ' + p.level + '</strong><span>' + p.totalXp.toLocaleString('en-US') + ' XP</span></div>' +
      '<div class="progress my-1"><div class="progress-bar" style="width: ' + Math.round(into / XP_PER_LEVEL * 100) + '%"></div></div>' +
      '<div class="small text-muted">' + (XP_PER_LEVEL - into) + ' XP to Level ' + (p.level + 1) + '</div></div>' +
    '<div class="d-flex flex-wrap gap-2 mb-3">' +
      '<button class="btn btn-sm btn-success" data-bs-toggle="collapse" data-bs-target="#missionForm">+ Add Mission</button>' +
      '<form data-action="reloadMissions" data-confirm="Load the missions again from JSONPlaceholder? Your edits, XP and level will be reset."><button class="btn btn-sm btn-outline-danger">Reload from JSONPlaceholder</button></form></div>' +
    '<form id="missionForm" class="collapse row g-2 mb-3" data-action="addMission" novalidate>' +
      '<div class="col-12 col-md-6"><input name="title" class="form-control" placeholder="Mission title (e.g., Pay off my loan)" maxlength="80" minlength="3" required data-label="Mission title"></div>' +
      '<div class="col-6 col-md-3"><select name="category" class="form-select" aria-label="Category">' + MISSION_CATEGORIES.map((c) => opt(c, c)).join('') + '</select></div>' +
      '<div class="col-6 col-md-3"><input name="xpReward" type="number" min="0" step="1" value="1000" class="form-control" placeholder="XP reward" required data-label="XP reward"></div>' +
      '<div class="col-6 col-md-3"><input name="unit" class="form-control" value="PHP" maxlength="10" placeholder="Unit (PHP, kg, books)" required data-label="Unit"></div>' +
      '<div class="col-6 col-md-3"><input name="target" type="number" min="0.01" step="0.01" class="form-control" placeholder="Target amount" required data-label="Target"></div>' +
      '<div class="col-12 col-md-6"><button class="btn btn-success w-100">Create Mission</button></div></form>' +
    '<div class="row g-2 mb-3">' +
      '<div class="col-12 col-md-6"><input id="ms-search" type="search" class="form-control form-control-sm" placeholder="Search missions and tasks" aria-label="Search missions" value="' + esc(UI.msSearch) + '"></div>' +
      '<div class="col-8 col-md-4"><select id="ms-filter" class="form-select form-select-sm" aria-label="Filter by status">' +
        opt('all', 'All missions', UI.msFilter === 'all') + opt('in_progress', 'In progress', UI.msFilter === 'in_progress') + opt('completed', 'Completed', UI.msFilter === 'completed') + opt('locked', 'Locked', UI.msFilter === 'locked') + '</select></div>' +
      '<div class="col-4 col-md-2"><button type="button" class="btn btn-sm btn-outline-success w-100" data-click="loadMissions">Refresh</button></div></div>' +
    missionsStatusHtml() +
    (DB.missions.length ? '' : '<p class="text-muted mb-0">No missions yet. Add one above.</p>') +
    DB.missions.map(missionCardHtml).join('') +
    '<p id="ms-nomatch" class="text-muted small d-none mb-0">No missions match your search.</p>';
}

function viewDashboard(hp) {
  const uid = LOCAL_USER;
  const total = totalBalance(uid);
  const accounts = userAccounts(uid).map((a) => Object.assign({}, a, { balance: accountBalance(a.id) }));
  const { rows: txs, count: txCount } = historyRows(hp, 20);
  const sym = currencySymbol();

  const accountCards = accounts.map((a) =>
    '<div class="account-card"><div class="acc-icon">' + icon(ACCOUNT_ICONS[a.type]) + '</div>' +
    '<div class="acc-info"><div class="acc-name">' + esc(a.name) + '</div><div class="acc-type">' + ACCOUNT_TYPES[a.type] + '</div><div class="acc-balance">' + peso(a.balance) + '</div></div>' +
    '<button type="button" class="btn btn-sm btn-success acc-edit" data-bs-toggle="modal" data-bs-target="#txModal" data-id="' + a.id + '" data-name="' + esc(a.name) + '">Edit</button></div>').join('');

  const histRows = txs.map((t, i) =>
    '<tr class="' + (i >= 10 ? 'hist-extra d-none' : '') + '">' +
    '<td data-label="Date">' + esc(fmtDate(t.created_at)) + '</td>' +
    '<td data-label="Account">' + (t.account_type ? icon(ACCOUNT_ICONS[t.account_type], 'sm') : '') + ' ' + esc(t.account_name || '-') + '</td>' +
    '<td data-label="Category"><span class="badge bg-secondary-subtle text-secondary-emphasis">' + esc(CATEGORIES[t.category] || t.category) + '</span>' + (t.goal_id ? ' <span class="badge bg-warning text-dark">Goal</span>' : '') + '</td>' +
    '<td data-label="Note">' + esc(t.note) + '</td>' +
    '<td data-label="Amount" class="text-end text-nowrap ' + (t.kind === 'deposit' ? 'text-success' : 'text-danger') + '">' + (t.kind === 'deposit' ? '+' : '-') + peso(t.amount) + '</td>' +
    '<td class="actions text-end text-nowrap">' + (!t.goal_id
      ? '<a class="btn btn-sm btn-outline-secondary" href="#/transactions/' + t.id + '/edit">Edit</a> ' +
        '<form class="d-inline" data-action="deleteTransaction" data-id="' + t.id + '" data-confirm="Delete this transaction?"><button class="btn btn-sm btn-outline-danger">Delete</button></form>'
      : '<span class="small text-muted">' + esc(t.goal_name || 'Goal') + '</span>') + '</td></tr>').join('');

  const history = !txs.length
    ? '<p class="text-muted mb-0">' + (hp === 'all' ? 'No transactions yet. Hover an account above and press Edit to add one.' : 'No transactions in this time frame.') + '</p>'
    : '<div class="table-responsive"><table class="table align-middle history"><thead><tr><th>Date</th><th>Account</th><th>Category</th><th>Note</th><th class="text-end">Amount</th><th></th></tr></thead><tbody>' + histRows + '</tbody></table></div>' +
      '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2">' +
      (txs.length > 10 ? '<button type="button" class="btn btn-sm btn-outline-success" id="hist-more" data-more="More" data-less="Less">More</button>' : '<span></span>') +
      (txCount > 20 ? '<span class="small text-muted">Showing the latest 20 of ' + txCount + '.</span>' : '') + '</div>';

  const periodItems = HIST_PERIODS.map((k) => '<li><a class="dropdown-item ' + (k === hp ? 'active' : '') + '" href="#/dashboard?hp=' + k + '&scroll=history">' + esc(periodLabel(k)) + '</a></li>').join('');

  const poolRows = accounts.map((a) =>
    '<div class="pool-row d-flex align-items-center gap-2 mb-2">' +
    '<input type="checkbox" class="form-check-input pool-check" name="accounts" value="' + a.id + '" id="pool-' + a.id + '" data-balance="' + a.balance + '">' +
    '<label for="pool-' + a.id + '" class="flex-fill">' + icon(ACCOUNT_ICONS[a.type], 'sm') + ' ' + esc(a.name) + ' <small class="text-muted d-block">' + peso(a.balance) + ' available</small></label>' +
    '<button type="button" class="btn-link-sm pool-max" disabled>Max</button>' +
    '<input type="number" step="0.01" min="0.01" max="' + a.balance + '" class="form-control pool-amt" name="amount_' + a.id + '" placeholder="' + esc(sym) + '0.00" disabled style="max-width: 130px;"></div>').join('');

  return appLayout('dashboard',
    '<div class="card total-card shadow-sm mb-4 text-center p-4"><div class="d-flex justify-content-center align-items-center gap-2"><span>Total Savings</span>' +
      '<button type="button" id="toggle-total" class="eye-btn" aria-label="Hide or show total savings" title="Hide / show"><svg class="icon" aria-hidden="true"><use id="eye-use" href="#i-eye"/></svg></button></div>' +
      '<div class="amount" id="total-amount" data-text="' + esc(peso(total)) + '">' + peso(total) + '</div>' +
      '<div class="small opacity-75">across all your banks, digital banks and cash</div></div>' +

    '<section class="card shadow-sm mb-4" id="accounts"><div class="card-body">' +
      '<div class="d-flex justify-content-between align-items-center mb-3 gap-2"><h5 class="card-title mb-0">Fund Location</h5>' +
        '<button class="btn btn-sm btn-success" data-bs-toggle="collapse" data-bs-target="#accountForm">+ Add Bank / Digital Bank / Cash</button></div>' +
      '<form id="accountForm" class="collapse ' + (accounts.length ? '' : 'show') + ' row g-2 mb-3" data-action="addAccount" novalidate>' +
        '<div class="col-12 col-md-4"><select name="type" class="form-select">' + Object.entries(ACCOUNT_TYPES).map(([k, v]) => opt(k, v)).join('') + '</select></div>' +
        '<div class="col-12 col-md-5"><input name="name" class="form-control" placeholder="Name (e.g., BDO, GCash, Wallet)" maxlength="40" required data-label="Name"></div>' +
        '<div class="col-12 col-md-3"><button class="btn btn-success w-100">Add</button></div></form>' +
      (!accounts.length ? '<p class="text-muted mb-0">No accounts yet. Add your first bank, digital bank or cash above.</p>' : '') +
      '<div class="acc-grid">' + accountCards + '</div></div></section>' +

    goalsAreaHtml() +

    '<section class="card shadow-sm mb-4" id="history"><div class="card-body">' +
      '<div class="hist-head mb-2"><div><h5 class="card-title mb-0">History</h5><div class="small text-muted">' + esc(periodLabel(hp)) + '</div></div>' +
        '<div class="dropdown"><button type="button" class="menu-btn" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Choose time frame" title="Choose time frame">' + icon('menu') + '</button>' +
        '<ul class="dropdown-menu dropdown-menu-end"><li><h6 class="dropdown-header">Time frame</h6></li>' + periodItems + '</ul></div></div>' +
      history + '</div></section>' +

    '<section class="card shadow-sm mb-4" id="missions"><div class="card-body"><h5 class="card-title">Missions</h5>' +
      '<p class="text-muted small">Finish tasks to earn XP and level up. Your progress is saved in this browser as JSON.</p>' +
      '<div id="mission-area">' + missionsAreaHtml() + '</div></div></section>' +

    /* MODAL: edit an account (deposit / withdraw) */
    '<div class="modal fade" id="txModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><div class="modal-content">' +
      '<form data-action="accountTransaction" id="txForm" novalidate>' +
        '<div class="modal-header"><h5 class="modal-title" id="tx-title">Edit account</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body"><div class="row g-3">' +
          '<div class="col-6"><label class="form-label">Type</label><select name="kind" class="form-select"><option value="deposit">Deposit (+)</option><option value="withdraw">Withdraw (\u2212)</option></select></div>' +
          '<div class="col-6"><label class="form-label">Amount (' + esc(sym) + ')</label><input name="amount" type="number" step="0.01" min="0.01" class="form-control" placeholder="0.00" required data-label="Amount"></div>' +
          '<div class="col-12"><label class="form-label">Category</label><select name="category" class="form-select">' + Object.entries(CATEGORIES).map(([k, v]) => opt(k, v)).join('') + '</select></div>' +
          '<div class="col-12"><label class="form-label">Note</label><input name="note" class="form-control" placeholder="e.g., Payday"></div>' +
        '</div></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-success">Save</button></div></form>' +
      '<details class="px-3 pb-3 acc-settings"><summary>Rename or delete this account</summary>' +
        '<form id="renameForm" data-action="renameAccount" class="d-flex gap-2 mt-2" novalidate><input name="name" id="rename-input" class="form-control" maxlength="40" required data-label="Name"><button class="btn btn-sm btn-outline-success">Rename</button></form>' +
        '<form id="deleteForm" data-action="deleteAccount" class="mt-2" data-confirm="Delete this account and ALL its transactions?"><button class="btn btn-sm btn-outline-danger">Delete account</button></form></details>' +
    '</div></div></div>' +

    /* MODAL: pool money into a goal */
    '<div class="modal fade" id="poolModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered">' +
      '<form class="modal-content" id="poolForm" data-action="poolGoal" novalidate>' +
      '<div class="modal-header"><h5 class="modal-title">Pool money: <span id="pool-name"></span></h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body">' + (poolRows
        ? '<p class="small text-muted">Pool any amount you like from a bank, digital bank or cash. It leaves the account as an expense and counts toward this goal. <strong id="pool-left"></strong> still needed.</p>' + poolRows + '<div id="pool-sum" class="small fw-semibold mt-3"></div>'
        : '<p class="mb-0">Add a bank, digital bank or cash first, then you can pool money into this goal.</p>') + '</div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-success" id="pool-submit" disabled>Pool Money</button></div></form></div></div>' +

    /* MODAL: task details (GET /todos/:id) */
    '<div class="modal fade" id="todoModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><div class="modal-content">' +
      '<div class="modal-header"><h5 class="modal-title">Task details</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body" id="todo-detail-body"></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Close</button></div></div></div></div>' +

    /* MODAL: edit a task (PUT /todos/:id) */
    '<div class="modal fade" id="todoEditModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="todoEditForm" data-action="editTodo" novalidate>' +
      '<div class="modal-header"><h5 class="modal-title">Edit task</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body row g-3"><div class="col-12"><label class="form-label">Task</label><input name="task" id="todo-edit-task" class="form-control" maxlength="80" minlength="3" required data-label="Task"></div>' +
      '<div class="col-6"><label class="form-label">XP</label><input name="xp" id="todo-edit-xp" type="number" min="0" step="1" class="form-control" required data-label="XP"></div></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-success">Save</button></div></form></div></div>' +

    /* MODAL: edit a mission (title, category, money target, XP reward) */
    '<div class="modal fade" id="missionEditModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="missionEditForm" data-action="editMission" novalidate>' +
      '<div class="modal-header"><h5 class="modal-title">Edit mission</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body row g-3"><div class="col-12"><label class="form-label">Mission title</label><input name="title" id="me-title" class="form-control" maxlength="80" minlength="3" required data-label="Mission title"></div>' +
      '<div class="col-6"><label class="form-label">Category</label><select name="category" id="me-category" class="form-select">' + MISSION_CATEGORIES.map((c) => opt(c, c)).join('') + '</select></div>' +
      '<div class="col-6"><label class="form-label">XP reward</label><input name="xpReward" id="me-xp" type="number" min="0" step="1" class="form-control" required data-label="XP reward"></div>' +
      '<div class="col-6"><label class="form-label">Unit</label><input name="unit" id="me-unit" class="form-control" maxlength="10" required data-label="Unit"></div>' +
      '<div class="col-6"><label class="form-label">Target amount</label><input name="target" id="me-target" type="number" min="0.01" step="0.01" class="form-control" required data-label="Target"></div></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-success">Save</button></div></form></div></div>' +

    /* MODAL: update the progress number of a mission */
    '<div class="modal fade" id="progressModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="progressForm" data-action="updateProgress" novalidate>' +
      '<div class="modal-header"><h5 class="modal-title" id="progress-title">Update progress</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body"><label class="form-label">Current amount (<span id="progress-unit"></span>)</label><input name="current" id="progress-current" type="number" min="0" step="0.01" class="form-control" required data-label="Current amount"></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-success">Save</button></div></form></div></div>'
  );
}
