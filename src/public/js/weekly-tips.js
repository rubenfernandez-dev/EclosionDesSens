(() => {
  const list = document.getElementById('lista-consejos');
  const toggle = document.getElementById('todos-consejos');
  if (!list || !toggle) return;

  const cards = [...list.querySelectorAll('.weekly-tip')];
  const groupSize = 3;
  const weeksInRotation = Math.ceil(cards.length / groupSize);
  if (weeksInRotation <= 1) return;

  const dayLength = 24 * 60 * 60 * 1000;
  const mondayEpoch = Date.UTC(1970, 0, 5);
  const swissDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zurich',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric'
  });
  const selectedWeek = () => {
    const date = Object.fromEntries(swissDate.formatToParts(new Date()).map(part => [part.type, part.value]));
    const localDay = Date.UTC(Number(date.year), Number(date.month) - 1, Number(date.day));
    const elapsedWeeks = Math.floor((localDay - mondayEpoch) / (7 * dayLength));
    return ((elapsedWeeks % weeksInRotation) + weeksInRotation) % weeksInRotation;
  };

  const render = (expanded) => {
    const first = selectedWeek() * groupSize;
    cards.forEach((card, index) => {
      card.hidden = !expanded && (index < first || index >= first + groupSize);
    });
    toggle.setAttribute('aria-expanded', String(expanded));
    const key = expanded ? 'show_week' : 'show_all';
    const language = document.documentElement.lang;
    toggle.dataset.i18n = 'home.weekly_tips.' + key;
    toggle.textContent = (previewTranslations[language] || previewTranslations.fr).home.weekly_tips[key];
  };

  toggle.addEventListener('click', () => render(toggle.getAttribute('aria-expanded') !== 'true'));
  render(false);
  toggle.hidden = false;
})();
