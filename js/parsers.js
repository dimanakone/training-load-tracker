// === parsers.js: Точка входа парсеров файлов тренировок ===

window.handleFiles = async function (fileList) {
  const mMan = document.getElementById('modal-manual');
  if (mMan) mMan.classList.add('hidden');

  const files = Array.from(fileList);
  if (!files.length) return;

  let importedCount = 0;
  let skippedDups = 0;
  let firstNewId = null;

  for (const file of files) {
    const ext = file.name.split('.').pop().toLowerCase();
    let parsed = [];

    if (ext === 'fit') {
      const buf = await file.arrayBuffer();
      parsed = window.parseFIT(buf, file.name);
    } else {
      const text = await file.text();
      if (ext === 'tcx' || (ext === 'xml' && text.includes('TrainingCenterDatabase'))) {
        parsed = window.parseTCX(text, file.name);
      } else if (ext === 'gpx' || text.includes('<gpx')) {
        parsed = window.parseGPX(text, file.name);
      } else if (ext === 'csv') {
        parsed = window.parseWorkoutCSV(text, file.name);
      }
    }

    if (parsed.length > 0) {
      for (const item of parsed) {
        const isDup = AppState.workouts.some((existing) => {
          if (item.externalId && existing.externalId && item.externalId === existing.externalId) return true;
          if (item.startedAt && existing.startedAt) {
            const t1 = Date.parse(item.startedAt);
            const t2 = Date.parse(existing.startedAt);
            if (!isNaN(t1) && !isNaN(t2) && Math.abs(t1 - t2) <= 120000) return true;
            return false;
          }
          return existing.date === item.date &&
            (existing.sport || '').toLowerCase() === (item.sport || '').toLowerCase() &&
            Math.abs((existing.durationMin || 0) - (item.durationMin || 0)) <= 1;
        });
        if (isDup) {
          skippedDups++;
          continue;
        }
        AppState.workouts.unshift(item);
        if (!firstNewId && calcSessionRpe(item) === null) firstNewId = item.id;
        importedCount++;
      }
    } else {
      showToast(`Не удалось распознать тренировки в файле ${file.name}`, 'error');
    }
  }

  if (importedCount > 0) {
    sortWorkoutsChrono(AppState.workouts);
    saveState();
    renderAll();
    showToast(`Импортировано тренировок: ${importedCount}${skippedDups ? ` (пропущено дублей: ${skippedDups})` : ''}. Заполните RPE!`, 'success');
    if (firstNewId) openRpeModal(firstNewId, { isNew: true });
  } else if (skippedDups > 0) {
    showToast(`Все тренировки из файла уже есть в журнале (пропущено дублей: ${skippedDups})`, 'info');
  }
};
