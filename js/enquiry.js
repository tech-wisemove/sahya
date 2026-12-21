// Enquiry form → Firestore "enquiries" collection
//
// Firebase is loaded with dynamic import() rather than static imports, so this
// script always runs and the submit handler is always attached — even if the
// Firebase CDN or js/firebase.js fails to load. The form can then never fall
// back to a native submit/page reload, and the user gets a clear error.

const FIRESTORE_URL = "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Google Apps Script web app (google-apps-script/Code.gs) that adds each enquiry
// to the Google Sheet and emails a notification. Paste the deployed /exec URL
// here; leave empty to skip.
const SHEET_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycby_9Fh5QL1c2ZHDXfjQHQFLCnceNFf_49M1qpykYYLTyG6NMhcoAJGzbZkEbCrIh2i7pg/exec";
const FIREBASE_LOAD_TIMEOUT_MS = 30000;
const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;
const MAX_GUESTS = 50;

const MSG = {
  nameEmail: "Failed to send: please enter your name and a valid email address.",
  phone: "Failed to send: please enter a valid contact number.",
  arrival: "Failed to send: please enter a valid arrival date.",
  guests: "Failed to send: please enter a valid number of guests (1–" + MAX_GUESTS + ").",
  offline: "Sorry, your enquiry could not be sent. Please check your connection and try again.",
  unavailable: "Sorry, the enquiry form could not load. Please refresh the page and try again.",
  denied: "Sorry, your enquiry could not be sent right now. Please try again later or contact us on Instagram.",
  generic: "Sorry, your enquiry could not be sent. Please check your connection and try again."
};

// Start loading Firebase straight away; failures are recorded, not thrown at load time.
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Firebase load timed out")), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

const firebaseReady = withTimeout(
  Promise.all([import("./firebase.js"), import(FIRESTORE_URL)]),
  FIREBASE_LOAD_TIMEOUT_MS
).then(([firebaseModule, firestore]) => {
  if (!firebaseModule.db) throw new Error("Firestore db was not initialised");
  return { db: firebaseModule.db, ...firestore };
});

// Mark the rejection as handled so it is not reported as an uncaught error;
// it is still re-thrown wherever firebaseReady is awaited.
firebaseReady.catch((err) => console.error("Enquiry form: Firebase failed to load:", err));

// Fire-and-forget copy to the Google Sheet + email notification. Firestore is
// the record of truth, so a failure here never affects what the guest sees.
// text/plain + no-cors keeps it a "simple" request (no CORS preflight, which
// Apps Script does not answer); keepalive lets it finish if the page closes.
function notifySheet(payload) {
  if (!SHEET_WEBHOOK_URL) return;
  try {
    fetch(SHEET_WEBHOOK_URL, {
      method: "POST",
      mode: "no-cors",
      keepalive: true,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    }).catch((err) => console.error("Enquiry sheet/email notify failed:", err));
  } catch (err) {
    console.error("Enquiry sheet/email notify failed:", err);
  }
}

// "YYYY-MM-DD" → { valid, date }. Empty is valid (optional). Rejects partly-typed
// input (badInput), malformed strings and impossible dates such as 2026-02-31.
function parseArrival(input) {
  if (input.validity && input.validity.badInput) return { valid: false };
  const value = input.value.trim();
  if (!value) return { valid: true, date: null };

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return { valid: false };

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  // Noon UTC keeps the same calendar date when viewed in (almost) any timezone,
  // including IST, regardless of the guest's own timezone.
  const date = new Date(Date.UTC(year, month - 1, day, 12));

  // Strict check: rejects rolled-over dates (e.g. 2026-02-31 → 3 Mar) and years
  // 0–99, which Date.UTC maps to 1900–1999.
  const isRealDate =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;

  return isRealDate ? { valid: true, date } : { valid: false };
}

// → { valid, guests }. Empty is valid (optional). Otherwise must be a whole
// number from 1 to MAX_GUESTS (always a safe integer, so stored as int64).
function parseGuests(input) {
  if (input.validity && input.validity.badInput) return { valid: false };
  const value = input.value.trim();
  if (!value) return { valid: true, guests: null };
  if (!/^\d+$/.test(value)) return { valid: false };

  const n = parseInt(value, 10);
  return n >= 1 && n <= MAX_GUESTS ? { valid: true, guests: n } : { valid: false };
}

const form = document.getElementById("enquiry-form");

if (form) {
  const fields = form.elements;
  const note = document.getElementById("form-note");
  const submitBtn = form.querySelector('button[type="submit"]');
  const btnLabel = submitBtn.innerHTML;

  function showNote(message, type) {
    note.hidden = false;
    note.style.color = type === "success" ? "#2e6b3f" : "#a12b2b";
    note.textContent = message;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitBtn.disabled) return;

    note.hidden = true;

    // Bot trap — silently drop, never stored
    if (fields.website.value) return;

    const name = fields.name.value.trim();
    const email = fields.email.value.trim();
    const contactNumber = fields.phone.value.trim();

    if (!name || !email || !fields.email.checkValidity()) {
      showNote(MSG.nameEmail, "error");
      return;
    }

    if (!contactNumber || !PHONE_PATTERN.test(contactNumber) || !fields.phone.checkValidity()) {
      showNote(MSG.phone, "error");
      return;
    }

    const arrival = parseArrival(fields.arrival);
    if (!arrival.valid) {
      showNote(MSG.arrival, "error");
      return;
    }

    const guests = parseGuests(fields.guests);
    if (!guests.valid) {
      showNote(MSG.guests, "error");
      return;
    }

    // Firestore queues writes while offline and addDoc would not settle until
    // reconnection, so fail fast instead of leaving the button on "Sending…".
    if (!navigator.onLine) {
      showNote(MSG.offline, "error");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";

    let fb;
    try {
      fb = await firebaseReady;
    } catch (err) {
      showNote(MSG.unavailable, "error");
      submitBtn.disabled = false;
      submitBtn.innerHTML = btnLabel;
      return;
    }

    const enquiry = {
      name,
      email,
      contactNumber,
      message: fields.message.value.trim(),
      createdAt: fb.serverTimestamp()
    };

    // Optional fields are only written when provided
    if (arrival.date) enquiry.arrivalDate = fb.Timestamp.fromDate(arrival.date);
    if (guests.guests !== null) enquiry.guests = guests.guests;

    try {
      await fb.addDoc(fb.collection(fb.db, "enquiries"), enquiry);
      notifySheet({
        name,
        email,
        contactNumber,
        arrival: fields.arrival.value.trim(),
        guests: guests.guests !== null ? guests.guests : "",
        message: enquiry.message
      });
      showNote("Thank you, " + name + "! Your enquiry has been sent. We'll get back to you soon.", "success");
      form.reset();
    } catch (err) {
      console.error("Enquiry submission failed:", err);
      showNote(err && err.code === "permission-denied" ? MSG.denied : MSG.generic, "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = btnLabel;
    }
  });
}
