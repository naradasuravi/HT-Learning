/**
 * Study Mode View — Complete Concept Page
 * Displays all 9 required sections per concept:
 *  1. Introduction (Overview, Learning Objectives, Prerequisites, Completion Toggle)
 *  2. Detailed Explanation (Core Theory + Structured Notes + Tables + Real Course Diagrams + Applications + Misconceptions)
 *  3. Key Formulae & Formula Meaning (KaTeX Equations + Variables + SI Units + Assumptions)
 *  4. Worked Examples
 *  5. Solved Numerical Problems (Interactive step-by-step solutions)
 *  6. Theory Questions (SAQ / LAQ / Derivations / PYQs)
 *  7. Concept MCQs (Quick interactive check with instant feedback)
 *  8. Quick Revision Notes (Key Takeaways, Important Formulae, Exam Tips, FAQs)
 *  9. Concept-to-Concept Navigation Footer
 */

import { esc, renderFormulaCard, renderRichText } from '../mathRenderer.js';

function diffBadgeClass(diff) {
  const d = (diff || '').toLowerCase();
  if (d.includes('found')) return 'badge-green';
  if (d.includes('adv')) return 'badge-purple';
  return 'badge-blue';
}

function renderSolutionBlock(sol) {
  const given = (sol.givenData || []).filter(Boolean);
  const assum = (sol.assumptions || []).filter(Boolean);
  const fmls = (sol.formulaeUsedText || []).filter(Boolean);
  const steps = sol.steps || [];

  return `
    <div class="solution-box">
      <div class="sol-meta-grid">
        ${given.length ? `<div class="sol-meta-item"><strong>Given Data</strong>${given.map((g) => `<div>${renderRichText(g)}</div>`).join('')}</div>` : ''}
        ${sol.required ? `<div class="sol-meta-item"><strong>To Find / Required</strong><div>${renderRichText(sol.required)}</div></div>` : ''}
        ${assum.length ? `<div class="sol-meta-item"><strong>Assumptions &amp; Conditions</strong>${assum.map((a) => `<div>${renderRichText(a)}</div>`).join('')}</div>` : ''}
        ${fmls.length ? `<div class="sol-meta-item"><strong>Formulae Applied</strong>${fmls.map((f) => `<div><code>${renderRichText(f)}</code></div>`).join('')}</div>` : ''}
      </div>
      ${sol.principlesUsed ? `<p style="font-size:0.84rem;margin:6px 0;"><strong>Principles Used:</strong> ${renderRichText(sol.principlesUsed)}</p>` : ''}
      ${
        steps.length
          ? `<div style="margin-top:8px;"><strong style="font-size:0.82rem;text-transform:uppercase;color:var(--accent);letter-spacing:0.04em;">Step-by-Step Solution</strong>
             <ol class="sol-steps">${steps.map((s) => `<li><strong>${renderRichText(s.title)}:</strong> ${renderRichText(s.detail)}</li>`).join('')}</ol></div>`
          : ''
      }
      ${sol.finalAnswer ? `<div class="final-answer-box">Final Answer: ${renderRichText(sol.finalAnswer)}</div>` : ''}
      ${
        (sol.commonMistakes || []).length
          ? `<div class="callout callout-warn" style="margin-top:10px;"><h5>Common Mistakes</h5><ul>${sol.commonMistakes.map((m) => `<li>${renderRichText(m)}</li>`).join('')}</ul></div>`
          : ''
      }
    </div>
  `;
}

function renderDetailedSection(sec) {
  const tablesHtml = (sec.tables || [])
    .map((tbl) => {
      const hdrs = tbl.headers || [];
      const rows = tbl.rows || [];
      return `
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr>${hdrs.map((h) => `<th>${renderRichText(h)}</th>`).join('')}</tr></thead>
            <tbody>
              ${rows.map((r) => `<tr>${r.map((cell) => `<td>${renderRichText(cell)}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    })
    .join('');

  // Render clean prose paragraphs (filter out already-rendered markdown tables or diagram placeholders)
  const rawBlocks = (sec.content || '').split(/\n\n+/).filter((b) => {
    const t = b.trim();
    return t && !t.startsWith('|') && !t.startsWith('*[Diagram:');
  });

  const blocksHtml = rawBlocks
    .map((b) => {
      const lines = b.split('\n');
      if (lines.every((l) => l.trim().startsWith('- '))) {
        return `<ul>${lines.map((l) => `<li>${renderRichText(l.trim().slice(2))}</li>`).join('')}</ul>`;
      }
      return `<p>${renderRichText(b)}</p>`;
    })
    .join('');

  return `
    <div class="theory-block">
      <h4>${renderRichText(sec.heading)}</h4>
      ${blocksHtml}
      ${tablesHtml}
    </div>
  `;
}

export function renderStudyView(container, ctx) {
  const { concept, unit, theory, formulae, solvedExamples, numericalProblems, theoryQuestions, mcqs, revisionNote, diagrams, analytics, prevConcept, nextConcept, callbacks } = ctx;
  const isDone = analytics.isConceptCompleted(concept.conceptId);

  const workedExamples = solvedExamples.filter((e) => e.sourceType === 'worked_example');
  const solvedNumericals = solvedExamples.filter((e) => e.sourceType !== 'worked_example');
  const conceptDiagrams = diagrams?.[concept.conceptId] || [];
  const quickMcqs = mcqs.slice(0, 5);

  container.innerHTML = `
    <!-- 1. INTRODUCTION / HERO -->
    <section class="concept-hero" id="sec-intro">
      <div class="hero-top">
        <div class="breadcrumb">
          <span>Unit ${unit.unitNumber}: ${esc(unit.unitTitle)}</span>
          <span>›</span>
          <span>Concept ${esc(concept.topicId)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
          <span class="badge ${diffBadgeClass(concept.difficulty)}">${esc(concept.difficulty)}</span>
          ${concept.co ? `<span class="badge badge-neutral">${esc(concept.co)}</span>` : ''}
          ${concept.lecture ? `<span class="badge badge-neutral">${esc(concept.lecture)}</span>` : ''}
          ${concept.examFocus?.highWeightage ? `<span class="badge badge-amber">High Exam Weightage</span>` : ''}
          <button id="btn-mark-complete" class="btn btn-sm ${isDone ? 'btn-success' : 'btn-primary'}">
            ${isDone ? '✓ Completed' : 'Mark Complete'}
          </button>
        </div>
      </div>

      <h2 class="hero-title">${renderRichText(concept.title)}</h2>
      <p class="hero-overview">${renderRichText(concept.overview)}</p>

      ${
        (concept.learningObjectives || []).length
          ? `<div class="callout callout-info">
              <h5>Learning Objectives</h5>
              <ul>${concept.learningObjectives.map((lo) => `<li>${renderRichText(lo)}</li>`).join('')}</ul>
            </div>`
          : ''
      }

      ${
        (concept.prerequisites || []).length
          ? `<div style="margin-top:12px;font-size:0.82rem;color:var(--text-muted);">
              <strong>Prerequisites:</strong> ${concept.prerequisites.map((p) => `<span class="chip" style="margin-left:5px;">${renderRichText(p)}</span>`).join('')}
            </div>`
          : ''
      }

      ${
        (concept.topicTags || concept.terms || []).length
          ? `<div class="chip-row">${(concept.topicTags?.length ? concept.topicTags : concept.terms).slice(0, 8).map((tag) => `<span class="chip">${renderRichText(tag)}</span>`).join('')}</div>`
          : ''
      }

      <div class="quick-jump-bar" aria-label="Jump to concept section">
        <button class="quick-jump-pill" data-jump="sec-explanation">Detailed Explanation</button>
        <button class="quick-jump-pill" data-jump="sec-formulae">Formulae (${formulae.length})</button>
        <button class="quick-jump-pill" data-jump="sec-examples">Solved Examples (${solvedExamples.length})</button>
        <button class="quick-jump-pill" data-jump="sec-numericals">Numericals (${numericalProblems.length})</button>
        <button class="quick-jump-pill" data-jump="sec-theory-q">Theory Qs (${theoryQuestions.length})</button>
        <button class="quick-jump-pill" data-jump="sec-mcqs">Quick MCQs (${mcqs.length})</button>
        <button class="quick-jump-pill" data-jump="sec-revision">Revision Notes</button>
        <button class="quick-jump-pill" id="btn-ask-about-concept" style="border-color:var(--accent);color:var(--accent);">Ask AI Tutor ↗</button>
      </div>
    </section>

    <!-- 2. DETAILED EXPLANATION -->
    <section class="card" id="sec-explanation">
      <div class="card-header">
        <h3 class="section-heading"><span class="section-icon">📖</span> Detailed Explanation &amp; Theory</h3>
        <span class="badge badge-neutral">${(theory?.coreSections?.length || 0) + (theory?.detailedSections?.length || 0)} sections</span>
      </div>

      ${(theory?.coreSections || []).map((s) => `
        <div class="theory-block">
          <h4>${renderRichText(s.heading)}</h4>
          <p>${renderRichText(s.content)}</p>
        </div>
      `).join('')}

      ${(theory?.detailedSections || []).map(renderDetailedSection).join('')}

      ${
        conceptDiagrams.length
          ? `<div style="margin-top:16px;">
              <h4 style="margin:0 0 8px;font-size:0.95rem;">Course Diagrams &amp; Schematics</h4>
              <div class="diagram-grid">
                ${conceptDiagrams.map((d) => `
                  <figure class="diagram-card">
                    <img src="${esc(d.src)}" alt="${esc(d.alt || d.caption)}" loading="lazy" />
                    <figcaption>${esc(d.caption || d.alt)}</figcaption>
                  </figure>
                `).join('')}
              </div>
            </div>`
          : ''
      }

      ${
        (concept.applications?.length || concept.industrialApplications?.length)
          ? `<div class="callout callout-success" style="margin-top:16px;">
              <h5>Real-World &amp; Industrial Applications</h5>
              <ul>${[...(concept.applications || []), ...(concept.industrialApplications || [])].map((a) => `<li>${renderRichText(a)}</li>`).join('')}</ul>
            </div>`
          : ''
      }

      ${
        (concept.misconceptions || []).length
          ? `<div class="callout callout-warn" style="margin-top:12px;">
              <h5>Common Student Misconceptions</h5>
              <ul>${concept.misconceptions.map((m) => `<li>${renderRichText(m)}</li>`).join('')}</ul>
            </div>`
          : ''
      }
    </section>

    <!-- 3. KEY FORMULAE & FORMULA MEANING -->
    <section class="card" id="sec-formulae">
      <div class="card-header">
        <h3 class="section-heading"><span class="section-icon">∑</span> Key Formulae &amp; Variable Meanings</h3>
        <span class="badge badge-blue">${formulae.length} formulae</span>
      </div>
      ${
        formulae.length
          ? formulae.map((f) => renderFormulaCard(f)).join('')
          : `<p style="color:var(--text-muted);margin:0;">This concept is primarily qualitative/mechanistic; refer to adjacent concepts in Unit ${unit.unitNumber} for quantitative correlations.</p>`
      }
    </section>

    <!-- 4 & 5. WORKED EXAMPLES & SOLVED NUMERICAL PROBLEMS -->
    <section class="card" id="sec-examples">
      <div class="card-header">
        <h3 class="section-heading"><span class="section-icon">✎</span> Worked Examples &amp; Solved Numerical Problems</h3>
        <span class="badge badge-green">${solvedExamples.length} fully solved</span>
      </div>

      ${
        workedExamples.length
          ? `<h4 style="margin:0 0 10px;font-size:0.9rem;color:var(--accent);text-transform:uppercase;letter-spacing:0.04em;">Worked Examples (${workedExamples.length})</h4>` +
            workedExamples.map((ex, i) => `
              <article class="example-card">
                <div class="example-head">
                  <div>
                    <span class="badge badge-green" style="margin-right:6px;">${esc(ex.exampleId)}</span>
                    <span class="example-title">${renderRichText(ex.title)}</span>
                  </div>
                  <button class="btn btn-sm btn-soft" data-toggle-sol="we-${i}">Hide Solution</button>
                </div>
                <div class="example-body">
                  <p class="problem-statement">${renderRichText(ex.problemStatement)}</p>
                  <div id="sol-we-${i}">${renderSolutionBlock(ex.solution)}</div>
                </div>
              </article>
            `).join('')
          : ''
      }

      ${
        solvedNumericals.length
          ? `<h4 style="margin:${workedExamples.length ? '18px' : '0'} 0 10px;font-size:0.9rem;color:var(--accent);text-transform:uppercase;letter-spacing:0.04em;">Solved Numerical Problems (${solvedNumericals.length})</h4>` +
            solvedNumericals.map((ex, i) => `
              <article class="example-card">
                <div class="example-head">
                  <div>
                    <span class="badge badge-blue" style="margin-right:6px;">${esc(ex.sourceQuestionId || ex.exampleId)}</span>
                    ${ex.marks ? `<span class="badge badge-neutral" style="margin-right:6px;">${esc(ex.marks)}</span>` : ''}
                    ${ex.bloomLevel ? `<span class="badge badge-purple" style="margin-right:6px;">${esc(ex.bloomLevel)}</span>` : ''}
                    <span class="example-title">${renderRichText(ex.title)}</span>
                  </div>
                  <button class="btn btn-sm btn-soft" data-toggle-sol="sn-${i}">Show Step-by-Step Solution</button>
                </div>
                <div class="example-body">
                  <p class="problem-statement">${renderRichText(ex.problemStatement)}</p>
                  <div id="sol-sn-${i}" class="hidden">${renderSolutionBlock(ex.solution)}</div>
                </div>
              </article>
            `).join('')
          : ''
      }

      ${
        !solvedExamples.length
          ? `<p style="color:var(--text-muted);margin:0;">No direct solved numericals attached to this concept yet. Open <strong>Practice Mode</strong> to solve related Unit ${unit.unitNumber} problems.</p>`
          : ''
      }
    </section>

    <!-- 5b. UNSOLVED NUMERICAL PROBLEMS -->
    ${
      numericalProblems.length
        ? `<section class="card" id="sec-numericals">
            <div class="card-header">
              <h3 class="section-heading"><span class="section-icon">🔢</span> Practice Numerical Problems</h3>
              <button class="btn btn-sm btn-soft" data-open-mode="practice">Open in Practice Mode →</button>
            </div>
            ${numericalProblems.map((n) => `
              <div class="theory-block">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                  <span class="badge badge-blue">${esc(n.sourceQuestionId || n.problemId)}</span>
                  <span class="badge badge-neutral">${esc(n.sourceType.replace(/_/g, ' '))}</span>
                  ${n.marks ? `<span class="badge badge-amber">${esc(n.marks)}</span>` : ''}
                  ${n.examYear ? `<span class="badge badge-purple">${esc(n.examYear)}</span>` : ''}
                </div>
                <p style="margin-bottom:6px;">${renderRichText(n.question)}</p>
                ${n.answerHint ? `<div class="badge badge-green">Answer Hint: ${renderRichText(n.answerHint)}</div>` : ''}
              </div>
            `).join('')}
          </section>`
        : `<section id="sec-numericals"></section>`
    }

    <!-- 6. THEORY QUESTIONS -->
    <section class="card" id="sec-theory-q">
      <div class="card-header">
        <h3 class="section-heading"><span class="section-icon">❓</span> Theory &amp; Exam Questions</h3>
        <div style="display:flex;gap:8px;align-items:center;">
          <span class="badge badge-neutral">${theoryQuestions.length} questions</span>
          <button class="btn btn-sm btn-soft" data-open-mode="practice">Practice All →</button>
        </div>
      </div>
      ${
        theoryQuestions.length
          ? theoryQuestions.map((q) => `
              <div class="theory-block">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
                  <span class="badge badge-neutral">${esc(q.sourceQuestionId || q.questionId)}</span>
                  <span class="badge badge-blue">${esc(q.questionType.replace(/_/g, ' '))}</span>
                  ${q.marks ? `<span class="badge badge-amber">${esc(q.marks)}</span>` : ''}
                  ${q.bloomLevel ? `<span class="badge badge-purple">${esc(q.bloomLevel)}</span>` : ''}
                  ${q.examYear ? `<span class="badge badge-green">${esc(q.examYear)}</span>` : ''}
                </div>
                <p style="margin-bottom:6px;">${renderRichText(q.question)}</p>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  ${q.answerHint ? `<span class="badge badge-green">Key: ${renderRichText(q.answerHint)}</span>` : ''}
                  <button class="btn btn-sm" data-ask-tutor="${esc(q.question)}">Ask AI Tutor</button>
                </div>
              </div>
            `).join('')
          : `<p style="color:var(--text-muted);margin:0;">No separate theory questions listed for this concept.</p>`
      }
    </section>

    <!-- 7. QUICK CONCEPT MCQs -->
    <section class="card" id="sec-mcqs">
      <div class="card-header">
        <h3 class="section-heading"><span class="section-icon">✓</span> Concept Check MCQs</h3>
        <div style="display:flex;gap:8px;align-items:center;">
          <span class="badge badge-blue">${mcqs.length} available</span>
          <button class="btn btn-sm btn-primary" data-open-mode="quiz">Launch Full Quiz Mode →</button>
        </div>
      </div>
      ${
        quickMcqs.length
          ? quickMcqs.map((mq, idx) => `
              <div class="theory-block" data-inline-mcq="${esc(mq.mcqId)}">
                <p style="font-weight:600;color:var(--text-primary);margin-bottom:8px;">Q${idx + 1}. ${renderRichText(mq.question)}</p>
                <div class="mcq-options">
                  ${(mq.options || []).map((opt, oi) => `
                    <button class="mcq-option" data-inline-opt="${oi}" data-mcq-idx="${idx}">
                      <span class="mcq-option-letter">${String.fromCharCode(65 + oi)}</span>
                      <span>${renderRichText(opt)}</span>
                    </button>
                  `).join('')}
                </div>
                <div class="inline-mcq-feedback hidden" id="imcq-fb-${idx}"></div>
              </div>
            `).join('')
          : `<p style="color:var(--text-muted);margin:0;">Launch Quiz Mode to test Unit ${unit.unitNumber} concepts.</p>`
      }
    </section>

    <!-- 8. QUICK REVISION NOTES -->
    <section class="card" id="sec-revision">
      <div class="card-header">
        <h3 class="section-heading"><span class="section-icon">⚡</span> Quick Revision Notes</h3>
        <button class="btn btn-sm btn-soft" data-open-mode="revision">Full Revision Mode →</button>
      </div>
      ${
        revisionNote
          ? `
            ${(revisionNote.keyTakeaways || []).length ? `<h4 style="margin:0 0 6px;font-size:0.92rem;">Key Takeaways</h4><ul style="margin:0 0 12px;padding-left:20px;color:var(--text-secondary);">${revisionNote.keyTakeaways.map((k) => `<li>${renderRichText(k)}</li>`).join('')}</ul>` : ''}
            ${(revisionNote.keyConcepts || []).length ? `<h4 style="margin:0 0 6px;font-size:0.92rem;">Core Concept Checklist</h4><div class="chip-row" style="margin-bottom:12px;">${revisionNote.keyConcepts.map((k) => `<span class="chip">${renderRichText(k)}</span>`).join('')}</div>` : ''}
            ${(concept.examFocus?.importantDerivations || []).length ? `<div class="callout callout-info"><h5>High-Priority Exam Derivations</h5><ul>${concept.examFocus.importantDerivations.map((d) => `<li>${renderRichText(d)}</li>`).join('')}</ul></div>` : ''}
            ${(concept.examFocus?.frequentlyAskedQuestions || []).length ? `<div class="callout callout-warn"><h5>Frequently Asked Exam Questions</h5><ul>${concept.examFocus.frequentlyAskedQuestions.map((f) => `<li>${renderRichText(f)}</li>`).join('')}</ul></div>` : ''}
          `
          : `<p style="color:var(--text-muted);">Open Revision Mode for the complete Unit ${unit.unitNumber} cheat sheet.</p>`
      }
    </section>

    <!-- 9. CONCEPT-TO-CONCEPT NAVIGATION -->
    <nav class="concept-footer-nav" aria-label="Concept pagination">
      ${
        prevConcept
          ? `<button class="btn" data-nav-concept="${esc(prevConcept.conceptId)}">← ${esc(prevConcept.topicId)}: ${esc(prevConcept.titlePlain.slice(0, 38))}</button>`
          : `<span></span>`
      }
      <button class="btn btn-soft" id="btn-complete-next">
        ${isDone ? '✓ Completed' : 'Complete & Continue →'}
      </button>
      ${
        nextConcept
          ? `<button class="btn btn-primary" data-nav-concept="${esc(nextConcept.conceptId)}">${esc(nextConcept.topicId)}: ${esc(nextConcept.titlePlain.slice(0, 38))} →</button>`
          : `<span></span>`
      }
    </nav>
  `;

  // Wire up Study Mode interactions
  container.querySelector('#btn-mark-complete')?.addEventListener('click', () => {
    const nowDone = analytics.toggleConceptCompleted(concept.conceptId);
    callbacks.onProgressChange(nowDone ? `Marked Concept ${concept.topicId} as completed!` : `Marked Concept ${concept.topicId} as incomplete.`);
  });

  container.querySelector('#btn-complete-next')?.addEventListener('click', () => {
    if (!analytics.isConceptCompleted(concept.conceptId)) {
      analytics.toggleConceptCompleted(concept.conceptId);
      callbacks.onProgressChange(`Completed Concept ${concept.topicId}!`);
    }
    if (nextConcept) callbacks.onSelectConcept(nextConcept.conceptId);
  });

  container.querySelector('#btn-ask-about-concept')?.addEventListener('click', () => {
    callbacks.onAskTutor(`Explain ${concept.titlePlain} in simple terms.`);
  });

  container.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = container.querySelector(`#${btn.dataset.jump}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  container.querySelectorAll('[data-toggle-sol]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = container.querySelector(`#sol-${btn.dataset.toggleSol}`);
      if (!el) return;
      const hidden = el.classList.toggle('hidden');
      btn.textContent = hidden ? 'Show Step-by-Step Solution' : 'Hide Solution';
    });
  });

  container.querySelectorAll('[data-copy-latex]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copyLatex);
        btn.textContent = 'Copied!';
        setTimeout(() => (btn.textContent = 'Copy LaTeX'), 1400);
      } catch (_) {}
    });
  });

  container.querySelectorAll('[data-open-mode]').forEach((btn) => {
    btn.addEventListener('click', () => callbacks.onSwitchMode(btn.dataset.openMode));
  });

  container.querySelectorAll('[data-nav-concept]').forEach((btn) => {
    btn.addEventListener('click', () => callbacks.onSelectConcept(btn.dataset.navConcept));
  });

  container.querySelectorAll('[data-ask-tutor]').forEach((btn) => {
    btn.addEventListener('click', () => callbacks.onAskTutor(btn.dataset.askTutor));
  });

  // Inline Concept Check MCQs
  container.querySelectorAll('[data-inline-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.mcqIdx);
      const chosen = Number(btn.dataset.inlineOpt);
      const mq = quickMcqs[idx];
      if (!mq) return;
      const block = btn.closest('[data-inline-mcq]');
      const opts = block.querySelectorAll('.mcq-option');
      const isRight = chosen === mq.correctOptionIndex;

      opts.forEach((o, i) => {
        o.disabled = true;
        if (i === mq.correctOptionIndex) o.classList.add('correct');
        else if (i === chosen && !isRight) o.classList.add('wrong');
      });

      analytics.recordMcqAnswer(mq.conceptId, isRight);

      const fb = block.querySelector(`#imcq-fb-${idx}`);
      fb.classList.remove('hidden');
      fb.innerHTML = `
        <div class="callout ${isRight ? 'callout-success' : 'callout-warn'}" style="margin-top:8px;">
          <h5>${isRight ? '✓ Correct!' : '✕ Not quite — Correct Answer: ' + renderRichText(mq.correctAnswer)}</h5>
          <p style="margin:4px 0 0;font-size:0.84rem;">${renderRichText(mq.explanation)}</p>
        </div>
      `;
    });
  });
}
