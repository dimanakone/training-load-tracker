// === cloud.js: Сборщик модулей облачной синхронизации (Supabase + Intervals.icu) ===

window.CloudSync = {
  ...window.CloudSyncCore,
  ...window.CloudSyncPush,
  ...window.CloudSyncPull,
  ...window.CloudSyncAuth,
  ...window.CloudSyncCoach,
  ...window.CloudSyncIntervals,
  isLoggedIn: () => Boolean(window.CloudSyncCore.activeUser)
};
