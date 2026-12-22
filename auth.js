/* 간편 로그인(카카오·구글) + 계정별 저장 */
const Cloud = (() => {
  const cfg = window.CONFIG || {};
  const sb = cfg.url && cfg.key && window.supabase ? window.supabase.createClient(cfg.url, cfg.key) : null;
  let uid = null, timer = 0, pending = null;
  async function push() {
    clearTimeout(timer);
    if (!sb || !uid || !pending) return;
    const data = pending; pending = null;
    const { error } = await sb.from('states').upsert({ user_id: uid, data, updated_at: new Date().toISOString() });
    if (error) pending = pending || data; // 다음 저장 때 다시 보낸다
  }
  addEventListener('online', push);
  document.addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  return {
    ready: !!sb,
    async user() { if (!sb) return null; const { data } = await sb.auth.getSession(); uid = data.session?.user.id || null; return uid; },
    login: provider => sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } }),
    async load() { const { data, error } = await sb.from('states').select('data').eq('user_id', uid).maybeSingle(); if (error) throw error; return data?.data || null; },
    save(state) { if (!uid) return; pending = JSON.parse(JSON.stringify(state)); clearTimeout(timer); timer = setTimeout(push, 800); },
    async logout() { await push(); await sb?.auth.signOut(); uid = null; },
  };
})();
