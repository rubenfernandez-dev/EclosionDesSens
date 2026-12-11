(() => {
  const form = document.getElementById('reviewForm');
  const grid = document.getElementById('reviewsGrid');
  const more = document.getElementById('loadMoreReviews');
  const notice = document.getElementById('reviewNotice');
  const submit = form.querySelector('button[type="submit"]');
  let next = null;

  function show(key) {
    notice.dataset.i18n = 'home.reviews.' + key;
    notice.textContent = languageManager?.get(notice.dataset.i18n) || {
      sent: 'Tu opinión se ha enviado para revisión.',
      error: 'No se ha podido completar la operación. Inténtalo de nuevo.',
      limited: 'Has enviado varias opiniones. Inténtalo más tarde.',
      preview: 'El envío está disponible en la web conectada al servidor.'
    }[key];
  }

  function render(review) {
    const article = document.createElement('article');
    article.className = 'review';
    const body = document.createElement('div');
    body.className = 'review-body';
    if (review.estrellas !== null) {
      const stars = document.createElement('div');
      stars.className = 'review-stars';
      stars.setAttribute('aria-label', review.estrellas + ' / 5');
      stars.textContent = '★'.repeat(review.estrellas) + '☆'.repeat(5 - review.estrellas);
      body.append(stars);
    }
    const text = document.createElement('p');
    text.className = 'review-text';
    text.textContent = review.texto;
    const author = document.createElement('p');
    author.className = 'review-author';
    author.textContent = review.autor;
    body.append(text, author);
    article.append(body);
    grid.append(article);
  }

  async function load() {
    more.disabled = true;
    try {
      const url = '/api/resenas' + (next === null ? '' : '?antes=' + next);
      const response = await fetch(url);
      if (!response.ok) throw new Error('reviews');
      const data = await response.json();
      if (!data.success || !Array.isArray(data.reviews)) throw new Error('reviews');
      data.reviews.forEach(render);
      next = data.next;
      more.hidden = next === null;
    } catch {
      document.getElementById('reviewsLoadError').hidden = false;
      return;
    } finally {
      more.disabled = false;
    }
    document.getElementById('reviewsLoadError').hidden = true;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (location.protocol === 'file:') {
      show('preview');
      return;
    }
    const input = new FormData(form);
    submit.disabled = true;
    try {
      const response = await fetch('/api/resenas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autor: input.get('autor'),
          texto: input.get('texto'),
          estrellas: Number(input.get('estrellas')),
          consentimiento: input.has('consentimiento')
        })
      });
      if (response.status === 429) {
        show('limited');
      } else if (response.status === 201) {
        form.reset();
        show('sent');
      } else {
        show('error');
      }
    } catch {
      show('error');
    } finally {
      submit.disabled = false;
    }
  });

  more.addEventListener('click', load);
  if (location.protocol !== 'file:') load();
})();
