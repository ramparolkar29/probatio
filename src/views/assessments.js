import { store, esc, audit, fmtTime, timeAgo } from '../orbit/store.js';
import { COURSES } from '../orbit/catalog.js';
import { gradeQuiz } from '../orbit/assess.js';
import { orchestrator } from '../orbit/orchestrator.js';
import { sectionHead, emptyState, toast, skeletonQuiz } from './helpers.js';
import { burstFromEl } from './fx.js';

const ui = { busy: false, error: '', answers: {}, submitError: '', reviewId: null };

function weakTopicCourses(topic) {
  const t = String(topic || '').toLowerCase();
  return COURSES.filter((c) => c.topics.some((x) => x.toLowerCase().includes(t) || t.includes(x.toLowerCase()))).slice(0, 2);
}

function questionReview(quiz, showPicked) {
  const detail = quiz.result?.detail || [];
  return `<ol class="review-list">${quiz.questions
    .map((q, i) => {
      const d = detail.find((x) => x.id === q.id);
      const ok = d ? d.ok : null;
      return `<li class="${ok === true ? 'ok' : ok === false ? 'bad' : ''}">
        <div class="rv-prompt">${esc(q.prompt)}</div>
        <div class="rv-meta">${esc(q.stem)}</div>
        <div class="rv-answer">Correct answer: <b>${esc(q.answer)}</b>${showPicked && d ? ` · You picked: <b>${esc(d.picked || '—')}</b>` : ''}</div>
        <div class="rv-source">Source: ${esc(q.source)}</div>
      </li>`;
    })
    .join('')}</ol>`;
}

export function render(root, ctx) {
  const s = store.state;
  const newest = s.assessments[0] || null;
  const history = s.assessments.slice(1, 12);

  const genBtn = `<button class="btn primary" id="as-gen" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Drafting…' : newest ? 'Generate new quiz' : 'Generate quiz'}</button>`;

  let body = '';
  if (ui.busy) body += `<div class="card running-note"><span class="spinner"></span> Assessment Agent is drafting questions from your saved papers, notes and roadmap…</div>`;
  if (ui.busy) body += skeletonQuiz(2);
  if (ui.error) body += `<div class="alert error">${esc(ui.error)}</div>`;

  if (!newest) {
    body += `<div class="card">${emptyState(
      'No assessment yet',
      'Probatio builds cloze and recall questions only from content you actually have: saved papers with abstracts, tagged notes, and roadmap courses. With an empty library there is nothing to test — and Probatio will not invent questions.',
      `<div class="row center"><button class="btn" data-nav="research">Save papers in Research Lab</button><button class="btn" data-nav="learning">Build a roadmap</button></div>`
    )}</div>`;
  } else if (!newest.result) {
    body += `<section class="card quiz-card">
      <div class="quiz-head">
        <div>
          <div class="kicker">ACTIVE QUIZ · ${esc(fmtTime(newest.createdAt))}</div>
          <h3>${newest.questions.length} questions from your real material</h3>
        </div>
        <span class="muted small">Sources are shown under every question</span>
      </div>
      ${ui.submitError ? `<div class="alert error">${esc(ui.submitError)}</div>` : ''}
      <form id="as-form">
        <ol class="quiz-list">
          ${newest.questions
            .map((q, i) => {
              const picked = ui.answers[q.id];
              return `<li class="quiz-q" data-qid="${esc(q.id)}">
                <div class="qq-stem">${esc(q.stem)}</div>
                <div class="qq-prompt">${esc(q.prompt)}</div>
                <div class="qq-options">
                  ${q.options
                    .map(
                      (opt) => `<label class="qq-opt ${picked === opt ? 'picked' : ''}">
                        <input type="radio" name="q_${esc(q.id)}" value="${esc(opt)}" ${picked === opt ? 'checked' : ''} />
                        <span>${esc(opt)}</span>
                      </label>`
                    )
                    .join('')}
                </div>
                <div class="qq-source">Source: ${esc(q.source)}</div>
              </li>`;
            })
            .join('')}
        </ol>
        <div class="row">
          <button class="btn primary" type="submit">Grade quiz</button>
          <span class="muted small">${Object.keys(ui.answers).length}/${newest.questions.length} answered</span>
        </div>
      </form>
    </section>`;
  } else {
    const r = newest.result;
    body += `<section class="card quiz-result">
      <div class="qr-top">
        <div class="rs-ring big" style="--p:${r.score}"><span>${r.score}%</span><small>score</small></div>
        <div>
          <div class="kicker">LATEST RESULT · ${esc(timeAgo(r.at))}</div>
          <h3>${r.correct}/${r.total} correct</h3>
          <p class="muted">Graded from real sources — no estimated or modelled score.</p>
          ${
            r.weakTopics.length
              ? `<div class="weak"><span class="muted small">Review these topics:</span> ${r.weakTopics
                  .map((t) => {
                    const cs = weakTopicCourses(t);
                    return `<span class="pill weak-pill">${esc(t)}${cs.length ? ` → <a href="#" data-nav="learning">${esc(cs[0].title)}</a>` : ''}</span>`;
                  })
                  .join(' ')}</div>`
              : `<div class="weak"><span class="pill pill-verified">No weak topics — every topic scored ≥ 70%</span></div>`
          }
        </div>
      </div>
      <div class="topic-bars">
        ${Object.entries(r.byTopic)
          .map(([topic, v]) => {
            const pct = Math.round((v.correct / v.total) * 100);
            return `<div class="tb-row"><span class="tb-name">${esc(topic)}</span><div class="tb-bar"><span style="width:${pct}%"></span></div><span class="tb-val">${v.correct}/${v.total}</span></div>`;
          })
          .join('')}
      </div>
      <div class="row">
        <button class="btn" id="as-review">${ui.reviewId === newest.id ? 'Hide answer review' : 'Review answers'}</button>
      </div>
      ${ui.reviewId === newest.id ? questionReview(newest, true) : ''}
    </section>`;
  }

  if (history.length) {
    body += `<section class="card">
      ${sectionHead('HISTORY', 'Earlier assessments', '')}
      <ul class="hist-list">
        ${history
          .map(
            (a) => `<li>
              <div><b>${a.questions.length} questions</b><span class="muted small"> · ${esc(fmtTime(a.createdAt))}</span></div>
              <div class="row">
                ${a.result ? `<span class="pill ${a.result.score >= 70 ? 'pill-verified' : 'pill-flagged'}">${a.result.score}%</span>` : '<span class="pill">Not graded</span>'}
                <button class="btn sm ghost" data-review="${esc(a.id)}">${ui.reviewId === a.id ? 'Hide' : 'Review'}</button>
              </div>
              ${ui.reviewId === a.id ? questionReview(a, !!a.result) : ''}
            </li>`
          )
          .join('')}
      </ul>
    </section>`;
  }

  root.innerHTML = `<div class="view view-assessments">
    ${sectionHead('ASSESSMENT AGENT', 'Assessments', 'Cloze questions and recall checks generated strictly from real library content — papers with abstracts, tagged notes and roadmap courses.', genBtn)}
    ${body}
  </div>`;

  const runGenerate = async () => {
    ui.busy = true;
    ui.error = '';
    ui.submitError = '';
    ui.answers = {};
    ctx.rerender();
    try {
      const { task, quiz } = await orchestrator.assessmentWorkflow();
      if (!quiz) ui.error = task?.error ? `Quiz generation failed: ${task.error}` : 'Quiz generation cancelled.';
      else toast(`Quiz drafted · ${quiz.questions.length} questions`, 'ok');
    } catch (err) {
      ui.error = err?.message || String(err);
    }
    ui.busy = false;
    ctx.rerender();
  };
  root.querySelector('#as-gen')?.addEventListener('click', runGenerate);

  const form = root.querySelector('#as-form');
  form?.addEventListener('change', (e) => {
    const li = e.target.closest('.quiz-q');
    if (!li || !e.target.value) return;
    ui.answers[li.dataset.qid] = e.target.value;
    li.querySelectorAll('.qq-opt').forEach((l) => l.classList.toggle('picked', l.contains(e.target)));
    const counter = form.querySelector('.row .muted');
    if (counter) counter.textContent = `${Object.keys(ui.answers).length}/${newest.questions.length} answered`;
  });
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const missing = newest.questions.filter((q) => !ui.answers[q.id]).length;
    if (missing) {
      ui.submitError = `Answer all ${newest.questions.length} questions — ${missing} left unanswered.`;
      ctx.rerender();
      return;
    }
    const result = gradeQuiz(newest, ui.answers);
    burstFromEl(e.currentTarget.querySelector('button[type="submit"]'), {
      colors: result.score >= 70 ? ['#1fa055', '#4bbf7a', '#f2b23a'] : ['#f2b23a', '#e0613e', '#e2568b'],
      count: result.score >= 70 ? 20 : 14,
    });
    store.update((st) => {
      const q = st.assessments.find((x) => x.id === newest.id);
      if (q) q.result = result;
    }, { type: 'data' });
    audit('Assessment Agent', 'quiz.graded', `${result.score}% · ${result.correct}/${result.total} correct · source: ${newest.id}`);
    ui.submitError = '';
    ui.answers = {};
    ui.reviewId = newest.id;
    toast(`Scored ${result.score}% · ${result.correct}/${result.total}`, result.score >= 70 ? 'ok' : 'warn');
    ctx.rerender();
  });

  root.querySelector('#as-review')?.addEventListener('click', () => {
    ui.reviewId = ui.reviewId === newest.id ? null : newest.id;
    ctx.rerender();
  });
  root.querySelectorAll('[data-review]').forEach((b) =>
    b.addEventListener('click', () => {
      ui.reviewId = ui.reviewId === b.dataset.review ? null : b.dataset.review;
      ctx.rerender();
    })
  );
  root.querySelectorAll('[data-nav]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      ctx.navigate(b.dataset.nav);
    })
  );
}
