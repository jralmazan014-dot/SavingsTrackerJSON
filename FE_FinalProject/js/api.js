const REQUEST_TIMEOUT_MS = 10000;

async function apiRequest(path, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_BASE + path, Object.assign({
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      signal: controller.signal
    }, options));
    if (!response.ok) {
      throw new Error('The server answered ' + response.status + ' ' + (response.statusText || ''));
    }
    return await response.json();
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('The request took too long. Check your connection.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const Api = {
  /* READ */
  getTodos: (userId, limit) => apiRequest('/todos?userId=' + userId + '&_limit=' + limit),
  getTodo: (id) => apiRequest('/todos/' + id),
  /* CREATE */
  createTodo: (todo) => apiRequest('/todos', { method: 'POST', body: JSON.stringify(todo) }),
  /* UPDATE (replace everything / change a few fields) */
  replaceTodo: (id, todo) => apiRequest('/todos/' + id, { method: 'PUT', body: JSON.stringify(todo) }),
  patchTodo: (id, fields) => apiRequest('/todos/' + id, { method: 'PATCH', body: JSON.stringify(fields) }),
  /* DELETE */
  deleteTodo: (id) => apiRequest('/todos/' + id, { method: 'DELETE' })
};

const isServerTodo = (item) => item.todo_id !== null && item.todo_id !== undefined;
