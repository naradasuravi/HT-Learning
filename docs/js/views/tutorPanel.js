/**
 * Grounded RAG AI Tutor Panel Controller
 * - Answers ONLY using information from the uploaded HTML course material via /api/tutor/ask
 * - Renders concise student-friendly answer, comparison tables, KaTeX formulae with variable units,
 *   key exam points, related examples, and clickable source citations
 * - Displays strict fallback: "Topic not found in the available Heat Transfer course material."
 */

import { esc, renderEquation, renderRichText } from '../mathRenderer.js';

export function createTutorPanel({
  messagesEl,
  quickPromptsEl,
  formEl,
  inputEl,
  scopeSelectEl,
  clearBtnEl,
  getContext,
  getRagEngine,
  onOpenConcept,
}) {
  const history = [];

  function renderWelcome() {
    messagesEl.innerHTML = `
      <div class="msg msg-ai">
        <div style="font-weight:700;margin-bottom:4px;">Hello! I'm your Heat Transfer AI Tutor.</div>
        <p style="margin:0;color:var(--text-secondary);font-size:0.83rem;">
          I answer <strong>strictly from your uploaded course HTML notes</strong> — including explanations, rendered formulae with variable units, key exam points, and solved examples. Try one of the questions below or ask anything about Heat Transfer!
        </p>
      </div>
    `;
  }

  function updateQuickPrompts() {
    const ctx = getContext();
    const c = ctx?.concept;
    const prompts = [
      'What is thermal diffusivity?',
      'Explain Fourier Law in simple terms.',
      'Difference between conduction and convection.',
    ];
    if (c && c.topicId !== '1.1') {
      prompts.push(`Explain ${c.titlePlain.split('—')[0].split('–')[0].trim()}`);
    }
    quickPromptsEl.innerHTML = prompts
      .map((p) => `<button type="button" class="quick-prompt-btn" data-prompt="${esc(p)}">${esc(p)}</button>`)
      .join('');

    quickPromptsEl.querySelectorAll('[data-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => ask(btn.dataset.prompt));
    });
  }

  function appendUserMsg(text) {
    const div = document.createElement('div');
    div.className = 'msg msg-user';
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function appendLoadingMsg() {
    const div = document.createElement('div');
    div.className = 'msg msg-ai';
    div.innerHTML = `<span style="color:var(--text-muted);font-size:0.82rem;">Searching course knowledge base...</span>`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  function renderAiPayload(el, data) {
    if (!data.grounded) {
      el.className = 'msg msg-ai not-found';
      el.innerHTML = `
        <div style="font-weight:700;margin-bottom:4px;">Outside Course Material</div>
        <div>${esc(data.answer || 'Topic not found in the available Heat Transfer course material.')}</div>
        <div style="font-size:0.75rem;margin-top:6px;opacity:0.85;">
          Strict Grounding Active: This tutor only answers from the uploaded Heat Transfer HTML course content.
        </div>
      `;
      return;
    }

    const compHtml = (data.comparison || []).length
      ? `
        <div class="msg-section">
          <div class="msg-section-label">Key Comparison</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.8rem;">
            ${data.comparison
              .map(
                (row) =>
                  `<div style="background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:7px;padding:6px 9px;">
                    <strong>${renderRichText(row.aspect)}:</strong> ${renderRichText(row.detail)}
                  </div>`
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    const formulaHtml = (data.formulae || []).length
      ? `
        <div class="msg-section">
          <div class="msg-section-label">Relevant Formula${data.formulae.length > 1 ? 'e' : ''}</div>
          ${data.formulae
            .map(
              (f) => `
                <div class="msg-formula-mini">
                  <div style="font-size:0.76rem;font-weight:700;margin-bottom:4px;">
                    <span style="color:var(--accent);">${esc(f.formulaId)}</span> · ${renderRichText(f.name)}
                  </div>
                  <div style="text-align:center;padding:4px 0;">${renderEquation(f)}</div>
                  ${
                    (f.variables || []).length
                      ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px;">
                          ${f.variables
                            .slice(0, 5)
                            .map((v) => `<strong>${renderRichText(v.symbol)}</strong>: ${renderRichText(v.description)} [${esc(v.units || '—')}]`)
                            .join(' · ')}
                        </div>`
                      : ''
                  }
                </div>
              `
            )
            .join('')}
        </div>
      `
      : '';

    const examHtml = (data.examPoints || []).length
      ? `
        <div class="msg-section">
          <div class="msg-section-label">Key Exam Points</div>
          <ul style="margin:0;padding-left:16px;font-size:0.8rem;color:var(--text-secondary);">
            ${data.examPoints.slice(0, 3).map((pt) => `<li style="margin-bottom:3px;">${renderRichText(pt)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';

    const exHtml = (data.relatedExamples || []).length
      ? `
        <div class="msg-section">
          <div class="msg-section-label">Related Solved Example</div>
          ${data.relatedExamples
            .map(
              (ex) => `
                <div style="font-size:0.8rem;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:7px;padding:7px 9px;">
                  <strong>${esc(ex.exampleId)}:</strong> ${renderRichText(ex.title)}
                  ${ex.finalAnswer ? `<div style="color:var(--success-text);margin-top:3px;">Ans: ${renderRichText(ex.finalAnswer)}</div>` : ''}
                </div>
              `
            )
            .join('')}
        </div>
      `
      : '';

    const cites = [];
    const seenC = new Set();
    if (data.topConcept) {
      seenC.add(data.topConcept.conceptId);
      cites.push({
        conceptId: data.topConcept.conceptId,
        label: `Open Concept ${data.topConcept.topicId}`,
      });
    }
    for (const c of data.citations || []) {
      if (c.conceptId && !seenC.has(c.conceptId)) {
        seenC.add(c.conceptId);
        cites.push({
          conceptId: c.conceptId,
          label: `Concept ${c.topicId || c.conceptId}`,
        });
      }
    }

    const citeHtml = cites.length
      ? `
        <div class="msg-section">
          <div class="msg-section-label">Course Sources</div>
          <div class="msg-cite-row">
            ${cites.slice(0, 3).map((c) => `<button type="button" class="cite-pill" data-open-cid="${esc(c.conceptId)}">${esc(c.label)} →</button>`).join('')}
          </div>
        </div>
      `
      : '';

    el.innerHTML = `
      <div>${renderRichText(data.answer)}</div>
      ${compHtml}
      ${formulaHtml}
      ${examHtml}
      ${exHtml}
      ${citeHtml}
    `;

    el.querySelectorAll('[data-open-cid]').forEach((btn) => {
      btn.addEventListener('click', () => onOpenConcept(btn.dataset.openCid, 'study'));
    });
  }

  async function ask(questionText) {
    const q = String(questionText || '').trim();
    if (!q) return;
    appendUserMsg(q);
    history.push({ role: 'user', text: q });
    const loadingEl = appendLoadingMsg();

    const ctx = getContext();
    const scope = scopeSelectEl.value;
    const payload = {
      question: q,
      subjectId: ctx?.subjectId || 'heat-transfer',
      unitId: scope === 'unit' ? ctx?.unit?.unitId : null,
      conceptId: scope === 'concept' ? ctx?.concept?.conceptId : null,
    };

    try {
      const rag = typeof getRagEngine === 'function' ? getRagEngine() : null;
      let data;
      if (rag) {
        data = rag.askTutor(q, { unitId: payload.unitId, conceptId: payload.conceptId });
      } else {
        const resp = await fetch('./api/tutor/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        data = await resp.json();
      }
      renderAiPayload(loadingEl, data);
      history.push({ role: 'ai', data });
    } catch (err) {
      loadingEl.className = 'msg msg-ai not-found';
      loadingEl.textContent = 'Unable to query the course knowledge base right now. Please refresh and try again.';
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = inputEl.value.trim();
    if (!q) return;
    inputEl.value = '';
    inputEl.style.height = 'auto';
    ask(q);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      formEl.requestSubmit();
    }
  });

  clearBtnEl.addEventListener('click', () => {
    history.length = 0;
    renderWelcome();
  });

  renderWelcome();

  return {
    ask,
    updateQuickPrompts,
  };
}
