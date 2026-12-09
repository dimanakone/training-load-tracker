// === events-workouts.js: Инициализация событий тренировок (точка входа) ===

window.initWorkoutEvents = function () {
  if (typeof window.initWorkoutRPEEvents === 'function') window.initWorkoutRPEEvents();
  if (typeof window.initWorkoutImportEvents === 'function') window.initWorkoutImportEvents();
  if (typeof window.initWorkoutJournalEvents === 'function') window.initWorkoutJournalEvents();
};
