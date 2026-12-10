// === cloud-coach.js: Управление доступом для тренеров ===

async function fetchMyCoachLinks() {
  const sb = window.CloudSyncAuth.getClient();
  if (!sb || !window.CloudSyncCore.activeUser) return null;
  try {
    const { data, error } = await sb
      .from('coach_links')
      .select('id, coach_email, status, created_at')
      .eq('athlete_id', window.CloudSyncCore.activeUser.id)
      .order('created_at', { ascending: false });
    if (error) return null;
    AppState.coachesWithAccess = (data || []).map(r => ({
      id: r.id,
      email: r.coach_email,
      name: r.coach_email.split('@')[0],
      status: r.status
    }));
    if (typeof window.renderCabinetPanel === 'function') window.renderCabinetPanel();
    return AppState.coachesWithAccess;
  } catch (e) {
    return null;
  }
}

async function grantCoachAccess(coachEmail) {
  const sb = window.CloudSyncAuth.getClient();
  const cleanEmail = String(coachEmail || '').trim().toLowerCase();
  if (!cleanEmail) return { error: { message: 'Укажите email тренера' } };
  if (!sb || !window.CloudSyncCore.activeUser) {
    if (!AppState.coachesWithAccess.some(c => String(c.email || '').toLowerCase() === cleanEmail)) {
      AppState.coachesWithAccess.push({ email: cleanEmail, name: cleanEmail.split('@')[0], status: 'local' });
    }
    return { data: null, error: null };
  }
  const { data, error } = await sb
    .from('coach_links')
    .upsert({
      athlete_id: window.CloudSyncCore.activeUser.id,
      athlete_name: AppState.currentUser.name || cleanEmail,
      athlete_email: (AppState.currentUser.email || '').toLowerCase(),
      invite_code: AppState.currentUser.inviteCode || ('ATH-' + window.CloudSyncCore.activeUser.id.slice(0, 4).toUpperCase()),
      coach_email: cleanEmail,
      status: 'active'
    }, { onConflict: 'athlete_id,coach_email' })
    .select();
  if (!error) await fetchMyCoachLinks();
  return { data, error };
}

async function revokeCoachAccess(coachEmail) {
  const sb = window.CloudSyncAuth.getClient();
  const cleanEmail = String(coachEmail || '').trim().toLowerCase();
  if (!sb || !window.CloudSyncCore.activeUser) {
    AppState.coachesWithAccess = AppState.coachesWithAccess.filter(c => String(c.email || '').toLowerCase() !== cleanEmail);
    return { error: null };
  }
  const { error } = await sb
    .from('coach_links')
    .delete()
    .eq('athlete_id', window.CloudSyncCore.activeUser.id)
    .eq('coach_email', cleanEmail);
  if (!error) await fetchMyCoachLinks();
  return { error };
}

async function fetchCoachAthletes() {
  const sb = window.CloudSyncAuth.getClient();
  if (!sb || !window.CloudSyncCore.activeUser || !window.CloudSyncCore.activeUser.email) return null;
  try {
    const { data: links, error: lErr } = await sb
      .from('coach_links')
      .select('athlete_id, athlete_name, athlete_email, status')
      .ilike('coach_email', window.CloudSyncCore.activeUser.email.trim())
      .eq('status', 'active');
    if (lErr) {
      console.warn('coach_links fetch error:', lErr.message);
      return null;
    }
    const selfItem = { id: 'self', name: 'Вы (Личный профиль)', sport: 'Личный профиль', isSelf: true };
    const athleteIds = (links || []).map(l => l.athlete_id).filter(Boolean);
    if (!athleteIds.length) {
      AppState.coachAthletes = [selfItem];
      if (typeof window.renderCoachPanel === 'function' && AppState.activeTab === 'coach') window.renderCoachPanel();
      return AppState.coachAthletes;
    }
    const [udRes, wRes] = await Promise.all([
      sb.from('user_data').select('user_id, data_key, data_value').in('user_id', athleteIds),
      sb.from('workouts').select('user_id, data').in('user_id', athleteIds)
    ]);
    if (udRes.error) {
      console.warn('athlete user_data fetch error:', udRes.error.message);
      return null;
    }
    const byUser = {};
    (udRes.data || []).forEach(r => {
      if (!byUser[r.user_id]) byUser[r.user_id] = {};
      byUser[r.user_id][r.data_key] = r.data_value;
    });
    const workoutsByUser = {};
    if (!wRes.error && Array.isArray(wRes.data)) {
      wRes.data.forEach(r => {
        if (!workoutsByUser[r.user_id]) workoutsByUser[r.user_id] = [];
        if (r.data) workoutsByUser[r.user_id].push(r.data);
      });
    }
    const built = (links || []).map(l => {
      const d = byUser[l.athlete_id] || {};
      const wList = (workoutsByUser[l.athlete_id] && workoutsByUser[l.athlete_id].length)
        ? workoutsByUser[l.athlete_id]
        : (Array.isArray(d[window.STORAGE_KEY_WORKOUTS]) ? d[window.STORAGE_KEY_WORKOUTS] : []);
      const hList = Array.isArray(d[window.STORAGE_KEY_HRV]) ? d[window.STORAGE_KEY_HRV] : [];
      const hpList = Array.isArray(d[window.STORAGE_KEY_HOOPER]) ? d[window.STORAGE_KEY_HOOPER] : [];
      const pObj = d[window.STORAGE_KEY_PROFILE] || null;
      return window.buildAthleteSnapshot(l.athlete_id, l.athlete_name || l.athlete_email || 'Спортсмен', null, wList, hList, hpList, pObj);
    });
    AppState.coachAthletes = [selfItem, ...built];
    if (typeof window.renderCoachPanel === 'function' && AppState.activeTab === 'coach') window.renderCoachPanel();
    return AppState.coachAthletes;
  } catch (e) {
    return null;
  }
}

window.CloudSyncCoach = {
  fetchMyCoachLinks,
  grantCoachAccess,
  revokeCoachAccess,
  fetchCoachAthletes
};
