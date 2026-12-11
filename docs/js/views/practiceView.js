/**
 * Practice Mode View
 * Generates interactive Theory Questions & Numerical Problems directly from uploaded HTML content.
 * Supports: Show Answer, Show Step-by-Step Solution, Next / Previous Question, Scope & Type filtering.
 */

import { esc, renderFormulaCard, renderRichText } from '../mathRenderer.js';

export function createPracticeController() {
  const pState = {
    scope: 'unit', // concept | unit | course
    type: 'all', // all | theory | numerical | solved_numerical
    index: 0,
    revealed: false,
  };

  function collectItems(ctx) {
    const { kb, unit, concept } = ctx;
    const units = pState.scope === 'course' ? kb.units : [unit];
    const items = [];

    for (const u of units) {
      const filterConcept = (item) => pState.scope !== 'concept' || item.conceptId === concept.conceptId;

      if (pState.type === 'all' || pState.type === 'theory') {
        for (const q of u.theoryQuestions || []) {
          if (!filterConcept(q)) continue;
          items.push({
            id: q.questionId,
            kind: 'theory',
            kindLabel: `Theory · ${(q.questionType || 'conceptual').replace(/_/g, ' ')}`,
            unitId: u.unitId,
            unitNumber: u.unitNumber,
            conceptId: q.conceptId,
            topicId: q.topicId,
            marks: q.marks,
            bloomLevel: q.bloomLevel,
            difficulty: q.difficulty,
            examYear: q.examYear,
            question: q.question,
            answerHint: q.answerHint,
            solution: null,
            formulaIds: q.relationships?.formulaIds || [],
            relatedExampleIds: q.relationships?.relatedExampleIds || [],
          });
        }
      }

      if (pState.type === 'all' || pState.type === 'numerical') {
        for (const n of u.numericalProblems || []) {
          if (!filterConcept(n)) continue;
          items.push({
            id: n.problemId,
            kind: 'numerical',
            kindLabel: `Numerical · ${(n.sourceType || 'problem').replace(/_/g, ' ')}`,
            unitId: u.unitId,
            unitNumber: u.unitNumber,
            conceptId: n.conceptId,
            topicId: n.topicId,
            marks: n.marks,
            bloomLevel: n.bloomLevel,
            difficulty: n.difficulty,
            examYear: n.examYear,
            question: n.question,
            answerHint: n.answerHint,
            solution: null,
            formulaIds: n.relationships?.formulaIds || [],
            relatedExampleIds: n.relationships?.relatedExampleIds || [],
          });
        }
      }

      if (pState.type === 'all' || pState.type === 'solved_numerical') {
        for (const ex of u.solvedExamples || []) {
          if (!filterConcept(ex)) continue;
          items.push({
            id: ex.exampleId,
            kind: 'solved_numerical',
            kindLabel: ex.isPracticeProblem ? 'Guided Practice Numerical' : 'Solved Numerical',
            unitId: u.unitId,
            unitNumber: u.unitNumber,
            conceptId: ex.conceptId,
            topicId: ex.topicId,
            marks: ex.marks,
            bloomLevel: ex.bloomLevel,
            difficulty: ex.difficulty,
            examYear: null,
            question: ex.problemStatement,
            answerHint: ex.solution?.finalAnswer || null,
            solution: ex.solution,
            formulaIds: ex.relationships?.formulaIds || [],
            relatedExampleIds: [],
          });
        }
      }
    }
    return items;
  }

  function render(container, ctx) {
    const { lookup, analytics, callbacks, unit, concept } = ctx;
    const items = collectItems(ctx);
    if (pState.index >= items.length) pState.index = 0;
    const cur = items[pState.index] || null;
    const isMastered = cur ? analytics.isPracticeMastered(cur.id) : false;

    const linkedFormulae = cur ? cur.formulaIds.map((fid) => lookup.formulaById[fid]).filter(Boolean) : [];
    const linkedConcept = cur ? lookup.conceptById[cur.conceptId] : null;
    const linkedTheory = cur ? lookup.theoryByConcept[cur.conceptId] : null;
    const linkedExample = cur && cur.relatedExampleIds.length ? lookup.exampleById[cur.relatedExampleIds[0]] : null;

    container.innerHTML = `
      <div class="toolbar-card">
        <div>
          <h2 style="margin:0;font-family:var(--font-display);font-size:1.2rem;">Practice Mode</h2>
          <p style="margin:2px 0 0;font-size:0.82rem;color:var(--text-muted);">
            Solve Theory Questions &amp; Numerical Problems from the Heat Transfer course material.
          </p>
        </div>
        <div class="filter-group">
          <select id="prac-scope" class="filter-select" aria-label="Practice scope">
            <option value="concept" ${pState.scope === 'concept' ? 'selected' : ''}>Concept ${esc(concept.topicId)}</option>
            <option value="unit" ${pState.scope === 'unit' ? 'selected' : ''}>Unit ${unit.unitNumber}: ${esc(unit.unitTitle.slice(0, 22))}</option>
            <option value="course" ${pState.scope === 'course' ? 'selected' : ''}>Entire Course</option>
          </select>
          <select id="prac-type" class="filter-select" aria-label="Question type">
            <option value="all" ${pState.type === 'all' ? 'selected' : ''}>All Questions</option>
            <option value="theory" ${pState.type === 'theory' ? 'selected' : ''}>Theory Questions</option>
            <option value="numerical" ${pState.type === 'numerical' ? 'selected' : ''}>Unsolved Numericals</option>
            <option value="solved_numerical" ${pState.type === 'solved_numerical' ? 'selected' : ''}>Solved Numericals</option>
          </select>
        </div>
      </div>

      ${
        !cur
          ? `<div class="card"><p style="margin:0;color:var(--text-muted);">No practice questions match this filter. Try switching scope to <strong>Unit ${unit.unitNumber}</strong> or <strong>Entire Course</strong>.</p></div>`
          : `
            <div class="card">
              <div class="card-header">
                <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                  <span class="badge badge-blue">Question ${pState.index + 1} of ${items.length}</span>
                  <span class="badge ${cur.kind === 'theory' ? 'badge-purple' : 'badge-green'}">${esc(cur.kindLabel)}</span>
                  ${cur.marks ? `<span class="badge badge-amber">${esc(cur.marks)}</span>` : ''}
                  ${cur.bloomLevel ? `<span class="badge badge-neutral">${esc(cur.bloomLevel)}</span>` : ''}
                  ${cur.examYear ? `<span class="badge badge-green">${esc(cur.examYear)}</span>` : ''}
                </div>
                <button id="btn-prac-master" class="btn btn-sm ${isMastered ? 'btn-success' : ''}">
                  ${isMastered ? '✓ Mastered' : 'Mark Mastered'}
                </button>
              </div>

              <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px;">
                Linked Concept:
                <button class="cite-pill" id="btn-prac-jump-concept">${esc(cur.topicId)} · ${esc(linkedConcept?.titlePlain || cur.conceptId)}</button>
              </div>

              <p class="problem-statement" style="font-size:1.02rem;font-weight:500;">${renderRichText(cur.question)}</p>

              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;">
                <button id="btn-prac-reveal" class="btn btn-primary">
                  ${pState.revealed ? (cur.solution ? 'Hide Solution' : 'Hide Answer Guide') : (cur.solution ? 'Show Step-by-Step Solution' : 'Show Answer & Formula Guide')}
                </button>
                <button id="btn-prac-tutor" class="btn btn-soft">Ask AI Tutor to Explain</button>
                <div style="margin-left:auto;display:flex;gap:8px;">
                  <button id="btn-prac-prev" class="btn" ${pState.index === 0 ? 'disabled' : ''}>← Previous</button>
                  <button id="btn-prac-next" class="btn btn-primary" ${pState.index >= items.length - 1 ? 'disabled' : ''}>Next Question →</button>
                </div>
              </div>

              ${
                pState.revealed
                  ? `
                    <div class="solution-box" style="margin-top:16px;">
                      ${
                        cur.solution
                          ? `
                            <div class="sol-meta-grid">
                              ${(cur.solution.givenData || []).length ? `<div class="sol-meta-item"><strong>Given Data</strong>${cur.solution.givenData.map((g) => `<div>${renderRichText(g)}</div>`).join('')}</div>` : ''}
                              ${cur.solution.required ? `<div class="sol-meta-item"><strong>Required</strong><div>${renderRichText(cur.solution.required)}</div></div>` : ''}
                              ${(cur.solution.assumptions || []).length ? `<div class="sol-meta-item"><strong>Assumptions</strong>${cur.solution.assumptions.map((a) => `<div>${renderRichText(a)}</div>`).join('')}</div>` : ''}
                              ${(cur.solution.formulaeUsedText || []).length ? `<div class="sol-meta-item"><strong>Formulae Used</strong>${cur.solution.formulaeUsedText.map((f) => `<div><code>${renderRichText(f)}</code></div>`).join('')}</div>` : ''}
                            </div>
                            ${
                              (cur.solution.steps || []).length
                                ? `<ol class="sol-steps">${cur.solution.steps.map((s) => `<li><strong>${renderRichText(s.title)}:</strong> ${renderRichText(s.detail)}</li>`).join('')}</ol>`
                                : ''
                            }
                            ${cur.solution.finalAnswer ? `<div class="final-answer-box">Final Answer: ${renderRichText(cur.solution.finalAnswer)}</div>` : ''}
                          `
                          : `
                            ${cur.answerHint ? `<div class="final-answer-box" style="margin-top:0;margin-bottom:12px;">Answer Key: ${renderRichText(cur.answerHint)}</div>` : ''}
                            ${
                              linkedConcept
                                ? `<div style="margin-bottom:12px;">
                                    <strong style="font-size:0.8rem;text-transform:uppercase;color:var(--accent);">Course Reference Answer Guide (${esc(linkedConcept.topicId)})</strong>
                                    <p style="margin:6px 0;font-size:0.88rem;color:var(--text-secondary);">${renderRichText(linkedConcept.overview)}</p>
                                    ${(linkedTheory?.keyTakeaways || []).length ? `<ul style="margin:6px 0;padding-left:18px;font-size:0.86rem;color:var(--text-secondary);">${linkedTheory.keyTakeaways.slice(0, 4).map((t) => `<li>${renderRichText(t)}</li>`).join('')}</ul>` : ''}
                                  </div>`
                                : ''
                            }
                            ${
                              linkedFormulae.length
                                ? `<div style="margin-top:10px;"><strong style="font-size:0.8rem;text-transform:uppercase;color:var(--accent);display:block;margin-bottom:8px;">Relevant Formulae</strong>${linkedFormulae.slice(0, 2).map((f) => renderFormulaCard(f, { compact: true })).join('')}</div>`
                                : ''
                            }
                            ${
                              linkedExample
                                ? `<div class="callout callout-info" style="margin-top:10px;">
                                    <h5>Similar Worked Example (${esc(linkedExample.exampleId)})</h5>
                                    <p style="margin:4px 0;font-size:0.85rem;"><strong>${renderRichText(linkedExample.title)}:</strong> ${renderRichText(linkedExample.solution?.finalAnswer || '')}</p>
                                  </div>`
                                : ''
                            }
                          `
                      }
                    </div>
                  `
                  : ''
              }
            </div>
          `
      }
    `;

    container.querySelector('#prac-scope')?.addEventListener('change', (e) => {
      pState.scope = e.target.value;
      pState.index = 0;
      pState.revealed = false;
      render(container, ctx);
    });

    container.querySelector('#prac-type')?.addEventListener('change', (e) => {
      pState.type = e.target.value;
      pState.index = 0;
      pState.revealed = false;
      render(container, ctx);
    });

    container.querySelector('#btn-prac-reveal')?.addEventListener('click', () => {
      pState.revealed = !pState.revealed;
      render(container, ctx);
    });

    container.querySelector('#btn-prac-prev')?.addEventListener('click', () => {
      if (pState.index > 0) {
        pState.index -= 1;
        pState.revealed = false;
        render(container, ctx);
      }
    });

    container.querySelector('#btn-prac-next')?.addEventListener('click', () => {
      if (pState.index < items.length - 1) {
        pState.index += 1;
        pState.revealed = false;
        render(container, ctx);
      }
    });

    container.querySelector('#btn-prac-master')?.addEventListener('click', () => {
      if (!cur) return;
      const done = analytics.togglePracticeMastered(cur.id);
      callbacks.onToast(done ? 'Marked practice problem as mastered!' : 'Removed from mastered list.');
      render(container, ctx);
    });

    container.querySelector('#btn-prac-jump-concept')?.addEventListener('click', () => {
      if (cur) callbacks.onSelectConcept(cur.conceptId, 'study');
    });

    container.querySelector('#btn-prac-tutor')?.addEventListener('click', () => {
      if (cur) callbacks.onAskTutor(cur.question);
    });
  }

  return { render };
}
