<div align="center">

# Probatio

**One Intelligence. Two Worlds.**

An AI Content Command Center: a live 3D command room where six specialized agents research, verify, index, teach and monitor — powered by real scholarly sources, human approval gates, an append-only audit trail and a global emergency kill switch.

[Live Demo](https://ramparolkar29.github.io/probatio/) · [Features](#features) · [How it works](#how-it-works) · [Run locally](#run-locally) · [Verification](#verification)

![Probatio intro film](docs/screenshots/01-intro-film.png)

</div>

---

## Overview

Probatio is a browser-native AI operations workspace. It opens with a 2K cinematic intro film, then drops you into a 3D command center staffed by six agents — **Learning, Research, Monitoring, Assessment, Knowledge** and **Automation** — coordinated by a central **Orchestrator** and the **Probatio Core**.

Every piece of content in Probatio is derived from real sources. Papers come from the live OpenAlex index (with automatic Crossref fallback), are verified against Crossref metadata, summarised extractively from their real abstracts, and stored in your browser. Nothing is mocked, hard-coded as results, or presented as real when it is not — and the UI always tells you which source actually answered.

<table>
  <tr>
    <td><img src="docs/screenshots/02-command-center.png" alt="Command Center, light theme" /></td>
    <td><img src="docs/screenshots/03-command-center-dark.png" alt="Command Center, dark theme" /></td>
  </tr>
  <tr>
    <td align="center">Command Center · light</td>
    <td align="center">Command Center · dark</td>
  </tr>
</table>

---

## Features

### 3D Command Center
- Six animated robot agents on their own stations plus the Orchestrator disk and a pulsing **Probatio Core**.
- Live task labels, callouts, wall displays, station glows and energy traces driven by real task events.
- Click any agent to inspect its panel; pan, zoom and reset the camera, or jump straight to a station from the bottom dock.
- Rendered with Three.js r187 (ES modules, no build step).

### Global Kill Switch
- Press and **hold** the topbar **KILL SWITCH** pill (or use the Audit view card) to engage an emergency halt.
- Immediately cancels every running task, powers down all 3D bots (heads drop, lights and halos dim, panels fade), and clears agents' work queues.
- Blocks every workflow entry point — research briefs, learning roadmaps, assessments, automations, exports, source verification and autopilot cycles.
- Freezes the scheduler, autopilot and monitors; persists across page reloads; nothing restarts until the switch is explicitly released.
- Releases via the banner button, the audit card, or a click on the engaged topbar pill. Both engagement and release are written to the audit trail.

<table>
  <tr>
    <td><img src="docs/screenshots/04-kill-switch-engaged.png" alt="Kill switch engaged in the command center" /></td>
    <td><img src="docs/screenshots/05-kill-switch-audit.png" alt="Kill switch state in the audit view" /></td>
  </tr>
  <tr>
    <td align="center">All agents and workflows halted</td>
    <td align="center">Audit view kill-switch card</td>
  </tr>
</table>

### Research Lab
- Searches the live **OpenAlex** index and automatically falls back to **Crossref** when OpenAlex is rate-limited, clearly stating which provider answered.
- Three-agent pipeline: Research Agent (search + extractive summaries), Monitoring Agent (DOI, retraction and duplicate checks), Knowledge Agent (library save, brief note, concept graph).
- Extractive summaries are verbatim sentences taken from each paper's real abstract — no invented content.

### Learning Hub
- Goal-to-roadmap matching against a curated catalog of real, free courses with real provider URLs.
- Tracks course completions and feeds roadmap topics into the Knowledge graph and Assessments.

### Knowledge Vault
- Living concept graph built from real paper topics, notes and roadmap courses.
- Library-wide search across concepts, authors, titles and notes; append notes and attach tags.

### Assessments
- Cloze and recall checks generated strictly from your real library content — papers with abstracts, tagged notes and roadmap courses.
- Every question shows its source; grading stores real results and a review view explains each answer.

### Automation Studio
- Monitors that watch topics and run through the scheduler/autopilot on real sources.
- Human-in-the-loop approval gates for external actions such as downloading an evidence brief (Markdown).

### Activity & Audit
- Task contracts (ID, agent, objective, permission scope, status, output, verification), approvals and an append-only audit log.
- The kill-switch card lives here as a second control surface.

### Intro Film & Overview
- 2560×1440, 60 fps, 32-second landing film embedded as a full-screen startup intro with **Skip intro**, **Esc** shortcut, sound toggle and progress bar.
- Professional male voice-over narration timed to the film's beats, mixed over the synthesized score with music ducking (integrated −15.7 LUFS, true peak −1.2 dBFS). The intro starts with sound where the browser allows it; otherwise it auto-unmutes in place or via the **Sound on** button.
- While the intro plays, 3D rendering is paused so the film gets the full GPU.
- Deep links (`/#research`, `#knowledge`, …) skip the intro; the Overview view embeds the same film.

<table>
  <tr>
    <td><img src="docs/screenshots/06-research-lab.png" alt="Research Lab with verified results" /></td>
    <td><img src="docs/screenshots/07-knowledge-vault.png" alt="Knowledge Vault concept graph" /></td>
  </tr>
  <tr>
    <td align="center">Research Lab · real Crossref results</td>
    <td align="center">Knowledge Vault · live concept graph</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/08-assessments.png" alt="Assessments generated from library content" /></td>
    <td><img src="docs/screenshots/09-overview-film.png" alt="Overview with embedded landing film" /></td>
  </tr>
  <tr>
    <td align="center">Assessments · sourced from real material</td>
    <td align="center">Overview · embedded film and workspace summary</td>
  </tr>
</table>

### Interaction details
- Pull the hanging cord to toggle light/dark themes; the top bar stays transparent while scrolling.
- Web Audio UI sound layer (UI clicks only — narration lives solely in the intro film), custom cursor with haptic feedback rings, hold-to-confirm destructive actions.
- Fully responsive layout, including a 390 px mobile view with touch-friendly hit areas.

<p align="center"><img src="docs/screenshots/10-mobile.png" alt="Probatio on mobile" width="300" /></p>

---

## How it works

- **Local-first:** all workspace data (papers, notes, roadmap, quizzes, tasks, audit log, settings) lives in `localStorage`; there is no backend and nothing leaves your browser except read-only requests to OpenAlex and Crossref.
- **Real sources only:** research results come from live scholarly APIs. When OpenAlex returns a rate-limit response, Probatio falls back to Crossref and says so. Summaries are extractive sentences from real abstracts. Quiz questions are generated from the content actually in your library. If there isn't enough real material, the UI says so instead of inventing questions.
- **Orchestrator:** every agent action is a task contract with status, progress, output and verification metadata. Tasks emit events that drive the 3D world, live panels and the audit trail.
- **Kill switch:** a persisted latch (`settings.killSwitch`) checked at every workflow entry point, inside task execution, in the scheduler tick and in the autopilot loop. Engaging cancels in-flight tasks, shuts down the visual world and writes an audit entry; releasing resumes the scheduler.
- **Approval gates:** external actions (evidence brief export) pause for explicit approval before any file leaves the browser.

### Architecture

```text
index.html                  App shell, topbar, intro overlay, halt banner, import map
fonts.css / fonts/          Self-hosted Inter & Space Grotesk
src/
  main.js                   Bootstrap, router, kill-switch UI, 3D input, render loop
  world.js                  Three.js command room, robots, core, power-down visuals
  intro.js                  Startup film controller (play, skip, sound, progress)
  audio.js / cursor.js / cord.js / ui.js   Sound, cursor, pull-cord theme, callouts
  style.css                 Design system, themes, intro and halt styles
  orbit/
    orchestrator.js         Task runner, workflows, scheduler, autopilot, kill switch
    store.js                Persisted state, sanitisation, audit log
    api.js                  OpenAlex + Crossref clients
    verify.js               DOI / retraction / duplicate verification
    text.js                 Extractive summaries, key phrases
    learning.js / assess.js / automation.js / knowledge.js / catalog.js
  views/
    overview.js command (main) learning.js research.js knowledge.js
    assessments.js automation.js audit.js fx.js helpers.js
vendor/three/               Vendored Three.js r187 runtime + MIT license
media/                      Rendered landing film (2K, 60 fps) + poster
landing-film/               Deterministic film source (timeline, scenes, styles)
docs/screenshots/           README screenshots
```

### Tech stack

- Vanilla ES modules — **no build step, no bundler**
- Three.js r187 (vendored) + EffectComposer / RenderPass / OutputPass
- Web Audio API, Pointer Events, `localStorage`
- Live OpenAlex & Crossref REST APIs
- CSS custom properties, self-hosted fonts, responsive layout

---

## Run locally

The app is a static site with no build step and no runtime npm install (Three.js is vendored in `vendor/three/`).

```bash
# from the repository root
python -m http.server 5177 --bind 127.0.0.1
# open http://127.0.0.1:5177/
```

or `npm start` (runs the same command). Any static file server works.

---

## Verification

Verified on 2026-12-18 against the local production build with Playwright (Chromium):

| Suite | Result | Coverage |
| --- | --- | --- |
| Intro film | **12 / 12** | overlay at startup, 2560×1440 60 fps source playing, 3D render paused during intro, voice-over starts unmuted (with muted fallback), sound toggle flips state and label, Skip, Esc, render resumes, deep links skip |
| Kill switch | **19 / 19** | hold-to-confirm engage, running task cancelled, no task running, bots powered down, halted UI, audit entry, in-flight workflow cancelled, all 7 workflow entry points blocked, no tasks created while blocked, scheduler + autopilot frozen across ticks and reload, release restores workflows + bots, audit card engage/resume, topbar click release |
| FX & layout | **31 / 31** | pull-cord theme, sound mute/unmute, no speech, transparent topbar, cursor states, overview film embed, agent click selection, 390 px mobile layout + cord toggle |
| Core e2e flows | **14 / 14** | command center, learning roadmap, real research brief, verification, knowledge graph, quiz + grading + review, automation monitor, approval + evidence brief export, kill switch halt/resume, settings, mobile views |
| Quiz integrity | **9 / 9** | quizzes built only from real library material, cloze prompts, no log/autopilot leakage, answer never leaked, grading persisted |

External API calls may return real 429/CORS responses depending on provider rate limits; the UI handles these by falling back to the other provider or reporting the error on the task.

---

## Deployment

The repository is ready for **GitHub Pages** (or any static host):

- All asset paths are relative, so the app works from a subpath (`/<repo>/`) as well as a domain root.
- Three.js is vendored under `vendor/three/`, so no `node_modules` is required at deploy time.
- `.nojekyll` is included so files are served as-is.

---

## Credits & license

- **Three.js** — MIT, vendored in `vendor/three/` with its license.
- **Inter** (Rasmus Andersson) and **Space Grotesk** (Florian Karsten) — SIL Open Font License 1.1; see `fonts/LICENSE.md`.
- Research metadata courtesy of **OpenAlex** and **Crossref**.

Code released under the [MIT License](LICENSE) © 2026 Ram Parolkar.
