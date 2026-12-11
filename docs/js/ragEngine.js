/**
 * Browser-Side Grounded Concept-Wise RAG & AI Tutor Engine (Serverless / GitHub Pages Ready)
 *
 * Mirrors app/backend_rag.py with 100% client-side execution so the app works
 * offline and on static hosts (GitHub Pages, Netlify, Vercel) with zero backend server.
 *
 * Strict Grounding Policy:
 *  - Answers ONLY using retrieved chunks from the uploaded Heat Transfer HTML course content.
 *  - Never invents facts.
 *  - Returns exact fallback when topic is absent:
 *    "Topic not found in the available Heat Transfer course material."
 */

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'in', 'on', 'at', 'to', 'for', 'of', 'by', 'with', 'about', 'into',
  'from', 'as', 'or', 'and', 'but', 'if', 'then', 'than', 'that', 'this',
  'these', 'those', 'it', 'its', 'what', 'which', 'who', 'whom', 'where',
  'when', 'why', 'how', 'can', 'could', 'would', 'should', 'will', 'shall',
  'do', 'does', 'did', 'done', 'have', 'has', 'had', 'explain', 'define',
  'describe', 'tell', 'me', 'give', 'show', 'simple', 'terms', 'briefly',
  'short', 'note', 'notes', 'please', 'help', 'understand', 'meaning',
  'between', 'difference', 'differences', 'compare', 'comparison', 'vs',
  'versus', 'distinguish', 'formula', 'formulae', 'equation', 'example',
  'examples', 'problem', 'problems', 'concept', 'topic', 'unit', 'used',
  'use', 'using', 'find', 'calculate', 'derive', 'state', 'write',
]);

const SYNONYMS = {
  lmtd: ['log', 'mean', 'temperature', 'difference', 'logarithmic'],
  ntu: ['number', 'transfer', 'units', 'effectiveness'],
  chf: ['critical', 'heat', 'flux', 'burnout', 'zuber'],
  rcr: ['critical', 'radius', 'insulation'],
  bi: ['biot', 'number', 'lumped'],
  fo: ['fourier', 'number', 'heisler', 'transient'],
  re: ['reynolds', 'number', 'laminar', 'turbulent'],
  nu: ['nusselt', 'number', 'convection'],
  pr: ['prandtl', 'number', 'diffusivity'],
  gr: ['grashof', 'number', 'buoyancy', 'free', 'convection'],
  ra: ['rayleigh', 'number', 'free', 'convection'],
  fourier: ['conduction', 'law', 'gradient'],
  newton: ['cooling', 'convection', 'law'],
  stefan: ['boltzmann', 'radiation', 'blackbody'],
  diffusivity: ['alpha', 'thermal', 'conduction', 'transient'],
  conductivity: ['fourier', 'thermal', 'conduction'],
  emissivity: ['grey', 'gray', 'blackbody', 'radiation'],
  radiosity: ['irradiation', 'network', 'radiation'],
  fins: ['fin', 'extended', 'surface', 'efficiency', 'effectiveness'],
  fin: ['fins', 'extended', 'surface'],
  boiling: ['nucleate', 'film', 'pool', 'flow', 'nukiyama'],
  condensation: ['filmwise', 'dropwise', 'nusselt', 'condensate'],
  exchanger: ['exchangers', 'lmtd', 'ntu', 'fouling', 'parallel', 'counter'],
  exchangers: ['exchanger', 'lmtd', 'ntu', 'fouling'],
  grey: ['gray'],
  gray: ['grey'],
};

const TYPE_PRIOR = {
  concept_overview: 1.25,
  formula: 1.22,
  theory_section: 1.15,
  revision_note: 1.05,
  solved_example: 1.02,
  numerical_problem: 0.90,
  theory_question: 0.88,
  mcq: 0.86,
};

function plainMath(str) {
  if (!str) return '';
  return String(str)
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\\(|\\\)|\\\[|\\\]|\$\$/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeQuery(text) {
  const clean = plainMath(text).toLowerCase();
  const matches = clean.match(/[a-z0-9]+/g) || [];
  return matches.filter((w) => w.length >= 2);
}

function contentTokens(text) {
  return tokenizeQuery(text).filter((w) => !STOPWORDS.has(w));
}

export class BrowserRAGEngine {
  constructor(kb, chunks, subjectName = 'Heat Transfer') {
    this.kb = kb;
    this.chunks = chunks || [];
    this.subjectName = kb?.course?.courseTitle || subjectName;

    this.unitById = {};
    this.conceptById = {};
    this.theoryByConcept = {};
    this.formulaById = {};
    this.exampleById = {};
    this.revByConcept = {};

    this.docFreqs = new Map();
    this.docLens = [];
    this.docTfs = [];
    this.docPlains = [];
    this.docTitles = [];
    this.avgDl = 1.0;
    this.vocab = new Set();

    this._buildIndices();
  }

  _notFoundMsg() {
    return `Topic not found in the available ${this.subjectName} course material.`;
  }

  _buildIndices() {
    for (const u of this.kb.units || []) {
      this.unitById[u.unitId] = u;
      for (const c of u.concepts || []) this.conceptById[c.conceptId] = c;
      for (const th of u.theory || []) this.theoryByConcept[th.conceptId] = th;
      for (const f of u.formulae || []) this.formulaById[f.formulaId] = f;
      for (const ex of u.solvedExamples || []) this.exampleById[ex.exampleId] = ex;
      for (const rn of u.revisionNotes || []) {
        if (rn.conceptId) this.revByConcept[rn.conceptId] = rn;
      }
    }

    let totalLen = 0;
    for (const ch of this.chunks) {
      const plain = (ch.embeddingText || '').toLowerCase();
      const title = (ch.title || '').toLowerCase();
      const kws = (ch.keywords || []).join(' ').toLowerCase();
      const toks = tokenizeQuery(`${title} ${title} ${kws} ${plain}`);
      const tf = new Map();
      for (const w of toks) {
        tf.set(w, (tf.get(w) || 0) + 1);
      }
      this.docTfs.push(tf);
      this.docLens.push(toks.length);
      this.docPlains.push(plain);
      this.docTitles.push(title);
      totalLen += toks.length;
      for (const w of tf.keys()) {
        this.docFreqs.set(w, (this.docFreqs.get(w) || 0) + 1);
      }
    }

    this.avgDl = this.docLens.length ? totalLen / this.docLens.length : 1.0;
    this.vocab = new Set(this.docFreqs.keys());
  }

  retrieve(query, { topK = 8, unitId = null, conceptId = null, chunkTypes = null } = {}) {
    const qClean = plainMath(query).toLowerCase().trim();
    let qCore = contentTokens(qClean);
    if (!qCore.length) qCore = tokenizeQuery(qClean);

    if (!qCore.length) {
      return { hits: [], meta: { matchedCoreTokens: 0, totalCoreTokens: 0, coverage: 0, topScore: 0, coreTokens: [] } };
    }

    let matchedCore = 0;
    for (const w of qCore) {
      if (this.vocab.has(w) || (SYNONYMS[w] || []).some((s) => this.vocab.has(s))) {
        matchedCore += 1;
      } else if (w.length >= 5) {
        const stem = w.slice(0, 5);
        for (const v of this.vocab) {
          if (v.startsWith(stem)) {
            matchedCore += 1;
            break;
          }
        }
      }
    }
    const coverage = matchedCore / Math.max(1, qCore.length);

    const weightedTerms = new Map();
    for (const w of qCore) {
      weightedTerms.set(w, Math.max(weightedTerms.get(w) || 0, 1.0));
      for (const syn of SYNONYMS[w] || []) {
        if (!weightedTerms.has(syn)) weightedTerms.set(syn, 0.35);
      }
    }

    const bigrams = [];
    for (let i = 0; i < qCore.length - 1; i++) bigrams.push(`${qCore[i]} ${qCore[i + 1]}`);
    const fullPhrase = qCore.length >= 2 ? qCore.join(' ') : '';

    const nDocs = this.chunks.length;
    const k1 = 1.5;
    const b = 0.75;
    const typeSet = chunkTypes ? new Set(chunkTypes) : null;

    const scored = [];
    for (let idx = 0; idx < nDocs; idx++) {
      const ch = this.chunks[idx];
      if (unitId && ch.unitId !== unitId) continue;
      if (conceptId && ch.conceptId !== conceptId) continue;
      if (typeSet && !typeSet.has(ch.chunkType)) continue;

      const tf = this.docTfs[idx];
      const dl = this.docLens[idx];
      const plain = this.docPlains[idx];
      const title = this.docTitles[idx];

      let bm25 = 0;
      let exactHits = 0;
      for (const [term, weight] of weightedTerms.entries()) {
        let freq = tf.get(term) || 0;
        if (freq === 0 && term.length >= 5) {
          const stem = term.slice(0, 5);
          for (const [tok, cnt] of tf.entries()) {
            if (tok.startsWith(stem)) freq += cnt;
          }
        }
        if (freq > 0) {
          if (weight >= 1.0) exactHits += 1;
          const df = this.docFreqs.get(term) || 1;
          const idf = Math.log(1.0 + (nDocs - df + 0.5) / (df + 0.5));
          const denom = freq + k1 * (1.0 - b + (b * dl) / this.avgDl);
          bm25 += weight * idf * ((freq * (k1 + 1.0)) / denom);
        }
      }
      if (bm25 <= 0) continue;

      let phraseBoost = 0;
      if (fullPhrase && title.includes(fullPhrase)) phraseBoost += 7.0;
      else if (fullPhrase && plain.includes(fullPhrase)) phraseBoost += 4.5;
      for (const bg of bigrams) {
        if (title.includes(bg)) phraseBoost += 3.5;
        else if (plain.includes(bg)) phraseBoost += 1.8;
      }

      let titleHits = 0;
      for (const w of qCore) if (title.includes(w)) titleHits += 1;
      const titleBoost = 2.2 * titleHits;
      const termCov = exactHits / Math.max(1, qCore.length);
      const score = (bm25 + phraseBoost + titleBoost) * (0.55 + 0.45 * termCov) * (TYPE_PRIOR[ch.chunkType] || 1.0);
      scored.push({ score, chunk: ch });
    }

    scored.sort((a, b) => b.score - a.score);
    const hits = scored.slice(0, topK);
    return {
      hits,
      meta: {
        matchedCoreTokens: matchedCore,
        totalCoreTokens: qCore.length,
        coverage: Number(coverage.toFixed(3)),
        topScore: hits.length ? Number(hits[0].score.toFixed(3)) : 0,
        coreTokens: qCore,
      },
    };
  }

  smartSearch(query, limit = 12) {
    const { hits, meta } = this.retrieve(query, { topK: 24 });
    if (!hits.length || meta.coverage < 0.34 || meta.topScore < 3.2) {
      return {
        found: false,
        query,
        message: this._notFoundMsg(),
        topConcept: null,
        summary: '',
        formulae: [],
        examples: [],
        results: [],
      };
    }

    const conceptScores = {};
    hits.slice(0, 12).forEach((h, rank) => {
      const cid = h.chunk.conceptId;
      if (cid) conceptScores[cid] = (conceptScores[cid] || 0) + h.score / (1 + 0.25 * rank);
    });

    const topCid = Object.entries(conceptScores).sort((a, b) => b[1] - a[1])[0]?.[0] || hits[0].chunk.conceptId;
    const topC = topCid ? this.conceptById[topCid] : null;

    const formulaIds = [];
    for (const h of hits) {
      if (h.chunk.chunkType === 'formula' && !formulaIds.includes(h.chunk.entityId)) {
        formulaIds.push(h.chunk.entityId);
      }
    }
    if (topC) {
      for (const fid of topC.relationships?.formulaIds || []) {
        if (!formulaIds.includes(fid)) formulaIds.push(fid);
      }
    }

    const exampleIds = [];
    for (const h of hits) {
      if (h.chunk.chunkType === 'solved_example' && !exampleIds.includes(h.chunk.entityId)) {
        exampleIds.push(h.chunk.entityId);
      }
    }
    if (topC) {
      for (const eid of topC.relationships?.solvedExampleIds || []) {
        if (!exampleIds.includes(eid)) exampleIds.push(eid);
      }
    }

    const results = hits.slice(0, limit).map(({ score, chunk: ch }) => {
      const idx = (ch.embeddingText || '').indexOf('\n');
      const snippet = (idx >= 0 ? ch.embeddingText.slice(idx + 1) : ch.embeddingText || '').slice(0, 220).trim();
      return {
        chunkId: ch.chunkId,
        entityId: ch.entityId,
        chunkType: ch.chunkType,
        title: ch.title,
        unitId: ch.unitId,
        unitTitle: ch.unitTitle,
        conceptId: ch.conceptId,
        topicId: ch.topicId,
        conceptTitle: ch.conceptTitle,
        difficulty: ch.difficulty,
        score: Number(score.toFixed(2)),
        snippet,
      };
    });

    return {
      found: true,
      query,
      topConcept: topC
        ? {
            conceptId: topC.conceptId,
            topicId: topC.topicId,
            unitId: topC.unitId,
            unitTitle: this.unitById[topC.unitId]?.unitTitle || '',
            title: topC.title,
            difficulty: topC.difficulty,
            overview: topC.overview,
            keyConcepts: (topC.keyConcepts || []).slice(0, 6),
          }
        : null,
      summary: topC ? topC.overview : (hits[0].chunk.embeddingText || '').slice(0, 300),
      formulae: formulaIds.slice(0, 4).map((fid) => this.formulaById[fid]).filter(Boolean),
      examples: exampleIds
        .slice(0, 3)
        .map((eid) => this.exampleById[eid])
        .filter(Boolean)
        .map((ex) => ({
          exampleId: ex.exampleId,
          title: ex.title,
          conceptId: ex.conceptId,
          difficulty: ex.difficulty,
          finalAnswer: ex.solution?.finalAnswer || '',
        })),
      results,
    };
  }

  askTutor(question, { unitId = null, conceptId = null } = {}) {
    const qLow = String(question || '').toLowerCase().trim();
    let { hits, meta } = this.retrieve(question, { topK: 14, unitId, conceptId });

    if ((!hits.length || meta.topScore < 3.8) && (unitId || conceptId)) {
      ({ hits, meta } = this.retrieve(question, { topK: 14 }));
    }

    const minCov = meta.totalCoreTokens <= 2 ? 0.85 : meta.totalCoreTokens <= 4 ? 0.65 : 0.50;
    const minScore = meta.coverage < 1.0 ? 5.2 : 4.0;
    if (!hits.length || meta.coverage < minCov || meta.topScore < minScore) {
      return {
        grounded: false,
        question,
        answer: this._notFoundMsg(),
        summaryPoints: [],
        comparison: [],
        formulae: [],
        examPoints: [],
        relatedExamples: [],
        citations: [],
        topConcept: null,
      };
    }

    const conceptScores = {};
    hits.slice(0, 8).forEach((h, rank) => {
      const cid = h.chunk.conceptId;
      if (cid) conceptScores[cid] = (conceptScores[cid] || 0) + h.score / (1 + 0.3 * rank);
    });
    let topCid = Object.entries(conceptScores).sort((a, b) => b[1] - a[1])[0]?.[0] || hits[0].chunk.conceptId;
    let topC = topCid ? this.conceptById[topCid] : null;
    let topTh = topCid ? this.theoryByConcept[topCid] : null;
    let topRev = topCid ? this.revByConcept[topCid] : null;

    const isComparison = /\b(difference|differences|compare|comparison|distinguish|vs\.?|versus)\b/.test(qLow);
    const isFormulaQ = /\b(formula|formulae|equation|expression|relation|unit|units)\b/.test(qLow);
    const isExampleQ = /\b(example|numerical|solve|problem|calculate|worked)\b/.test(qLow);
    const coreToks = meta.coreTokens;

    // Extract grounded prose sentences
    const proseRes = this.retrieve(question, {
      topK: 6,
      unitId,
      conceptId,
      chunkTypes: ['theory_section', 'concept_overview', 'revision_note'],
    });
    const merged = [];
    const seenIds = new Set();
    for (const item of [...proseRes.hits, ...hits.slice(0, 10)]) {
      if (!seenIds.has(item.chunk.chunkId) && ['concept_overview', 'theory_section', 'revision_note', 'mcq'].includes(item.chunk.chunkType)) {
        seenIds.add(item.chunk.chunkId);
        merged.push(item);
      }
    }

    const candidates = [];
    const seenNorm = new Set();
    merged.slice(0, 10).forEach(({ score: sc, chunk: ch }, rank) => {
      let body = ch.displayText || '';
      if (ch.chunkType === 'concept_overview') {
        body = body.split('**Learning Objectives:**')[0];
      }
      const lines = body.split('\n').map((l) => l.replace(/^[ \t-]+/, '').trim()).filter(Boolean);
      for (const ln of lines) {
        if (
          ln.startsWith('|') || ln.startsWith('$$') || ln.startsWith('#') || ln.startsWith('`') ||
          ln.startsWith('*[Diagram') || ln.startsWith('[Diagram') || ln.startsWith('**Options') ||
          ln.startsWith('**Assumptions') || ln.startsWith('**Variables') || ln.startsWith('**Answer:') ||
          ln.startsWith('**MCQ') || ln.startsWith('**Key ') || ln.startsWith('**Engineering ') ||
          ln.startsWith('(A)') || ln.startsWith('(B)') || ln.startsWith('(C)') || ln.startsWith('(D)') ||
          ln.startsWith('Term:')
        ) {
          continue;
        }
        const cleanLn = ln.replace(/^\*\*[^*]+:\*\*\s*/, '').replace(/^\*\*([^*]+)\*\*/, '$1').trim();
        if (cleanLn.length < 32 || cleanLn.includes('`:')) continue;
        const sents = cleanLn.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/);
        for (const rawS of sents) {
          const s = rawS.trim();
          if (s.length < 30 || s.length > 360 || s.includes('[Diagram')) continue;
          if (/^(Define|Explain|List|State|Introduces|Covers|Analyses)\b/.test(s)) continue;
          const normK = s.toLowerCase().replace(/\W+/g, '').slice(0, 60);
          if (seenNorm.has(normK)) continue;
          seenNorm.add(normK);
          const sLow = plainMath(s).toLowerCase();
          const tokHits = coreToks.filter((w) => sLow.includes(w)).length;
          if (tokHits === 0) continue;
          let sentScore = tokHits * 4.5 + sc / (1 + 0.45 * rank);
          if (ch.chunkType === 'theory_section') sentScore += 5.5;
          else if (ch.chunkType === 'mcq') sentScore += 3.5;
          else if (ch.chunkType === 'concept_overview') sentScore += 1.5;
          if (/(is defined as|is the|refers to|states that|measures|occurs by|represents|describes|ratio of|proportional to|quantifies|governs|equals|heat conduction|conducts heat)/.test(sLow)) {
            sentScore += 3.5;
          }
          candidates.push({ score: sentScore, text: s });
        }
      }
    });
    candidates.sort((a, b) => b.score - a.score);
    const bestSents = candidates.slice(0, isFormulaQ ? 3 : 4).map((c) => c.text);

    // Comparison table extraction
    const comparison = [];
    if (isComparison) {
      const candCids = [];
      for (const h of hits.slice(0, 8)) {
        if (h.chunk.conceptId && !candCids.includes(h.chunk.conceptId)) candCids.push(h.chunk.conceptId);
      }
      for (const cid of candCids.slice(0, 4)) {
        const th = this.theoryByConcept[cid];
        if (!th) continue;
        for (const sec of th.detailedSections || []) {
          for (const tbl of sec.tables || []) {
            const hdrs = tbl.headers || [];
            const rows = tbl.rows || [];
            if (hdrs.length >= 2 && rows.length) {
              const tblText = `${hdrs.join(' ')} ${rows.map((r) => r.join(' ')).join(' ')}`.toLowerCase();
              const hitsInTbl = coreToks.filter((w) => tblText.includes(w)).length;
              if (hitsInTbl >= Math.min(2, coreToks.length)) {
                for (const r of rows.slice(0, 6)) {
                  if (r.length >= 2) {
                    const detail = r
                      .slice(1, hdrs.length)
                      .map((val, i) => (val ? `${hdrs[i + 1]}: ${val}` : ''))
                      .filter(Boolean)
                      .join(' | ');
                    comparison.push({ aspect: r[0], detail });
                  }
                }
                if (this.conceptById[cid]) {
                  topCid = cid;
                  topC = this.conceptById[cid];
                  topTh = th;
                  topRev = this.revByConcept[cid];
                }
                break;
              }
            }
          }
          if (comparison.length) break;
        }
        if (comparison.length) break;
      }
    }

    const answerText = bestSents.length
      ? bestSents.slice(0, 3).join(' ')
      : topC
      ? topC.overview
      : (hits[0].chunk.displayText || '').slice(0, 380);

    // Formulae
    const formulae = [];
    const seenFids = new Set();
    for (const h of hits.slice(0, 8)) {
      if (h.chunk.chunkType === 'formula' && !seenFids.has(h.chunk.entityId)) {
        const fobj = this.formulaById[h.chunk.entityId];
        if (fobj) {
          seenFids.add(fobj.formulaId);
          formulae.push(fobj);
        }
      }
    }
    if (!formulae.length && topC) {
      for (const fid of topC.relationships?.formulaIds || []) {
        const fobj = this.formulaById[fid];
        if (fobj && coreToks.some((w) => (fobj.plainText || '').toLowerCase().includes(w))) {
          seenFids.add(fid);
          formulae.push(fobj);
        }
      }
      if (!formulae.length && (topC.relationships?.formulaIds || []).length) {
        const first = this.formulaById[topC.relationships.formulaIds[0]];
        if (first) formulae.push(first);
      }
    }

    // Exam points
    const examPoints = [];
    if (topRev) {
      for (const item of (topRev.keyTakeaways || []).slice(0, 2)) examPoints.push(item);
      for (const item of (topRev.examTips || []).slice(0, 2)) {
        if (!examPoints.includes(item)) examPoints.push(item);
      }
      for (const item of (topRev.commonMistakes || []).slice(0, 1)) examPoints.push(`Avoid mistake: ${item}`);
    } else if (topC) {
      for (const item of (topC.examFocus?.importantDerivations || []).slice(0, 2)) examPoints.push(`Important derivation: ${item}`);
      for (const item of (topC.misconceptions || []).slice(0, 1)) examPoints.push(`Common misconception: ${item}`);
    }

    // Related solved examples
    const relatedExamples = [];
    const seenEids = new Set();
    for (const h of hits.slice(0, 8)) {
      if (h.chunk.chunkType === 'solved_example' && !seenEids.has(h.chunk.entityId)) {
        const ex = this.exampleById[h.chunk.entityId];
        if (ex) {
          seenEids.add(ex.exampleId);
          relatedExamples.push({
            exampleId: ex.exampleId,
            title: ex.title,
            conceptId: ex.conceptId,
            finalAnswer: ex.solution?.finalAnswer || '',
          });
        }
      }
    }
    if (!relatedExamples.length && topC) {
      for (const eid of (topC.relationships?.solvedExampleIds || []).slice(0, 2)) {
        const ex = this.exampleById[eid];
        if (ex) {
          relatedExamples.push({
            exampleId: ex.exampleId,
            title: ex.title,
            conceptId: ex.conceptId,
            finalAnswer: ex.solution?.finalAnswer || '',
          });
        }
      }
    }

    // Citations
    const citations = [];
    const seenCite = new Set();
    for (const { score: sc, chunk: ch } of hits.slice(0, 5)) {
      const k = `${ch.entityId}:${ch.chunkType}`;
      if (seenCite.has(k)) continue;
      seenCite.add(k);
      citations.push({
        chunkId: ch.chunkId,
        entityId: ch.entityId,
        chunkType: ch.chunkType,
        title: ch.title,
        unitId: ch.unitId,
        conceptId: ch.conceptId,
        topicId: ch.topicId,
        score: Number(sc.toFixed(2)),
      });
    }

    return {
      grounded: true,
      question,
      answer: answerText,
      summaryPoints: bestSents.slice(1, 4),
      comparison,
      formulae: formulae.slice(0, isFormulaQ ? 3 : 2),
      examPoints: examPoints.slice(0, 4),
      relatedExamples: relatedExamples.slice(0, isExampleQ ? 2 : 1),
      citations,
      topConcept: topC
        ? {
            conceptId: topC.conceptId,
            topicId: topC.topicId,
            unitId: topC.unitId,
            unitTitle: this.unitById[topC.unitId]?.unitTitle || '',
            title: topC.title,
          }
        : null,
    };
  }
}
