const DB_KEY = 'trackerData';
const LOCAL_USER = 1;
const XP_PER_LEVEL = 1000;


function emptyDB() {
  return { userProfile: { level: 1, totalXp: 0, currency: 'PHP' }, missions: [], apiLoaded: false,
           accounts: [], transactions: [], goals: [],
           seq: { accounts: 0, transactions: 0, goals: 0 }, deletedTodos: [] };
}

let DB = emptyDB();

function saveDB() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); }
  catch (err) { console.error('Could not save data:', err); }
}

function nextId(table) { DB.seq[table] = (DB.seq[table] || 0) + 1; return DB.seq[table]; }

/* ---------- start: read the saved JSON (the missions themselves are fetched from the API) ---------- */
async function initData() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(DB_KEY)); } catch (err) { console.warn('Saved data was unreadable:', err); }
  if (saved && Array.isArray(saved.missions)) {
    DB = Object.assign(emptyDB(), saved);
    DB.userProfile = Object.assign(emptyDB().userProfile, saved.userProfile);
  }
  DB.missions.forEach((m) => { m.rewarded = m.status === 'completed'; });
  recomputeMissions();
  saveDB();
}

/* ---------- local ---------- */
function currentUser() { return { id: LOCAL_USER, currency: DB.userProfile.currency }; }
function currencySymbol() {
  return CURRENCIES[DB.userProfile.currency] ? CURRENCIES[DB.userProfile.currency][0] : '\u20b1';
}

/* ---------- record helpers ---------- */
function getOwned(table, id) { return DB[table].find((r) => r.id === Number(id)) || null; }
function mine(table) { return DB[table]; }

function userAccounts() {
  const order = { bank: 1, digital: 2, cash: 3 };
  return DB.accounts.slice().sort((a, b) => (order[a.type] - order[b.type]) ||
    a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

/* ---------- balances ---------- */
const signedAmount = (t) => (t.kind === 'deposit' ? t.amount : -t.amount);
function sumTx(list) { return round2(list.reduce((s, t) => s + signedAmount(t), 0)); }
function totalBalance() { return sumTx(DB.transactions); }
function accountBalance(aid, excludeTx) {
  return sumTx(DB.transactions.filter((t) => t.account_id === aid && t.id !== excludeTx));
}

/* ---------- goals ---------- */
function goalPooled(gid) {
  return round2(DB.transactions.filter((t) => t.goal_id === gid && t.kind === 'withdraw')
    .reduce((s, t) => s + t.amount, 0));
}
function goalParts(gid) {
  const parts = new Map();
  DB.transactions.filter((t) => t.goal_id === gid).sort((a, b) => a.id - b.id).forEach((t) => {
    const acc = DB.accounts.find((a) => a.id === t.account_id);
    const p = parts.get(t.account_id) || { name: acc ? acc.name : '-', type: acc ? acc.type : '', amount: 0 };
    p.amount = round2(p.amount + t.amount);
    parts.set(t.account_id, p);
  });
  return Array.from(parts.values());
}
/* A goal is achieved automatically once the pooled money reaches its price. Returns true if it just happened. */
function completeGoalIfFunded(gid) {
  const goal = DB.goals.find((g) => g.id === gid);
  if (goal && !goal.achieved && goalPooled(gid) >= goal.target - 0.005) {
    goal.achieved = 1; goal.achieved_at = nowStamp();
    return true;
  }
  return false;
}
function unachieve(gid) {     // the money goes back to the accounts it came from
  DB.transactions = DB.transactions.filter((t) => t.goal_id !== gid);
  const goal = DB.goals.find((g) => g.id === gid);
  if (goal) { goal.achieved = 0; goal.achieved_at = null; }
}
/* After an account is deleted, a goal whose payments vanished goes back to active. */
function recheckAchievedGoals() {
  DB.goals.forEach((g) => {
    if (g.achieved && g.target - goalPooled(g.id) > 0.005) { g.achieved = 0; g.achieved_at = null; }
  });
}

/* ---------- history ---------- */
function historyRows(hp, limit) {
  let rows = DB.transactions;
  if (hp !== 'all') {
    const start = ymd(addDays(today(), -(PERIODS[hp][1] - 1)));
    rows = rows.filter((t) => t.created_at.slice(0, 10) >= start);
  }
  rows = rows.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id));
  const count = rows.length;
  if (limit) rows = rows.slice(0, limit);
  rows = rows.map((t) => {
    const acc = DB.accounts.find((a) => a.id === t.account_id);
    const goal = DB.goals.find((g) => g.id === t.goal_id);
    return Object.assign({}, t, { account_name: acc ? acc.name : null, account_type: acc ? acc.type : null,
                                  goal_name: goal ? goal.name : null });
  });
  return { rows, count };
}
function periodLabel(hp) { return hp === 'all' ? 'All time' : PERIODS[hp][0]; }

/* ==========================================================
   MISSIONS: levels, XP, unlocking
   ========================================================== */
const levelFor = (xp) => 1 + Math.floor(Math.max(0, xp) / XP_PER_LEVEL);
function addXp(amount) {
  DB.userProfile.totalXp = Math.max(0, DB.userProfile.totalXp + amount);
  DB.userProfile.level = levelFor(DB.userProfile.totalXp);
}
const missionDone = (m) => m.todos.length > 0 && m.todos.every((t) => t.completed);
const findMission = (id) => DB.missions.find((m) => m.id === id) || null;

/* Decides each mission's status */
function recomputeMissions() {
  const notes = [];
  let previousDone = true;
  DB.missions.forEach((m) => {
    let status;
    if (!previousDone) status = 'locked';
    else status = missionDone(m) ? 'completed' : 'in_progress';
    if (status === 'completed' && !m.rewarded) { addXp(m.xpReward); m.rewarded = true; notes.push('Mission completed: ' + m.title + '. +' + m.xpReward + ' XP.'); }
    if (status !== 'completed' && m.rewarded) { addXp(-m.xpReward); m.rewarded = false; }
    if (m.status === 'locked' && status === 'in_progress') notes.push('New mission unlocked: ' + m.title + '.');
    m.status = status;
    previousDone = previousDone && status === 'completed';
  });
  DB.userProfile.level = levelFor(DB.userProfile.totalXp);
  return notes;
}
