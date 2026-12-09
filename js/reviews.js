/**
 * Sahya Guest Review System
 * Change API_BASE_URL after production deployment.
 */
(function () {
  'use strict';

  const API_BASE_URL = 'http://localhost:5000/api/reviews';

  const form = document.getElementById('review-form');
  const nameInput = document.getElementById('review-name');
  const commentInput = document.getElementById('review-comment');
  const ratingInput = document.getElementById('review-rating');
  const starRating = document.getElementById('star-rating');
  const starButtons = starRating ? Array.from(starRating.querySelectorAll('.star-rating__btn')) : [];
  const submitBtn = document.getElementById('review-submit');
  const statusEl = document.getElementById('review-status');
  const thankYouCard = document.getElementById('review-thankyou');
  const writeAnotherBtn = document.getElementById('review-write-another');
  const reviewsList = document.getElementById('reviews-list');
  const averageEl = document.getElementById('review-average');
  const countEl = document.getElementById('review-count');
  const summaryStarsEl = document.getElementById('review-summary-stars');

  if (!form || !reviewsList || !thankYouCard) return;

  const submitLabel = submitBtn.innerHTML;
  let selectedRating = 0;
  let hoverRating = 0;

  function renderStars(container, rating, max) {
    container.textContent = '';
    const filled = Math.round(Number(rating) || 0);

    for (let i = 1; i <= max; i += 1) {
      const span = document.createElement('span');
      span.textContent = '★';
      if (i > filled) {
        span.className = 'star--empty';
      }
      container.appendChild(span);
    }
  }

  function updateStarButtons() {
    starButtons.forEach(function (btn) {
      const value = Number(btn.dataset.value);
      btn.classList.toggle('is-active', value <= selectedRating);
      btn.classList.toggle('is-hover', hoverRating > 0 && value <= hoverRating);
      btn.setAttribute('aria-checked', value === selectedRating ? 'true' : 'false');
    });
  }

  function setRating(value) {
    selectedRating = value;
    ratingInput.value = value ? String(value) : '';
    starRating.classList.remove('is-invalid');
    updateStarButtons();
  }

  function showStatus(message, type) {
    statusEl.hidden = false;
    statusEl.textContent = message;
    statusEl.classList.remove('is-success', 'is-error');
    if (type) {
      statusEl.classList.add(type === 'success' ? 'is-success' : 'is-error');
    }
  }

  function hideStatus() {
    statusEl.hidden = true;
    statusEl.textContent = '';
    statusEl.classList.remove('is-success', 'is-error');
  }

  function createReviewCard(review) {
    const article = document.createElement('article');
    article.className = 'review-card';

    const header = document.createElement('div');
    header.className = 'review-card__header';

    const name = document.createElement('h4');
    name.className = 'review-card__name';
    name.textContent = review.name || 'Guest';

    const stars = document.createElement('div');
    stars.className = 'review-card__stars';
    stars.setAttribute('aria-label', (review.rating || 0) + ' out of 5 stars');
    renderStars(stars, review.rating, 5);

    header.appendChild(name);
    header.appendChild(stars);

    const comment = document.createElement('p');
    comment.className = 'review-card__comment';
    comment.textContent = review.comment || '';

    article.appendChild(header);
    article.appendChild(comment);

    return article;
  }

  function renderEmptyState() {
    reviewsList.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'reviews-empty';

    const title = document.createElement('p');
    title.className = 'reviews-empty__title';
    title.textContent = 'No guest stories yet';

    const text = document.createElement('p');
    text.className = 'reviews-empty__text';
    text.textContent = 'Be the first to share your experience at Sahya.';

    empty.appendChild(title);
    empty.appendChild(text);
    reviewsList.appendChild(empty);
  }

  function renderReviews(reviews) {
    reviewsList.textContent = '';

    if (!reviews || reviews.length === 0) {
      renderEmptyState();
      return;
    }

    const fragment = document.createDocumentFragment();
    reviews.forEach(function (review) {
      fragment.appendChild(createReviewCard(review));
    });
    reviewsList.appendChild(fragment);
  }

  function prependReview(review) {
    const empty = reviewsList.querySelector('.reviews-empty');
    if (empty) {
      reviewsList.textContent = '';
    }

    const card = createReviewCard(review);
    reviewsList.insertBefore(card, reviewsList.firstChild);
  }

  function updateSummary(data) {
    const total = data && typeof data.totalReviews === 'number' ? data.totalReviews : 0;
    const average = data && typeof data.averageRating === 'number' ? data.averageRating : 0;

    if (total === 0) {
      averageEl.textContent = '—';
      countEl.textContent = 'No reviews yet';
      renderStars(summaryStarsEl, 0, 5);
      summaryStarsEl.setAttribute('aria-label', 'No ratings yet');
      return;
    }

    averageEl.textContent = average.toFixed(1);
    countEl.textContent = total === 1 ? 'Based on 1 review' : 'Based on ' + total + ' reviews';
    renderStars(summaryStarsEl, average, 5);
    summaryStarsEl.setAttribute('aria-label', average.toFixed(1) + ' out of 5 stars');
  }

  async function fetchJSON(url, options) {
    const response = await fetch(url, options);
    let payload = null;

    try {
      payload = await response.json();
    } catch (err) {
      payload = null;
    }

    if (!response.ok) {
      const message =
        (payload && payload.message) ||
        'Something went wrong. Please try again.';
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }

    return payload;
  }

  async function loadSummary() {
    const data = await fetchJSON(API_BASE_URL + '/summary');
    updateSummary(data);
  }

  async function loadReviews() {
    reviewsList.textContent = '';
    const loading = document.createElement('p');
    loading.className = 'reviews-loading';
    loading.textContent = 'Loading guest experiences…';
    reviewsList.appendChild(loading);

    const reviews = await fetchJSON(API_BASE_URL);
    renderReviews(Array.isArray(reviews) ? reviews : []);
  }

  function validateForm() {
    let isValid = true;
    hideStatus();

    nameInput.classList.remove('is-invalid');
    commentInput.classList.remove('is-invalid');
    starRating.classList.remove('is-invalid');

    const name = nameInput.value.trim();
    const comment = commentInput.value.trim();
    const rating = Number(ratingInput.value);

    if (name.length < 2) {
      nameInput.classList.add('is-invalid');
      isValid = false;
    }

    if (!rating || rating < 1 || rating > 5) {
      starRating.classList.add('is-invalid');
      isValid = false;
    }

    if (comment.length < 5) {
      commentInput.classList.add('is-invalid');
      isValid = false;
    }

    if (!isValid) {
      showStatus('Please complete all fields: name (2+ characters), rating, and experience (5+ characters).', 'error');
    }

    return isValid
      ? { name: name, rating: rating, comment: comment }
      : null;
  }

  function resetForm() {
    form.reset();
    setRating(0);
    hoverRating = 0;
    updateStarButtons();
    nameInput.classList.remove('is-invalid');
    commentInput.classList.remove('is-invalid');
    starRating.classList.remove('is-invalid');
  }

  function replayCheckAnimation() {
    const check = thankYouCard.querySelector('.review-thankyou__check');
    if (!check) return;
    const clone = check.cloneNode(true);
    check.parentNode.replaceChild(clone, check);
  }

  function showThankYouCard() {
    hideStatus();
    resetForm();
    form.hidden = true;
    thankYouCard.hidden = false;
    replayCheckAnimation();
    thankYouCard.focus({ preventScroll: true });
  }

  function showReviewForm() {
    thankYouCard.hidden = true;
    form.hidden = false;
    hideStatus();
    resetForm();
    nameInput.focus();
  }

  starButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setRating(Number(btn.dataset.value));
    });

    btn.addEventListener('mouseenter', function () {
      hoverRating = Number(btn.dataset.value);
      updateStarButtons();
    });

    btn.addEventListener('focus', function () {
      hoverRating = Number(btn.dataset.value);
      updateStarButtons();
    });
  });

  starRating.addEventListener('mouseleave', function () {
    hoverRating = 0;
    updateStarButtons();
  });

  starRating.addEventListener('keydown', function (event) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      return;
    }

    event.preventDefault();
    let next = selectedRating || 0;

    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      next = Math.min(5, (selectedRating || 0) + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      next = Math.max(1, (selectedRating || 1) - 1);
    } else if (event.key === 'Home') {
      next = 1;
    } else if (event.key === 'End') {
      next = 5;
    }

    setRating(next);
    const focusBtn = starButtons.find(function (btn) {
      return Number(btn.dataset.value) === next;
    });
    if (focusBtn) focusBtn.focus();
  });

  if (writeAnotherBtn) {
    writeAnotherBtn.addEventListener('click', function () {
      showReviewForm();
    });
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();

    const payload = validateForm();
    if (!payload) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';
    hideStatus();

    try {
      const created = await fetchJSON(API_BASE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      prependReview(created);
      showThankYouCard();

      try {
        await loadSummary();
      } catch (summaryError) {
        /* Review already saved; summary refresh can fail independently. */
      }
    } catch (error) {
      showStatus(error.message || 'Unable to submit your review. Please try again.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitLabel;
    }
  });

  async function init() {
    updateStarButtons();
    renderStars(summaryStarsEl, 0, 5);

    const summaryResult = await Promise.allSettled([loadSummary()]);
    if (summaryResult[0].status === 'rejected') {
      updateSummary({ totalReviews: 0, averageRating: 0 });
      countEl.textContent = 'Unable to load review summary';
    }

    try {
      await loadReviews();
    } catch (error) {
      reviewsList.textContent = '';
      const errorEl = document.createElement('p');
      errorEl.className = 'reviews-error';
      errorEl.textContent =
        error.message ||
        'Unable to load guest reviews. Please ensure the review service is running.';
      reviewsList.appendChild(errorEl);
    }
  }

  init();
})();
