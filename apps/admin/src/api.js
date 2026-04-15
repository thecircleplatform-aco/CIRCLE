const API_BASE = (import.meta.env.VITE_ADMIN_API_BASE || 'http://localhost:3004').replace(/\/$/, '');

function jsonHeaders(token) {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${token}`,
  };
}

async function parseResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || 'request_failed');
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function loginAdmin(emailOrCircleId, password) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ emailOrCircleId, password }),
  });
  return parseResponse(res);
}

export async function getAdminMe(token) {
  const res = await fetch(`${API_BASE}/api/admin/me`, {
    headers: jsonHeaders(token),
  });
  return parseResponse(res);
}

export async function getOverview(token) {
  const res = await fetch(`${API_BASE}/api/admin/overview`, { headers: jsonHeaders(token) });
  return parseResponse(res);
}

export async function getUsers(token, search = '') {
  const res = await fetch(`${API_BASE}/api/admin/users?search=${encodeURIComponent(search)}`, {
    headers: jsonHeaders(token),
  });
  return parseResponse(res);
}

export async function postAdmin(token, path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: jsonHeaders(token),
    body: JSON.stringify(body || {}),
  });
  return parseResponse(res);
}

export async function putAdmin(token, path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'PUT',
    headers: jsonHeaders(token),
    body: JSON.stringify(body || {}),
  });
  return parseResponse(res);
}

export async function getAdmin(token, path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: jsonHeaders(token),
  });
  return parseResponse(res);
}
