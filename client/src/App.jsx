import { useEffect, useMemo, useState } from 'react';
import './App.css';

const EMPTY_CASE = {
  owner_name: '',
  owner_phone: '',
  license_plate: '',
  make: '',
  model: '',
  vehicle_year: '',
  color: '',
  vin: '',
  mileage: '',
  issue: '',
  repair_cost: '',
  employee: '',
  status: 'New',
  notes: '',
  customer_id: '',
};

const STATUS_OPTIONS = ['New', 'In Progress', 'Awaiting Parts', 'Ready', 'Completed'];
const STATUS_LABELS = {
  New: 'ใหม่',
  'In Progress': 'กำลังซ่อม',
  'Awaiting Parts': 'รออะไหล่',
  Ready: 'พร้อมรับรถ',
  Completed: 'เสร็จสิ้น',
};

const DEFAULT_SETTINGS = {
  shopName: 'Pit.Stop',
  theme: 'dark',
  currency: 'THB',
  compactList: false,
};

const ROLE_LABELS = {
  admin: 'ผู้ดูแลระบบ',
  employee: 'พนักงาน',
  customer: 'ลูกค้า',
};

async function api(path, method = 'GET', body) {
  const token = localStorage.getItem('pitstop-token');
  const response = await fetch('/api' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
  return data;
}

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('pitstop-settings') || '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function formatMoney(value, currency) {
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function caseTitle(repairCase) {
  return [repairCase.make, repairCase.model].filter(Boolean).join(' ')
    || repairCase.license_plate
    || 'รถที่ยังไม่มีชื่อ';
}

function statusClass(status) {
  return status.toLowerCase().replaceAll(' ', '-');
}

function Icon({ name }) {
  const paths = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    cases: <><path d="M4 7h16v12H4z"/><path d="M8 7V5h8v2"/><path d="M4 11h16"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.1A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.1A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.1A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 .6 1 1.7 1.7 0 0 0 1.1.4h.1v4h-.1A1.7 1.7 0 0 0 19.4 15z"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    edit: <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/></>,
    close: <><path d="M6 6l12 12M18 6 6 18"/></>,
    car: <><path d="M5 17h14l-1-6-3-4H9L6 11z"/><circle cx="8" cy="17" r="2"/><circle cx="16" cy="17" r="2"/><path d="M8 11h8"/></>,
    phone: <path d="M22 16.9v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.29 1.73.5 2.63.62A2 2 0 0 1 22 16.9z"/>,
    user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export default function App() {
  const [cases, setCases] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(EMPTY_CASE);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ทั้งหมด');
  const [view, setView] = useState('dashboard');
  const [caseMode, setCaseMode] = useState('view');
  const [settings, setSettings] = useState(loadSettings);
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [users, setUsers] = useState([]);
  const [accountDraft, setAccountDraft] = useState({ name: '', email: '', phone: '', password: '', role: 'employee' });
  const [accountSaving, setAccountSaving] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('pitstop-token');
    if (!token) {
      setAuthLoading(false);
      return;
    }
    api('/auth/me')
      .then((user) => {
        setCurrentUser(user);
        setView(user.role === 'customer' ? 'cases' : 'dashboard');
      })
      .catch(() => localStorage.removeItem('pitstop-token'))
      .finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    api('/cases')
      .then((rows) => {
        setCases(rows);
        if (rows.length) {
          setSelectedId(rows[0].id);
          setDraft(rows[0]);
        }
      })
      .catch(() => setError('ไม่สามารถโหลดข้อมูลได้ กรุณาตรวจสอบการเชื่อมต่อ'));
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || !['admin', 'employee'].includes(currentUser.role)) return;
    api(currentUser.role === 'admin' ? '/users' : '/users?role=customer')
      .then(setUsers)
      .catch(() => setError('ไม่สามารถโหลดรายชื่อบัญชีได้'));
  }, [currentUser]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    localStorage.setItem('pitstop-settings', JSON.stringify(settings));
  }, [settings]);

  const filteredCases = useMemo(() => {
    const term = search.toLowerCase().trim();
    return cases.filter((repairCase) => {
      const statusLabel = STATUS_LABELS[repairCase.status] || repairCase.status;
      const matchesStatus = statusFilter === 'ทั้งหมด'
        || repairCase.status === statusFilter
        || statusLabel === statusFilter;
      const haystack = [
        repairCase.owner_name,
        repairCase.owner_phone,
        repairCase.license_plate,
        repairCase.make,
        repairCase.model,
        repairCase.employee,
      ].join(' ').toLowerCase();
      return matchesStatus && (!term || haystack.includes(term));
    });
  }, [cases, search, statusFilter]);

  const metrics = useMemo(() => ({
    open: cases.filter((item) => item.status !== 'Completed').length,
    progress: cases.filter((item) => item.status === 'In Progress').length,
    awaiting: cases.filter((item) => item.status === 'Awaiting Parts').length,
    revenue: cases.reduce((sum, item) => sum + Number(item.repair_cost || 0), 0),
  }), [cases]);

  const selectedCase = cases.find((item) => item.id === selectedId);
  const isAdmin = currentUser?.role === 'admin';
  const canEdit = currentUser && ['admin', 'employee'].includes(currentUser.role);
  const customers = users.filter((user) => user.role === 'customer');

  function navigate(nextView) {
    setView(nextView);
    setMobileNavOpen(false);
    setError('');
  }

  function selectCase(repairCase) {
    setSelectedId(repairCase.id);
    setDraft(repairCase);
    setCaseMode('view');
    setError('');
  }

  function createCase() {
    if (!canEdit) return;
    setSelectedId(null);
    setDraft({ ...EMPTY_CASE });
    setCaseMode('edit');
    setView('cases');
    setError('');
  }

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function selectCustomer(value) {
    const customer = customers.find((user) => String(user.id) === value);
    setDraft((current) => ({
      ...current,
      customer_id: value,
      owner_name: customer?.name || current.owner_name,
      owner_phone: customer?.phone || current.owner_phone,
    }));
  }

  async function saveCase(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...draft,
        vehicle_year: draft.vehicle_year ? Number(draft.vehicle_year) : null,
        mileage: draft.mileage ? Number(draft.mileage) : null,
        repair_cost: draft.repair_cost ? Number(draft.repair_cost) : 0,
        customer_id: draft.customer_id ? Number(draft.customer_id) : null,
      };
      const saved = selectedId
        ? await api(`/cases/${selectedId}`, 'PATCH', payload)
        : await api('/cases', 'POST', payload);
      setCases((current) => selectedId
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [saved, ...current]);
      setSelectedId(saved.id);
      setDraft(saved);
      setCaseMode('view');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteCase() {
    if (!isAdmin || !selectedId || !window.confirm('ยืนยันการลบเคสซ่อมนี้?')) return;
    try {
      await api(`/cases/${selectedId}`, 'DELETE');
      const nextCases = cases.filter((item) => item.id !== selectedId);
      setCases(nextCases);
      if (nextCases.length) selectCase(nextCases[0]);
      else createCase();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function saveSettings(event) {
    event.preventDefault();
    setSettings(settingsDraft);
    setError('');
  }

  async function handleAuth(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/signup';
      const result = await api(endpoint, 'POST', authForm);
      localStorage.setItem('pitstop-token', result.token);
      setCurrentUser(result.user);
      setView(result.user.role === 'customer' ? 'cases' : 'dashboard');
      setAuthForm({ name: '', email: '', phone: '', password: '' });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    try {
      await api('/auth/logout', 'POST');
    } finally {
      localStorage.removeItem('pitstop-token');
      setCurrentUser(null);
      setCases([]);
      setUsers([]);
      setSelectedId(null);
    }
  }

  async function createAccount(event) {
    event.preventDefault();
    setAccountSaving(true);
    setError('');
    try {
      const created = await api('/users', 'POST', accountDraft);
      setUsers((current) => [created, ...current]);
      setAccountDraft({ name: '', email: '', phone: '', password: '', role: 'employee' });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setAccountSaving(false);
    }
  }

  async function changeAccountRole(id, role) {
    try {
      const updated = await api(`/users/${id}`, 'PATCH', { role });
      setUsers((current) => current.map((user) => user.id === id ? updated : user));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function deleteAccount(id) {
    if (!window.confirm('ยืนยันการลบบัญชีผู้ใช้นี้?')) return;
    try {
      await api(`/users/${id}`, 'DELETE');
      setUsers((current) => current.filter((user) => user.id !== id));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function AuthPage() {
    return (
      <div className="auth-page">
        <section className="auth-brand">
          <div className="brand-mark auth-mark">P<span>.</span></div>
          <span className="eyebrow">ระบบจัดการอู่ซ่อมรถ</span>
          <h1>Pit.Stop</h1>
          <p>ติดตามงานซ่อม รถของคุณ และสถานะการซ่อมได้จากที่เดียว</p>
          <div className="auth-feature"><span>✓</span><div><strong>สำหรับลูกค้า</strong><small>ตรวจสอบคำสั่งซ่อมและสถานะรถได้ตลอดเวลา</small></div></div>
          <div className="auth-feature"><span>✓</span><div><strong>สำหรับทีมงาน</strong><small>จัดการเคสซ่อมและอัปเดตสถานะได้อย่างรวดเร็ว</small></div></div>
        </section>
        <section className="auth-panel">
          <div className="auth-card">
            <div className="auth-tabs">
              <button className={authMode === 'login' ? 'active' : ''} onClick={() => { setAuthMode('login'); setError(''); }}>เข้าสู่ระบบ</button>
              <button className={authMode === 'signup' ? 'active' : ''} onClick={() => { setAuthMode('signup'); setError(''); }}>สมัครสมาชิก</button>
            </div>
            <h2>{authMode === 'login' ? 'ยินดีต้อนรับกลับมา' : 'สร้างบัญชีลูกค้า'}</h2>
            <p>{authMode === 'login' ? 'เข้าสู่ระบบเพื่อใช้งาน Pit.Stop' : 'สมัครเพื่อติดตามสถานะรถของคุณ'}</p>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <form onSubmit={handleAuth}>
              {authMode === 'signup' && <label>ชื่อ-นามสกุล<input required value={authForm.name} onChange={(e) => setAuthForm({...authForm, name: e.target.value})}/></label>}
              <label>อีเมล<input required type="email" value={authForm.email} onChange={(e) => setAuthForm({...authForm, email: e.target.value})}/></label>
              {authMode === 'signup' && <label>เบอร์โทรศัพท์<input value={authForm.phone} onChange={(e) => setAuthForm({...authForm, phone: e.target.value})}/></label>}
              <label>รหัสผ่าน<input required type="password" minLength="8" value={authForm.password} onChange={(e) => setAuthForm({...authForm, password: e.target.value})}/></label>
              <button className="primary-button" type="submit" disabled={saving}>{saving ? 'กำลังดำเนินการ...' : authMode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}</button>
            </form>
          </div>
        </section>
      </div>
    );
  }

  function Dashboard() {
    const recentCases = cases.slice(0, 5);
    return (
      <div className="page">
        <section className="hero-panel">
          <div>
            <span className="eyebrow">ศูนย์ควบคุมงานซ่อม</span>
            <h1>สวัสดีครับ <span>พร้อมดูแลทุกคัน</span></h1>
            <p>ภาพรวมงานซ่อมและสถานะรถของคุณในที่เดียว</p>
          </div>
          {canEdit && <button className="primary-button" onClick={createCase}><Icon name="plus"/>เพิ่มเคสใหม่</button>}
        </section>

        <section className="metrics-grid">
          <article><span className="metric-icon red"><Icon name="cases"/></span><div><small>เคสที่ยังเปิด</small><strong>{metrics.open}</strong><p>งานซ่อมที่ยังไม่เสร็จ</p></div></article>
          <article><span className="metric-icon amber">⚙</span><div><small>กำลังซ่อม</small><strong>{metrics.progress}</strong><p>อยู่ระหว่างดำเนินการ</p></div></article>
          <article><span className="metric-icon violet">◫</span><div><small>รออะไหล่</small><strong>{metrics.awaiting}</strong><p>กำลังรอจัดหาอะไหล่</p></div></article>
          <article><span className="metric-icon green">฿</span><div><small>มูลค่าประมาณ</small><strong>{formatMoney(metrics.revenue, settings.currency)}</strong><p>จากเคสทั้งหมด</p></div></article>
        </section>

        <section className="panel recent-panel">
          <div className="panel-heading">
            <div><span className="eyebrow">อัปเดตล่าสุด</span><h2>เคสซ่อมล่าสุด</h2></div>
            <button className="text-button" onClick={() => navigate('cases')}>ดูทั้งหมด →</button>
          </div>
          <div className="recent-list">
            {recentCases.map((repairCase) => (
              <button key={repairCase.id} onClick={() => { selectCase(repairCase); navigate('cases'); }}>
                <span className={`vehicle-avatar ${statusClass(repairCase.status)}`}><Icon name="car"/></span>
                <span className="recent-copy"><strong>{caseTitle(repairCase)}</strong><small>{repairCase.license_plate} · {repairCase.owner_name}</small></span>
                <span className={`status-pill ${statusClass(repairCase.status)}`}>{STATUS_LABELS[repairCase.status]}</span>
                <span className="recent-cost">{formatMoney(repairCase.repair_cost, settings.currency)}</span>
              </button>
            ))}
            {!recentCases.length && <div className="empty-state"><Icon name="cases"/><h3>ยังไม่มีเคสซ่อม</h3><p>เริ่มต้นด้วยการเพิ่มเคสแรกของคุณ</p><button className="primary-button" onClick={createCase}>เพิ่มเคสใหม่</button></div>}
          </div>
        </section>
      </div>
    );
  }

  function CasesPage() {
    return (
      <div className="cases-layout">
        <section className="case-browser panel">
          <div className="browser-heading">
            <div><span className="eyebrow">ศูนย์ข้อมูล</span><h1>เคสซ่อมทั้งหมด</h1></div>
            {canEdit && <button className="primary-button" onClick={createCase}><Icon name="plus"/>เพิ่มเคส</button>}
          </div>
          <div className="browser-tools">
            <label className="search-field"><Icon name="search"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาเจ้าของ, ทะเบียน หรือพนักงาน"/></label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option>ทั้งหมด</option>
              {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
            </select>
          </div>
          <div className={`case-table ${settings.compactList ? 'compact' : ''}`}>
            <div className="table-header"><span>รถ / ทะเบียน</span><span>เจ้าของ</span><span>สถานะ</span><span>ค่าใช้จ่าย</span></div>
            {filteredCases.map((repairCase) => (
              <button key={repairCase.id} className={selectedId === repairCase.id ? 'table-row selected' : 'table-row'} onClick={() => selectCase(repairCase)}>
                <span className="vehicle-cell"><span className={`vehicle-avatar ${statusClass(repairCase.status)}`}><Icon name="car"/></span><span><strong>{caseTitle(repairCase)}</strong><small>{repairCase.license_plate || 'ไม่มีทะเบียน'}</small></span></span>
                <span>{repairCase.owner_name || '-'}</span>
                <span><span className={`status-pill ${statusClass(repairCase.status)}`}>{STATUS_LABELS[repairCase.status]}</span></span>
                <strong>{formatMoney(repairCase.repair_cost, settings.currency)}</strong>
              </button>
            ))}
            {!filteredCases.length && <div className="table-empty">ไม่พบเคสซ่อมที่ตรงกับการค้นหา</div>}
          </div>
        </section>

        <section className="case-detail panel">
          {caseMode === 'edit' ? (
            <CaseEditor />
          ) : selectedCase ? (
            <CaseViewer />
          ) : (
            <div className="empty-detail"><Icon name="car"/><h2>เลือกเคสซ่อม</h2><p>เลือกจากรายการด้านซ้ายเพื่อดูรายละเอียด หรือสร้างเคสใหม่</p></div>
          )}
        </section>
      </div>
    );
  }

  function CaseViewer() {
    return (
      <div className="detail-content">
        <div className="detail-heading">
          <div>
            <span className="eyebrow">เคส #{String(selectedCase.id).padStart(4, '0')}</span>
            <h2>{caseTitle(selectedCase)}</h2>
            <span className={`status-pill ${statusClass(selectedCase.status)}`}>{STATUS_LABELS[selectedCase.status]}</span>
          </div>
          {canEdit && <button className="secondary-button" onClick={() => setCaseMode('edit')}><Icon name="edit"/>แก้ไข</button>}
        </div>
        <div className="detail-hero">
          <span className="big-car"><Icon name="car"/></span>
          <div><small>ทะเบียนรถ</small><strong>{selectedCase.license_plate || '-'}</strong><p>{[selectedCase.make, selectedCase.model, selectedCase.vehicle_year].filter(Boolean).join(' ') || 'ยังไม่ระบุรุ่นรถ'}</p></div>
        </div>
        <div className="detail-section">
          <h3>ข้อมูลเจ้าของ</h3>
          <dl>
            <div><dt><Icon name="user"/>เจ้าของรถ</dt><dd>{selectedCase.owner_name || '-'}</dd></div>
            <div><dt><Icon name="phone"/>เบอร์โทรศัพท์</dt><dd>{selectedCase.owner_phone || '-'}</dd></div>
          </dl>
        </div>
        <div className="detail-section">
          <h3>รายละเอียดการซ่อม</h3>
          <p className="issue-box">{selectedCase.issue || '-'}</p>
          <dl className="two-column">
            <div><dt>ค่าใช้จ่ายโดยประมาณ</dt><dd className="cost">{formatMoney(selectedCase.repair_cost, settings.currency)}</dd></div>
            <div><dt>พนักงานรับผิดชอบ</dt><dd>{selectedCase.employee || '-'}</dd></div>
            <div><dt>เลขไมล์</dt><dd>{selectedCase.mileage ? Number(selectedCase.mileage).toLocaleString('th-TH') + ' กม.' : '-'}</dd></div>
            <div><dt>สีรถ</dt><dd>{selectedCase.color || '-'}</dd></div>
          </dl>
        </div>
        {selectedCase.notes && currentUser.role !== 'customer' && <div className="detail-section"><h3>บันทึกภายใน</h3><p className="notes-box">{selectedCase.notes}</p></div>}
      </div>
    );
  }

  function CaseEditor() {
    return (
      <form className="editor-content" onSubmit={saveCase}>
        <div className="detail-heading">
          <div><span className="eyebrow">{selectedId ? 'แก้ไขเคสซ่อม' : 'เคสใหม่'}</span><h2>{selectedId ? caseTitle(draft) : 'เพิ่มเคสซ่อมใหม่'}</h2></div>
          <button type="button" className="icon-button" onClick={() => selectedId ? setCaseMode('view') : setView('dashboard')} aria-label="ปิด"><Icon name="close"/></button>
        </div>
        <div className="form-section">
          <h3>เจ้าของและรถ</h3>
          <div className="form-grid">
            <label>ชื่อเจ้าของ<input required value={draft.owner_name} onChange={(e) => updateDraft('owner_name', e.target.value)} /></label>
            <label>เบอร์โทรศัพท์<input value={draft.owner_phone} onChange={(e) => updateDraft('owner_phone', e.target.value)} /></label>
            <label>บัญชีลูกค้า<select value={draft.customer_id || ''} onChange={(e) => selectCustomer(e.target.value)}>
              <option value="">ไม่ระบุบัญชีลูกค้า</option>
              {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
            </select></label>
            <label>ทะเบียนรถ<input required value={draft.license_plate} onChange={(e) => updateDraft('license_plate', e.target.value.toUpperCase())} /></label>
            <label>ยี่ห้อ<input value={draft.make} onChange={(e) => updateDraft('make', e.target.value)} /></label>
            <label>รุ่น<input value={draft.model} onChange={(e) => updateDraft('model', e.target.value)} /></label>
            <label>ปี<input type="number" min="1900" max="2100" value={draft.vehicle_year || ''} onChange={(e) => updateDraft('vehicle_year', e.target.value)} /></label>
            <label>สี<input value={draft.color} onChange={(e) => updateDraft('color', e.target.value)} /></label>
            <label>เลขไมล์<input type="number" min="0" value={draft.mileage || ''} onChange={(e) => updateDraft('mileage', e.target.value)} /></label>
            <label>เลขตัวถัง VIN<input value={draft.vin} onChange={(e) => updateDraft('vin', e.target.value.toUpperCase())} /></label>
          </div>
        </div>
        <div className="form-section">
          <h3>รายละเอียดงานซ่อม</h3>
          <div className="form-grid">
            <label className="wide">อาการ / สิ่งที่ต้องซ่อม<textarea required rows="4" value={draft.issue} onChange={(e) => updateDraft('issue', e.target.value)} /></label>
            <label>ค่าใช้จ่ายโดยประมาณ<input type="number" min="0" step="0.01" value={draft.repair_cost || ''} onChange={(e) => updateDraft('repair_cost', e.target.value)} /></label>
            <label>พนักงานรับผิดชอบ<input value={draft.employee} onChange={(e) => updateDraft('employee', e.target.value)} /></label>
            <label>สถานะ<select value={draft.status} onChange={(e) => updateDraft('status', e.target.value)}>
              {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
            </select></label>
            <label className="wide">บันทึกภายใน<textarea rows="4" value={draft.notes} onChange={(e) => updateDraft('notes', e.target.value)} /></label>
          </div>
        </div>
        <div className="editor-footer">
          {selectedId && isAdmin && <button type="button" className="danger-button" onClick={deleteCase}>ลบเคส</button>}
          <div><button type="button" className="secondary-button" onClick={() => selectedId ? setCaseMode('view') : setView('dashboard')}>ยกเลิก</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}</button></div>
        </div>
      </form>
    );
  }

  function SettingsPage() {
    return (
      <div className="settings-page">
        <div className="page-heading"><span className="eyebrow">ปรับแต่งระบบ</span><h1>ตั้งค่า</h1><p>จัดการรูปลักษณ์และการแสดงผลของ Pit.Stop</p></div>
        <form className="settings-panel panel" onSubmit={saveSettings}>
          <section>
            <h2>ข้อมูลร้าน</h2>
            <label>ชื่อร้านหรือศูนย์บริการ<input value={settingsDraft.shopName} onChange={(e) => setSettingsDraft({...settingsDraft, shopName: e.target.value})}/></label>
          </section>
          <section>
            <h2>รูปลักษณ์</h2>
            <div className="theme-options">
              <button type="button" className={settingsDraft.theme === 'dark' ? 'selected' : ''} onClick={() => setSettingsDraft({...settingsDraft, theme: 'dark'})}><span className="theme-preview dark"/><strong>โหมดมืด</strong><small>เหมาะกับการใช้งานในอู่</small></button>
              <button type="button" className={settingsDraft.theme === 'light' ? 'selected' : ''} onClick={() => setSettingsDraft({...settingsDraft, theme: 'light'})}><span className="theme-preview light"/><strong>โหมดสว่าง</strong><small>อ่านง่ายในสภาพแสงดี</small></button>
            </div>
          </section>
          <section>
            <h2>การแสดงผล</h2>
            <div className="settings-grid">
              <label>สกุลเงิน<select value={settingsDraft.currency} onChange={(e) => setSettingsDraft({...settingsDraft, currency: e.target.value})}><option value="THB">บาทไทย (THB)</option><option value="USD">ดอลลาร์สหรัฐ (USD)</option></select></label>
              <label className="toggle-label"><span><strong>รายการแบบกระชับ</strong><small>ลดช่องว่างในตารางเคสซ่อม</small></span><input type="checkbox" checked={settingsDraft.compactList} onChange={(e) => setSettingsDraft({...settingsDraft, compactList: e.target.checked})}/></label>
            </div>
          </section>
          <div className="settings-footer"><button type="submit" className="primary-button">บันทึกการตั้งค่า</button></div>
        </form>
        {isAdmin && (
          <section className="account-manager panel">
            <div className="account-manager-heading">
              <div><span className="eyebrow">สิทธิ์การเข้าถึง</span><h2>จัดการบัญชีผู้ใช้</h2><p>สร้างและลบบัญชีผู้ดูแล พนักงาน และลูกค้า</p></div>
            </div>
            <form className="account-create" onSubmit={createAccount}>
              <label>ชื่อ<input required value={accountDraft.name} onChange={(e) => setAccountDraft({...accountDraft, name: e.target.value})}/></label>
              <label>อีเมล<input required type="email" value={accountDraft.email} onChange={(e) => setAccountDraft({...accountDraft, email: e.target.value})}/></label>
              <label>เบอร์โทร<input value={accountDraft.phone} onChange={(e) => setAccountDraft({...accountDraft, phone: e.target.value})}/></label>
              <label>รหัสผ่าน<input required type="password" minLength="8" value={accountDraft.password} onChange={(e) => setAccountDraft({...accountDraft, password: e.target.value})}/></label>
              <label>บทบาท<select value={accountDraft.role} onChange={(e) => setAccountDraft({...accountDraft, role: e.target.value})}>
                <option value="admin">ผู้ดูแลระบบ</option><option value="employee">พนักงาน</option><option value="customer">ลูกค้า</option>
              </select></label>
              <button className="primary-button" type="submit" disabled={accountSaving}>{accountSaving ? 'กำลังสร้าง...' : 'สร้างบัญชี'}</button>
            </form>
            <div className="account-list">
              {users.map((user) => (
                <div className="account-row" key={user.id}>
                  <span className="account-avatar">{user.name.charAt(0).toUpperCase()}</span>
                  <span className="account-copy"><strong>{user.name}</strong><small>{user.email}</small></span>
                  <select value={user.role} disabled={user.id === currentUser.id} onChange={(e) => changeAccountRole(user.id, e.target.value)}>
                    <option value="admin">ผู้ดูแลระบบ</option><option value="employee">พนักงาน</option><option value="customer">ลูกค้า</option>
                  </select>
                  {user.id !== currentUser.id && <button className="danger-button" onClick={() => deleteAccount(user.id)}>ลบ</button>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (authLoading) return <div className="auth-loading">กำลังโหลด Pit.Stop...</div>;
  if (!currentUser) return <AuthPage />;

  return (
    <div className="app-shell">
      <aside className={mobileNavOpen ? 'sidebar open' : 'sidebar'}>
        <div className="brand"><span className="brand-mark">P<span>.</span></span><div><strong>{settings.shopName}</strong><small>ระบบจัดการอู่ซ่อมรถ</small></div></div>
        <nav aria-label="เมนูหลัก">
          {canEdit && <button className={view === 'dashboard' ? 'active' : ''} onClick={() => navigate('dashboard')}><Icon name="dashboard"/><span>ภาพรวม</span></button>}
          <button className={view === 'cases' ? 'active' : ''} onClick={() => navigate('cases')}><Icon name="cases"/><span>เคสซ่อม</span><em>{cases.length}</em></button>
          {canEdit && <button className={view === 'settings' ? 'active' : ''} onClick={() => navigate('settings')}><Icon name="settings"/><span>ตั้งค่า</span></button>}
        </nav>
        <div className="sidebar-bottom">
          {canEdit && <button className="quick-add" onClick={createCase}><Icon name="plus"/><span>เพิ่มเคสใหม่</span></button>}
          <button className="profile-card" onClick={logout}>
            <span className="profile-avatar">{currentUser.name.charAt(0).toUpperCase()}</span>
            <span><strong>{currentUser.name}</strong><small>{ROLE_LABELS[currentUser.role]}</small></span>
            <b>ออกจากระบบ</b>
          </button>
        </div>
      </aside>
      {mobileNavOpen && <button className="nav-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="ปิดเมนู"/>}

      <main className="workspace">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileNavOpen(true)} aria-label="เปิดเมนู"><Icon name="menu"/></button>
          <div className="breadcrumb"><span>Pit.Stop</span><b>/</b><strong>{view === 'dashboard' ? 'ภาพรวม' : view === 'cases' ? 'เคสซ่อม' : 'ตั้งค่า'}</strong></div>
          <div className="topbar-actions">
            {canEdit && <button className="header-add" onClick={createCase}><Icon name="plus"/>เพิ่มเคส</button>}
            <button className="theme-button" onClick={() => setSettings({...settings, theme: settings.theme === 'dark' ? 'light' : 'dark'})} aria-label="สลับโหมดสี">{settings.theme === 'dark' ? '☀' : '☾'}</button>
          </div>
        </header>
        {error && <div className="error-banner" role="alert">{error}</div>}
        {view === 'dashboard' ? Dashboard() : view === 'cases' ? CasesPage() : SettingsPage()}
      </main>
    </div>
  );
}
