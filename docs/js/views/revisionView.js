/**
 * Revision Mode View
 * Generates Concept-level and Unit-level Revision Sheets:
 *  - Key Points & Takeaways
 *  - Important Formulae (with KaTeX rendering, variables & SI units)
 *  - Exam Tips & Common Mistakes
 *  - Frequently Asked Questions
 */

import { esc, renderFormulaCard, renderRichText } from '../mathRenderer.js';

export function createRevisionController() {
  const rState = {
    scope: 'concept', // concept | unit
  };

  function render(container, ctx) {
    const { unit, concept, formulae, revisionNote, callbacks } = ctx;
    const unitRev = (unit.revisionNotes || []).find((r) => r.scope === 'unit');
    const unitFormulae = unit.formulae || [];
    const activeFormulae = rState.scope === 'concept' ? formulae : unitFormulae;

    const unitFaqs = (unit.concepts || []).flatMap((c) =>
      (c.examFocus?.frequentlyAskedQuestions || []).map((q) => ({ topicId: c.topicId, question: q }))
    );

    container.innerHTML = `
      <div class="toolbar-card">
        <div>
          <h2 style="margin:0;font-family:var(--font-display);font-size:1.2rem;">Revision Mode</h2>
          <p style="margin:2px 0 0;font-size:0.82rem;color:var(--text-muted);">
            High-yield exam revision sheets with key points, formulae, exam tips, and FAQs.
          </p>
        </div>
        <div class="filter-group">
          <button class="btn btn-sm ${rState.scope === 'concept' ? 'btn-primary' : ''}" data-rev-scope="concept">Concept ${esc(concept.topicId)}</button>
          <button class="btn btn-sm ${rState.scope === 'unit' ? 'btn-primary' : ''}" data-rev-scope="unit">Full Unit ${unit.unitNumber} Cheat Sheet</button>
          <button class="btn btn-sm" id="btn-print-rev">Print / PDF</button>
        </div>
      </div>

      ${
        rState.scope === 'concept'
          ? `
            <!-- CONCEPT REVISION SHEET -->
            <section class="card">
              <div class="card-header">
                <h3 class="section-heading"><span class="section-icon">⚡</span> Key Points — Concept ${esc(concept.topicId)}: ${renderRichText(concept.title)}</h3>
                <span class="badge badge-blue">${esc(concept.difficulty)}</span>
              </div>
              <p style="color:var(--text-secondary);margin-top:0;">${renderRichText(concept.overview)}</p>
              ${
                (revisionNote?.keyTakeaways || []).length
                  ? `<h4 style="margin:12px 0 6px;font-size:0.92rem;">Essential Key Takeaways</h4>
                     <ul style="margin:0 0 12px;padding-left:20px;color:var(--text-secondary);">
                       ${revisionNote.keyTakeaways.map((k) => `<li style="margin-bottom:5px;">${renderRichText(k)}</li>`).join('')}
                     </ul>`
                  : ''
              }
              ${
                (concept.keyConcepts || []).length
                  ? `<h4 style="margin:12px 0 6px;font-size:0.92rem;">Core Concept Checklist</h4>
                     <div class="chip-row">${concept.keyConcepts.map((k) => `<span class="chip">${renderRichText(k)}</span>`).join('')}</div>`
                  : ''
              }
            </section>

            <section class="card">
              <div class="card-header">
                <h3 class="section-heading"><span class="section-icon">∑</span> Important Formulae (${activeFormulae.length})</h3>
              </div>
              ${
                activeFormulae.length
                  ? activeFormulae.map((f) => renderFormulaCard(f, { compact: true })).join('')
                  : `<p style="color:var(--text-muted);margin:0;">No standalone formulae attached to this concept; view the Full Unit ${unit.unitNumber} Cheat Sheet for all unit correlations.</p>`
              }
            </section>

            <section class="card">
              <div class="card-header">
                <h3 class="section-heading"><span class="section-icon">🎯</span> Exam Tips, Mistakes &amp; Frequently Asked Questions</h3>
              </div>
              ${
                (concept.examFocus?.importantDerivations || []).length
                  ? `<div class="callout callout-info" style="margin-top:0;"><h5>Must-Know Derivations</h5><ul>${concept.examFocus.importantDerivations.map((d) => `<li>${renderRichText(d)}</li>`).join('')}</ul></div>`
                  : ''
              }
              ${
                (concept.misconceptions || []).length
                  ? `<div class="callout callout-warn"><h5>Common Mistakes &amp; Misconceptions to Avoid</h5><ul>${concept.misconceptions.map((m) => `<li>${renderRichText(m)}</li>`).join('')}</ul></div>`
                  : ''
              }
              ${
                (concept.examFocus?.frequentlyAskedQuestions || []).length
                  ? `<div class="callout callout-success">
                      <h5>Frequently Asked Exam Questions</h5>
                      <ul>${concept.examFocus.frequentlyAskedQuestions.map((q) => `<li>${renderRichText(q)} <button class="cite-pill" style="margin-left:6px;" data-rev-ask="${esc(q)}">Ask Tutor</button></li>`).join('')}</ul>
                    </div>`
                  : ''
              }
              ${
                unitRev?.examTips?.length
                  ? `<div style="margin-top:14px;"><h4 style="margin:0 0 6px;font-size:0.9rem;">Unit ${unit.unitNumber} Exam Strategy Tips</h4><ul style="margin:0;padding-left:20px;color:var(--text-secondary);">${unitRev.examTips.map((t) => `<li style="margin-bottom:4px;">${renderRichText(t)}</li>`).join('')}</ul></div>`
                  : ''
              }
            </section>
          `
          : `
            <!-- FULL UNIT CHEAT SHEET -->
            <section class="card">
              <div class="card-header">
                <h3 class="section-heading"><span class="section-icon">⚡</span> Unit ${unit.unitNumber} Rapid Revision Sheet: ${esc(unit.unitTitle)}</h3>
                <span class="badge badge-blue">${unit.concepts.length} concepts · ${unitFormulae.length} formulae</span>
              </div>
              ${
                (unitRev?.keyConcepts || []).length
                  ? `<h4 style="margin:0 0 8px;font-size:0.94rem;">High-Yield Key Points</h4>
                     <ul style="margin:0 0 14px;padding-left:20px;color:var(--text-secondary);">
                       ${unitRev.keyConcepts.map((k) => `<li style="margin-bottom:6px;">${renderRichText(k)}</li>`).join('')}
                     </ul>`
                  : ''
              }
              ${
                (unitRev?.examTips || []).length
                  ? `<div class="callout callout-info"><h5>Unit Exam Tips</h5><ul>${unitRev.examTips.map((t) => `<li>${renderRichText(t)}</li>`).join('')}</ul></div>`
                  : ''
              }
              ${
                (unitRev?.commonMistakes || []).length
                  ? `<div class="callout callout-warn"><h5>Common Mistakes in Unit ${unit.unitNumber}</h5><ul>${unitRev.commonMistakes.map((m) => `<li>${renderRichText(m)}</li>`).join('')}</ul></div>`
                  : ''
              }
            </section>

            <section class="card">
              <div class="card-header">
                <h3 class="section-heading"><span class="section-icon">∑</span> Complete Unit ${unit.unitNumber} Formula Sheet (${unitFormulae.length})</h3>
              </div>
              ${unitFormulae.map((f) => renderFormulaCard(f, { compact: true })).join('')}
            </section>

            <section class="card">
              <div class="card-header">
                <h3 class="section-heading"><span class="section-icon">❓</span> Frequently Asked Questions Across Unit ${unit.unitNumber}</h3>
              </div>
              <ul style="margin:0;padding-left:20px;color:var(--text-secondary);">
                ${unitFaqs.map((item) => `<li style="margin-bottom:7px;"><strong>[${esc(item.topicId)}]</strong> ${renderRichText(item.question)} <button class="cite-pill" style="margin-left:6px;" data-rev-ask="${esc(item.question)}">Ask Tutor</button></li>`).join('')}
              </ul>
            </section>
          `
      }
    `;

    container.querySelectorAll('[data-rev-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rState.scope = btn.dataset.revScope;
        render(container, ctx);
      });
    });

    container.querySelector('#btn-print-rev')?.addEventListener('click', () => window.print());

    container.querySelectorAll('[data-rev-ask]').forEach((btn) => {
      btn.addEventListener('click', () => callbacks.onAskTutor(btn.dataset.revAsk));
    });
  }

  return { render };
}
