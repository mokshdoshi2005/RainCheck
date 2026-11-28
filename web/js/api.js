// All server communication. No library needed.
const api = (() => {
  const { SUPABASE_URL: url, SUPABASE_KEY: key } = window.CONFIG;
  const HOST = 'party.host';

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  async function request(path, body, token) {
    const headers = { apikey: key, 'Content-Type': 'application/json' };
    // New "sb_publishable_" keys are not JWTs, so they only go in the apikey header.
    if (token || key.startsWith('eyJ')) headers.Authorization = `Bearer ${token || key}`;
    let res;
    try {
      res = await fetch(url + path, { method: 'POST', headers, body: JSON.stringify(body) });
    } catch {
      throw new Error('Could not reach the server. Check your connection.');
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) {
      const err = new Error(data?.message || data?.msg || data?.error_description || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const rpc = (name, args = {}, token) => request(`/rest/v1/rpc/${name}`, args, token);

  let hostSession = store.get(HOST);
  const saveHost = (s) => {
    hostSession = s && { access: s.access_token, refresh: s.refresh_token, expires: Date.now() + s.expires_in * 1000 };
    store.set(HOST, hostSession);
  };

  async function hostRpc(name, args) {
    if (hostSession && Date.now() > hostSession.expires - 60000) {
      try {
        saveHost(await request('/auth/v1/token?grant_type=refresh_token', { refresh_token: hostSession.refresh }));
      } catch (e) {
        if (e.status) saveHost(null); // refresh rejected (not just offline)
        throw e;
      }
    }
    if (!hostSession) throw Object.assign(new Error('Please sign in.'), { status: 401 });
    return rpc(name, args, hostSession.access);
  }

  return {
    store,
    guest: rpc,
    host: hostRpc,
    isHost: () => !!hostSession,
    signIn: async (email, password) => saveHost(await request('/auth/v1/token?grant_type=password', { email, password })),
    signOut: () => saveHost(null),
  };
})();
