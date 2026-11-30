let config = null;
let categories = [];
let editingId = null;

const taskForm = document.getElementById('task-form');
const taskTitle = document.getElementById('task-title');
const taskDescription = document.getElementById('task-description');
const taskNickname = document.getElementById('task-nickname');
const taskDue = document.getElementById('task-due');
const taskCategory = document.getElementById('task-category');
const taskSubmit = document.getElementById('task-submit');
const taskCancel = document.getElementById('task-cancel');
const taskList = document.getElementById('task-list');
const statusMessage = document.getElementById('status-message');
const categoryNameInput = document.getElementById('category-name');
const addCategoryBtn = document.getElementById('add-category-btn');
const categoryList = document.getElementById('category-list');
const filterCategory = document.getElementById('filter-category');
const filterStatus = document.getElementById('filter-status');
const clearFiltersBtn = document.getElementById('clear-filters-btn');
const formTitle = document.getElementById('form-title');

async function loadConfig() {
  const res = await fetch('config.json');
  if (!res.ok) throw new Error('Failed to load config.json');
  config = await res.json();

  if (!config.supabaseUrl || !config.supabasePublishableKey ||
      config.supabaseUrl.includes('YOUR_') || config.supabasePublishableKey.includes('YOUR_')) {
    throw new Error('Please set supabaseUrl and supabasePublishableKey in config.json.');
  }

  config.supabaseUrl = String(config.supabaseUrl).trim().replace(/\/+$/, '').replace(/\/rest\/v1.*$/i, '');
  config.supabasePublishableKey = String(config.supabasePublishableKey).trim();
  config.tasksTable = String(config.tasksTable || 'tasks').trim();
  config.categoriesTable = String(config.categoriesTable || 'categories').trim();
}

function showMessage(text, type = 'error') {
  if (!text) {
    statusMessage.className = '';
    statusMessage.textContent = '';
    return;
  }
  statusMessage.textContent = text;
  statusMessage.className = type;
}

function headers(extra = {}) {
  return {
    apikey: config.supabasePublishableKey,
    Authorization: `Bearer ${config.supabasePublishableKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

function tasksUrl(query = '') {
  return `${config.supabaseUrl}/rest/v1/${config.tasksTable}${query}`;
}

function categoriesUrl(query = '') {
  return `${config.supabaseUrl}/rest/v1/${config.categoriesTable}${query}`;
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  if (res.status === 204) return null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) return res.json();
  return null;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function isOverdue(task) {
  if (!task.due_at || task.completed) return false;
  return new Date(task.due_at).getTime() < Date.now();
}

function toIsoUtc(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function categoryNameById(id) {
  const found = categories.find((c) => String(c.id) === String(id));
  return found ? found.name : '';
}

function renderCategoryOptions() {
  const currentTaskValue = taskCategory.value;
  const currentFilterValue = filterCategory.value || 'all';

  taskCategory.innerHTML = '<option value="">No category</option>';
  filterCategory.innerHTML = '<option value="all">All categories</option>';

  categories.forEach((category) => {
    const taskOption = document.createElement('option');
    taskOption.value = String(category.id);
    taskOption.textContent = category.name;
    taskCategory.appendChild(taskOption);

    const filterOption = document.createElement('option');
    filterOption.value = String(category.id);
    filterOption.textContent = category.name;
    filterCategory.appendChild(filterOption);
  });

  if ([...taskCategory.options].some((o) => o.value === currentTaskValue)) {
    taskCategory.value = currentTaskValue;
  }
  if ([...filterCategory.options].some((o) => o.value === currentFilterValue)) {
    filterCategory.value = currentFilterValue;
  }
}

function renderCategoryList() {
  categoryList.innerHTML = '';
  if (!categories.length) {
    categoryList.innerHTML = '<span style="color: var(--muted); font-size: 0.9rem;">No categories yet.</span>';
    return;
  }
  categories.forEach((category) => {
    const chip = document.createElement('span');
    chip.className = 'category-chip';
    chip.textContent = category.name;
    categoryList.appendChild(chip);
  });
}

async function fetchCategories() {
  // Required REST operation: GET /categories?select=*
  const data = await apiRequest(categoriesUrl('?select=*&order=id.asc'), {
    headers: headers()
  });
  categories = Array.isArray(data) ? data : [];
  renderCategoryOptions();
  renderCategoryList();
}

async function createCategory() {
  const name = categoryNameInput.value.trim();
  if (!name) {
    showMessage('Category name is required.');
    return;
  }

  showMessage('');
  // Required REST operation: POST /categories
  await apiRequest(categoriesUrl(), {
    method: 'POST',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify({ name })
  });

  categoryNameInput.value = '';
  await fetchCategories();
  showMessage('Category created.', 'success');
  setTimeout(() => showMessage(''), 1800);
}

function buildTasksQuery() {
  const params = new URLSearchParams();
  // Required REST operation: GET /tasks?select=*,categories(name)
  params.set('select', '*,categories(name)');
  params.set('order', 'id.asc');

  const categoryFilter = filterCategory.value;
  const statusFilter = filterStatus.value;

  // Required REST operation: GET /tasks?category_id=eq.1
  if (categoryFilter && categoryFilter !== 'all') {
    params.set('category_id', `eq.${categoryFilter}`);
  }

  // Required REST operation: GET /tasks?completed=eq.false (and eq.true)
  if (statusFilter === 'completed') {
    params.set('completed', 'eq.true');
  } else if (statusFilter === 'incomplete') {
    params.set('completed', 'eq.false');
  }

  return `?${params.toString()}`;
}

async function fetchTasks() {
  showMessage('');
  const data = await apiRequest(tasksUrl(buildTasksQuery()), {
    headers: headers()
  });
  renderTasks(Array.isArray(data) ? data : []);
}

function renderTasks(tasks) {
  taskList.innerHTML = '';
  if (!tasks.length) {
    taskList.innerHTML = '<p class="empty">No tasks found for the selected filters.</p>';
    return;
  }

  tasks.forEach((task) => {
    const overdue = isOverdue(task);
    const item = document.createElement('div');
    item.className = `task-item${task.completed ? ' completed' : ''}`;

    const statusClass = task.completed ? 'done' : (overdue ? 'overdue' : 'pending');
    const statusText = task.completed ? 'Completed' : (overdue ? 'Overdue' : 'Pending');
    const categoryName = task.categories?.name || categoryNameById(task.category_id) || 'No category';

    const nicknameHtml = task.nickname
      ? `<span>Nickname: <strong>${escapeHtml(task.nickname)}</strong></span>`
      : '';
    const dueFormatted = formatDate(task.due_at);
    const dueHtml = dueFormatted
      ? `<span>Due: <strong>${escapeHtml(dueFormatted)}</strong></span>`
      : '';

    item.innerHTML = `
      <div class="task-top">
        <h3 class="task-title">${escapeHtml(task.title)}</h3>
        <div class="badges">
          <span class="badge category">${escapeHtml(categoryName)}</span>
          <span class="badge ${statusClass}">${statusText}</span>
        </div>
      </div>
      ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}
      <div class="task-meta">
        <span>Category: <strong>${escapeHtml(categoryName)}</strong></span>
        ${nicknameHtml}
        ${dueHtml}
      </div>
      <div class="task-actions">
        <button class="toggle-task ${task.completed ? 'undo' : ''}">
          ${task.completed ? 'Mark Incomplete' : 'Mark Complete'}
        </button>
        <button class="edit-task">Edit</button>
        <button class="delete-task">Delete</button>
      </div>
    `;

    item.querySelector('.toggle-task').addEventListener('click', () => toggleTask(task));
    item.querySelector('.edit-task').addEventListener('click', () => startEdit(task));
    item.querySelector('.delete-task').addEventListener('click', () => deleteTask(task.id));

    taskList.appendChild(item);
  });
}

function startEdit(task) {
  editingId = task.id;
  taskTitle.value = task.title || '';
  taskDescription.value = task.description || '';
  taskNickname.value = task.nickname || '';
  taskDue.value = toLocalInput(task.due_at);
  taskCategory.value = task.category_id ? String(task.category_id) : '';
  taskSubmit.textContent = 'Save Changes';
  formTitle.textContent = 'Edit Task';
  taskCancel.classList.add('visible');
  taskTitle.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetForm() {
  editingId = null;
  taskForm.reset();
  taskCategory.value = '';
  taskSubmit.textContent = 'Add Task';
  formTitle.textContent = 'Add Task';
  taskCancel.classList.remove('visible');
}

async function createTask(payload) {
  await apiRequest(tasksUrl(), {
    method: 'POST',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify({ ...payload, completed: false })
  });
}

async function updateTask(id, payload) {
  // Required REST operation: PATCH /tasks?id=eq.1
  await apiRequest(tasksUrl(`?id=eq.${id}`), {
    method: 'PATCH',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify(payload)
  });
}

async function deleteTask(id) {
  if (!confirm('Delete this task?')) return;
  showMessage('');
  try {
    await apiRequest(tasksUrl(`?id=eq.${id}`), {
      method: 'DELETE',
      headers: headers()
    });
    if (editingId === id) resetForm();
    await fetchTasks();
  } catch (err) {
    showMessage('Failed to delete task: ' + err.message);
  }
}

async function toggleTask(task) {
  showMessage('');
  try {
    await updateTask(task.id, { completed: !task.completed });
    await fetchTasks();
  } catch (err) {
    showMessage('Failed to update task status: ' + err.message);
  }
}

taskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showMessage('');

  const title = taskTitle.value.trim();
  const description = taskDescription.value.trim();
  const nickname = taskNickname.value.trim();
  const dueLocal = taskDue.value;
  const categoryValue = taskCategory.value;

  if (!title) {
    showMessage('Title is required.');
    return;
  }

  const payload = {
    title,
    description: description || null,
    nickname: nickname || null,
    due_at: toIsoUtc(dueLocal),
    category_id: categoryValue ? Number(categoryValue) : null
  };

  try {
    if (editingId) {
      await updateTask(editingId, payload);
    } else {
      await createTask(payload);
    }
    resetForm();
    await fetchTasks();
    showMessage('Saved.', 'success');
    setTimeout(() => showMessage(''), 2000);
  } catch (err) {
    showMessage('Operation failed: ' + err.message);
  }
});

taskCancel.addEventListener('click', () => {
  resetForm();
  showMessage('');
});

addCategoryBtn.addEventListener('click', async () => {
  try {
    await createCategory();
  } catch (err) {
    showMessage('Failed to create category: ' + err.message);
  }
});

categoryNameInput.addEventListener('keydown', async (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addCategoryBtn.click();
  }
});

filterCategory.addEventListener('change', () => {
  fetchTasks().catch((err) => showMessage('Failed to load tasks: ' + err.message));
});

filterStatus.addEventListener('change', () => {
  fetchTasks().catch((err) => showMessage('Failed to load tasks: ' + err.message));
});

clearFiltersBtn.addEventListener('click', () => {
  filterCategory.value = 'all';
  filterStatus.value = 'all';
  fetchTasks().catch((err) => showMessage('Failed to load tasks: ' + err.message));
});

(async function init() {
  try {
    await loadConfig();
    await fetchCategories();
    await fetchTasks();
  } catch (err) {
    showMessage('Initialization error: ' + err.message);
  }
})();
