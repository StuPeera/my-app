import express from 'express';
import pg from 'pg';

const app = express();
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
db.on('error', err => console.error(err));
app.use(express.json());

app.get('/api/tasks', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM tasks ORDER BY id');
  res.json(rows);
});

app.post('/api/tasks', async (req, res) => {
  const title = String(req.body?.title ?? '').trim();
  if (!title || title.length > 200) {
    return res.status(400).json({ error: 'Enter 1 to 200 characters' });
  }
  const { rows } = await db.query(
    'INSERT INTO tasks (title) VALUES ($1) RETURNING *',
    [title]
  );
  res.status(201).json(rows[0]);
});

app.patch('/api/tasks/:id', async (req, res) => {
  const { rows } = await db.query(
    'UPDATE tasks SET done = $1 WHERE id = $2 RETURNING *',
    [req.body?.done === true, Number(req.params.id) || 0]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Not found' });
  res.json(rows[0]);
});

app.delete('/api/tasks/:id', async (req, res) => {
  await db.query('DELETE FROM tasks WHERE id = $1', [Number(req.params.id) || 0]);
  res.status(204).end();
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

app.listen(process.env.PORT || 3000, () => console.log('Server running'));