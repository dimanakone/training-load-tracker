// === views-load-charts.js: Рендер графиков вкладки «Нагрузка» ===

function setChartEmptyState(canvas, chart, message) {
  if (!canvas?.parentElement) return chart;
  const wrapper = canvas.parentElement;
  let state = wrapper.querySelector('[data-chart-empty-state]');

  if (!message) {
    canvas.classList.remove('hidden');
    state?.remove();
    return chart;
  }

  if (chart) chart.destroy();
  canvas.classList.add('hidden');
  if (!state) {
    state = document.createElement('div');
    state.setAttribute('data-chart-empty-state', '');
    state.setAttribute('role', 'status');
    state.className = 'absolute inset-0 flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-sm text-slate-500';
    wrapper.appendChild(state);
  }
  state.textContent = message;
  return null;
}

function renderWeightLoadChart() {
  updateWeightStatusBadges([...AppState.weightLogs].sort((a, b) => a.date.localeCompare(b.date)));
  const canvas = document.getElementById('chart-weight-load');
  if (!canvas) return;
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  const dates = [];
  for (let i = AppState.weightLoadDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(toLocalDateStr(d));
  }

  const loadSeries = dates.map(ds => {
    const dayW = filteredW.filter(w => w.date === ds);
    return dayW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
  });
  const weightSeries = dates.map(ds => {
    const item = AppState.weightLogs.find(x => x.date === ds);
    return (item && item.weight !== null && item.weight !== undefined) ? item.weight : null;
  });
  const fatSeries = dates.map(ds => {
    const item = AppState.weightLogs.find(x => x.date === ds);
    return (item && item.bodyFat !== null && item.bodyFat !== undefined) ? item.bodyFat : null;
  });

  const maxWLoad = Math.max(...loadSeries, 10);
  const yWLoadMax = Math.ceil((maxWLoad * 1.15) / 10) * 10;
  const validW = weightSeries.filter(v => v !== null && !isNaN(v));
  const wMin = validW.length ? Math.floor((Math.min(...validW) - 0.8) * 2) / 2 : 65;
  const wMax = validW.length ? Math.ceil((Math.max(...validW) + 0.8) * 2) / 2 : 80;
  const validF = fatSeries.filter(v => v !== null && !isNaN(v));
  const fMin = validF.length ? Math.max(0, Math.floor(Math.min(...validF) - 1)) : 8;
  const fMax = validF.length ? Math.ceil(Math.max(...validF) + 1) : 25;
  const hasData = validW.length > 0 || validF.length > 0 || loadSeries.some(value => value > 0);
  AppState.chartWeightLoad = setChartEmptyState(
    canvas,
    AppState.chartWeightLoad,
    hasData ? '' : 'За выбранный период нет замеров веса и тренировок с оценкой RPE.'
  );
  if (!hasData) return;

  AppState.chartWeightLoad = upsertChart(AppState.chartWeightLoad, canvas, {
    type: 'bar',
    data: {
      labels: dates.map(ds => `${ds.slice(8)}.${ds.slice(5, 7)}`),
      datasets: [
        {
          label: 'Нагрузка sRPE',
          data: loadSeries,
          backgroundColor: 'rgba(16, 185, 129, 0.35)',
          borderRadius: 4,
          yAxisID: 'y',
          order: 3
        },
        {
          label: 'Вес (кг)',
          data: weightSeries,
          type: 'line',
          borderColor: '#0284c7',
          backgroundColor: 'rgba(2, 132, 199, 0.12)',
          pointBackgroundColor: '#0284c7',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y1',
          order: 1
        },
        {
          label: '% жира',
          data: fatSeries,
          type: 'line',
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.1)',
          pointBackgroundColor: '#6366f1',
          borderWidth: 2,
          borderDash: [4, 4],
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3,
          yAxisID: 'y2',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      transitions: {
        hide: { animations: { y: { duration: 0 }, base: { duration: 0 } } },
        show: { animations: { y: { duration: 180 }, base: { duration: 0 } } }
      },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        }
      },
      scales: {
        y: { min: 0, max: yWLoadMax, position: 'left', title: { display: true, text: 'sRPE' } },
        y1: {
          position: 'right',
          min: wMin,
          max: wMax,
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'Вес (кг)' }
        },
        y2: {
          display: false,
          min: fMin,
          max: fMax
        }
      }
    }
  });
}

function renderLoadResponseChart() {
  const canvas = document.getElementById('chart-load-response');
  if (!canvas) return;
  const filteredW = getFilteredLoadWorkouts();
  const today = new Date();
  const dates = [];
  for (let i = AppState.responseChartDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(toLocalDateStr(d));
  }

  const loadMetaMap = {
    srpe:  { label: 'Нагрузка sRPE', axis: 'sRPE', color: 'rgba(16, 185, 129, 0.72)' },
    trimp: { label: 'HR TRIMP', axis: 'TRIMP', color: 'rgba(2, 132, 199, 0.72)' },
    dist:  { label: 'Объём (км)', axis: 'км', color: 'rgba(14, 165, 233, 0.72)' },
    time:  { label: 'Время (мин)', axis: 'мин', color: 'rgba(13, 148, 136, 0.72)' }
  };
  const lm = loadMetaMap[AppState.responseLoadMetric] || loadMetaMap.srpe;
  const loadSeries = dates.map(ds => {
    const dayW = filteredW.filter(w => w.date === ds);
    if (AppState.responseLoadMetric === 'trimp') {
      return Math.round(dayW.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    }
    if (AppState.responseLoadMetric === 'dist') {
      return Math.round(dayW.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    }
    if (AppState.responseLoadMetric === 'time') {
      return Math.round(dayW.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));
    }
    return dayW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
  });
  const isRhrMode = !!AppState.profile.hrvPaused;
  const rhrList = isRhrMode ? getCombinedRhrSeries() : [];

  const physSeries = dates.map(ds => {
    if (isRhrMode) {
      const item = rhrList.find(x => x.date === ds);
      return item ? item.hrRest : null;
    }
    const item = AppState.hrvLogs.find(h => h.date === ds);
    return item ? item.rmssd : null;
  });
  const hooperSeries = dates.map(ds => {
    const item = AppState.hooperLogs.find(h => h.date === ds);
    return item ? item.total : null;
  });
  const hasLoadData = loadSeries.some(value => value > 0);
  const hasResponseData = [...physSeries, ...hooperSeries].some(value =>
    value !== null && value !== undefined && Number.isFinite(Number(value))
  );
  const hasData = hasLoadData || hasResponseData;
  AppState.chartLoadResponse = setChartEmptyState(
    canvas,
    AppState.chartLoadResponse,
    hasData ? '' : 'За выбранный период нет тренировок и утренних отметок для сравнения.'
  );
  if (!hasData) return;

  const maxRespLoad = Math.max(...loadSeries, 5);
  const yRespMax = maxRespLoad <= 50 ? Math.ceil((maxRespLoad * 1.15) / 5) * 5 : Math.ceil((maxRespLoad * 1.15) / 10) * 10;
  const validPhys = physSeries.filter(v => v !== null && !isNaN(v));
  const physMin = validPhys.length ? Math.max(0, Math.floor(Math.min(...validPhys) - 4)) : 40;
  const physMax = validPhys.length ? Math.ceil(Math.max(...validPhys) + 4) : 90;

  AppState.chartLoadResponse = upsertChart(AppState.chartLoadResponse, canvas, {
    type: 'bar',
    data: {
      labels: dates.map(ds => `${ds.slice(8)}.${ds.slice(5, 7)}`),
      datasets: [
        {
          label: lm.label,
          data: loadSeries,
          backgroundColor: lm.color,
          borderRadius: 5,
          yAxisID: 'y',
          order: 3
        },
        {
          label: isRhrMode ? 'ЧСС покоя (уд/м)' : 'HRV (мс)',
          data: physSeries,
          type: 'line',
          borderColor: isRhrMode ? '#0284c7' : '#4f46e5',
          backgroundColor: isRhrMode ? 'rgba(2, 132, 199, 0.12)' : 'rgba(79, 70, 229, 0.12)',
          pointBackgroundColor: isRhrMode ? '#0284c7' : '#4f46e5',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y1',
          order: 1
        },
        {
          label: 'Индекс Хупера',
          data: hooperSeries,
          type: 'line',
          borderColor: '#d97706',
          backgroundColor: 'rgba(217, 119, 6, 0.12)',
          pointBackgroundColor: '#d97706',
          borderWidth: 2.5,
          spanGaps: true,
          tension: 0.3,
          pointRadius: 3.5,
          yAxisID: 'y2',
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      transitions: {
        hide: { animations: { y: { duration: 0 }, base: { duration: 0 } } },
        show: { animations: { y: { duration: 180 }, base: { duration: 0 } } }
      },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        },
        tooltip: {
          callbacks: {
            afterBody(items) {
              if (!items || !items.length) return '';
              const ds = dates[items[0].dataIndex];
              const tags = AppState.dayTagsMap[ds];
              return (tags && tags.length) ? `Теги дня: ${tags.join(', ')}` : '';
            }
          }
        }
      },
      scales: {
        y: { min: 0, max: yRespMax, position: 'left', title: { display: true, text: lm.axis } },
        y1: {
          display: true,
          position: 'right',
          min: physMin,
          max: physMax,
          grid: { drawOnChartArea: false },
          title: { display: true, text: isRhrMode ? 'ЧСС покоя (уд/м)' : 'HRV (мс)' }
        },
        y2: {
          display: false,
          min: 0,
          max: 28
        }
      }
    }
  });
}

function renderLoadComparisonChart() {
  const rated = [...getFilteredLoadWorkouts()]
    .filter(w => calcSessionRpe(w) !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12);

  const labels1 = rated.map(w => `${w.date.slice(5)} (${w.sport.slice(0, 3)})`);
  const dataSrpe = rated.map(w => calcSessionRpe(w));
  const dataHrTrimp = rated.map(w => calcBanisterTrimp(w) || 0);
  const canvas = document.getElementById('chart-trimp-compare');
  if (!canvas) return;
  AppState.chartCompare = setChartEmptyState(
    canvas,
    AppState.chartCompare,
    rated.length ? '' : 'Добавьте тренировку с оценкой RPE, чтобы увидеть сравнение sRPE и HR TRIMP.'
  );

  const chartConfig = {
    type: 'line',
    data: {
      labels: labels1,
      datasets: [
        { label: 'sRPE', data: dataSrpe, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.12)', tension: 0.3, fill: false, pointRadius: 4, pointBackgroundColor: '#10b981', borderWidth: 2.5 },
        { label: 'HR TRIMP (Banister)', data: dataHrTrimp, borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.12)', tension: 0.3, fill: false, pointRadius: 4, pointBackgroundColor: '#0284c7', borderWidth: 2.5 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 8 } },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
          onHover: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'pointer'; },
          onLeave: (e) => { if (e && e.native && e.native.target) e.native.target.style.cursor = 'default'; }
        },
        tooltip: {
          callbacks: {
            afterLabel(ctx) {
              const w = rated[ctx.dataIndex];
              if (!w) return '';
              if (ctx.datasetIndex === 0) {
                const eff = calcEffectiveRpe(w);
                return eff !== null ? `Взвешенный RPE: ${eff} / 10` : '';
              }
              return '';
            }
          }
        }
      },
      scales: { y: { beginAtZero: true } }
    }
  };
  if (rated.length) AppState.chartCompare = upsertChart(AppState.chartCompare, canvas, chartConfig);

  const wkBody = document.getElementById('weekly-chart-body');
  if (wkBody && !wkBody.classList.contains('hidden')) renderWeeklyChart();
}

function renderWeeklyChart() {
  const today = new Date();
  const weekLabels = [];
  const weekSums = [];
  const weekTrimp = [];
  const weekDists = [];
  const weekTimes = [];
  const filteredAll = getFilteredLoadWorkouts();
  for (let wIdx = AppState.weeklyChartCount - 1; wIdx >= 0; wIdx--) {
    const end = new Date(today);
    end.setDate(end.getDate() - wIdx * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    const sStr = toLocalDateStr(start);
    const eStr = toLocalDateStr(end);
    const wkW = filteredAll.filter(w => w.date >= sStr && w.date <= eStr);
    const sum = wkW.filter(w => calcSessionRpe(w) !== null).reduce((acc, w) => acc + calcSessionRpe(w), 0);
    const trimpSum = Math.round(wkW.reduce((acc, w) => acc + (calcBanisterTrimp(w) || 0), 0));
    const distSum = Math.round(wkW.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0) * 10) / 10;
    const timeSum = Math.round(wkW.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0));
    weekLabels.push(AppState.weeklyChartCount > 4 ? `${sStr.slice(8)}.${sStr.slice(5, 7)}` : `${sStr.slice(8)}.${sStr.slice(5, 7)}–${eStr.slice(8)}.${eStr.slice(5, 7)}`);
    weekSums.push(sum);
    weekTrimp.push(trimpSum);
    weekDists.push(distSum);
    weekTimes.push(timeSum);
  }

  const wkCfgMap = {
    time:  { label: 'Время (мин)', data: weekTimes, color: '#0d9488', fill: 'rgba(13, 148, 136, 0.18)', axis: 'мин' },
    dist:  { label: 'Объём (км)', data: weekDists, color: '#0284c7', fill: 'rgba(2, 132, 199, 0.18)', axis: 'км' },
    srpe:  { label: 'Нагрузка sRPE', data: weekSums, color: '#10b981', fill: 'rgba(16, 185, 129, 0.18)', axis: 'sRPE' },
    trimp: { label: 'HR TRIMP', data: weekTrimp, color: '#2563eb', fill: 'rgba(37, 99, 235, 0.18)', axis: 'HR TRIMP' }
  };
  const wkCfg = wkCfgMap[AppState.weeklyChartMode] || wkCfgMap.time;
  const canvas = document.getElementById('chart-weekly-load');
  if (!canvas) return;
  const hasData = wkCfg.data.some(value => value > 0);
  AppState.chartWeekly = setChartEmptyState(
    canvas,
    AppState.chartWeekly,
    hasData ? '' : 'За выбранный период нет данных для этого показателя.'
  );
  if (!hasData) return;

  AppState.chartWeekly = upsertChart(AppState.chartWeekly, canvas, {
    type: 'line',
    data: {
      labels: weekLabels,
      datasets: [{
        label: wkCfg.label,
        data: wkCfg.data,
        borderColor: wkCfg.color,
        backgroundColor: wkCfg.fill,
        pointBackgroundColor: wkCfg.color,
        borderWidth: 2.5,
        pointRadius: 4,
        pointHoverRadius: 6,
        tension: 0.35,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label(ctx) {
              const val = ctx.parsed.y || 0;
              if (AppState.weeklyChartMode === 'time') {
                const h = Math.floor(val / 60), r = val % 60;
                return `Время: ${h > 0 ? `${h} ч ${String(r).padStart(2, '0')} мин` : `${r} мин`} (${val} мин)`;
              }
              if (AppState.weeklyChartMode === 'dist') return `Объём: ${val} км`;
              if (AppState.weeklyChartMode === 'trimp') return `HR TRIMP: ${val}`;
              return `sRPE: ${val}`;
            }
          }
        }
      },
      scales: { y: { beginAtZero: true, title: { display: true, text: wkCfg.axis, font: { size: 10 } } } }
    }
  });
}
