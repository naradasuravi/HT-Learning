/**
 * Elegant KaTeX Math Renderer & Formula Card Component.
 * Safely escapes HTML, renders inline \( ... \) and display $$ ... $$ math via KaTeX,
 * and falls back cleanly to readable Unicode if KaTeX is offline.
 */

export function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderKatexExpr(expr, displayMode = false) {
  const clean = String(expr || '').trim();
  if (!clean) return '';
  if (typeof window !== 'undefined' && window.katex) {
    try {
      return window.katex.renderToString(clean, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch (_) {
      // Fallback below
    }
  }
  return displayMode
    ? `<div class="math-fallback"><code>${esc(clean)}</code></div>`
    : `<code class="math-inline-fallback">${esc(clean)}</code>`;
}

/**
 * Render prose containing \( ... \), \[ ... \], $$ ... $$, and lightweight **bold** / *italic* markdown.
 */
export function renderRichText(text) {
  if (!text) return '';
  const tokens = [];
  let src = String(text);

  // Extract display math $$...$$ and \[...\]
  src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
    const idx = tokens.length;
    tokens.push(renderKatexExpr(expr, true));
    return `@@MATH_${idx}@@`;
  });
  src = src.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => {
    const idx = tokens.length;
    tokens.push(renderKatexExpr(expr, true));
    return `@@MATH_${idx}@@`;
  });
  // Extract inline math \(...\)
  src = src.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) => {
    const idx = tokens.length;
    tokens.push(renderKatexExpr(expr, false));
    return `@@MATH_${idx}@@`;
  });

  // Escape HTML, then apply simple bold/code/linebreaks
  let safe = esc(src);
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  safe = safe.replace(/`([^`]+)`/g, '<code>$1</code>');
  safe = safe.replace(/\n/g, '<br />');

  // Re-inject rendered KaTeX tokens
  safe = safe.replace(/@@MATH_(\d+)@@/g, (_, i) => tokens[Number(i)] || '');
  return safe;
}

/**
 * Render a standalone mathematical equation (prefers LaTeX if present, else equation string).
 */
export function renderEquation(formula) {
  const latex = (formula.latex || '').trim();
  if (latex) {
    return renderKatexExpr(latex, true);
  }
  const eq = (formula.equation || '').trim();
  if (eq.includes('\\') || eq.includes('^') || eq.includes('_')) {
    return renderKatexExpr(eq, true);
  }
  return `<code>${esc(eq)}</code>`;
}

/**
 * Reusable Formula Card with Equation, Variable Definitions, SI Units, and Physical Assumptions.
 */
export function renderFormulaCard(f, { compact = false } = {}) {
  const vars = f.variables || [];
  const varRows = vars
    .map(
      (v) => `
      <tr>
        <td class="var-sym">${renderRichText(v.symbol)}</td>
        <td>${renderRichText(v.description)}</td>
        <td class="var-unit">${esc(v.units || '—')}</td>
      </tr>`
    )
    .join('');

  return `
    <article class="formula-card" data-formula-id="${esc(f.formulaId)}">
      <div class="formula-card-head">
        <div>
          <span class="badge badge-blue" style="margin-right:6px;">${esc(f.formulaId)}</span>
          <span class="formula-name">${renderRichText(f.name)}</span>
        </div>
        ${
          compact
            ? ''
            : `<button class="btn btn-sm" data-copy-latex="${esc(f.latex || f.equation)}" title="Copy LaTeX">Copy LaTeX</button>`
        }
      </div>
      <div class="formula-eq-box">
        ${renderEquation(f)}
      </div>
      <div class="formula-body">
        ${
          vars.length
            ? `
            <table class="var-grid" aria-label="Variable definitions and units">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Meaning / Physical Definition</th>
                  <th>SI Units</th>
                </tr>
              </thead>
              <tbody>${varRows}</tbody>
            </table>`
            : ''
        }
        ${
          f.assumptions
            ? `<div class="formula-assumption"><strong>Validity &amp; Assumptions:</strong> ${renderRichText(f.assumptions)}</div>`
            : ''
        }
      </div>
    </article>
  `;
}
