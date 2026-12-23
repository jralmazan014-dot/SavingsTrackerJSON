const Actions = {};
const fail = (msg) => { flash(msg, 'danger'); return { stay: true }; };
const MISSION_CATEGORIES = ['Personal', 'Wealth', 'Career', 'Lifestyle', 'Learning', 'Other'];

/* ---------- bank / digital bank / cash accounts ---------- */
Actions.addAccount = (f) => {
  const name = clean(f.name).slice(0, 40);
  if (!ACCOUNT_TYPES[f.type] || !name) return fail('Choose a type and enter a name.');
  DB.accounts.push({ id: nextId('accounts'), user_id: LOCAL_USER, name, type: f.type, created_at: nowStamp() });
  saveDB(); flash(ACCOUNT_TYPES[f.type] + ' \u201c' + name + '\u201d added.', 'success');
  return { stay: true };
};

Actions.renameAccount = (f, ctx) => {
  const acct = getOwned('accounts', ctx.id), name = clean(f.name).slice(0, 40);
  if (acct && name) { acct.name = name; saveDB(); flash('Account renamed.', 'success'); }
  return { stay: true };
};

Actions.deleteAccount = (f, ctx) => {
  const acct = getOwned('accounts', ctx.id);
  if (acct) {
    DB.transactions = DB.transactions.filter((t) => t.account_id !== acct.id);
    DB.accounts = DB.accounts.filter((a) => a.id !== acct.id);
    recheckAchievedGoals();
    saveDB(); flash('Account deleted.', 'info');
  }
  return { stay: true };
};

Actions.accountTransaction = (f, ctx) => {
  const acct = getOwned('accounts', ctx.id);
  if (!acct) return { stay: true };
  const amount = parseAmount(f.amount);
  if (!['deposit', 'withdraw'].includes(f.kind) || amount === null || !CATEGORIES[f.category]) return fail('Enter a valid amount and choose a category.');
  if (f.kind === 'withdraw' && accountBalance(acct.id) < amount) return fail(acct.name + ' only has ' + peso(accountBalance(acct.id)) + '.');
  DB.transactions.push({ id: nextId('transactions'), user_id: LOCAL_USER, account_id: acct.id, kind: f.kind, amount,
    note: (f.note || '').trim(), category: f.category, goal_id: null, created_at: nowStamp() });
  saveDB(); flash('Transaction saved.', 'success');
  return { stay: true };
};

/* ---------- history: edit / delete a transaction ---------- */
Actions.editTransaction = (f, ctx) => {
  const tx = getOwned('transactions', ctx.id);
  if (!tx || tx.goal_id) { flash("Goal payments can't be edited. Use Undo in the Achieved section instead.", 'info'); return { go: '#/dashboard' }; }
  const amount = parseAmount(f.amount), acct = f.account_id ? getOwned('accounts', f.account_id) : null;
  if (!['deposit', 'withdraw'].includes(f.kind) || amount === null || !CATEGORIES[f.category] || !acct) return fail('Enter a valid amount, account and category.');
  const signed = f.kind === 'deposit' ? amount : -amount;
  if ((tx.account_id !== acct.id && accountBalance(tx.account_id, tx.id) < 0) || accountBalance(acct.id, tx.id) + signed < 0) return fail('That change would make an account balance negative.');
  Object.assign(tx, { account_id: acct.id, kind: f.kind, amount, note: (f.note || '').trim(), category: f.category });
  saveDB(); flash('Transaction updated.', 'success');
  return { go: '#/dashboard' };
};

Actions.deleteTransaction = (f, ctx) => {
  const tx = getOwned('transactions', ctx.id);
  if (tx && !tx.goal_id) {
    if (accountBalance(tx.account_id, tx.id) < 0) return fail('Deleting this would make an account balance negative.');
    DB.transactions = DB.transactions.filter((t) => t.id !== tx.id);
    saveDB(); flash('Transaction deleted.', 'info');
  }
  return { stay: true };
};

/* ---------- savings goals ---------- */
Actions.addGoal = (f) => {
  const name = (f.name || '').trim(), target = parseAmount(f.target);
  if (!name || target === null) return fail('Enter a goal name and a target amount greater than 0.');
  DB.goals.push({ id: nextId('goals'), user_id: LOCAL_USER, name, target, achieved: 0, achieved_at: null });
  saveDB(); flash('Goal added.', 'success');
  return { stay: true };
};

Actions.editGoal = (f, ctx) => {
  const goal = getOwned('goals', ctx.id);
  if (!goal) return { go: '#/dashboard' };
  const name = (f.name || '').trim(), target = parseAmount(f.target);
  if (!name || target === null) return fail('Enter a goal name and a target amount greater than 0.');
  goal.name = name; goal.target = target;
  completeGoalIfFunded(goal.id);
  saveDB(); flash('Goal updated.', 'success');
  return { go: '#/dashboard' };
};

Actions.deleteGoal = (f, ctx) => {
  const goal = getOwned('goals', ctx.id);
  if (goal) {
    if (goal.achieved) DB.transactions.forEach((t) => { if (t.goal_id === goal.id) t.goal_id = null; });
    else DB.transactions = DB.transactions.filter((t) => t.goal_id !== goal.id);
    saveDB(); flash('Goal deleted.', 'info');
  }
  return { stay: true };
};

Actions.poolGoal = (f, ctx) => {
  const goal = getOwned('goals', ctx.id);
  if (!goal || goal.achieved) return { go: '#/dashboard' };
  const remaining = round2(goal.target - goalPooled(goal.id));
  const picked = (ctx.multi.accounts || []).filter((v, i, a) => a.indexOf(v) === i);
  const alloc = [];
  let error = null;
  for (const raw of picked) {
    const acct = getOwned('accounts', raw), amt = parseAmount(f['amount_' + raw]);
    if (!acct) error = 'Choose a valid bank, digital bank or cash.';
    else if (amt === null) error = 'Enter an amount for ' + acct.name + '.';
    else if (amt > accountBalance(acct.id) + 0.001) error = acct.name + ' only has ' + peso(accountBalance(acct.id)) + '.';
    if (error) break;
    alloc.push([acct.id, amt]);
  }
  const total = round2(alloc.reduce((s, [, a]) => s + a, 0));
  if (!error && !alloc.length) error = 'Choose at least one bank, digital bank or cash.';
  if (!error && total > remaining + 0.005) error = 'This goal only needs ' + peso(remaining) + ' more.';
  if (error) { flash(error, 'danger'); return { stay: true, scroll: 'goals' }; }
  alloc.forEach(([aid, amt]) => DB.transactions.push({ id: nextId('transactions'), user_id: LOCAL_USER, account_id: aid,
    kind: 'withdraw', amount: amt, note: 'Pooled for goal: ' + goal.name, category: 'expense', goal_id: goal.id, created_at: nowStamp() }));
  const done = completeGoalIfFunded(goal.id);
  saveDB();
  flash(done ? 'Goal achieved: ' + goal.name + '.' : 'Pooled ' + peso(total) + ' into ' + goal.name + '. ' + peso(remaining - total) + ' to go.', 'success');
  return { stay: true, scroll: 'goals' };
};

Actions.releaseGoal = (f, ctx) => {
  const goal = getOwned('goals', ctx.id);
  if (goal) { unachieve(goal.id); saveDB(); flash('The pooled money was returned to the accounts it came from.', 'info'); }
  return { stay: true, scroll: 'goals' };
};

Actions.unachieveGoal = (f, ctx) => {
  const goal = getOwned('goals', ctx.id);
  if (goal) { unachieve(goal.id); saveDB(); flash('Goal moved back to your active goals and the money was returned.', 'info'); }
  return { stay: true };
};

/* ==========================================================
   ========================================================== */
const MISSION_SOURCE_USERS = [1, 2, 3];
const TASKS_PER_MISSION = 5;
const TASK_XP = 100;
const MISSION_DEFAULTS = [                   
  { target: 10000, xpReward: 1000 }, { target: 50000, xpReward: 2000 }, { target: 100000, xpReward: 3000 }
];
const newKey = (prefix) => prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function commitMissions() {
  recomputeMissions().forEach((note) => flash(note, 'success'));
  saveDB();
}

/* GET: turn each user's todos into one mission. Existing missions keep your edits; only new todos are added. */
async function syncMissionsFromApi() {
  UI.msStatus = 'loading';
  try {
    const lists = await Promise.all(MISSION_SOURCE_USERS.map((uid) => Api.getTodos(uid, TASKS_PER_MISSION)));
    if (!lists.every(Array.isArray)) throw new Error('The server sent data in an unexpected format.');
    let added = 0;
    lists.forEach((todos, i) => {
      const uid = MISSION_SOURCE_USERS[i], id = 'mission-' + uid;
      let mission = findMission(id);
      if (!mission && !DB.apiLoaded) {
        mission = { id, title: 'Mission ' + (i + 1), category: 'Personal', status: 'in_progress', sourceUserId: uid,
          metric: { unit: 'PHP', current: 0, target: MISSION_DEFAULTS[i].target }, xpReward: MISSION_DEFAULTS[i].xpReward,
          todos: [], rewarded: false };
        DB.missions.push(mission);
      }
      if (!mission) return;
      todos.forEach((todo) => {
        if (DB.deletedTodos.includes(todo.id) || mission.todos.some((t) => t.todo_id === todo.id)) return;
        const title = String(todo.title || 'Untitled task').slice(0, 80);
        mission.todos.push({ id: 'api-' + todo.id, todo_id: todo.id, task: title, apiTitle: title, xp: TASK_XP, completed: !!todo.completed });
        if (todo.completed) addXp(TASK_XP);
        added++;
      });
    });
    DB.apiLoaded = true;
    recomputeMissions(); saveDB();
    UI.msStatus = 'ok';
    UI.msMessage = 'Loaded ' + lists.reduce((n, l) => n + l.length, 0) + ' tasks from JSONPlaceholder' + (added ? ', ' + added + ' new.' : '. Nothing new to add.');
  } catch (err) {
    UI.msStatus = 'error';
    UI.msMessage = err.message || 'Please check your internet connection.';
  }
}

function missionAndTodo(ctx) {
  const mission = findMission(ctx.id), todo = mission ? mission.todos.find((t) => t.id === ctx.todo) : null;
  return { mission, todo };
}

Actions.addMission = (f) => {
  const title = (f.title || '').trim(), target = parseFloat(f.target), xp = parseInt(f.xpReward, 10), unit = (f.unit || '').trim();
  if (title.length < 3) return fail('Enter a mission title of at least 3 characters.');
  if (!MISSION_CATEGORIES.includes(f.category) || !unit || !(target > 0) || !(xp >= 0)) return fail('Enter a unit, a target above 0 and an XP reward of 0 or more.');
  DB.missions.push({ id: newKey('mission'), title, category: f.category, status: 'in_progress',
    metric: { unit: unit.slice(0, 10), current: 0, target: round2(target) }, xpReward: xp, todos: [], rewarded: false });
  flash('Mission added. Add its first task inside the mission.', 'success');
  commitMissions();
  return { stay: true, scroll: 'missions' };
};

Actions.editMission = (f, ctx) => {
  const mission = findMission(ctx.id), title = (f.title || '').trim(), target = parseFloat(f.target), xp = parseInt(f.xpReward, 10), unit = (f.unit || '').trim();
  if (!mission) return { stay: true };
  if (title.length < 3) return fail('Enter a mission title of at least 3 characters.');
  if (!MISSION_CATEGORIES.includes(f.category) || !unit || !(target > 0) || !(xp >= 0)) return fail('Enter a unit, a target above 0 and an XP reward of 0 or more.');
  if (mission.rewarded) addXp(xp - mission.xpReward);               // keep the earned reward in step with the new value
  Object.assign(mission, { title, category: f.category, xpReward: xp });
  mission.metric.unit = unit.slice(0, 10); mission.metric.target = round2(target);
  flash('Mission updated.', 'success'); commitMissions();
  return { stay: true, scroll: 'missions' };
};

Actions.deleteMission = (f, ctx) => {
  const mission = findMission(ctx.id);
  if (mission) {
    DB.missions = DB.missions.filter((m) => m !== mission);
    flash('Mission deleted.', 'info'); commitMissions();
  }
  return { stay: true, scroll: 'missions' };
};

Actions.updateProgress = (f, ctx) => {
  const mission = findMission(ctx.id), current = parseFloat(f.current);
  if (!mission || mission.status === 'locked') return { stay: true };
  if (!(current >= 0)) return fail('Enter an amount of 0 or more.');
  mission.metric.current = round2(current);
  flash('Progress updated.', 'success'); commitMissions();
  return { stay: true, scroll: 'missions' };
};

Actions.useTotalSavings = (f, ctx) => {
  const mission = findMission(ctx.id);
  if (!mission || mission.status === 'locked' || mission.metric.unit !== 'PHP') return { stay: true };
  mission.metric.current = Math.max(0, totalBalance());
  flash('Progress set to your Total Savings (' + peso(mission.metric.current) + ').', 'success'); commitMissions();
  return { stay: true, scroll: 'missions' };
};

Actions.addTodo = async (f, ctx) => {
  const mission = findMission(ctx.id), task = (f.task || '').trim(), xp = parseInt(f.xp, 10);
  if (!mission || mission.status === 'locked') return fail('This mission is locked.');
  if (task.length < 3 || !(xp >= 0)) return fail('Enter a task of at least 3 characters and an XP of 0 or more.');
  try {
    const created = await Api.createTodo({ title: task, completed: false, userId: mission.sourceUserId || 1 });   // POST
    mission.todos.push({ id: newKey('t'), task, xp, completed: false });
    flash('Task added. JSONPlaceholder simulated the POST (it answered with id ' + created.id + ' but does not keep it); the task is saved in this browser.', 'success');
    commitMissions();
  } catch (err) { return fail('Could not add the task: ' + err.message); }
  return { stay: true, scroll: 'missions' };
};

Actions.editTodo = async (f, ctx) => {
  const { mission, todo } = missionAndTodo(ctx), task = (f.task || '').trim(), xp = parseInt(f.xp, 10);
  if (!todo || mission.status === 'locked') return { stay: true };
  if (task.length < 3 || !(xp >= 0)) return fail('Enter a task of at least 3 characters and an XP of 0 or more.');
  try {
    if (isServerTodo(todo)) await Api.replaceTodo(todo.todo_id, { id: todo.todo_id, title: task, completed: todo.completed, userId: mission.sourceUserId || 1 });   // PUT
    if (todo.completed) addXp(xp - todo.xp);
    todo.task = task; todo.xp = xp;
    flash('Task updated.', 'success'); commitMissions();
  } catch (err) { return fail('Could not update the task: ' + err.message); }
  return { stay: true, scroll: 'missions' };
};

Actions.toggleTodo = async (f, ctx) => {
  const { mission, todo } = missionAndTodo(ctx);
  if (!todo || mission.status === 'locked') return { stay: true };
  const completed = !todo.completed;
  try {
    if (isServerTodo(todo)) await Api.patchTodo(todo.todo_id, { completed });                // PATCH
    todo.completed = completed;
    addXp(completed ? todo.xp : -todo.xp);
    flash(completed ? 'Task done. +' + todo.xp + ' XP.' : 'Task reopened. -' + todo.xp + ' XP.', 'success'); commitMissions();
  } catch (err) { return fail('Could not update the task: ' + err.message); }
  return { stay: true, scroll: 'missions' };
};

Actions.deleteTodo = async (f, ctx) => {
  const { mission, todo } = missionAndTodo(ctx);
  if (!todo || mission.status === 'locked') return { stay: true };
  try {
    if (isServerTodo(todo)) { await Api.deleteTodo(todo.todo_id); DB.deletedTodos.push(todo.todo_id); }   // DELETE
    mission.todos = mission.todos.filter((t) => t !== todo);
    flash('Task deleted.', 'info'); commitMissions();
  } catch (err) { return fail('Could not delete the task: ' + err.message); }
  return { stay: true, scroll: 'missions' };
};

/* Start over: forget every mission, XP and deleted task, then GET the todos again. Accounts, history and goals stay. */
Actions.reloadMissions = async () => {
  DB.missions = []; DB.deletedTodos = []; DB.apiLoaded = false;
  DB.userProfile.totalXp = 0; DB.userProfile.level = 1;
  await syncMissionsFromApi();
  if (UI.msStatus === 'error') flash('Could not reload the missions: ' + UI.msMessage, 'danger');
  else flash('Missions reloaded from JSONPlaceholder. XP and level were reset.', 'info');
  return { stay: true, scroll: 'missions' };
};
