/**
 * EngiLearn AI — Main SPA Controller
 * Coordinates Multi-Subject Registry, Course Ingestion, Left Sidebar Navigation,
 * Top Smart Semantic Search, 4 Learning Modes + Analytics, and Grounded RAG AI Tutor.
 */

import { AnalyticsStore, formatDuration } from './analytics.js';
import { esc, renderEquation, renderRichText } from './mathRenderer.js';
import { BrowserRAGEngine } from './ragEngine.js';
import { renderAnalyticsView } from './views/analyticsView.js';
import { createPracticeController } from './views/practiceView.js';
import { createQuizController } from './views/quizView.js';
import { createRevisionController } from './views/revisionView.js';
import { renderStudyView } from './views/studyView.js';
import { createTutorPanel } from './views/tutorPanel.js';

const state = {
  registry: null,
  subjectId: 'heat-transfer',
  kb: null,
  ragEngine: null,
  diagrams: {},
  lookup: null,
  allConceptsOrdered: [],
  expandedUnits: new Set(['UNIT-1']),
  selectedConceptId: 'C-1.1',
  mode: 'study', // study | practice | quiz | revision | analytics
  sidebarFilter: '',
  tutorOpen: window.innerWidth > 1180,
  theme: localStorage.getItem('engilearn_theme') || 'light',
  deferredInstallPrompt: null,
};

let analytics = new AnalyticsStore(state.subjectId);
const practiceCtrl = createPracticeController();
const quizCtrl = createQuizController();
const revisionCtrl = createRevisionController();
let tutorCtrl = null;
let searchDebounce = null;

// DOM references
const dom = {
  workspace: document.getElementById('workspace'),
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  unitNavList: document.getElementById('unit-nav-list'),
  sidebarFilter: document.getElementById('sidebar-filter-input'),
  sidebarCourseTitle: document.getElementById('sidebar-course-title'),
  sidebarCourseCode: document.getElementById('sidebar-course-code'),
  sidebarCourseAuthor: document.getElementById('sidebar-course-author'),
  sidebarProgressText: document.getElementById('sidebar-progress-text'),
  sidebarProgressBar: document.getElementById('sidebar-progress-bar'),
  sidebarQuizAvg: document.getElementById('sidebar-quiz-avg'),
  sidebarTimeTotal: document.getElementById('sidebar-time-total'),
  topbarProgressPct: document.getElementById('topbar-progress-pct'),
  topbarTimeSpent: document.getElementById('topbar-time-spent'),
  topbarSubjectCode: document.getElementById('topbar-subject-code'),
  currentSubjectLabel: document.getElementById('current-subject-label'),
  subjectBtn: document.getElementById('btn-subject-switcher'),
  subjectDropdown: document.getElementById('subject-dropdown'),
  searchInput: document.getElementById('global-search-input'),
  searchDropdown: document.getElementById('search-dropdown'),
  clearSearchBtn: document.getElementById('btn-clear-search'),
  smartSearchBanner: document.getElementById('smart-search-banner'),
  viewContainer: document.getElementById('view-container'),
  mainStage: document.getElementById('main-stage'),
  sourceIndicatorText: document.getElementById('source-indicator-text'),
  tutorToggleBtn: document.getElementById('btn-toggle-tutor'),
  tutorCloseBtn: document.getElementById('btn-tutor-close'),
  themeBtn: document.getElementById('btn-theme-toggle'),
  iconSun: document.getElementById('icon-sun'),
  iconMoon: document.getElementById('icon-moon'),
  uploadBtn: document.getElementById('btn-upload-html'),
  uploadInput: document.getElementById('html-upload-input'),
  installPwaBtn: document.getElementById('btn-install-pwa'),
  mobileSidebarBtn: document.getElementById('btn-mobile-sidebar'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
function showToast(msg) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 2800);
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('engilearn_theme', theme);
  dom.iconSun.classList.toggle('hidden', theme !== 'dark');
  dom.iconMoon.classList.toggle('hidden', theme === 'dark');
}

function setTutorOpen(open) {
  state.tutorOpen = open;
  dom.workspace.classList.toggle('tutor-closed', !open);
  dom.tutorToggleBtn.classList.toggle('active', open);
}

function buildLookup(kb) {
  const unitById = {};
  const conceptById = {};
  const conceptToUnit = {};
  const theoryByConcept = {};
  const formulaById = {};
  const exampleById = {};
  const revisionByConcept = {};
  const ordered = [];

  for (const u of kb.units || []) {
    unitById[u.unitId] = u;
    for (const c of u.concepts || []) {
      conceptById[c.conceptId] = c;
      conceptToUnit[c.conceptId] = u;
      ordered.push(c);
    }
    for (const th of u.theory || []) theoryByConcept[th.conceptId] = th;
    for (const f of u.formulae || []) formulaById[f.formulaId] = f;
    for (const ex of u.solvedExamples || []) exampleById[ex.exampleId] = ex;
    for (const r of u.revisionNotes || []) {
      if (r.conceptId) revisionByConcept[r.conceptId] = r;
    }
  }

  state.allConceptsOrdered = ordered;
  return { unitById, conceptById, conceptToUnit, theoryByConcept, formulaById, exampleById, revisionByConcept };
}

function getCurrentContext() {
  if (!state.kb || !state.lookup) return null;
  const concept = state.lookup.conceptById[state.selectedConceptId] || state.allConceptsOrdered[0];
  const unit = state.lookup.conceptToUnit[concept.conceptId];
  const idx = state.allConceptsOrdered.findIndex((c) => c.conceptId === concept.conceptId);

  return {
    subjectId: state.subjectId,
    kb: state.kb,
    diagrams: state.diagrams,
    lookup: state.lookup,
    analytics,
    unit,
    concept,
    theory: state.lookup.theoryByConcept[concept.conceptId] || null,
    formulae: (unit.formulae || []).filter((f) => f.conceptId === concept.conceptId),
    solvedExamples: (unit.solvedExamples || []).filter((e) => e.conceptId === concept.conceptId),
    numericalProblems: (unit.numericalProblems || []).filter((n) => n.conceptId === concept.conceptId),
    theoryQuestions: (unit.theoryQuestions || []).filter((q) => q.conceptId === concept.conceptId),
    mcqs: (unit.mcqs || []).filter((m) => m.conceptId === concept.conceptId),
    revisionNote: state.lookup.revisionByConcept[concept.conceptId] || null,
    prevConcept: idx > 0 ? state.allConceptsOrdered[idx - 1] : null,
    nextConcept: idx < state.allConceptsOrdered.length - 1 ? state.allConceptsOrdered[idx + 1] : null,
    callbacks: {
      onSelectConcept: (cid, mode = null) => selectConcept(cid, mode),
      onSwitchMode: (mode) => switchMode(mode),
      onProgressChange: (msg) => {
        if (msg) showToast(msg);
        updateProgressUI();
        renderSidebar();
        renderActiveView();
      },
      onToast: showToast,
      onAskTutor: (q) => {
        setTutorOpen(true);
        tutorCtrl?.ask(q);
      },
    },
  };
}

function updateProgressUI() {
  if (!state.kb) return;
  const summary = analytics.getSummary(state.kb);
  dom.sidebarProgressText.textContent = `${summary.completedCount} / ${summary.totalConcepts} concepts (${summary.progressPct}%)`;
  dom.sidebarProgressBar.style.width = `${summary.progressPct}%`;
  dom.sidebarQuizAvg.textContent = `Quiz Avg: ${summary.avgQuizPct !== null ? summary.avgQuizPct + '%' : '—'}`;
  dom.sidebarTimeTotal.textContent = `Time: ${formatDuration(summary.timeSpentSeconds)}`;
  dom.topbarProgressPct.textContent = `${summary.progressPct}%`;
  dom.topbarTimeSpent.textContent = formatDuration(summary.timeSpentSeconds);
}

function renderSidebar() {
  if (!state.kb) return;
  const q = state.sidebarFilter.trim().toLowerCase();

  dom.unitNavList.innerHTML = (state.kb.units || [])
    .map((u) => {
      const concepts = (u.concepts || []).filter(
        (c) => !q || c.titlePlain.toLowerCase().includes(q) || c.topicId.includes(q)
      );
      if (q && !concepts.length) return '';

      const doneInUnit = (u.concepts || []).filter((c) => analytics.isConceptCompleted(c.conceptId)).length;
      const expanded = state.expandedUnits.has(u.unitId) || Boolean(q);

      return `
        <div class="unit-group ${expanded ? 'expanded' : ''}" data-unit-group="${esc(u.unitId)}">
          <button type="button" class="unit-toggle" data-unit-toggle="${esc(u.unitId)}" aria-expanded="${expanded}">
            <div class="unit-toggle-left">
              <span class="unit-kicker">Unit ${u.unitNumber} · ${esc(u.mappedCO?.code || '')}</span>
              <span class="unit-title-txt" title="${esc(u.unitTitle)}">${esc(u.unitTitle)}</span>
            </div>
            <div class="unit-toggle-right">
              <span class="unit-count-pill">${doneInUnit}/${u.concepts.length}</span>
              <svg class="unit-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="6 9 12 15 18 9"/></svg>
            </div>
          </button>
          <div class="concept-list">
            ${concepts
              .map((c) => {
                const isDone = analytics.isConceptCompleted(c.conceptId);
                const isActive = c.conceptId === state.selectedConceptId && state.mode !== 'analytics';
                return `
                  <button type="button" class="concept-nav-btn ${isDone ? 'done' : ''} ${isActive ? 'active' : ''}" data-concept-btn="${esc(c.conceptId)}">
                    <span class="concept-check">${isDone ? '✓' : ''}</span>
                    <span class="concept-nav-text"><span class="concept-num">${esc(c.topicId)}</span>${esc(c.titlePlain)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    })
    .join('');

  dom.unitNavList.querySelectorAll('[data-unit-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.unitToggle;
      if (state.expandedUnits.has(uid)) state.expandedUnits.delete(uid);
      else state.expandedUnits.add(uid);
      renderSidebar();
    });
  });

  dom.unitNavList.querySelectorAll('[data-concept-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectConcept(btn.dataset.conceptBtn, state.mode === 'analytics' ? 'study' : null);
      closeMobileSidebar();
    });
  });
}

function renderActiveView() {
  const ctx = getCurrentContext();
  if (!ctx) return;

  document.querySelectorAll('.mode-tab').forEach((tab) => {
    const active = tab.dataset.mode === state.mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  if (state.mode === 'study') {
    renderStudyView(dom.viewContainer, ctx);
  } else if (state.mode === 'practice') {
    practiceCtrl.render(dom.viewContainer, ctx);
  } else if (state.mode === 'quiz') {
    quizCtrl.render(dom.viewContainer, ctx);
  } else if (state.mode === 'revision') {
    revisionCtrl.render(dom.viewContainer, ctx);
  } else if (state.mode === 'analytics') {
    renderAnalyticsView(dom.viewContainer, ctx);
  }

  tutorCtrl?.updateQuickPrompts();
}

function selectConcept(conceptId, targetMode = null) {
  if (!state.lookup?.conceptById[conceptId]) return;
  state.selectedConceptId = conceptId;
  const unit = state.lookup.conceptToUnit[conceptId];
  if (unit) state.expandedUnits.add(unit.unitId);
  if (targetMode) state.mode = targetMode;
  analytics.setLastConcept(conceptId);
  renderSidebar();
  renderActiveView();
  dom.mainStage.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchMode(mode) {
  state.mode = mode;
  renderSidebar();
  renderActiveView();
  dom.mainStage.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---- SMART SEMANTIC SEARCH ---- */
function renderSmartSearchBanner(data) {
  if (!data || !data.found) {
    dom.smartSearchBanner.classList.remove('hidden');
    dom.smartSearchBanner.innerHTML = `
      <div class="ss-header">
        <div>
          <span class="ss-kicker">Smart Semantic Search</span>
          <h3 class="ss-title">${esc(data?.message || 'Topic not found in the available Heat Transfer course material.')}</h3>
        </div>
        <button class="icon-btn sm" id="btn-close-ss" aria-label="Dismiss">&times;</button>
      </div>
    `;
    dom.smartSearchBanner.querySelector('#btn-close-ss')?.addEventListener('click', () => {
      dom.smartSearchBanner.classList.add('hidden');
    });
    return;
  }

  const tc = data.topConcept;
  dom.smartSearchBanner.classList.remove('hidden');
  dom.smartSearchBanner.innerHTML = `
    <div class="ss-header">
      <div>
        <span class="ss-kicker">Smart Search Match for "${esc(data.query)}"</span>
        <h3 class="ss-title">${tc ? `Concept ${esc(tc.topicId)}: ${renderRichText(tc.title)}` : 'Top Matching Course Content'}</h3>
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        <button class="btn btn-sm btn-soft" id="btn-ss-ask">Ask AI Tutor</button>
        <button class="icon-btn sm" id="btn-close-ss" aria-label="Dismiss">&times;</button>
      </div>
    </div>
    <p style="margin:4px 0 0;font-size:0.87rem;color:var(--text-secondary);">${renderRichText(data.summary)}</p>
    <div class="ss-grid">
      <div class="ss-box">
        <h4>Related Formulae (${(data.formulae || []).length})</h4>
        ${
          (data.formulae || []).length
            ? data.formulae
                .slice(0, 2)
                .map(
                  (f) => `<div style="margin-bottom:8px;">
                    <div style="font-size:0.78rem;font-weight:700;">${esc(f.formulaId)} · ${renderRichText(f.name)}</div>
                    <div style="font-size:0.86rem;overflow-x:auto;">${renderEquation(f)}</div>
                  </div>`
                )
                .join('')
            : `<p style="margin:0;font-size:0.8rem;color:var(--text-muted);">No direct formulae attached.</p>`
        }
      </div>
      <div class="ss-box">
        <h4>Related Solved Examples (${(data.examples || []).length})</h4>
        ${
          (data.examples || []).length
            ? data.examples
                .slice(0, 3)
                .map(
                  (ex) => `<div style="margin-bottom:7px;font-size:0.8rem;">
                    <strong>${esc(ex.exampleId)}:</strong> ${renderRichText(ex.title)}
                    ${ex.finalAnswer ? `<div style="color:var(--success-text);font-size:0.76rem;">Ans: ${renderRichText(ex.finalAnswer)}</div>` : ''}
                  </div>`
                )
                .join('')
            : `<p style="margin:0;font-size:0.8rem;color:var(--text-muted);">Check Practice Mode for related problems.</p>`
        }
      </div>
    </div>
  `;

  dom.smartSearchBanner.querySelector('#btn-close-ss')?.addEventListener('click', () => {
    dom.smartSearchBanner.classList.add('hidden');
  });
  dom.smartSearchBanner.querySelector('#btn-ss-ask')?.addEventListener('click', () => {
    setTutorOpen(true);
    tutorCtrl?.ask(`Explain ${data.query} in simple terms.`);
  });
}

async function runSmartSearch(query, openTopConcept = false) {
  const q = query.trim();
  if (!q) {
    dom.searchDropdown.classList.add('hidden');
    return;
  }
  try {
    let data;
    if (state.ragEngine) {
      data = state.ragEngine.smartSearch(q, 10);
    } else {
      const resp = await fetch(`./api/search?q=${encodeURIComponent(q)}&subject=${encodeURIComponent(state.subjectId)}&limit=10`);
      data = await resp.json();
    }

    if (openTopConcept) {
      dom.searchDropdown.classList.add('hidden');
      if (data.found && data.topConcept?.conceptId) {
        selectConcept(data.topConcept.conceptId, 'study');
      }
      renderSmartSearchBanner(data);
      return;
    }

    // Live dropdown
    dom.searchDropdown.classList.remove('hidden');
    if (!data.found || !(data.results || []).length) {
      dom.searchDropdown.innerHTML = `<div style="padding:12px;font-size:0.84rem;color:var(--text-muted);">${esc(data.message || 'Topic not found in the available Heat Transfer course material.')}</div>`;
      return;
    }

    const typeLabel = {
      concept_overview: 'Concept',
      theory_section: 'Theory',
      formula: 'Formula',
      solved_example: 'Solved Example',
      numerical_problem: 'Numerical',
      theory_question: 'Theory Q',
      mcq: 'MCQ',
      revision_note: 'Revision',
    };

    dom.searchDropdown.innerHTML = `
      <div style="padding:5px 10px 7px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-subtle);margin-bottom:4px;font-size:0.74rem;color:var(--text-muted);">
        <span>Press <strong>Enter</strong> to open top match &amp; summary</span>
        <span>${data.results.length} matches</span>
      </div>
      ${data.results
        .map(
          (r) => `
          <button type="button" class="search-hit" data-hit-cid="${esc(r.conceptId || '')}" data-hit-type="${esc(r.chunkType)}">
            <div class="search-hit-top">
              <span class="badge badge-blue">${esc(typeLabel[r.chunkType] || r.chunkType)}</span>
              <span class="search-hit-title">${esc(r.title)}</span>
            </div>
            <div class="search-hit-snippet">${esc(r.snippet)}</div>
          </button>
        `
        )
        .join('')}
    `;

    dom.searchDropdown.querySelectorAll('.search-hit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.hitCid;
        const ctype = btn.dataset.hitType;
        dom.searchDropdown.classList.add('hidden');
        const targetMode = ctype === 'mcq' ? 'quiz' : ctype === 'numerical_problem' || ctype === 'theory_question' ? 'practice' : 'study';
        if (cid) selectConcept(cid, targetMode);
        renderSmartSearchBanner(data);
      });
    });
  } catch (err) {
    console.error('Search failed:', err);
  }
}

/* ---- MULTI-SUBJECT REGISTRY SWITCHER ---- */
function renderSubjectDropdown() {
  const subjects = state.registry?.subjects || [];
  dom.subjectDropdown.innerHTML = `
    <div class="dropdown-header">Engineering Curriculum (Scalable)</div>
    ${subjects
      .map(
        (s) => `
        <button type="button" class="subject-item ${s.subjectId === state.subjectId ? 'active' : ''}" data-subj-id="${esc(s.subjectId)}" data-subj-status="${esc(s.status)}">
          <div>
            <div class="subject-item-title">${esc(s.title)}</div>
            <div class="subject-item-desc">${esc(s.description.slice(0, 78))}${s.description.length > 78 ? '…' : ''}</div>
          </div>
          <span class="badge ${s.status === 'active' ? 'badge-green' : 'badge-neutral'}">${s.status === 'active' ? 'Active' : 'Ready'}</span>
        </button>
      `
      )
      .join('')}
  `;

  dom.subjectDropdown.querySelectorAll('.subject-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.dataset.subjId;
      const status = btn.dataset.subjStatus;
      dom.subjectDropdown.classList.add('hidden');
      if (status === 'active') {
        loadSubject(sid);
      } else {
        showToast(`${btn.querySelector('.subject-item-title').textContent} slot is ready! Use the Upload HTML button to ingest its course file.`);
      }
    });
  });
}

function normalizeDiagramManifest(raw) {
  const out = {};
  for (const [cid, list] of Object.entries(raw || {})) {
    out[cid] = (list || []).map((d) => ({
      ...d,
      src: (d.src || '').startsWith('/assets/') ? '.' + d.src : d.src,
    }));
  }
  return out;
}

/* ---- LOAD SUBJECT COURSE DATA (Static GitHub Pages + Local Server Dual-Mode) ---- */
async function loadSubject(subjectId) {
  state.subjectId = subjectId;
  dom.viewContainer.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading course knowledge base...</p></div>`;

  let kb = null;
  let chunks = [];
  let diagrams = {};
  let primarySourceFile = 'Heat Transfer Self Learning Notes.html';

  // 1. Try static relative JSON bundle first (works on GitHub Pages, Netlify, & offline PWA!)
  try {
    const [kbResp, chResp] = await Promise.all([
      fetch('./data/heat_transfer_knowledge_base.json'),
      fetch('./data/heat_transfer_rag_chunks.json'),
    ]);
    if (kbResp.ok && chResp.ok) {
      kb = await kbResp.json();
      const chWrap = await chResp.json();
      chunks = chWrap.chunks || chWrap || [];
      primarySourceFile = kb.sourceFile || primarySourceFile;

      // Load single-file diagrams bundle (GitHub Pages 1-drag bundle) or fallback to per-file manifest
      try {
        const bundleResp = await fetch('./data/diagrams_bundle.json');
        if (bundleResp.ok) {
          diagrams = await bundleResp.json();
        } else {
          const diagResp = await fetch('./assets/diagrams/manifest.json');
          if (diagResp.ok) diagrams = normalizeDiagramManifest(await diagResp.json());
        }
      } catch (_) {}
    }
  } catch (_) {
    // Fall through to local Python API mode
  }

  // 2. Fallback to local Python server endpoints if static ./data/ is not present
  if (!kb) {
    const resp = await fetch(`./api/course/${encodeURIComponent(subjectId)}`);
    if (!resp.ok) {
      dom.viewContainer.innerHTML = `<div class="card"><p>Could not load subject ${esc(subjectId)}.</p></div>`;
      return;
    }
    const payload = await resp.json();
    kb = payload.knowledgeBase;
    diagrams = normalizeDiagramManifest(payload.diagrams || {});
    primarySourceFile = payload.primarySourceFile || primarySourceFile;
    try {
      const chResp = await fetch('./knowledge_base/heat_transfer_rag_chunks.json');
      if (chResp.ok) {
        const chWrap = await chResp.json();
        chunks = chWrap.chunks || [];
      }
    } catch (_) {}
  }

  state.kb = kb;
  state.diagrams = diagrams;
  state.lookup = buildLookup(state.kb);
  state.ragEngine = chunks.length ? new BrowserRAGEngine(kb, chunks, kb?.course?.courseTitle) : null;

  analytics.stopTimer();
  analytics = new AnalyticsStore(subjectId);
  analytics.subscribe(() => updateProgressUI());
  analytics.startTimer(() => state.lookup?.conceptToUnit[state.selectedConceptId]?.unitId || null);

  // Restore last concept or first concept
  const savedCid = analytics.state.lastConceptId;
  state.selectedConceptId =
    savedCid && state.lookup.conceptById[savedCid]
      ? savedCid
      : state.allConceptsOrdered[0]?.conceptId || 'C-1.1';
  const curUnit = state.lookup.conceptToUnit[state.selectedConceptId];
  state.expandedUnits = new Set([curUnit?.unitId || 'UNIT-1']);

  // Update headers
  const course = state.kb.course || {};
  dom.sidebarCourseTitle.textContent = course.courseTitle || 'Heat Transfer';
  dom.sidebarCourseCode.textContent = course.courseCode || '';
  dom.sidebarCourseAuthor.textContent = course.author || '';
  dom.currentSubjectLabel.textContent = course.courseTitle || 'Heat Transfer';
  dom.topbarSubjectCode.textContent = `${course.courseTitle || 'Heat Transfer'} · ${(course.courseCode || '').split(' ')[0]}`;
  dom.sourceIndicatorText.textContent = `Source: ${primarySourceFile}`;

  updateProgressUI();
  renderSubjectDropdown();
  renderSidebar();
  renderActiveView();
}

/* ---- MOBILE SIDEBAR ---- */
function openMobileSidebar() {
  dom.sidebar.classList.add('open');
  dom.sidebarBackdrop.classList.remove('hidden');
}
function closeMobileSidebar() {
  dom.sidebar.classList.remove('open');
  dom.sidebarBackdrop.classList.add('hidden');
}

/* ---- PWA INSTALL & SERVICE WORKER ---- */
function setupPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

  if (!isStandalone && isIOS && dom.installPwaBtn) {
    dom.installPwaBtn.classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    if (!isStandalone && dom.installPwaBtn) {
      dom.installPwaBtn.classList.remove('hidden');
    }
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    dom.installPwaBtn?.classList.add('hidden');
    showToast('Heat Transfer Learning App installed on your device!');
  });

  dom.installPwaBtn?.addEventListener('click', async () => {
    if (state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      const choice = await state.deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        dom.installPwaBtn.classList.add('hidden');
      }
      state.deferredInstallPrompt = null;
    } else if (isIOS) {
      showToast('On iPhone/iPad: tap the Share button (↑) in Safari, then tap "Add to Home Screen".');
    } else {
      showToast('Use your browser menu (⋮) → "Install app" or "Add to Home screen".');
    }
  });
}

/* ---- INIT ---- */
async function init() {
  applyTheme(state.theme);
  setTutorOpen(state.tutorOpen);
  setupPWA();

  tutorCtrl = createTutorPanel({
    messagesEl: document.getElementById('tutor-messages'),
    quickPromptsEl: document.getElementById('tutor-quick-prompts'),
    formEl: document.getElementById('tutor-form'),
    inputEl: document.getElementById('tutor-input'),
    scopeSelectEl: document.getElementById('tutor-scope-select'),
    clearBtnEl: document.getElementById('btn-tutor-clear'),
    getContext: () => getCurrentContext(),
    getRagEngine: () => state.ragEngine,
    onOpenConcept: (cid, mode) => selectConcept(cid, mode),
  });

  // Event bindings
  dom.themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
  dom.tutorToggleBtn.addEventListener('click', () => setTutorOpen(!state.tutorOpen));
  dom.tutorCloseBtn.addEventListener('click', () => setTutorOpen(false));
  dom.mobileSidebarBtn.addEventListener('click', openMobileSidebar);
  dom.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

  dom.subjectBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    dom.subjectDropdown.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!dom.subjectDropdown.contains(e.target) && e.target !== dom.subjectBtn) {
      dom.subjectDropdown.classList.add('hidden');
    }
    if (!dom.searchDropdown.contains(e.target) && e.target !== dom.searchInput) {
      dom.searchDropdown.classList.add('hidden');
    }
  });

  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchMode(tab.dataset.mode));
  });

  document.getElementById('btn-analytics-pill').addEventListener('click', () => switchMode('analytics'));
  document.getElementById('btn-open-analytics-sidebar').addEventListener('click', () => {
    switchMode('analytics');
    closeMobileSidebar();
  });

  dom.sidebarFilter.addEventListener('input', (e) => {
    state.sidebarFilter = e.target.value;
    renderSidebar();
  });

  // Smart Search input
  const searchKbd = document.querySelector('.search-kbd');
  dom.searchInput.addEventListener('input', (e) => {
    const val = e.target.value;
    dom.clearSearchBtn.classList.toggle('hidden', !val);
    searchKbd?.classList.toggle('hidden', Boolean(val));
    clearTimeout(searchDebounce);
    if (!val.trim()) {
      dom.searchDropdown.classList.add('hidden');
      return;
    }
    searchDebounce = setTimeout(() => runSmartSearch(val, false), 180);
  });

  dom.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(searchDebounce);
      dom.searchDropdown.classList.add('hidden');
      runSmartSearch(dom.searchInput.value, true);
    }
  });

  dom.clearSearchBtn.addEventListener('click', () => {
    clearTimeout(searchDebounce);
    dom.searchInput.value = '';
    dom.clearSearchBtn.classList.add('hidden');
    searchKbd?.classList.remove('hidden');
    dom.searchDropdown.classList.add('hidden');
    dom.smartSearchBanner.classList.add('hidden');
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      dom.searchInput.focus();
      dom.searchInput.select();
    } else if (e.key === 'Escape') {
      dom.searchDropdown.classList.add('hidden');
      dom.subjectDropdown.classList.add('hidden');
    }
  });

  // Upload & live ingest HTML course file
  dom.uploadBtn.addEventListener('click', () => dom.uploadInput.click());
  dom.uploadInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showToast(`Ingesting ${file.name}...`);
    try {
      const htmlText = await file.text();
      const resp = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subjectId: state.subjectId, htmlContent: htmlText }),
      });
      const res = await resp.json();
      if (!resp.ok) {
        showToast(res.error || 'Could not ingest HTML file.');
      } else {
        showToast(`Ingested ${res.statistics.concepts} concepts & ${res.statistics.ragChunksTotal} RAG chunks!`);
        await loadSubject(state.subjectId);
      }
    } catch (err) {
      showToast('HTML ingestion failed.');
    }
    dom.uploadInput.value = '';
  });

  // Fetch multi-subject registry & default course (works on both GitHub Pages & local server)
  try {
    const regResp = await fetch('./courses/registry.json');
    state.registry = await regResp.json();
    await loadSubject(state.registry.defaultSubjectId || 'heat-transfer');
  } catch (err) {
    dom.viewContainer.innerHTML = `
      <div class="card">
        <h3>Course Loading Error</h3>
        <p>Please open this app over HTTP/HTTPS (GitHub Pages or <code>python app/server.py</code>).</p>
      </div>
    `;
  }
}

init();
