/**
 * Learning Analytics & Local Persistence Engine (Multi-Subject Scoped).
 * Tracks:
 *  - Completed Concepts
 *  - Quiz Scores & Attempt History
 *  - Progress Percentage (overall & per unit)
 *  - Time Spent Learning (active study timer in seconds)
 *  - Practice Problems Reviewed / Mastered
 */

export class AnalyticsStore {
  constructor(subjectId = 'heat-transfer') {
    this.subjectId = subjectId;
    this.storageKey = `engilearn_analytics_v1_${subjectId}`;
    this.state = this._load();
    this._timerHandle = null;
    this._listeners = new Set();
  }

  _defaultState() {
    return {
      completedConcepts: [],
      masteredPracticeIds: [],
      quizAttempts: [], // { timestamp, scope, scopeLabel, score, total, pct, unitId, missedConceptIds }
      conceptQuizStats: {}, // conceptId -> { correct, total }
      timeSpentSeconds: 0,
      timeByUnit: {}, // unitId -> seconds
      lastConceptId: null,
      lastVisitedAt: null,
    };
  }

  _load() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return this._defaultState();
      return { ...this._defaultState(), ...JSON.parse(raw) };
    } catch (_) {
      return this._defaultState();
    }
  }

  _save() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state));
    } catch (_) {
      // ignore storage quota errors
    }
    for (const cb of this._listeners) cb(this.state);
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  startTimer(getCurrentUnitId) {
    if (this._timerHandle) clearInterval(this._timerHandle);
    this._timerHandle = setInterval(() => {
      if (document.hidden) return;
      this.state.timeSpentSeconds += 5;
      const uid = typeof getCurrentUnitId === 'function' ? getCurrentUnitId() : null;
      if (uid) {
        this.state.timeByUnit[uid] = (this.state.timeByUnit[uid] || 0) + 5;
      }
      this._save();
    }, 5000);
  }

  stopTimer() {
    if (this._timerHandle) {
      clearInterval(this._timerHandle);
      this._timerHandle = null;
    }
  }

  setLastConcept(conceptId) {
    this.state.lastConceptId = conceptId;
    this.state.lastVisitedAt = new Date().toISOString();
    this._save();
  }

  isConceptCompleted(conceptId) {
    return this.state.completedConcepts.includes(conceptId);
  }

  toggleConceptCompleted(conceptId) {
    const idx = this.state.completedConcepts.indexOf(conceptId);
    if (idx >= 0) {
      this.state.completedConcepts.splice(idx, 1);
    } else {
      this.state.completedConcepts.push(conceptId);
    }
    this._save();
    return this.isConceptCompleted(conceptId);
  }

  togglePracticeMastered(itemId) {
    const idx = this.state.masteredPracticeIds.indexOf(itemId);
    if (idx >= 0) {
      this.state.masteredPracticeIds.splice(idx, 1);
    } else {
      this.state.masteredPracticeIds.push(itemId);
    }
    this._save();
    return this.state.masteredPracticeIds.includes(itemId);
  }

  isPracticeMastered(itemId) {
    return this.state.masteredPracticeIds.includes(itemId);
  }

  recordMcqAnswer(conceptId, isCorrect) {
    if (!conceptId) return;
    if (!this.state.conceptQuizStats[conceptId]) {
      this.state.conceptQuizStats[conceptId] = { correct: 0, total: 0 };
    }
    this.state.conceptQuizStats[conceptId].total += 1;
    if (isCorrect) this.state.conceptQuizStats[conceptId].correct += 1;
    this._save();
  }

  recordQuizAttempt({ scope, scopeLabel, score, total, unitId = null, missedConceptIds = [] }) {
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    this.state.quizAttempts.unshift({
      timestamp: new Date().toISOString(),
      scope,
      scopeLabel,
      score,
      total,
      pct,
      unitId,
      missedConceptIds,
    });
    if (this.state.quizAttempts.length > 40) {
      this.state.quizAttempts.length = 40;
    }
    this._save();
  }

  getSummary(kb) {
    const units = kb?.units || [];
    const totalConcepts = units.reduce((acc, u) => acc + (u.concepts?.length || 0), 0);
    const completedCount = this.state.completedConcepts.length;
    const progressPct = totalConcepts ? Math.round((completedCount / totalConcepts) * 100) : 0;

    const attempts = this.state.quizAttempts || [];
    const totalQuizQ = attempts.reduce((acc, a) => acc + a.total, 0);
    const totalQuizCorrect = attempts.reduce((acc, a) => acc + a.score, 0);
    const avgQuizPct = totalQuizQ > 0 ? Math.round((totalQuizCorrect / totalQuizQ) * 100) : null;

    const perUnit = units.map((u) => {
      const cids = (u.concepts || []).map((c) => c.conceptId);
      const done = cids.filter((id) => this.state.completedConcepts.includes(id)).length;
      const pct = cids.length ? Math.round((done / cids.length) * 100) : 0;
      const uQuizStats = cids.reduce(
        (acc, cid) => {
          const st = this.state.conceptQuizStats[cid];
          if (st) {
            acc.correct += st.correct;
            acc.total += st.total;
          }
          return acc;
        },
        { correct: 0, total: 0 }
      );
      return {
        unitId: u.unitId,
        unitNumber: u.unitNumber,
        unitTitle: u.unitTitle,
        totalConcepts: cids.length,
        completedConcepts: done,
        progressPct: pct,
        quizAccuracy: uQuizStats.total > 0 ? Math.round((uQuizStats.correct / uQuizStats.total) * 100) : null,
        quizAnswered: uQuizStats.total,
        timeSeconds: this.state.timeByUnit[u.unitId] || 0,
      };
    });

    // Weak concepts (answered >= 2 MCQs with accuracy < 65%)
    const weakConcepts = Object.entries(this.state.conceptQuizStats)
      .filter(([, st]) => st.total >= 2 && st.correct / st.total < 0.65)
      .map(([cid, st]) => ({
        conceptId: cid,
        accuracy: Math.round((st.correct / st.total) * 100),
        total: st.total,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);

    return {
      totalConcepts,
      completedCount,
      progressPct,
      avgQuizPct,
      quizAttemptsCount: attempts.length,
      timeSpentSeconds: this.state.timeSpentSeconds,
      masteredPracticeCount: this.state.masteredPracticeIds.length,
      perUnit,
      weakConcepts,
      recentAttempts: attempts.slice(0, 8),
    };
  }

  resetAll() {
    this.state = this._defaultState();
    this._save();
  }
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM ? `${h}h ${remM}m` : `${h}h`;
}
