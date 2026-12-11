/**
 * Quiz Mode View
 * Uses all 421 MCQs extracted from the uploaded HTML file.
 * Features: Multiple Choice Questions, Instant Feedback, Score Tracking,
 * Correct Answer Explanation, Weak-Concept Remediation via AI Tutor.
 */

import { esc, renderRichText } from '../mathRenderer.js';

export function createQuizController() {
  const qState = {
    scope: 'unit', // concept | unit | course
    count: 10, // 5 | 10 | 20 | 999
    questions: [],
    answers: {}, // idx -> chosenOptionIndex
    currentIdx: 0,
    finished: false,
    sessionKey: '',
  };

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startSession(ctx, forceNew = false) {
    const { kb, unit, concept } = ctx;
    const key = `${qState.scope}:${qState.scope === 'concept' ? concept.conceptId : qState.scope === 'unit' ? unit.unitId : 'ALL'}:${qState.count}`;
    if (!forceNew && qState.sessionKey === key && qState.questions.length > 0) return;

    let pool = [];
    if (qState.scope === 'concept') {
      pool = (unit.mcqs || []).filter((m) => m.conceptId === concept.conceptId);
    } else if (qState.scope === 'unit') {
      pool = unit.mcqs || [];
    } else {
      for (const u of kb.units || []) pool.push(...(u.mcqs || []));
    }

    const picked = qState.count >= pool.length ? shuffle(pool) : shuffle(pool).slice(0, qState.count);
    qState.questions = picked;
    qState.answers = {};
    qState.currentIdx = 0;
    qState.finished = false;
    qState.sessionKey = key;
  }

  function render(container, ctx) {
    const { unit, concept, lookup, analytics, callbacks } = ctx;
    startSession(ctx, false);

    const total = qState.questions.length;
    const answeredCount = Object.keys(qState.answers).length;
    let correctCount = 0;
    for (const [idxStr, chosen] of Object.entries(qState.answers)) {
      const q = qState.questions[Number(idxStr)];
      if (q && chosen === q.correctOptionIndex) correctCount += 1;
    }

    const cur = qState.questions[qState.currentIdx] || null;
    const chosenForCur = qState.answers[qState.currentIdx];
    const hasAnsweredCur = chosenForCur !== undefined;
    const linkedConcept = cur ? lookup.conceptById[cur.conceptId] : null;

    container.innerHTML = `
      <div class="toolbar-card">
        <div>
          <h2 style="margin:0;font-family:var(--font-display);font-size:1.2rem;">Quiz Mode</h2>
          <p style="margin:2px 0 0;font-size:0.82rem;color:var(--text-muted);">
            Interactive MCQ assessment with instant feedback, explanations, and live score tracking.
          </p>
        </div>
        <div class="filter-group">
          <select id="quiz-scope" class="filter-select" aria-label="Quiz scope">
            <option value="concept" ${qState.scope === 'concept' ? 'selected' : ''}>Concept ${esc(concept.topicId)} Quiz</option>
            <option value="unit" ${qState.scope === 'unit' ? 'selected' : ''}>Unit ${unit.unitNumber} Quiz</option>
            <option value="course" ${qState.scope === 'course' ? 'selected' : ''}>Full Course Mock Test</option>
          </select>
          <select id="quiz-count" class="filter-select" aria-label="Number of questions">
            <option value="5" ${qState.count === 5 ? 'selected' : ''}>5 Questions</option>
            <option value="10" ${qState.count === 10 ? 'selected' : ''}>10 Questions</option>
            <option value="20" ${qState.count === 20 ? 'selected' : ''}>20 Questions</option>
            <option value="999" ${qState.count === 999 ? 'selected' : ''}>All Available</option>
          </select>
          <button id="btn-quiz-new" class="btn btn-sm btn-soft">New Quiz ↻</button>
        </div>
      </div>

      ${
        total === 0
          ? `<div class="card"><p style="margin:0;color:var(--text-muted);">No MCQs found for this filter. Switch scope to <strong>Unit ${unit.unitNumber}</strong>.</p></div>`
          : qState.finished
          ? renderSummary(correctCount, total, unit, concept, lookup)
          : `
            <!-- Live Score Bar -->
            <div class="card" style="padding:14px 18px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
                <div style="display:flex;gap:8px;align-items:center;">
                  <span class="badge badge-blue">Question ${qState.currentIdx + 1} / ${total}</span>
                  <span class="badge badge-green">Score: ${correctCount} / ${answeredCount}</span>
                  <span class="badge badge-neutral">Accuracy: ${answeredCount ? Math.round((correctCount / answeredCount) * 100) : 0}%</span>
                </div>
                <button id="btn-quiz-finish" class="btn btn-sm btn-primary">Finish &amp; Save Score</button>
              </div>
              <div class="quiz-dots" aria-label="Question navigator">
                ${qState.questions.map((q, i) => {
                  const ans = qState.answers[i];
                  let cls = 'quiz-dot';
                  if (i === qState.currentIdx) cls += ' current';
                  if (ans !== undefined) cls += ans === q.correctOptionIndex ? ' right' : ' wrong';
                  return `<button class="${cls}" data-qdot="${i}">${i + 1}</button>`;
                }).join('')}
              </div>
            </div>

            <!-- Question Card -->
            <div class="card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <span class="badge badge-neutral">${esc(cur.mcqId)}</span>
                  ${linkedConcept ? `<button class="cite-pill" id="btn-quiz-open-concept">Concept ${esc(linkedConcept.topicId)}: ${esc(linkedConcept.titlePlain.slice(0, 42))}</button>` : ''}
                </div>
                <span class="badge badge-blue">${esc(cur.difficulty || 'Intermediate')}</span>
              </div>

              <h3 style="margin:0 0 14px;font-size:1.05rem;line-height:1.5;">${renderRichText(cur.question)}</h3>

              <div class="mcq-options">
                ${(cur.options || []).map((opt, oi) => {
                  let cls = 'mcq-option';
                  if (hasAnsweredCur) {
                    if (oi === cur.correctOptionIndex) cls += ' correct';
                    else if (oi === chosenForCur) cls += ' wrong';
                  }
                  return `
                    <button class="${cls}" data-quiz-opt="${oi}" ${hasAnsweredCur ? 'disabled' : ''}>
                      <span class="mcq-option-letter">${String.fromCharCode(65 + oi)}</span>
                      <span>${renderRichText(opt)}</span>
                    </button>
                  `;
                }).join('')}
              </div>

              ${
                hasAnsweredCur
                  ? `
                    <div class="callout ${chosenForCur === cur.correctOptionIndex ? 'callout-success' : 'callout-warn'}" style="margin-top:14px;">
                      <h5>${chosenForCur === cur.correctOptionIndex ? '✓ Correct Answer!' : '✕ Incorrect — Correct Answer: ' + renderRichText(cur.correctAnswer)}</h5>
                      <p style="margin:6px 0 0;font-size:0.88rem;"><strong>Explanation:</strong> ${renderRichText(cur.explanation)}</p>
                      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
                        <button class="btn btn-sm btn-soft" id="btn-quiz-ask-tutor">Ask AI Tutor to explain further</button>
                        ${linkedConcept ? `<button class="btn btn-sm" id="btn-quiz-review-concept">Review Concept ${esc(linkedConcept.topicId)}</button>` : ''}
                      </div>
                    </div>
                  `
                  : ''
              }

              <div style="display:flex;justify-content:space-between;margin-top:18px;">
                <button id="btn-quiz-prev" class="btn" ${qState.currentIdx === 0 ? 'disabled' : ''}>← Previous</button>
                ${
                  qState.currentIdx < total - 1
                    ? `<button id="btn-quiz-next" class="btn btn-primary">Next Question →</button>`
                    : `<button id="btn-quiz-finish-bottom" class="btn btn-success">Submit &amp; View Results ✓</button>`
                }
              </div>
            </div>
          `
      }
    `;

    // Wire events
    container.querySelector('#quiz-scope')?.addEventListener('change', (e) => {
      qState.scope = e.target.value;
      startSession(ctx, true);
      render(container, ctx);
    });

    container.querySelector('#quiz-count')?.addEventListener('change', (e) => {
      qState.count = Number(e.target.value);
      startSession(ctx, true);
      render(container, ctx);
    });

    container.querySelector('#btn-quiz-new')?.addEventListener('click', () => {
      startSession(ctx, true);
      render(container, ctx);
    });

    container.querySelectorAll('[data-qdot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        qState.currentIdx = Number(btn.dataset.qdot);
        render(container, ctx);
      });
    });

    container.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (hasAnsweredCur) return;
        const chosen = Number(btn.dataset.quizOpt);
        qState.answers[qState.currentIdx] = chosen;
        analytics.recordMcqAnswer(cur.conceptId, chosen === cur.correctOptionIndex);
        render(container, ctx);
      });
    });

    container.querySelector('#btn-quiz-prev')?.addEventListener('click', () => {
      if (qState.currentIdx > 0) {
        qState.currentIdx -= 1;
        render(container, ctx);
      }
    });

    container.querySelector('#btn-quiz-next')?.addEventListener('click', () => {
      if (qState.currentIdx < total - 1) {
        qState.currentIdx += 1;
        render(container, ctx);
      }
    });

    const finishHandler = () => {
      const missed = [];
      let sc = 0;
      qState.questions.forEach((q, idx) => {
        if (qState.answers[idx] === q.correctOptionIndex) sc += 1;
        else if (q.conceptId && !missed.includes(q.conceptId)) missed.push(q.conceptId);
      });
      const scopeLabel =
        qState.scope === 'concept'
          ? `Concept ${concept.topicId}`
          : qState.scope === 'unit'
          ? `Unit ${unit.unitNumber}: ${unit.unitTitle}`
          : 'Full Course Mock';
      analytics.recordQuizAttempt({
        scope: qState.scope,
        scopeLabel,
        score: sc,
        total,
        unitId: qState.scope === 'course' ? null : unit.unitId,
        missedConceptIds: missed,
      });
      qState.finished = true;
      callbacks.onProgressChange(`Quiz completed: ${sc}/${total} (${Math.round((sc / total) * 100)}%)`);
      render(container, ctx);
    };

    container.querySelector('#btn-quiz-finish')?.addEventListener('click', finishHandler);
    container.querySelector('#btn-quiz-finish-bottom')?.addEventListener('click', finishHandler);

    container.querySelector('#btn-quiz-open-concept')?.addEventListener('click', () => {
      if (cur?.conceptId) callbacks.onSelectConcept(cur.conceptId, 'study');
    });

    container.querySelector('#btn-quiz-review-concept')?.addEventListener('click', () => {
      if (cur?.conceptId) callbacks.onSelectConcept(cur.conceptId, 'study');
    });

    container.querySelector('#btn-quiz-ask-tutor')?.addEventListener('click', () => {
      if (cur) callbacks.onAskTutor(`Explain this concept: ${cur.question}`);
    });

    // Summary screen buttons
    container.querySelector('#btn-quiz-retake')?.addEventListener('click', () => {
      startSession(ctx, true);
      render(container, ctx);
    });

    container.querySelectorAll('[data-remediate-concept]').forEach((btn) => {
      btn.addEventListener('click', () => callbacks.onSelectConcept(btn.dataset.remediateConcept, 'study'));
    });
  }

  function renderSummary(correctCount, total, unit, concept, lookup) {
    const pct = total ? Math.round((correctCount / total) * 100) : 0;
    const missedConcepts = [];
    qState.questions.forEach((q, idx) => {
      if (qState.answers[idx] !== q.correctOptionIndex && q.conceptId && !missedConcepts.includes(q.conceptId)) {
        missedConcepts.push(q.conceptId);
      }
    });

    return `
      <div class="card" style="text-align:center;padding:30px 24px;">
        <span class="badge ${pct >= 75 ? 'badge-green' : pct >= 50 ? 'badge-amber' : 'badge-red'}" style="font-size:0.82rem;margin-bottom:10px;">
          ${pct >= 80 ? 'Excellent Mastery!' : pct >= 60 ? 'Good Progress!' : 'Needs Review'}
        </span>
        <h2 style="margin:6px 0;font-family:var(--font-display);font-size:2rem;">${correctCount} / ${total} (${pct}%)</h2>
        <p style="color:var(--text-muted);margin:0 0 18px;">Your score has been recorded in Learning Analytics.</p>

        ${
          missedConcepts.length
            ? `<div class="callout callout-warn" style="text-align:left;max-width:600px;margin:0 auto 20px;">
                <h5>Recommended Concepts to Review</h5>
                <div class="chip-row" style="margin-top:8px;">
                  ${missedConcepts.map((cid) => {
                    const c = lookup.conceptById[cid];
                    return `<button class="cite-pill" data-remediate-concept="${esc(cid)}">${esc(c ? `${c.topicId}: ${c.titlePlain}` : cid)}</button>`;
                  }).join('')}
                </div>
              </div>`
            : `<div class="callout callout-success" style="max-width:500px;margin:0 auto 20px;"><h5>Perfect Score!</h5><p style="margin:4px 0 0;font-size:0.86rem;">Zero missed concepts in this quiz session.</p></div>`
        }

        <button id="btn-quiz-retake" class="btn btn-primary">Take Another Quiz ↻</button>
      </div>
    `;
  }

  return { render };
}
