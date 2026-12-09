// === events-workouts-journal.js: Фильтры журнала тренировок (период, спорт, поиск) ===

window.initWorkoutJournalEvents = function () {
  // Period filters, search, and pagination listeners
  const formatShortDate = (iso) => {
    if (!iso || iso.length < 10) return iso;
    return `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  };
  const syncWorkoutsPeriodUI = () => {
    const clr = document.getElementById('btn-workouts-date-clear');
    const btn = document.getElementById('btn-workouts-period');
    const lbl = document.getElementById('workouts-period-label');
    const hasRange = !!(window.workoutsDateFrom || window.workoutsDateTo);
    if (clr) clr.classList.toggle('hidden', !hasRange);
    if (lbl) {
      if (window.workoutsDateFrom && window.workoutsDateTo) lbl.textContent = `${formatShortDate(window.workoutsDateFrom)} – ${formatShortDate(window.workoutsDateTo)}`;
      else if (window.workoutsDateFrom) lbl.textContent = `с ${formatShortDate(window.workoutsDateFrom)}`;
      else if (window.workoutsDateTo) lbl.textContent = `по ${formatShortDate(window.workoutsDateTo)}`;
      else lbl.textContent = 'Период';
    }
    if (btn) {
      btn.className = hasRange
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg transition'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg transition';
    }
  };
  const periodPop = document.getElementById('workouts-period-popover');
  document.getElementById('btn-workouts-period').addEventListener('click', (e) => {
    e.stopPropagation();
    if (periodPop) periodPop.classList.toggle('hidden');
  });
  document.getElementById('btn-workouts-period-close').addEventListener('click', () => {
    if (periodPop) periodPop.classList.add('hidden');
  });
  document.getElementById('workouts-date-from').addEventListener('change', (e) => {
    window.workoutsDateFrom = e.target.value || '';
    window.workoutsVisibleLimit = 15;
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('workouts-date-to').addEventListener('change', (e) => {
    window.workoutsDateTo = e.target.value || '';
    window.workoutsVisibleLimit = 15;
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('btn-workouts-date-clear').addEventListener('click', () => {
    window.workoutsDateFrom = '';
    window.workoutsDateTo = '';
    document.getElementById('workouts-date-from').value = '';
    document.getElementById('workouts-date-to').value = '';
    window.workoutsVisibleLimit = 15;
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('workouts-sport-filter').addEventListener('change', (e) => {
    window.workoutsSportFilter = e.target.value;
    renderWorkoutsJournal();
  });
  document.getElementById('workouts-search').addEventListener('input', (e) => {
    window.workoutsSearchQuery = e.target.value;
    window.workoutsVisibleLimit = 15;
    renderWorkoutsJournal();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-clear-workout-filters]')) return;
    window.workoutsSearchQuery = '';
    window.workoutsSportFilter = 'all';
    window.workoutsDateFrom = '';
    window.workoutsDateTo = '';
    window.workoutsVisibleLimit = 15;
    document.getElementById('workouts-search').value = '';
    document.getElementById('workouts-sport-filter').value = 'all';
    document.getElementById('workouts-date-from').value = '';
    document.getElementById('workouts-date-to').value = '';
    if (periodPop) periodPop.classList.add('hidden');
    syncWorkoutsPeriodUI();
    renderWorkoutsJournal();
  });
  document.getElementById('btn-workouts-more').addEventListener('click', () => {
    window.workoutsVisibleLimit += 15;
    renderWorkoutsJournal();
  });
};
