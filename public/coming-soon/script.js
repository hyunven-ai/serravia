/**
 * SERRAVIA — Coming Soon Interactive Script
 * Domain: serravia.id
 */

document.addEventListener('DOMContentLoaded', () => {
  initHeaderScroll();
  initRevealAnimations();
  initCountdown();
  initWaitlistForm();
  initYear();
});

/**
 * Adds subtle backdrop blur & border to header on scroll
 */
function initHeaderScroll() {
  const header = document.getElementById('siteHeader');
  if (!header) return;

  const onScroll = () => {
    if (window.scrollY > 24) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/**
 * Intersection Observer for smooth editorial fade-in reveals
 */
function initRevealAnimations() {
  const elements = document.querySelectorAll('.reveal');
  if (!elements.length) return;

  if (!('IntersectionObserver' in window)) {
    elements.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.12,
      rootMargin: '0px 0px -30px 0px',
    }
  );

  elements.forEach((el) => observer.observe(el));
}

/**
 * Live Countdown Timer (defaults to 45 days from first visit or fixed target)
 */
function initCountdown() {
  const daysEl = document.getElementById('days');
  const hoursEl = document.getElementById('hours');
  const minutesEl = document.getElementById('minutes');
  const secondsEl = document.getElementById('seconds');

  if (!daysEl || !hoursEl || !minutesEl || !secondsEl) return;

  // Target launch date: February 1, 2027 10:00:00 WIB (UTC+7)
  const targetDate = new Date('2027-02-01T10:00:00+07:00').getTime();

  const pad = (num) => String(num).padStart(2, '0');

  const updateTimer = () => {
    const now = Date.now();
    const diff = targetDate - now;

    if (diff <= 0) {
      daysEl.textContent = '00';
      hoursEl.textContent = '00';
      minutesEl.textContent = '00';
      secondsEl.textContent = '00';
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);

    daysEl.textContent = pad(days);
    hoursEl.textContent = pad(hours);
    minutesEl.textContent = pad(minutes);
    secondsEl.textContent = pad(seconds);
  };

  updateTimer();
  setInterval(updateTimer, 1000);
}

/**
 * Waitlist Email Form with validation & localStorage persistence
 */
function initWaitlistForm() {
  const form = document.getElementById('waitlistForm');
  const emailInput = document.getElementById('emailInput');
  const feedback = document.getElementById('formFeedback');

  if (!form || !emailInput || !feedback) return;

  const savedEmail = localStorage.getItem('serravia_waitlist_email');
  if (savedEmail) {
    emailInput.value = savedEmail;
    feedback.textContent = `Terima kasih, ${savedEmail} telah terdaftar dalam daftar akses awal Serravia.`;
    feedback.className = 'form-feedback success';
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email || !emailPattern.test(email)) {
      feedback.textContent = 'Mohon masukkan alamat email yang valid.';
      feedback.className = 'form-feedback error';
      emailInput.focus();
      return;
    }

    localStorage.setItem('serravia_waitlist_email', email);
    // Simpan juga ke database (tabel waitlist_subscribers) lewat API Next.js
    fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, source: 'coming-soon' }),
    }).catch(() => {});
    feedback.textContent = `Terima kasih. Undangan eksklusif serravia.id akan dikirimkan ke ${email}.`;
    feedback.className = 'form-feedback success';
  });
}

/**
 * Set current copyright year
 */
function initYear() {
  const yearEl = document.getElementById('currentYear');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
}
