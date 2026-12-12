import { useEffect, useState } from 'react';

async function api(path, method = 'GET', body) {
  const res = await fetch('/api/tasks' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error('Request failed');
  return res.status === 204 ? null : res.json();
}

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  async function run(action) {
    try {
      setError('');
      await action();
      setTasks(await api(''));
    } catch {
      setError('Could not reach the server. Please try again.');
    }
  }

  useEffect(() => { run(async () => {}); }, []);

  function addTask(e) {
    e.preventDefault();
    if (!title.trim()) return;
    run(async () => {
      await api('', 'POST', { title });
      setTitle('');
    });
  }

  return (
    <main>
      <h1>My tasks</h1>
      <form onSubmit={addTask}>
        <input aria-label="New task" maxLength={200} value={title}
          onChange={e => setTitle(e.target.value)} />
        <button>Add</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ul>
        {tasks.map(t => (
          <li key={t.id}>
            <label>
              <input type="checkbox" checked={t.done}
                onChange={() => run(() => api('/' + t.id, 'PATCH', { done: !t.done }))} />
              {t.title}
            </label>
            <button onClick={() => run(() => api('/' + t.id, 'DELETE'))}>Delete</button>
          </li>
        ))}
      </ul>
    </main>
  );
}