import { useEffect, useMemo, useState } from 'react';
import { getAdmin, getAdminMe, getOverview, getUsers, loginAdmin, postAdmin, putAdmin } from './api';

const tabs = ['dashboard', 'users', 'content', 'moderation', 'operations', 'finance', 'audit'];

function useSession() {
  const [token, setToken] = useState(() => localStorage.getItem('admin_token') || '');
  const [me, setMe] = useState(null);

  useEffect(() => {
    if (!token) return;
    localStorage.setItem('admin_token', token);
    getAdminMe(token)
      .then((res) => setMe(res.admin))
      .catch(() => {
        setToken('');
        setMe(null);
        localStorage.removeItem('admin_token');
      });
  }, [token]);

  return { token, setToken, me, setMe };
}

function Login({ onSuccess }) {
  const [emailOrCircleId, setEmailOrCircleId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  return (
    <div className="loginCard">
      <h2>Circle Admin Login</h2>
      <input
        placeholder="Email or Circle ID"
        value={emailOrCircleId}
        onChange={(e) => setEmailOrCircleId(e.target.value)}
      />
      <input
        placeholder="Password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button
        onClick={async () => {
          try {
            setError('');
            const out = await loginAdmin(emailOrCircleId, password);
            onSuccess(out.accessToken);
          } catch (e) {
            setError(e.message || 'Login failed');
          }
        }}
      >
        Sign In
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}

function App() {
  const { token, setToken, me } = useSession();
  const [activeTab, setActiveTab] = useState('dashboard');

  if (!token) {
    return <Login onSuccess={setToken} />;
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <h3>Circle Admin</h3>
        <p>{me?.email || '...'}</p>
        <p>Roles: {(me?.roles || []).join(', ') || 'allowlist'}</p>
        {tabs.map((tab) => (
          <button key={tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>
            {tab}
          </button>
        ))}
        <button
          onClick={() => {
            localStorage.removeItem('admin_token');
            setToken('');
          }}
        >
          Sign Out
        </button>
      </aside>
      <main className="content">
        {activeTab === 'dashboard' ? <Dashboard token={token} /> : null}
        {activeTab === 'users' ? <Users token={token} me={me} /> : null}
        {activeTab === 'content' ? <ContentConfig token={token} /> : null}
        {activeTab === 'moderation' ? <Moderation token={token} /> : null}
        {activeTab === 'operations' ? <Operations token={token} /> : null}
        {activeTab === 'finance' ? <Finance token={token} /> : null}
        {activeTab === 'audit' ? <Audit token={token} /> : null}
      </main>
    </div>
  );
}

function safeParseJson(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function Dashboard({ token }) {
  const [counts, setCounts] = useState(null);
  const [funnel, setFunnel] = useState(null);
  useEffect(() => {
    getOverview(token).then((r) => setCounts(r.counts));
    getAdmin(token, '/api/admin/analytics/funnel').then((r) => setFunnel(r.funnel));
  }, [token]);
  return (
    <section>
      <h2>Dashboard</h2>
      <pre>{JSON.stringify(counts, null, 2)}</pre>
      <pre>{JSON.stringify(funnel, null, 2)}</pre>
    </section>
  );
}

function Users({ token, me }) {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const canRoleManage = useMemo(
    () => (me?.roles || []).includes('superadmin') || Boolean(me?.allowlistAccess),
    [me]
  );
  const load = () => getUsers(token, search).then((r) => setUsers(r.users || []));
  useEffect(load, [token]);
  return (
    <section>
      <h2>Users & Roles</h2>
      <div className="row">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users" />
        <button onClick={load}>Search</button>
      </div>
      {users.map((u) => (
        <div key={u.userId} className="card">
          <strong>{u.displayName}</strong> ({u.email || 'no email'}) [{u.accountStatus}]
          <div>Roles: {(u.roles || []).join(', ') || 'none'}</div>
          <div className="row">
            <button onClick={() => postAdmin(token, `/api/admin/users/${u.userId}/force-logout`, {}).then(load)}>
              Force Logout
            </button>
            <button onClick={() => postAdmin(token, `/api/admin/users/${u.userId}/suspend`, {}).then(load)}>
              Suspend
            </button>
            <button onClick={() => postAdmin(token, `/api/admin/users/${u.userId}/unsuspend`, {}).then(load)}>
              Unsuspend
            </button>
            {canRoleManage ? (
              <>
                <button
                  onClick={() =>
                    postAdmin(token, `/api/admin/users/${u.userId}/roles/grant`, { role: 'admin' }).then(load)
                  }
                >
                  Grant Admin
                </button>
                <button
                  onClick={() =>
                    postAdmin(token, `/api/admin/users/${u.userId}/roles/grant`, { role: 'superadmin' }).then(load)
                  }
                >
                  Grant Superadmin
                </button>
                <button
                  onClick={() =>
                    postAdmin(token, `/api/admin/users/${u.userId}/roles/revoke`, { role: 'admin' }).then(load)
                  }
                >
                  Revoke Admin
                </button>
              </>
            ) : null}
          </div>
        </div>
      ))}
    </section>
  );
}

function ContentConfig({ token }) {
  const [value, setValue] = useState({ featureFlags: {}, maintenance: { enabled: false, message: '' } });
  const load = () => getAdmin(token, '/api/admin/content/config').then((r) => setValue(r.config));
  useEffect(load, [token]);
  return (
    <section>
      <h2>Content & Config</h2>
      <textarea
        value={JSON.stringify(value, null, 2)}
        onChange={(e) => setValue(safeParseJson(e.target.value, value))}
      />
      <button onClick={() => putAdmin(token, '/api/admin/content/config', value).then(load)}>Save Config</button>
    </section>
  );
}

function Moderation({ token }) {
  const [items, setItems] = useState([]);
  const load = () => getAdmin(token, '/api/admin/moderation/reports').then((r) => setItems(r.items || []));
  useEffect(load, [token]);
  return (
    <section>
      <h2>Moderation</h2>
      {items.map((item) => (
        <div key={item.id} className="card">
          <strong>{item.target_type}</strong> #{item.target_id} [{item.status}]
          <p>{item.reason}</p>
          <div className="row">
            <button
              onClick={() =>
                postAdmin(token, `/api/admin/moderation/reports/${item.id}/action`, { status: 'resolved' }).then(load)
              }
            >
              Resolve
            </button>
            <button
              onClick={() =>
                postAdmin(token, `/api/admin/moderation/reports/${item.id}/action`, { status: 'rejected' }).then(load)
              }
            >
              Reject
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

function Operations({ token }) {
  const [flags, setFlags] = useState({});
  const [maintenance, setMaintenance] = useState({ enabled: false, message: '' });
  const load = () => {
    getAdmin(token, '/api/admin/ops/flags').then((r) => setFlags(r.flags || {}));
    getAdmin(token, '/api/admin/ops/maintenance').then((r) => setMaintenance(r.maintenance || {}));
  };
  useEffect(load, [token]);
  return (
    <section>
      <h2>Operations</h2>
      <h3>Feature Flags</h3>
      <textarea
        value={JSON.stringify(flags, null, 2)}
        onChange={(e) => setFlags(safeParseJson(e.target.value, flags))}
      />
      <button onClick={() => putAdmin(token, '/api/admin/ops/flags', { flags }).then(load)}>Save Flags</button>
      <h3>Maintenance</h3>
      <label>
        <input
          type="checkbox"
          checked={Boolean(maintenance.enabled)}
          onChange={(e) => setMaintenance((v) => ({ ...v, enabled: e.target.checked }))}
        />
        Enabled
      </label>
      <input
        value={maintenance.message || ''}
        onChange={(e) => setMaintenance((v) => ({ ...v, message: e.target.value }))}
      />
      <button onClick={() => putAdmin(token, '/api/admin/ops/maintenance', maintenance).then(load)}>
        Save Maintenance
      </button>
    </section>
  );
}

function Finance({ token }) {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    getAdmin(token, '/api/admin/finance/status').then((r) => setStatus(r));
  }, [token]);
  return (
    <section>
      <h2>Finance</h2>
      <pre>{JSON.stringify(status, null, 2)}</pre>
      <button
        onClick={() =>
          postAdmin(token, '/api/admin/finance/actions', { kind: 'refund_preview' }).catch((e) =>
            alert(`Expected stub error: ${e.message}`)
          )
        }
      >
        Trigger Stub Action
      </button>
    </section>
  );
}

function Audit({ token }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    getAdmin(token, '/api/admin/audit-logs').then((r) => setItems(r.items || []));
  }, [token]);
  return (
    <section>
      <h2>Audit Logs</h2>
      <pre>{JSON.stringify(items, null, 2)}</pre>
    </section>
  );
}

export default App;
