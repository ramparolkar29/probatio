/* Full-screen intro film shown once at the start of the app. Plays the real
   landing film (muted autoplay so browsers allow it), with a Skip intro button,
   Esc shortcut and sound toggle. While it is on screen the 3D command scene is
   not rendered, so the film gets the whole GPU. */

let active = false;
let done = false;

export function introIsActive() {
  return active;
}

export function initIntro() {
  const root = document.getElementById('introFilm');
  if (!root) return;
  const video = document.getElementById('introVideo');
  const skip = document.getElementById('introSkip');
  const sound = document.getElementById('introSound');
  const fill = document.getElementById('introFill');
  const tc = document.getElementById('introTc');

  const hash = location.hash.replace(/^#/, '');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (hash || reduced) {
    root.remove();
    return;
  }

  active = true;
  const fmt = (s) => {
    const v = Math.max(0, Math.floor(s || 0));
    return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
  };

  const finish = () => {
    if (done) return;
    done = true;
    active = false;
    try {
      video.pause();
    } catch {}
    root.classList.add('leaving');
    window.setTimeout(() => {
      try {
        video.removeAttribute('src');
        video.querySelectorAll('source').forEach((s) => s.remove());
        video.load();
      } catch {}
      root.remove();
    }, 420);
  };

  const dismiss = () => finish();
  skip?.addEventListener('click', dismiss);
  const onKey = (e) => {
    if (e.key === 'Escape') dismiss();
  };
  window.addEventListener('keydown', onKey);
  video?.addEventListener('ended', dismiss);
  video?.addEventListener('error', dismiss);

  if (sound && video) {
    sound.addEventListener('click', () => {
      const on = video.muted;
      video.muted = !on;
      if (!video.muted) {
        video.volume = 0.75;
        video.play().catch(() => {});
      }
      sound.textContent = on ? 'Sound off' : 'Sound on';
      sound.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  const tick = () => {
    if (done) return;
    const d = video?.duration || 32;
    const t = video?.currentTime || 0;
    if (fill) fill.style.transform = `scaleX(${Math.min(1, t / d)})`;
    if (tc) tc.textContent = `${fmt(t)} / ${fmt(d)}`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  if (video) {
    video.muted = true;
    video.volume = 0.75;
    const play = () => video.play().catch(() => {});
    if (video.readyState >= 2) play();
    else video.addEventListener('canplay', play, { once: true });
  }

  // debug handle for verification tooling
  window.__intro = { active: () => active, skip: dismiss };
}
