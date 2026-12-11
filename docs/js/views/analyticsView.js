/**
 * Learning Analytics Dashboard View
 * Tracks: Completed Concepts, Quiz Scores, Progress Percentage, Time Spent Learning,
 * Unit-by-Unit Mastery, Weak Concepts, and Recommended Next Concept.
 */

import { formatDuration } from '../analytics.js';
import { esc } from '../mathRenderer.js';

export function renderAnalyticsView(container, ctx) {
  const { kb, lookup, analytics, callbacks } = ctx;
  const summary = analytics.getSummary(kb);

  // Recommend first uncompleted concept in syllabus order
  let nextRecommended = null;
  for (const u of kb.units || []) {
    for (const c of u.concepts || []) {
      if (!analytics.isConceptCompleted(c.conceptId)) {
        nextRecommended = { unit: u, concept: c };
        break;
      }
    }
    if (nextRecommended) break;
  }

  container.innerHTML = `
    <div class="toolbar-card">
      <div>
        <h2 style="margin:0;font-family:var(--font-display);font-size:1.25rem;">Learning Analytics Dashboard</h2>
        <p style="margin:2px 0 0;font-size:0.82rem;color:var(--text-muted);">
          Real-time tracking of your Heat Transfer mastery, quiz performance, and study time.
        </p>
      </div>
      <div class="filter-group">
        ${
          nextRecommended
            ? `<button class="btn btn-sm btn-primary" id="btn-an-continue">Continue Concept ${esc(nextRecommended.concept.topicId)} →</button>`
            : `<span class="badge badge-green">Course 100% Completed!</span>`
        }
        <button class="btn btn-sm" id="btn-an-reset">Reset Progress</button>
      </div>
    </div>

    <!-- KPI CARDS -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Completed Concepts</div>
        <div class="kpi-value">${summary.completedCount} <span style="font-size:1rem;color:var(--text-muted);font-weight:600;">/ ${summary.totalConcepts}</span></div>
        <div class="kpi-sub">${summary.totalConcepts - summary.completedCount} remaining across 5 units</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Overall Progress</div>
        <div class="kpi-value" style="color:var(--accent);">${summary.progressPct}%</div>
        <div class="progress-track" style="margin-top:8px;"><div class="progress-fill" style="width:${summary.progressPct}%"></div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Average Quiz Score</div>
        <div class="kpi-value" style="color:var(--success);">${summary.avgQuizPct !== null ? summary.avgQuizPct + '%' : '—'}</div>
        <div class="kpi-sub">${summary.quizAttemptsCount} quiz session${summary.quizAttemptsCount === 1 ? '' : 's'} completed</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Time Spent Learning</div>
        <div class="kpi-value">${formatDuration(summary.timeSpentSeconds)}</div>
        <div class="kpi-sub">${summary.masteredPracticeCount} practice problem${summary.masteredPracticeCount === 1 ? '' : 's'} mastered</div>
      </div>
    </div>

    <!-- UNIT-BY-UNIT MASTERY -->
    <section class="card">
      <div class="card-header">
        <h3 class="section-heading"><span class="section-icon">📊</span> Unit-Wise Progress &amp; Quiz Accuracy</h3>
      </div>
      ${summary.perUnit.map((u) => `
        <div class="unit-bar-row">
          <div class="unit-bar-meta">
            <span>Unit ${u.unitNumber}: ${esc(u.unitTitle)}</span>
            <span style="display:flex;gap:10px;align-items:center;font-size:0.78rem;color:var(--text-muted);">
              <span>${u.completedConcepts}/${u.totalConcepts} concepts (${u.progressPct}%)</span>
              <span>·</span>
              <span>Quiz: ${u.quizAccuracy !== null ? u.quizAccuracy + '%' : '—'}</span>
              <span>·</span>
              <span>Time: ${formatDuration(u.timeSeconds)}</span>
            </span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${u.progressPct}%"></div></div>
        </div>
      `).join('')}
    </section>

    <!-- WEAK AREAS & RECOMMENDATIONS -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;">
      <section class="card" style="margin-bottom:0;">
        <div class="card-header">
          <h3 class="section-heading"><span class="section-icon">🎯</span> Areas to Strengthen</h3>
        </div>
        ${
          summary.weakConcepts.length
            ? `<div style="display:flex;flex-direction:column;gap:8px;">
                ${summary.weakConcepts.map((w) => {
                  const c = lookup.conceptById[w.conceptId];
                  return `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:8px;background:var(--bg-subtle);">
                      <div>
                        <div style="font-weight:600;font-size:0.86rem;">${esc(c ? `${c.topicId}: ${c.titlePlain}` : w.conceptId)}</div>
                        <div style="font-size:0.75rem;color:var(--text-muted);">Quiz accuracy: ${w.accuracy}% (${w.total} attempts)</div>
                      </div>
                      <button class="btn btn-sm btn-soft" data-an-open="${esc(w.conceptId)}">Review</button>
                    </div>
                  `;
                }).join('')}
              </div>`
            : `<p style="margin:0;font-size:0.86rem;color:var(--text-muted);">No weak areas flagged yet. Take a Quiz in <strong>Quiz Mode</strong> to identify concepts that need extra revision!</p>`
        }
      </section>

      <section class="card" style="margin-bottom:0;">
        <div class="card-header">
          <h3 class="section-heading"><span class="section-icon">🕒</span> Recent Quiz History</h3>
        </div>
        ${
          summary.recentAttempts.length
            ? `<div style="display:flex;flex-direction:column;gap:8px;">
                ${summary.recentAttempts.map((a) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:8px;background:var(--bg-subtle);font-size:0.83rem;">
                    <div>
                      <div style="font-weight:600;">${esc(a.scopeLabel)}</div>
                      <div style="font-size:0.73rem;color:var(--text-muted);">${new Date(a.timestamp).toLocaleString()}</div>
                    </div>
                    <span class="badge ${a.pct >= 75 ? 'badge-green' : a.pct >= 50 ? 'badge-amber' : 'badge-red'}">${a.score}/${a.total} (${a.pct}%)</span>
                  </div>
                `).join('')}
              </div>`
            : `<p style="margin:0;font-size:0.86rem;color:var(--text-muted);">No quiz sessions recorded yet. Start a Unit Quiz to track your accuracy over time.</p>`
        }
      </section>
    </div>
  `;

  container.querySelector('#btn-an-continue')?.addEventListener('click', () => {
    if (nextRecommended) callbacks.onSelectConcept(nextRecommended.concept.conceptId, 'study');
  });

  container.querySelector('#btn-an-reset')?.addEventListener('click', () => {
    if (confirm('Reset all Heat Transfer progress, quiz scores, and study time?')) {
      analytics.resetAll();
      callbacks.onProgressChange('Learning progress has been reset.');
    }
  });

  container.querySelectorAll('[data-an-open]').forEach((btn) => {
    btn.addEventListener('click', () => callbacks.onSelectConcept(btn.dataset.anOpen, 'study'));
  });
}
