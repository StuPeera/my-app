import express from 'express';
import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const app = express();
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));
const statuses = ['New', 'In Progress', 'Awaiting Parts', 'Ready', 'Completed'];
const scryptAsync = promisify(scrypt);

db.on('error', (error) => console.error('Database pool error:', error.message));
app.use(express.json({ limit: '100kb' }));

function cleanText(value, maxLength = 500) {
  return String(value ?? '').trim().slice(0, maxLength);
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(password, salt, 64);
  return `${salt}:${Buffer.from(derivedKey).toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash).split(':');
  if (!salt || !keyHex) return false;
  const derivedKey = await scryptAsync(password, salt, 64);
  const storedKey = Buffer.from(keyHex, 'hex');
  return storedKey.length === derivedKey.length && timingSafeEqual(storedKey, derivedKey);
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  await db.query(
    'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL \'7 days\')',
    [tokenHash(token), userId]
  );
  return token;
}

async function authenticate(request, response, next) {
  const authorization = request.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return response.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });

  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.phone, u.role
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [tokenHash(token)]
  );
  if (!rows[0]) return response.status(401).json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
  request.user = rows[0];
  next();
}

function requireRole(...roles) {
  return (request, response, next) => {
    if (!roles.includes(request.user.role)) {
      return response.status(403).json({ error: 'คุณไม่มีสิทธิ์ดำเนินการนี้' });
    }
    next();
  };
}

function normalizeCase(body) {
  const status = cleanText(body?.status, 30);
  if (!statuses.includes(status)) throw new Error('Invalid repair status');

  const repairCost = Number(body?.repair_cost ?? 0);
  const vehicleYear = body?.vehicle_year == null || body?.vehicle_year === '' ? null : Number(body?.vehicle_year);
  const mileage = body?.mileage == null || body?.mileage === '' ? null : Number(body?.mileage);

  if (!Number.isFinite(repairCost) || repairCost < 0) throw new Error('Repair cost must be a positive number');
  if (vehicleYear !== null && (!Number.isInteger(vehicleYear) || vehicleYear < 1900 || vehicleYear > 2100)) {
    throw new Error('Vehicle year is invalid');
  }
  if (mileage !== null && (!Number.isInteger(mileage) || mileage < 0)) {
    throw new Error('Mileage is invalid');
  }

  const customerId = body?.customer_id == null || body?.customer_id === '' ? null : Number(body?.customer_id);
  if (customerId !== null && (!Number.isInteger(customerId) || customerId < 1)) {
    throw new Error('Customer selection is invalid');
  }

  return {
    owner_name: cleanText(body?.owner_name, 120),
    owner_phone: cleanText(body?.owner_phone, 50),
    license_plate: cleanText(body?.license_plate, 30).toUpperCase(),
    make: cleanText(body?.make, 80),
    model: cleanText(body?.model, 80),
    vehicle_year: vehicleYear,
    color: cleanText(body?.color, 50),
    vin: cleanText(body?.vin, 40).toUpperCase(),
    mileage,
    issue: cleanText(body?.issue, 4000),
    repair_cost: repairCost,
    employee: cleanText(body?.employee, 120),
    status,
    notes: cleanText(body?.notes, 8000),
    customer_id: customerId,
  };
}

function validateCase(body) {
  const repairCase = normalizeCase(body);
  if (!repairCase.owner_name || !repairCase.license_plate || !repairCase.issue) {
    throw new Error('Owner name, license plate, and issue are required');
  }
  return repairCase;
}

async function validateCustomerId(customerId) {
  if (customerId === null) return;
  const { rows } = await db.query(
    "SELECT id FROM users WHERE id = $1 AND role = 'customer'",
    [customerId]
  );
  if (!rows[0]) throw new Error('Customer account not found');
}

async function initializeDatabase() {
  const schema = await readFile(schemaPath, 'utf8');
  await db.query(schema);
}

async function ensureAdmin() {
  const email = cleanText(process.env.ADMIN_EMAIL, 254).toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD ?? '');
  if (!email || password.length < 8) {
    console.warn('Admin account not bootstrapped: set ADMIN_EMAIL and ADMIN_PASSWORD');
    return;
  }
  const { rows } = await db.query('SELECT id FROM users WHERE role = $1 LIMIT 1', ['admin']);
  if (rows[0]) return;
  await db.query(
    `INSERT INTO users (name, email, phone, password_hash, role)
     VALUES ($1, $2, '', $3, 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin', password_hash = EXCLUDED.password_hash`,
    ['ผู้ดูแลระบบ', email, await hashPassword(password)]
  );
}

app.post('/api/auth/signup', async (request, response) => {
  const name = cleanText(request.body?.name, 120);
  const email = cleanText(request.body?.email, 254).toLowerCase();
  const phone = cleanText(request.body?.phone, 50);
  const password = String(request.body?.password ?? '');
  if (!name || !email || password.length < 8) {
    return response.status(400).json({ error: 'กรุณากรอกชื่อ อีเมล และรหัสผ่านอย่างน้อย 8 ตัวอักษร' });
  }
  try {
    const { rows } = await db.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'customer') RETURNING id, name, email, phone, role`,
      [name, email, phone, await hashPassword(password)]
    );
    response.status(201).json({ user: rows[0], token: await createSession(rows[0].id) });
  } catch (error) {
    if (error?.code === '23505') return response.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });
    throw error;
  }
});

app.post('/api/auth/login', async (request, response) => {
  const email = cleanText(request.body?.email, 254).toLowerCase();
  const password = String(request.body?.password ?? '');
  const { rows } = await db.query(
    'SELECT id, name, email, phone, role, password_hash FROM users WHERE email = $1',
    [email]
  );
  if (!rows[0] || !(await verifyPassword(password, rows[0].password_hash))) {
    return response.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
  }
  const user = { id: rows[0].id, name: rows[0].name, email: rows[0].email, phone: rows[0].phone, role: rows[0].role };
  response.json({ user, token: await createSession(user.id) });
});

app.get('/api/auth/me', authenticate, (request, response) => response.json(request.user));

app.post('/api/auth/logout', authenticate, async (request, response) => {
  const authorization = request.headers.authorization || '';
  await db.query('DELETE FROM auth_sessions WHERE token_hash = $1', [tokenHash(authorization.slice(7))]);
  response.status(204).end();
});

app.get('/api/users', authenticate, requireRole('admin', 'employee'), async (request, response) => {
  const role = cleanText(request.query.role, 20);
  const params = [];
  let sql = 'SELECT id, name, email, phone, role, created_at FROM users';
  if (role) {
    sql += ' WHERE role = $1';
    params.push(role);
  } else if (request.user.role !== 'admin') {
    sql += " WHERE role = 'customer'";
  }
  sql += ' ORDER BY created_at DESC';
  const { rows } = await db.query(sql, params);
  response.json(rows);
});

app.post('/api/users', authenticate, requireRole('admin'), async (request, response) => {
  const name = cleanText(request.body?.name, 120);
  const email = cleanText(request.body?.email, 254).toLowerCase();
  const phone = cleanText(request.body?.phone, 50);
  const role = cleanText(request.body?.role, 20);
  const password = String(request.body?.password ?? '');
  if (!name || !email || !['admin', 'employee', 'customer'].includes(role) || password.length < 8) {
    return response.status(400).json({ error: 'กรุณากรอกข้อมูลบัญชีและรหัสผ่านอย่างน้อย 8 ตัวอักษร' });
  }
  try {
    const { rows } = await db.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, phone, role, created_at`,
      [name, email, phone, await hashPassword(password), role]
    );
    response.status(201).json(rows[0]);
  } catch (error) {
    if (error?.code === '23505') return response.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });
    throw error;
  }
});

app.patch('/api/users/:id', authenticate, requireRole('admin'), async (request, response) => {
  const id = Number(request.params.id);
  if (id === request.user.id) {
    return response.status(400).json({ error: 'ไม่สามารถเปลี่ยนบทบาทบัญชีที่กำลังใช้งานอยู่' });
  }
  const role = cleanText(request.body?.role, 20);
  if (!['admin', 'employee', 'customer'].includes(role)) {
    return response.status(400).json({ error: 'บทบาทบัญชีไม่ถูกต้อง' });
  }
  const { rows } = await db.query(
    `UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2
     RETURNING id, name, email, phone, role, created_at`,
    [role, id]
  );
  if (!rows[0]) return response.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
  response.json(rows[0]);
});

app.delete('/api/users/:id', authenticate, requireRole('admin'), async (request, response) => {
  const id = Number(request.params.id);
  if (id === request.user.id) return response.status(400).json({ error: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่' });
  const target = await db.query('SELECT role FROM users WHERE id = $1', [id]);
  if (!target.rows[0]) return response.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
  if (target.rows[0].role === 'admin') {
    const admins = await db.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'");
    if (admins.rows[0].count <= 1) {
      return response.status(400).json({ error: 'ต้องมีผู้ดูแลระบบอย่างน้อยหนึ่งบัญชี' });
    }
  }
  const { rowCount } = await db.query('DELETE FROM users WHERE id = $1', [id]);
  if (!rowCount) return response.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
  response.status(204).end();
});

app.get('/api/cases', authenticate, async (request, response) => {
  const query = request.user.role === 'customer'
    ? ['SELECT * FROM repair_cases WHERE customer_id = $1 ORDER BY updated_at DESC', [request.user.id]]
    : ['SELECT * FROM repair_cases ORDER BY updated_at DESC', []];
  const { rows } = await db.query(...query);
  response.json(rows);
});

app.post('/api/cases', authenticate, requireRole('admin', 'employee'), async (request, response) => {
  const repairCase = validateCase(request.body);
  await validateCustomerId(repairCase.customer_id);
  const columns = Object.keys(repairCase);
  const values = Object.values(repairCase);
  const placeholders = values.map((_value, index) => `$${index + 1}`).join(', ');
  const { rows } = await db.query(
    `INSERT INTO repair_cases (${columns.join(', ')}) VALUES (${placeholders}) RETURNING *`,
    values
  );
  response.status(201).json(rows[0]);
});

app.patch('/api/cases/:id', authenticate, requireRole('admin', 'employee'), async (request, response) => {
  const repairCase = validateCase(request.body);
  await validateCustomerId(repairCase.customer_id);
  const columns = Object.keys(repairCase);
  const values = Object.values(repairCase);
  const assignments = columns.map((column, index) => `${column} = $${index + 1}`).join(', ');
  const { rows } = await db.query(
    `UPDATE repair_cases SET ${assignments}, updated_at = NOW() WHERE id = $${values.length + 1} RETURNING *`,
    [...values, Number(request.params.id)]
  );
  if (!rows[0]) return response.status(404).json({ error: 'Repair case not found' });
  response.json(rows[0]);
});

app.delete('/api/cases/:id', authenticate, requireRole('admin'), async (request, response) => {
  const result = await db.query('DELETE FROM repair_cases WHERE id = $1', [Number(request.params.id)]);
  if (!result.rowCount) return response.status(404).json({ error: 'Repair case not found' });
  response.status(204).end();
});

app.use((error, _request, response, _next) => {
  console.error(error);
  const knownError = error instanceof Error && error.message;
  response.status(400).json({
    error: knownError && !knownError.includes('ECONN') ? knownError : 'Database request failed',
  });
});

app.use(express.static('../client/dist'));

initializeDatabase()
  .then(ensureAdmin)
  .then(() => {
    app.listen(process.env.PORT || 3000, () => console.log('Pit.Stop server running'));
  })
  .catch((error) => {
    console.error('Could not initialize database:', error.message);
    process.exit(1);
  });
