/* Full-screen intro film shown once at the start of the app. Plays the real
   landing film with its voice-over: it first tries to autoplay with sound and
   falls back to muted (with the Sound on button) if the browser blocks it.
   Includes a Skip intro button and Esc shortcut. While it is on screen the 3D
   command scene is not rendered, so the film gets the whole GPU. */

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

  const syncSoundBtn = () => {
    if (!sound || !video) return;
    const on = !video.muted;
    sound.textContent = on ? 'Sound off' : 'Sound on';
    sound.setAttribute('aria-pressed', on ? 'true' : 'false');
  };

  if (sound && video) {
    sound.addEventListener('click', () => {
      const on = video.muted;
      video.muted = !on;
      if (!video.muted) {
        video.volume = 0.85;
        video.play().catch(() => {});
      }
      syncSoundBtn();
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
    const start = async () => {
      video.volume = 0.85;
      video.muted = false;
      try {
        await video.play();
        syncSoundBtn();
        return;
      } catch {
        if (done) return;
      }
      // Unmuted autoplay was blocked: start muted, then try to unmute once playback is underway.
      video.muted = true;
      try {
        await video.play();
      } catch {
        syncSoundBtn();
        return;
      }
      if (done) return;
      window.setTimeout(() => {
        if (done) return;
        video.muted = false;
        // browsers that forbid an in-place unmute (e.g. Safari) pause the film — revert to muted
        window.setTimeout(() => {
          if (done) return;
          if (video.paused) {
            video.muted = true;
            video.play().catch(() => {});
          }
          syncSoundBtn();
        }, 300);
      }, 400);
    };
    if (video.readyState >= 2) start();
    else video.addEventListener('canplay', start, { once: true });
  }

  // debug handle for verification tooling
  window.__intro = { active: () => active, skip: dismiss };
}
