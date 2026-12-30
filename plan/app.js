(function () {
  const btn = document.getElementById('toggleDaysBtn');
  const cards = () => Array.from(document.querySelectorAll('#cycle1 details.card'));

  const syncBtn = () => {
    if (!btn) return;
    const list = cards();
    const allOpen = list.length > 0 && list.every(d => d.open);
    btn.textContent = allOpen ? 'Скрыть все дни' : 'Раскрыть все дни';
  };

  if (btn) {
    btn.addEventListener('click', () => {
      const list = cards();
      const allOpen = list.length > 0 && list.every(d => d.open);
      list.forEach(d => {
        if (!allOpen) d.setAttribute('open', '');
        else d.removeAttribute('open');
      });
      syncBtn();
    });
  }

  cards().forEach(d => d.addEventListener('toggle', syncBtn));
  syncBtn();

  // Mobile bottom navigation
  const mobButtons = Array.from(document.querySelectorAll('.mobile-seg button'));
  mobButtons.forEach(b => {
    b.addEventListener('click', () => {
      mobButtons.forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      document.body.classList.remove('mob-cycle1', 'mob-zones', 'mob-roadmap');
      if (b.dataset.mob) {
        document.body.classList.add(b.dataset.mob);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
})();
