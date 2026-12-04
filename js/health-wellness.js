// === health-wellness.js: Индекс Хупера, Вес и состав тела, Web Bluetooth (весы) ===

function renderHooperHistoryTable(sortedAsc) {
  const tbody = document.getElementById('hooper-history-tbody');
  const mobList = document.getElementById('hooper-history-mobile');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (mobList) mobList.innerHTML = '';
  const desc = [...filterByPeriod(sortedAsc, hooperPeriod)].reverse();
  const moreWrap = document.getElementById('hooper-more-wrap');
  const moreBtn = document.getElementById('btn-hooper-more');
  if (desc.length === 0) {
    if (moreWrap) moreWrap.classList.add('hidden');
    tbody.innerHTML = '<tr><td colspan="7" class="py-4 text-center text-slate-400">Оценок Индекса Хупера за выбранный период нет</td></tr>';
    if (mobList) mobList.innerHTML = '<div class="py-4 px-3 text-center text-xs text-slate-400">Оценок Индекса Хупера за выбранный период нет</div>';
    return;
  }
  const visible = desc.slice(0, hooperVisibleLimit);
  const rem = desc.length - visible.length;
  if (moreWrap && moreBtn) {
    moreWrap.classList.toggle('hidden', rem <= 0);
    const stepHp = parseInt(hooperPeriod, 10) || 14;
    moreBtn.textContent = `Показать дальше (+${Math.min(stepHp, rem)} · осталось ${rem})`;
  }
  for (const hp of visible) {
    const tagsHtml = (dayTagsMap[hp.date] && dayTagsMap[hp.date].length)
      ? `<div class="flex flex-wrap gap-1 mt-0.5">${dayTagsMap[hp.date].map(t => `<span class="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px]">${escapeHtml(t)}</span>`).join('')}</div>`
      : '';
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">${hp.date}${tagsHtml}</td>
      <td class="py-2 px-3 text-slate-700">${hp.sleep}</td>
      <td class="py-2 px-3 text-slate-700">${hp.fatigue}</td>
      <td class="py-2 px-3 text-slate-700">${hp.stress}</td>
      <td class="py-2 px-3 text-slate-700">${hp.soreness}</td>
      <td class="py-2 px-3 font-bold text-amber-700 whitespace-nowrap">${hp.total} / 28</td>
      <td class="py-2 px-3 text-right whitespace-nowrap">
        <button type="button" data-edit-hp="${hp.id}" class="text-slate-700 hover:text-emerald-700 hover:underline font-medium mr-2">Изменить</button>
        <button type="button" data-del-hp="${hp.id}" class="text-rose-600 hover:underline font-medium">Удалить</button>
      </td>
    `;
    tbody.appendChild(tr);

    if (mobList) {
      const card = document.createElement('div');
      card.className = 'p-3 space-y-2 text-xs';
      card.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="font-medium text-slate-800">${hp.date}</span>
            ${tagsHtml}
          </div>
          <span class="font-bold text-amber-700 whitespace-nowrap">${hp.total} / 28</span>
        </div>
        <div class="grid grid-cols-4 gap-1.5 text-[11px]">
          <div><span class="text-slate-400">Сон:</span> <span class="font-semibold text-slate-700">${hp.sleep}</span></div>
          <div><span class="text-slate-400">Устал.:</span> <span class="font-semibold text-slate-700">${hp.fatigue}</span></div>
          <div><span class="text-slate-400">Стресс:</span> <span class="font-semibold text-slate-700">${hp.stress}</span></div>
          <div><span class="text-slate-400">Мышцы:</span> <span class="font-semibold text-slate-700">${hp.soreness}</span></div>
        </div>
        <div class="flex items-center justify-end gap-3 pt-0.5">
          <button type="button" data-edit-hp="${hp.id}" class="text-slate-700 hover:text-emerald-700 font-medium">Изменить</button>
          <button type="button" data-del-hp="${hp.id}" class="text-rose-600 font-medium">Удалить</button>
        </div>
      `;
      mobList.appendChild(card);
    }
  }
  const hpScope = mobList ? [tbody, mobList] : [tbody];
  hpScope.forEach(root => root.querySelectorAll('[data-edit-hp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = hooperLogs.find(x => x.id === btn.getAttribute('data-edit-hp'));
      if (!item) return;
      document.getElementById('hp-date').value = item.date;
      document.getElementById('hp-sleep').value = item.sleep;
      document.getElementById('hp-fatigue').value = item.fatigue;
      document.getElementById('hp-stress').value = item.stress;
      document.getElementById('hp-soreness').value = item.soreness;
      document.getElementById('hp-sleep').dispatchEvent(new Event('input'));
      selectedHooperTags = [...(dayTagsMap[item.date] || [])];
      renderHooperTagsGrid();
      const delHpBtn = document.getElementById('btn-delete-hooper');
      if (delHpBtn) delHpBtn.classList.remove('hidden');
      document.getElementById('modal-hooper').classList.remove('hidden');
    });
  }));
  hpScope.forEach(root => root.querySelectorAll('[data-del-hp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-hp');
      const item = hooperLogs.find(x => x.id === id);
      const dtLabel = item ? item.date : '';
      openConfirmModal(
        'Удалить оценку Индекса Хупера?',
        `Вы действительно хотите удалить оценку Индекса Хупера${dtLabel ? ` за ${dtLabel}` : ''}? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          hooperLogs = hooperLogs.filter(x => x.id !== id);
          saveState();
          renderAll();
          showToast('Оценка Индекса Хупера удалена');
        }
      );
    });
  }));
}

function getInitialSampleWeight() {
  const sample = [
    [29, 74.4, 16.0], [28, 74.3, 16.0], [26, 74.1, 15.9], [25, 74.2, 15.9],
    [24, 74.0, 15.8], [22, 73.8, 15.7], [21, 74.1, 15.7], [19, 73.7, 15.6],
    [18, 73.6, 15.5], [17, 73.8, 15.5], [15, 73.5, 15.4], [14, 73.4, 15.3],
    [13, 73.2, 15.2], [12, 73.3, 15.2], [11, 73.0, 15.1], [10, 72.9, 15.0],
    [9, 73.1, 15.0], [8, 72.8, 14.9], [7, 72.7, 14.8], [6, 72.5, 14.7],
    [5, 72.6, 14.7], [4, 72.4, 14.6], [3, 72.2, 14.5], [2, 72.1, 14.4],
    [1, 71.9, 14.3]
  ];
  return sample.map(([d, w, bf], idx) => ({
    id: 'wlog_demo_' + idx,
    date: isoDaysAgo(d),
    weight: w,
    bodyFat: bf,
    source: 'Демо'
  }));
}

function computeWeightTrendStatus(sortedAsc) {
  const c7 = isoDaysAgo(6);
  const c14 = isoDaysAgo(13);
  const withW = sortedAsc.filter(x => x.weight !== null && x.weight !== undefined && !isNaN(x.weight));
  const recentW = withW.filter(x => x.date >= c14);

  let weightStatus = withW.length === 0
    ? { label: 'Нет данных', cls: 'bg-slate-100 text-slate-600', tip: 'Внесите утренний вес, чтобы отслеживать динамику и состав тела.' }
    : { label: 'Нужен 2-й замер', cls: 'bg-slate-100 text-slate-600', tip: 'Для расчёта тренда нужно минимум 2 замера веса за последние 14 дней — добавьте ещё один замер.' };

  if (recentW.length >= 2) {
    const last7 = recentW.filter(x => x.date >= c7);
    const prev7 = recentW.filter(x => x.date < c7);
    let kgPerWeek = 0;
    let baseW = 0;
    if (last7.length > 0 && prev7.length > 0) {
      const avgCurr = last7.reduce((a, b) => a + b.weight, 0) / last7.length;
      const avgPrev = prev7.reduce((a, b) => a + b.weight, 0) / prev7.length;
      kgPerWeek = avgCurr - avgPrev;
      baseW = avgPrev;
    } else {
      const first = recentW[0];
      const last = recentW[recentW.length - 1];
      const daysDiff = Math.max(1, (new Date(last.date) - new Date(first.date)) / 86400000);
      kgPerWeek = ((last.weight - first.weight) / daysDiff) * 7;
      baseW = first.weight;
    }
    const pctPerWeek = baseW > 0 ? (kgPerWeek / baseW) * 100 : 0;
    const signKg = kgPerWeek >= 0 ? '+' : '';
    const signPct = pctPerWeek >= 0 ? '+' : '';
    const wDetail = `Вес: ${signKg}${kgPerWeek.toFixed(2)} кг/нед. (${signPct}${pctPerWeek.toFixed(1)}%)`;

    if (pctPerWeek <= -1.0) {
      weightStatus = { label: 'Резко вниз', cls: 'bg-rose-100 text-rose-800', tip: wDetail + ' — резкое снижение веса, следите за питанием и восстановлением' };
    } else if (pctPerWeek <= -0.5) {
      weightStatus = { label: 'Плавно вниз', cls: 'bg-sky-100 text-sky-800', tip: wDetail + ' — комфортный темп снижения веса' };
    } else if (pctPerWeek >= 1.0) {
      weightStatus = { label: 'Резко вверх', cls: 'bg-amber-100 text-amber-800', tip: wDetail + ' — резкий набор веса (возможна задержка воды после нагрузок или профицит)' };
    } else if (pctPerWeek >= 0.5) {
      weightStatus = { label: 'Плавно вверх', cls: 'bg-sky-100 text-sky-800', tip: wDetail + ' — умеренный прирост массы' };
    } else {
      weightStatus = { label: 'Стабилен', cls: 'bg-emerald-100 text-emerald-800', tip: wDetail + ' — вес стабилен (в пределах ±0.5%/нед.)' };
    }
  }

  // Independent body-fat badge (shown only when >= 2 body-fat entries exist in the last 14 days)
  const withBf = sortedAsc.filter(x => x.bodyFat !== null && x.bodyFat !== undefined && !isNaN(x.bodyFat) && x.date >= c14);
  let fatStatus = null;
  if (withBf.length >= 2) {
    const bfDelta = withBf[withBf.length - 1].bodyFat - withBf[0].bodyFat;
    const signBf = bfDelta >= 0 ? '+' : '';
    const fDetail = `% жира за 14 дн.: ${signBf}${bfDelta.toFixed(1)}%`;
    if (bfDelta <= -0.3) {
      fatStatus = { label: 'Жир ↓', cls: 'bg-emerald-100 text-emerald-800', tip: fDetail + ' — процент жира снижается' };
    } else if (bfDelta >= 0.4) {
      fatStatus = { label: 'Жир ↑', cls: 'bg-amber-100 text-amber-800', tip: fDetail + ' — процент жира растёт' };
    } else {
      fatStatus = { label: 'Жир =', cls: 'bg-slate-100 text-slate-700', tip: fDetail + ' — процент жира стабилен' };
    }
  }

  return { weight: weightStatus, fat: fatStatus };
}

function updateWeightStatusBadges(sortedAsc) {
  const st = computeWeightTrendStatus(sortedAsc);
  ['weight-status-badge', 'weight-load-status-badge'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = st.weight.label;
    el.removeAttribute('title');
    el.setAttribute('data-tip', st.weight.tip);
    el.className = `tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight ${st.weight.cls}`;
  });
  ['weight-fat-status-badge', 'weight-load-fat-badge'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (st.fat) {
      el.textContent = st.fat.label;
      el.removeAttribute('title');
      el.setAttribute('data-tip', st.fat.tip);
      el.className = `tip-trigger cursor-help inline-flex items-center align-middle ml-1 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight ${st.fat.cls}`;
    } else {
      el.classList.add('hidden');
    }
  });
}

function upsertWeightLog(entry) {
  weightLogs = weightLogs.filter(x => x.date !== entry.date);
  weightLogs.push(entry);
  weightLogs.sort((a, b) => a.date.localeCompare(b.date));
  saveState();
}

function renderWeightHistoryTable(sortedAsc) {
  const tbody = document.getElementById('weight-history-tbody');
  const mobList = document.getElementById('weight-history-mobile');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (mobList) mobList.innerHTML = '';
  const desc = [...filterByPeriod(sortedAsc, weightHistoryPeriod)].reverse();
  const moreWrap = document.getElementById('weight-more-wrap');
  const moreBtn = document.getElementById('btn-weight-more');
  const totalCount = desc.length;
  const visible = desc.slice(0, weightVisibleLimit);
  const rem = totalCount - visible.length;
  if (moreWrap && moreBtn) {
    const stepW = parseInt(weightHistoryPeriod, 10) || 14;
    moreWrap.classList.toggle('hidden', rem <= 0);
    if (rem > 0) moreBtn.textContent = `Показать дальше (+${Math.min(stepW, rem)} · осталось ${rem})`;
  }
  if (visible.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="py-4 text-center text-slate-400">Замеров за выбранный период нет</td></tr>';
    if (mobList) mobList.innerHTML = '<div class="py-4 px-3 text-center text-xs text-slate-400">Замеров за выбранный период нет</div>';
    return;
  }
  for (const row of visible) {
    const lean = (row.weight && row.bodyFat) ? (row.weight * (1 - row.bodyFat / 100)).toFixed(1) : null;
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">${row.date}</td>
      <td class="py-2 px-3 font-bold ${row.weight !== null && row.weight !== undefined ? 'text-sky-700' : 'text-slate-400'}">${row.weight !== null && row.weight !== undefined ? `${row.weight} кг` : '—'}</td>
      <td class="py-2 px-3 text-slate-700">${row.bodyFat !== null && row.bodyFat !== undefined ? `${row.bodyFat}%` : '—'}</td>
      <td class="py-2 px-3 text-slate-600">${lean ? `${lean} кг` : '—'}</td>
      <td class="py-2 px-3 text-right whitespace-nowrap">
        <button type="button" data-edit-weight="${row.date}" class="text-slate-700 hover:text-emerald-700 hover:underline font-medium mr-2">Изменить</button>
        <button type="button" data-del-weight="${row.id}" class="text-rose-600 hover:underline font-medium">Удалить</button>
      </td>
    `;
    tbody.appendChild(tr);

    if (mobList) {
      const card = document.createElement('div');
      card.className = 'p-3 space-y-1.5 text-xs';
      card.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="font-medium text-slate-800">${row.date}</span>
          <div class="flex items-center gap-2.5 shrink-0">
            <button type="button" data-edit-weight="${row.date}" class="text-slate-700 hover:text-emerald-700 font-medium">Изменить</button>
            <button type="button" data-del-weight="${row.id}" class="text-rose-600 font-medium">Удалить</button>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-xs">
          <div><span class="text-slate-400">Вес:</span> <span class="font-bold ${row.weight !== null && row.weight !== undefined ? 'text-sky-700' : 'text-slate-400'}">${row.weight !== null && row.weight !== undefined ? `${row.weight} кг` : '—'}</span></div>
          <div><span class="text-slate-400">Жир:</span> <span class="font-semibold text-slate-700">${row.bodyFat !== null && row.bodyFat !== undefined ? `${row.bodyFat}%` : '—'}</span></div>
          <div><span class="text-slate-400">Сухая:</span> <span class="font-semibold text-slate-600">${lean ? `${lean} кг` : '—'}</span></div>
        </div>
      `;
      mobList.appendChild(card);
    }
  }
  const wScope = mobList ? [tbody, mobList] : [tbody];
  wScope.forEach(root => root.querySelectorAll('[data-edit-weight]').forEach(btn => {
    btn.addEventListener('click', () => openWeightModal(btn.getAttribute('data-edit-weight')));
  }));
  wScope.forEach(root => root.querySelectorAll('[data-del-weight]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-weight');
      const item = weightLogs.find(x => x.id === id);
      const dtLabel = item ? item.date : '';
      openConfirmModal(
        'Удалить замер веса?',
        `Вы действительно хотите удалить замер веса${dtLabel ? ` за ${dtLabel}` : ''}? Это действие нельзя отменить.`,
        'Да, удалить',
        () => {
          weightLogs = weightLogs.filter(x => x.id !== id);
          saveState();
          renderWeightPanel();
          showToast('Замер веса удалён');
        }
      );
    });
  }));
}

function renderWeightPanel() {
  const sorted = [...weightLogs].sort((a, b) => a.date.localeCompare(b.date));
  updateWeightStatusBadges(sorted);
  renderWeightHistoryTable(sorted);
  const todayW = weightLogs.find(x => x.date === isoDaysAgo(0));
  const addWLbl = document.getElementById('btn-add-weight-lbl');
  if (addWLbl) addWLbl.textContent = todayW ? 'Изменить вес' : 'Внести вес';

  const wValEl = document.getElementById('weight-latest-val');
  const wDeltaEl = document.getElementById('weight-delta-text');
  const bfValEl = document.getElementById('bodyfat-latest-val');
  const bfDeltaEl = document.getElementById('bodyfat-delta-text');
  const leanValEl = document.getElementById('leanmass-latest-val');
  const leanSubEl = document.getElementById('leanmass-sub-text');

  const withW = sorted.filter(x => x.weight !== null && x.weight !== undefined);
  const withBf = sorted.filter(x => x.bodyFat !== null && x.bodyFat !== undefined);
  const latestW = withW[withW.length - 1] || null;
  const latestBf = withBf[withBf.length - 1] || null;

  if (wValEl && wDeltaEl) {
    if (!latestW) {
      wValEl.textContent = '—';
      wDeltaEl.textContent = 'Нет замеров';
    } else {
      wValEl.textContent = `${latestW.weight.toFixed(1)} кг`;
      const prevW = withW.slice(-8, -1);
      if (prevW.length > 0) {
        const avgW = prevW.reduce((s, x) => s + x.weight, 0) / prevW.length;
        const dW = Math.round((latestW.weight - avgW) * 10) / 10;
        wDeltaEl.textContent = `${dW >= 0 ? '+' : ''}${dW.toFixed(1)} кг от 7-дн.`;
        wDeltaEl.className = 'text-xs font-medium text-slate-600';
      } else {
        wDeltaEl.textContent = latestW.date;
      }
    }
  }

  if (bfValEl && bfDeltaEl) {
    if (!latestBf) {
      bfValEl.textContent = '—';
      bfDeltaEl.textContent = 'Нет замеров';
    } else {
      bfValEl.textContent = `${latestBf.bodyFat.toFixed(1)}%`;
      const prevBf = withBf.slice(-8, -1);
      if (prevBf.length > 0) {
        const avgBf = prevBf.reduce((s, x) => s + x.bodyFat, 0) / prevBf.length;
        const dBf = Math.round((latestBf.bodyFat - avgBf) * 10) / 10;
        bfDeltaEl.textContent = `${dBf >= 0 ? '+' : ''}${dBf.toFixed(1)}% от 7-дн.`;
        bfDeltaEl.className = 'text-xs font-medium text-slate-600';
      } else {
        bfDeltaEl.textContent = latestBf.date;
      }
    }
  }

  if (leanValEl && leanSubEl) {
    if (latestW && latestBf) {
      const leanKg = Math.round(latestW.weight * (1 - latestBf.bodyFat / 100) * 10) / 10;
      const fatKg = Math.round((latestW.weight - leanKg) * 10) / 10;
      leanValEl.textContent = `${leanKg.toFixed(1)} кг`;
      leanSubEl.textContent = `Жировая масса: ${fatKg.toFixed(1)} кг`;
    } else {
      leanValEl.textContent = '—';
      leanSubEl.textContent = 'Нужны вес и % жира';
    }
  }

  if (activeTab !== 'recovery') return;
  const canvas = document.getElementById('chart-weight-trend');
  if (!canvas) return;
  if (chartWeight) chartWeight.destroy();

  const sliced = filterByPeriod(sorted, String(weightChartDays));
  const labels = sliced.map(x => x.date.slice(5));
  const wData = sliced.map(x => (x.weight !== null && x.weight !== undefined) ? x.weight : null);
  const bfData = sliced.map(x => (x.bodyFat !== null && x.bodyFat !== undefined) ? x.bodyFat : null);

  const movingAvg = (arr) => arr.map((val, idx) => {
    const win = arr.slice(Math.max(0, idx - 6), idx + 1).filter(v => v !== null);
    return win.length ? Math.round((win.reduce((a, b) => a + b, 0) / win.length) * 10) / 10 : null;
  });

  if (weightChartMode === 'ratio') {
    chartWeight = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Вес (кг)', data: wData, borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.12)', pointBackgroundColor: '#0284c7', pointBorderColor: '#0284c7', tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5, yAxisID: 'y' },
          { label: '% жира', data: bfData, borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.12)', pointBackgroundColor: '#f59e0b', pointBorderColor: '#f59e0b', tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5, yAxisID: 'y1' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: buildSolidCircleLegend() },
        scales: {
          y: { position: 'left', title: { display: true, text: 'кг', font: { size: 10 } } },
          y1: { position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: '% жира', font: { size: 10 } } }
        }
      }
    });
  } else if (weightChartMode === 'bodyfat') {
    chartWeight = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: '% жира', data: bfData, borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.14)', pointBackgroundColor: '#f59e0b', pointBorderColor: '#f59e0b', fill: true, tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5 },
          { label: '7-дн. тренд', data: movingAvg(bfData), borderColor: '#94a3b8', backgroundColor: '#94a3b8', pointBackgroundColor: '#94a3b8', borderDash: [5, 5], pointRadius: 0, spanGaps: true, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: buildSolidCircleLegend() },
        scales: { y: { title: { display: true, text: '%', font: { size: 10 } } } }
      }
    });
  } else {
    chartWeight = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Вес (кг)', data: wData, borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.14)', pointBackgroundColor: '#0284c7', pointBorderColor: '#0284c7', fill: true, tension: 0.3, spanGaps: true, pointRadius: 3.5, pointHoverRadius: 5.5 },
          { label: '7-дн. тренд', data: movingAvg(wData), borderColor: '#94a3b8', backgroundColor: '#94a3b8', pointBackgroundColor: '#94a3b8', borderDash: [5, 5], pointRadius: 0, spanGaps: true, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: buildSolidCircleLegend() },
        scales: { y: { title: { display: true, text: 'кг', font: { size: 10 } } } }
      }
    });
  }
}

async function connectScaleBle(targetContext = 'panel') {
  if (!navigator.bluetooth) {
    showToast('Web Bluetooth не поддерживается этим браузером. Введите вес вручную.', 'error');
    return;
  }
  try {
    showToast('Поиск Bluetooth-весов (стандарт Weight Scale / Body Composition)...', 'info');
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: ['weight_scale'] }, { services: ['body_composition'] }, { namePrefix: 'MIBCS' }, { namePrefix: 'MI SCALE' }, { namePrefix: 'MI_SCALE' }],
      optionalServices: ['weight_scale', 'body_composition', 'battery_service']
    });
    const server = await device.gatt.connect();
    let readWeight = null;
    let readFat = null;

    const applyReading = (wKg, bfPct) => {
      if (wKg !== null) readWeight = Math.round(wKg * 10) / 10;
      if (bfPct !== null) readFat = Math.round(bfPct * 10) / 10;
      if (targetContext === 'checkin') {
        if (readWeight !== null) document.getElementById('ci-weight').value = readWeight;
        if (readFat !== null) document.getElementById('ci-bodyfat').value = readFat;
      } else {
        const modalW = document.getElementById('modal-weight');
        if (modalW && modalW.classList.contains('hidden')) {
          openWeightModal(isoDaysAgo(0));
        }
        if (readWeight !== null) document.getElementById('w-weight-kg').value = readWeight;
        if (readFat !== null) document.getElementById('w-bodyfat-pct').value = readFat;
      }
    };

    try {
      const wsSvc = await server.getPrimaryService('weight_scale');
      const wsChar = await wsSvc.getCharacteristic('weight_measurement');
      await wsChar.startNotifications();
      wsChar.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target.value;
        const flags = dv.getUint8(0);
        const isImperial = (flags & 0x01) !== 0;
        const raw = dv.getUint16(1, true);
        const kg = isImperial ? raw * 0.01 * 0.453592 : raw * 0.005;
        if (kg > 20 && kg < 300) {
          applyReading(kg, null);
          showToast(`Весы передали вес: ${kg.toFixed(1)} кг`, 'success');
        }
      });
    } catch (e) {}

    try {
      const bcSvc = await server.getPrimaryService('body_composition');
      const bcChar = await bcSvc.getCharacteristic('body_composition_measurement');
      await bcChar.startNotifications();
      bcChar.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target.value;
        const flags = dv.getUint16(0, true);
        const isImperial = (flags & 0x01) !== 0;
        const bfRaw = dv.getUint16(2, true);
        const bf = bfRaw * 0.1;
        let kg = null;
        if ((flags & 0x0400) && dv.byteLength >= 6) {
          const wRaw = dv.getUint16(dv.byteLength - 2, true);
          kg = isImperial ? wRaw * 0.01 * 0.453592 : wRaw * 0.005;
        }
        applyReading(kg && kg > 20 ? kg : null, bf > 2 && bf < 65 ? bf : null);
        showToast(`Данные состава тела получены${bf ? `: жир ${bf.toFixed(1)}%` : ''}`, 'success');
      });
    } catch (e) {}

    showToast(`Весы «${device.name || 'BLE'}» подключены — встаньте на весы для замера`, 'success');
  } catch (err) {
    if (err && err.name === 'NotFoundError') return;
    showToast('Не удалось считать данные с весов. Некоторые модели используют закрытый протокол — введите значения вручную.', 'error');
  }
}

function getInitialSampleHooper() {
  return [
    { id: 'hp001', date: isoDaysAgo(29), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp002', date: isoDaysAgo(28), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp003', date: isoDaysAgo(27), sleep: 3, fatigue: 3, stress: 2, soreness: 3, total: 11 },
    { id: 'hp004', date: isoDaysAgo(26), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp005', date: isoDaysAgo(25), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp006', date: isoDaysAgo(24), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp007', date: isoDaysAgo(23), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp008', date: isoDaysAgo(22), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp009', date: isoDaysAgo(21), sleep: 3, fatigue: 4, stress: 2, soreness: 3, total: 12 },
    { id: 'hp010', date: isoDaysAgo(20), sleep: 2, fatigue: 3, stress: 2, soreness: 2, total: 9 },
    { id: 'hp011', date: isoDaysAgo(19), sleep: 2, fatigue: 3, stress: 3, soreness: 3, total: 11 },
    { id: 'hp012', date: isoDaysAgo(18), sleep: 3, fatigue: 3, stress: 2, soreness: 3, total: 11 },
    { id: 'hp013', date: isoDaysAgo(17), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp014', date: isoDaysAgo(16), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp015', date: isoDaysAgo(15), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp016', date: isoDaysAgo(14), sleep: 2, fatigue: 2, stress: 2, soreness: 3, total: 9 },
    { id: 'hp01', date: isoDaysAgo(13), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp02', date: isoDaysAgo(12), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp03', date: isoDaysAgo(11), sleep: 3, fatigue: 4, stress: 2, soreness: 4, total: 13 },
    { id: 'hp04', date: isoDaysAgo(10), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp05', date: isoDaysAgo(9), sleep: 2, fatigue: 3, stress: 3, soreness: 3, total: 11 },
    { id: 'hp06', date: isoDaysAgo(8), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp07', date: isoDaysAgo(7), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp1', date: isoDaysAgo(6), sleep: 2, fatigue: 3, stress: 2, soreness: 2, total: 9 },
    { id: 'hp2', date: isoDaysAgo(5), sleep: 2, fatigue: 2, stress: 2, soreness: 3, total: 9 },
    { id: 'hp3', date: isoDaysAgo(4), sleep: 3, fatigue: 4, stress: 3, soreness: 4, total: 14 },
    { id: 'hp4', date: isoDaysAgo(3), sleep: 4, fatigue: 5, stress: 3, soreness: 5, total: 17 },
    { id: 'hp5', date: isoDaysAgo(2), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 },
    { id: 'hp6', date: isoDaysAgo(1), sleep: 2, fatigue: 2, stress: 2, soreness: 2, total: 8 },
    { id: 'hp7', date: isoDaysAgo(0), sleep: 2, fatigue: 3, stress: 2, soreness: 3, total: 10 }
  ];
}

const HOOPER_SCALE_LABELS = {
  sleep: {
    1: 'Отлично выспался',
    2: 'Хороший сон',
    3: 'Нормально, слегка не хватило',
    4: 'Средне, просыпался',
    5: 'Плохой сон',
    6: 'Очень плохо спал',
    7: 'Почти не спал'
  },
  fatigue: {
    1: 'Полная свежесть',
    2: 'Бодрое состояние',
    3: 'Лёгкая усталость',
    4: 'Умеренная усталость',
    5: 'Заметная усталость',
    6: 'Сильная усталость',
    7: 'Крайнее истощение'
  },
  stress: {
    1: 'Полное спокойствие',
    2: 'Спокойно',
    3: 'Небольшое напряжение',
    4: 'Умеренный стресс',
    5: 'Повышенный стресс',
    6: 'Сильный стресс',
    7: 'Предельный стресс'
  },
  soreness: {
    1: 'Мышцы свежие, боли нет',
    2: 'Почти не ощущается',
    3: 'Лёгкая забитость',
    4: 'Умеренная крепатура',
    5: 'Заметная боль в мышцах',
    6: 'Сильная боль, скованность',
    7: 'Очень сильная боль'
  }
};

function formatHooperScaleLabel(metric, val) {
  const n = Math.min(7, Math.max(1, parseInt(val, 10) || 4));
  const desc = (HOOPER_SCALE_LABELS[metric] && HOOPER_SCALE_LABELS[metric][n]) || '';
  return desc ? `${n} · ${desc}` : String(n);
}

function upsertHooperLog(entry) {
  hooperLogs = hooperLogs.filter(x => x.date !== entry.date);
  hooperLogs.push(entry);
  hooperLogs.sort((a, b) => a.date.localeCompare(b.date));
  saveState();
  renderAll();
}

function renderHooperPanel() {
  const sorted = [...hooperLogs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const totalEl = document.getElementById('hooper-latest-total');
  const badgeEl = document.getElementById('hooper-status-badge');

  renderHooperHistoryTable(sorted);
  if (!latest) {
    totalEl.textContent = '—';
    document.getElementById('hooper-baseline-text').textContent = '7-дн. база: —';
    document.getElementById('hooper-val-sleep').textContent = '—';
    document.getElementById('hooper-val-fatigue').textContent = '—';
    document.getElementById('hooper-val-stress').textContent = '—';
    document.getElementById('hooper-val-soreness').textContent = '—';
    badgeEl.textContent = 'Нет данных';
    badgeEl.setAttribute('data-tip', 'Внесите утреннюю оценку сна, усталости, стресса и мышц (от 4 до 28), чтобы видеть статус самочувствия.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-slate-100 text-slate-600';
    if (chartHooper) { chartHooper.destroy(); chartHooper = null; }
    return;
  }

  const prev7 = sorted.slice(-8, -1);
  const basePool = prev7.length >= 2 ? prev7 : sorted;
  const baseVal = basePool.reduce((a, b) => a + b.total, 0) / basePool.length;
  const delta = latest.total - baseVal;

  totalEl.textContent = latest.total;
  document.getElementById('hooper-baseline-text').textContent = `7-дн. база: ${baseVal.toFixed(1)} (${delta >= 0 ? '+' : ''}${delta.toFixed(1)})`;
  document.getElementById('hooper-val-sleep').textContent = `${latest.sleep} / 7`;
  document.getElementById('hooper-val-fatigue').textContent = `${latest.fatigue} / 7`;
  document.getElementById('hooper-val-stress').textContent = `${latest.stress} / 7`;
  document.getElementById('hooper-val-soreness').textContent = `${latest.soreness} / 7`;

  if (latest.total <= 12 && delta < 3) {
    badgeEl.textContent = 'Отличное';
    badgeEl.setAttribute('data-tip', 'Низкий Индекс Хупера (≤ 12) без скачка от 7-дневной базы — отличное самочувствие и восстановление.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-emerald-100 text-emerald-800';
  } else if (latest.total <= 17 && delta < 5) {
    badgeEl.textContent = 'Умеренное';
    badgeEl.setAttribute('data-tip', 'Умеренный уровень усталости или лёгкий рост балла относительно 7-дневной базы — тренируйтесь по самочувствию.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-amber-100 text-amber-800';
  } else {
    badgeEl.textContent = 'Высокое утомление';
    badgeEl.setAttribute('data-tip', 'Высокий Индекс Хупера (≥ 18) или резкий скачок от базы — выраженное утомление, лучше выбрать лёгкую тренировку или отдых.');
    badgeEl.className = 'tip-trigger cursor-help inline-flex items-center align-middle ml-1.5 -mt-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap leading-tight bg-rose-100 text-rose-800';
  }

  const last14 = sorted.slice(-14);
  if (activeTab !== 'recovery') return;
  if (chartHooper) chartHooper.destroy();
  chartHooper = new Chart(document.getElementById('chart-hooper-trend'), {
    type: 'bar',
    data: {
      labels: last14.map(h => h.date.slice(5)),
      datasets: [
        {
          label: 'Индекс Хупера (4–28)',
          data: last14.map(h => h.total),
          backgroundColor: last14.map(h => h.total <= 12 ? '#10b981' : (h.total <= 17 ? '#f59e0b' : '#ef4444')),
          borderRadius: 6
        },
        {
          label: '7-дн. база',
          data: last14.map(() => Math.round(baseVal * 10) / 10),
          type: 'line',
          borderColor: '#64748b',
          backgroundColor: '#64748b',
          pointBackgroundColor: '#64748b',
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: buildSolidCircleLegend() },
      scales: { y: { beginAtZero: true, max: 28 } }
    }
  });
}
