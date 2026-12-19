import { store, esc, audit } from '../orbit/store.js';
import { COURSE_BY_ID } from '../orbit/catalog.js';
import { roadmapProgress, markCourse } from '../orbit/learning.js';
import { orchestrator } from '../orbit/orchestrator.js';
import { sectionHead, emptyState, safeUrl, toast, fieldFb, skeletonCourses } from './helpers.js';
import { burstFromEl } from './fx.js';

const ui = { goal: '', busy: false, error: '' };
const SUGGESTIONS = ['java', 'mern stack', 'python', 'typescript', 'go', 'rust', 'data structures', 'sql', 'web development', 'machine learning', 'generative ai and agents', 'android', 'cybersecurity', 'cloud', 'research paper', 'research methods'];

export function render(root, ctx) {
  const s = store.state;
  const roadmap = s.roadmap;
  const rp = roadmapProgress(s);
  const goalValue = ui.goal || roadmap?.goal || '';
  const pctDone = rp.total ? Math.round((rp.done / rp.total) * 100) : 0;
  const doneHours = roadmap ? roadmap.items.filter((it) => s.completions[it.courseId]?.done).reduce((a, it) => a + (COURSE_BY_ID[it.courseId]?.hours || 0), 0) : 0;
  const nextUp = roadmap?.items.find((it) => !s.completions[it.courseId]?.done);

  const form = `<form class="goal-form" id="lh-form">
      <input id="lh-goal" type="text" placeholder="e.g. java, python, go, rust, typescript, mern stack, machine learning, research paper…" value="${esc(goalValue)}" maxlength="120" autocomplete="off" data-feedback="goal" />
      <button class="btn primary" type="submit" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Building…' : 'Build roadmap'}</button>
      ${fieldFb('lh-goal')}
    </form>`;

  let body = '';
  if (ui.busy) {
    body += `<div class="card running-note"><span class="spinner"></span> Learning Agent is matching your goal against the curated catalog and checking prerequisites…</div>`;
  }
  if (ui.busy && !roadmap) {
    body += skeletonCourses(2);
  }
  if (ui.error) {
    body += `<div class="alert error">${esc(ui.error)}</div>`;
  }

  if (!roadmap) {
    body += `<div class="card">
      ${emptyState(
        'No roadmap yet',
        'Describe what you want to learn. The Learning Agent matches your goal against real, official courses in Probatio’s curated catalog and stages only those matches into a weekly path.',
        `<div class="chips center">${SUGGESTIONS.map((g) => `<button class="chip-btn" data-suggest="${esc(g)}">${esc(g)}</button>`).join('')}</div>`
      )}
      <p class="footnote">Catalog: freeCodeCamp · Harvard CS50 · The Odin Project · Kaggle Learn · Coursera (Duke, Stanford, Johns Hopkins, UC San Diego, IBM, Google, University of London, Queen Mary University of London, University of Cape Town, CalArts, DeepLearning.AI) · MongoDB University · MongoDB · Microsoft Learn · AWS Skill Builder · Google Cloud · MIT OpenCourseWare · fast.ai · Hugging Face · Interaction Design Foundation · Figma · Flutter · three.js · Go · Rust · TypeScript · PHP · Ruby · Kotlin · Beej.us · University of Helsinki · GitHub · TryHackMe · Android Developers · Apple Developer · React · Node.js · React Native · MDN Web Docs · javascript.info · LearnCpp.com · NeetCode · The Open University. Probatio links out to providers; it does not host or resell courses.</p>
    </div>`;
  } else {
    const stages = [];
    for (const it of roadmap.items) {
      let st = stages.find((x) => x.name === it.stage);
      if (!st) {
        st = { name: it.stage, items: [] };
        stages.push(st);
      }
      st.items.push(it);
    }

    body += `<section class="card roadmap-summary">
        <div class="rs-top">
          <div>
            <div class="kicker">CURRENT ROADMAP</div>
            <h3>${esc(roadmap.goal)}</h3>
            <p class="muted">${esc(roadmap.note)}</p>
          </div>
          <div class="rs-ring" style="--p:${pctDone}">
            <span>${pctDone}%</span>
            <small>confirmed</small>
          </div>
        </div>
        <div class="rs-stats">
          <div><b>${rp.done}/${rp.total}</b><span>courses confirmed</span></div>
          <div><b>${doneHours}h / ${roadmap.totalHours}h</b><span>estimated workload</span></div>
          <div><b>${stages.length}</b><span>stages</span></div>
          <div><b>${nextUp ? esc(COURSE_BY_ID[nextUp.courseId]?.title || nextUp.courseId) : 'All confirmed'}</b><span>next up</span></div>
        </div>
        <div class="rs-actions">
          <button class="btn sm" data-nav="assessments">Generate a quiz from my library →</button>
          ${roadmap.matched ? '' : `<span class="muted small">General foundation path — no direct catalog match for this goal yet.</span>`}
        </div>
      </section>`;

    for (const st of stages) {
      body += `<section class="stage">
        <div class="stage-head"><span class="stage-line"></span><h3>${esc(st.name)}</h3><span class="muted">${st.items.length} course${st.items.length > 1 ? 's' : ''}</span></div>
        <div class="course-list">
          ${st.items
            .map((it) => {
              const c = COURSE_BY_ID[it.courseId];
              if (!c) return '';
              const done = !!s.completions[c.id]?.done;
              const url = safeUrl(c.url);
              return `<article class="card course ${done ? 'done' : ''}">
                <div class="course-main">
                  <div class="course-top">
                    <span class="pill level-${esc(c.level)}">${esc(c.level)}</span>
                    <span class="muted small">Week ${it.week} · ~${c.hours}h · ${esc(c.provider)}</span>
                  </div>
                  <h4>${esc(c.title)}</h4>
                  <p class="course-reason">${esc(it.reason)}</p>
                  <div class="chips">${c.topics.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
                </div>
                <div class="course-act">
                  ${url ? `<a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open course ↗</a>` : ''}
                  <button class="btn sm ${done ? 'success' : 'ghost'}" data-toggle="${esc(c.id)}">${done ? 'Completed ✓' : 'Mark completed'}</button>
                </div>
              </article>`;
            })
            .join('')}
        </div>
      </section>`;
    }

    body += `<p class="footnote">Progress is self-reported: Probatio never claims a course completion or certification on your behalf. Course availability, prices and syllabi are set by each provider — confirm on their site.</p>`;
  }

  const linkedPapers = s.papers.filter((p) => Array.isArray(p.relatedCourses) && p.relatedCourses.length);
  if (linkedPapers.length) {
    const byCourse = new Map();
    for (const p of linkedPapers) {
      for (const title of p.relatedCourses) {
        if (!byCourse.has(title)) byCourse.set(title, []);
        byCourse.get(title).push(p);
      }
    }
    body += `<section class="card linked-sources">
      ${sectionHead('TOPIC EVIDENCE', `Sources linked to courses · ${linkedPapers.length}`, 'Verified papers the Learning Agent linked to courses whose topics appear in the cycle query, paper titles or topic tags.')}
      <ul class="lib-list">${[...byCourse.entries()]
        .map(
          ([course, papers]) =>
            `<li><div class="lib-main"><div class="lib-title">${esc(course)}</div><div class="muted small">${papers
              .slice(0, 4)
              .map((p) => esc(p.title))
              .join(' · ')}</div></div><span class="pill">${papers.length} source${papers.length > 1 ? 's' : ''}</span></li>`
        )
        .join('')}</ul>
    </section>`;
  }

  root.innerHTML = `<div class="view view-learning">
    ${sectionHead('LEARNING AGENT', 'Learning Hub', 'A goal becomes a staged roadmap of real courses — matched strictly to your goal, with topics wired into your concept graph.', form)}
    ${body}
  </div>`;

  const input = root.querySelector('#lh-goal');
  input?.addEventListener('input', () => {
    ui.goal = input.value;
  });

  root.querySelector('#lh-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const goal = (root.querySelector('#lh-goal')?.value || ui.goal || '').trim();
    if (!goal) {
      ui.error = 'Describe your learning goal first.';
      ctx.rerender();
      return;
    }
    ui.busy = true;
    ui.error = '';
    ctx.rerender();
    try {
      const res = await orchestrator.learningWorkflow(goal);
      if (res.cancelled) {
        ui.error = res.error ? `Roadmap failed: ${res.error}` : 'Roadmap build cancelled.';
      } else {
        ui.goal = '';
        toast('Roadmap built from curated courses', 'ok');
      }
    } catch (err) {
      ui.error = err?.message || String(err);
    }
    ui.busy = false;
    ctx.rerender();
  });

  root.querySelectorAll('[data-suggest]').forEach((b) =>
    b.addEventListener('click', () => {
      ui.goal = b.dataset.suggest;
      const el = root.querySelector('#lh-goal');
      if (el) {
        el.value = ui.goal;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.focus();
      }
    })
  );

  root.querySelectorAll('[data-toggle]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.toggle;
      const c = COURSE_BY_ID[id];
      const done = !!store.state.completions[id]?.done;
      const who = store.state.profile.name || 'You';
      if (!done) burstFromEl(b, { colors: ['#1fa055', '#e0613e', '#f2b23a'], count: 16 });
      store.update((st) => markCourse(st, id, !done), { type: 'data' });
      audit(who, done ? 'course.reopened' : 'course.completed', c?.title || id);
      ctx.rerender();
    })
  );

  root.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => ctx.navigate(b.dataset.nav)));
}
