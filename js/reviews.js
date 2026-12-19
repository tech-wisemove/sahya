/**
 * Sahya Guest Review System → Firestore "reviews" collection
 *
 * Reviews are published instantly (no approval) and streamed to every open
 * page with onSnapshot(), so all visitors see new reviews without refreshing.
 *
 * Document schema: { guestName: string, starRating: int 1–5,
 *                    experience: string, createdAt: server timestamp }
 *
 * Firebase is loaded with dynamic import() (same pattern as js/enquiry.js) so
 * the form handlers are always attached, even if the Firebase CDN fails.
 */
(function () {
  'use strict';

  const FIRESTORE_URL = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
  const FIREBASE_LOAD_TIMEOUT_MS = 30000;
  const COLLECTION = 'reviews';

  // Limits mirror the Firestore security rules. Lengths are counted in
  // characters (code points), as the rules' string.size() does.
  const NAME_MIN = 2;
  const NAME_MAX = 50;
  const EXPERIENCE_MIN = 5;
  const EXPERIENCE_MAX = 500;

  const MSG = {
    invalid: 'Please complete all fields: name (2–50 characters), rating, and experience (5–500 characters).',
    offline: 'You appear to be offline. Please check your connection and try again.',
    unavailable: 'Sorry, reviews could not load. Please refresh the page and try again.',
    denied: 'Sorry, your review could not be submitted. Please check your details and try again.',
    generic: 'Unable to submit your review. Please try again.',
    loadError: 'Unable to load guest reviews right now. Please refresh the page to try again.'
  };

  const form = document.getElementById('review-form');
  const nameInput = document.getElementById('review-name');
  const commentInput = document.getElementById('review-comment');
  const ratingInput = document.getElementById('review-rating');
  const botTrapInput = document.getElementById('review-website');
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

  /* ---------- Firebase loading ---------- */

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      const timer = setTimeout(function () {
        reject(new Error('Firebase load timed out'));
      }, ms);
      promise.then(
        function (value) { clearTimeout(timer); resolve(value); },
        function (err) { clearTimeout(timer); reject(err); }
      );
    });
  }

  const firebaseReady = withTimeout(
    Promise.all([import('./firebase.js'), import(FIRESTORE_URL)]),
    FIREBASE_LOAD_TIMEOUT_MS
  ).then(function (modules) {
    const firebaseModule = modules[0];
    const firestore = modules[1];
    if (!firebaseModule.db) throw new Error('Firestore db was not initialised');
    return Object.assign({ db: firebaseModule.db }, firestore);
  });

  // Handled here so it is not reported as uncaught; re-thrown wherever awaited.
  firebaseReady.catch(function (err) {
    console.error('Reviews: Firebase failed to load:', err);
  });

  /* ---------- Helpers ---------- */

  function charCount(str) {
    return Array.from(str).length;
  }

  // Normalise a Firestore document into a displayable review, or null if the
  // document does not match the schema (e.g. edited by hand in the console).
  function toReview(doc) {
    const data = doc.data({ serverTimestamps: 'estimate' });
    const rating = Number(data.starRating);

    if (typeof data.guestName !== 'string' || typeof data.experience !== 'string') return null;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null;

    return {
      id: doc.id,
      guestName: data.guestName,
      starRating: rating,
      experience: data.experience
    };
  }

  /* ---------- Rendering ---------- */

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
    name.textContent = review.guestName || 'Guest';

    const stars = document.createElement('div');
    stars.className = 'review-card__stars';
    stars.setAttribute('aria-label', review.starRating + ' out of 5 stars');
    renderStars(stars, review.starRating, 5);

    header.appendChild(name);
    header.appendChild(stars);

    const comment = document.createElement('p');
    comment.className = 'review-card__comment';
    comment.textContent = review.experience;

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

  function renderLoading() {
    reviewsList.textContent = '';
    const loading = document.createElement('p');
    loading.className = 'reviews-loading';
    loading.textContent = 'Loading guest experiences…';
    reviewsList.appendChild(loading);
  }

  function renderLoadError() {
    reviewsList.textContent = '';
    const errorEl = document.createElement('p');
    errorEl.className = 'reviews-error';
    errorEl.textContent = MSG.loadError;
    reviewsList.appendChild(errorEl);

    updateSummary([]);
    countEl.textContent = 'Unable to load review summary';
  }

  function renderReviews(reviews) {
    reviewsList.textContent = '';

    if (reviews.length === 0) {
      renderEmptyState();
      return;
    }

    const fragment = document.createDocumentFragment();
    reviews.forEach(function (review) {
      fragment.appendChild(createReviewCard(review));
    });
    reviewsList.appendChild(fragment);
  }

  // Total and average are calculated from the live Firestore data.
  function updateSummary(reviews) {
    const total = reviews.length;

    if (total === 0) {
      averageEl.textContent = '—';
      countEl.textContent = 'No reviews yet';
      renderStars(summaryStarsEl, 0, 5);
      summaryStarsEl.setAttribute('aria-label', 'No ratings yet');
      return;
    }

    const sum = reviews.reduce(function (acc, review) {
      return acc + review.starRating;
    }, 0);
    const average = Math.round((sum / total) * 10) / 10;

    averageEl.textContent = average.toFixed(1);
    countEl.textContent = total === 1 ? 'Based on 1 review' : 'Based on ' + total + ' reviews';
    renderStars(summaryStarsEl, average, 5);
    summaryStarsEl.setAttribute('aria-label', average.toFixed(1) + ' out of 5 stars');
  }

  /* ---------- Live updates ---------- */

  async function subscribeToReviews() {
    renderLoading();

    let fb;
    try {
      fb = await firebaseReady;
    } catch (err) {
      renderLoadError();
      return;
    }

    const reviewsQuery = fb.query(
      fb.collection(fb.db, COLLECTION),
      fb.orderBy('createdAt', 'desc')
    );

    // Fires once with all reviews, then again whenever any visitor adds a
    // review (or one is deleted in the console). The submitting guest's own
    // review appears instantly via a pending local write, with an estimated
    // createdAt until the server timestamp arrives.
    fb.onSnapshot(
      reviewsQuery,
      function (snapshot) {
        const reviews = [];
        snapshot.forEach(function (doc) {
          const review = toReview(doc);
          if (review) reviews.push(review);
        });
        renderReviews(reviews);
        updateSummary(reviews);
      },
      function (err) {
        console.error('Reviews: live listener failed:', err);
        renderLoadError();
      }
    );
  }

  /* ---------- Form ---------- */

  function validateForm() {
    let isValid = true;
    hideStatus();

    nameInput.classList.remove('is-invalid');
    commentInput.classList.remove('is-invalid');
    starRating.classList.remove('is-invalid');

    const guestName = nameInput.value.trim();
    const experience = commentInput.value.trim();
    const starRatingValue = Number(ratingInput.value);
    const nameLength = charCount(guestName);
    const experienceLength = charCount(experience);

    if (nameLength < NAME_MIN || nameLength > NAME_MAX) {
      nameInput.classList.add('is-invalid');
      isValid = false;
    }

    if (!Number.isInteger(starRatingValue) || starRatingValue < 1 || starRatingValue > 5) {
      starRating.classList.add('is-invalid');
      isValid = false;
    }

    if (experienceLength < EXPERIENCE_MIN || experienceLength > EXPERIENCE_MAX) {
      commentInput.classList.add('is-invalid');
      isValid = false;
    }

    if (!isValid) {
      showStatus(MSG.invalid, 'error');
    }

    return isValid
      ? { guestName: guestName, starRating: starRatingValue, experience: experience }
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
    if (submitBtn.disabled) return;

    // Bot trap: pretend success, never write to Firestore.
    if (botTrapInput && botTrapInput.value) {
      showThankYouCard();
      return;
    }

    const fields = validateForm();
    if (!fields) return;

    // Firestore queues writes while offline and addDoc would not settle until
    // reconnection, so fail fast instead of leaving the button on "Submitting…".
    if (!navigator.onLine) {
      showStatus(MSG.offline, 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';
    hideStatus();

    let fb;
    try {
      fb = await firebaseReady;
    } catch (err) {
      showStatus(MSG.unavailable, 'error');
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitLabel;
      return;
    }

    try {
      // Exactly the four schema fields; the bot-trap value is never included.
      await fb.addDoc(fb.collection(fb.db, COLLECTION), {
        guestName: fields.guestName,
        starRating: fields.starRating,
        experience: fields.experience,
        createdAt: fb.serverTimestamp()
      });

      // The live listener has already shown the new review in the list.
      showThankYouCard();
    } catch (error) {
      console.error('Review submission failed:', error);
      showStatus(error && error.code === 'permission-denied' ? MSG.denied : MSG.generic, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitLabel;
    }
  });

  /* ---------- Init ---------- */

  updateStarButtons();
  renderStars(summaryStarsEl, 0, 5);
  subscribeToReviews();
})();
