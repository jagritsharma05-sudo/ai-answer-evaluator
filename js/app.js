import { initTheme } from './theme.js';
import { createKeyStore, generateJSON } from './gemini.js';
import {
  RUBRIC, DEFAULT_WEIGHTS, LABELS, weightedTotal, pickWinner, buildPrompt, normalizeEvaluation,
  heuristicEvaluate, highlightClaims, escapeHTML, toCSV, toJSON, wordCount,
} from './core.js';
import { DEMO_EXAMPLES } from './demo.js';

const $ = (s) => document.querySelector(s);
const keys = createKeyStore('ai-answer-evaluator');
const SAVED_KEY = 'ai-answer-evaluator:saved';
const DEMO_KEY = 'ai-answer-evaluator:demo';
const WEIGHTS_KEY = 'ai-answer-evaluator:weights';
const SAVED_LIMIT = 50;

const store = {
  get(k, fb) { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Could not save to browser storage'); } },
};

const state = {
  saved: store.get(SAVED_KEY, []),
  weights: { ...DEFAULT_WEIGHTS, ...store.get(WEIGHTS_KEY, {}) },
  current: null,
  activeExample: null,
  claimFilter: 'all',
};

const el = {
  form: $('#eval-form'), prompt: $('#prompt'), answerA: $('#answerA'), answerB: $('#answerB'), notes: $('#notes'),
  submit: $('#submit-btn'), formError: $('#form-error'), demoToggle: $('#demo-toggle'), examples: $('#examples'),
  chips: $('#example-chips'), keyNotice: $('#key-notice'), result: $('#result'), resultEmpty: $('#result-empty'),
  resultLoading: $('#result-loading'), sourceBadge: $('#source-badge'), exportCurrent: $('#export-current'),
  weightGrid: $('#weight-grid'), settings: $('#settings'), apiKey: $('#api-key'), model: $('#model'), toast: $('#toast'),
};

let toastTimer;
function toast(msg) {
  el.toast.textContent = msg; el.toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

/* ---------- Inputs ---------- */

function readInput() {
  return { prompt: el.prompt.value.trim(), answerA: el.answerA.value.trim(), answerB: el.answerB.value.trim(), notes: el.notes.value.trim() };
}
function fillInput(i) {
  el.prompt.value = i.prompt || ''; el.answerA.value = i.answerA || ''; el.answerB.value = i.answerB || ''; el.notes.value = i.notes || '';
  if (i.notes) el.notes.closest('details').open = true;
  updateCounts();
}
function updateCounts() {
  $('#countA').textContent = `${wordCount(el.answerA.value)} words`;
  $('#countB').textContent = `${wordCount(el.answerB.value)} words`;
}
[el.prompt, el.answerA, el.answerB].forEach((t) => t.addEventListener('input', () => { updateCounts(); setActiveExample(null); }));
function showError(m) { el.formError.textContent = m; el.formError.hidden = !m; }

$('#swap-btn').addEventListener('click', () => {
  [el.answerA.value, el.answerB.value] = [el.answerB.value, el.answerA.value];
  updateCounts(); setActiveExample(null); toast('Swapped A and B');
});
$('#clear-btn').addEventListener('click', () => { fillInput({}); setActiveExample(null); showError(''); });

/* ---------- Weights ---------- */

function renderWeights() {
  el.weightGrid.innerHTML = RUBRIC.map((r) => `<div>
    <label for="w-${r.id}"><span>${r.label}</span><span id="wv-${r.id}">${state.weights[r.id]}</span></label>
    <input type="range" id="w-${r.id}" min="0" max="60" step="5" value="${state.weights[r.id]}" data-w="${r.id}">
  </div>`).join('');
  updateWeightSum();
}
function updateWeightSum() {
  const sum = Object.values(state.weights).reduce((a, b) => a + Number(b), 0);
  $('#weight-sum').textContent = `Total ${sum} · normalised`;
}
el.weightGrid.addEventListener('input', (e) => {
  const id = e.target.dataset.w; if (!id) return;
  state.weights[id] = Number(e.target.value);
  $(`#wv-${id}`).textContent = e.target.value;
  updateWeightSum(); store.set(WEIGHTS_KEY, state.weights);
  if (state.current) { state.current.weights = { ...state.weights }; renderResult(state.current); }
});
$('#reset-weights').addEventListener('click', () => {
  state.weights = { ...DEFAULT_WEIGHTS }; store.set(WEIGHTS_KEY, state.weights); renderWeights();
  if (state.current) { state.current.weights = { ...state.weights }; renderResult(state.current); }
});

$('#rubric-table').innerHTML = `<thead><tr><th>Criterion</th><th>Default weight</th><th>1 — poor</th><th>3 — mixed</th><th>5 — excellent</th></tr></thead><tbody>${
  RUBRIC.map((r) => `<tr><td><strong>${r.label}</strong><div class="reason">${r.question}</div></td><td>${r.weight}%</td><td>${r.levels[1]}</td><td>${r.levels[3]}</td><td>${r.levels[5]}</td></tr>`).join('')}</tbody>`;
$('#rubric-btn').addEventListener('click', () => $('#rubric-dialog').showModal());

/* ---------- Demo mode ---------- */

const isDemo = () => el.demoToggle.checked;
function setActiveExample(id) {
  state.activeExample = id;
  el.chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
}
function renderModeUI() {
  el.examples.hidden = !isDemo();
  el.keyNotice.hidden = isDemo() || Boolean(keys.getKey());
  el.submit.textContent = isDemo() ? 'Evaluate answers (demo)' : 'Evaluate answers';
}
el.chips.innerHTML = DEMO_EXAMPLES.map((x) => `<button class="btn btn-sm chip" type="button" data-id="${x.id}" aria-pressed="false">${escapeHTML(x.title)}</button>`).join('');
el.chips.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]'); if (!b) return;
  const ex = DEMO_EXAMPLES.find((x) => x.id === b.dataset.id);
  fillInput(ex.input); setActiveExample(ex.id);
});
el.demoToggle.addEventListener('change', () => { store.set(DEMO_KEY, isDemo()); renderModeUI(); });

/* ---------- Evaluate ---------- */

async function evaluate(input) {
  if (isDemo()) {
    await new Promise((r) => setTimeout(r, 450));
    const ex = DEMO_EXAMPLES.find((x) => x.id === state.activeExample);
    if (ex) return { result: normalizeEvaluation(ex.result), source: 'Demo · example' };
    return { result: heuristicEvaluate(input, state.weights), source: 'Demo · rule-based' };
  }
  const raw = await generateJSON({ apiKey: keys.getKey(), model: keys.getModel(), parts: [{ text: buildPrompt(input) }], temperature: 0.2 });
  return { result: normalizeEvaluation(raw), source: `Gemini · ${keys.getModel()}` };
}

el.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = readInput();
  if (!input.prompt || !input.answerA || !input.answerB) return showError('Add the prompt and both answers.');
  if (!isDemo() && !keys.getKey()) { showError('Add your Gemini API key in Settings, or switch on Demo mode.'); return openSettings(); }
  showError(''); el.submit.disabled = true;
  el.result.hidden = true; el.resultEmpty.hidden = true; el.resultLoading.hidden = false; el.sourceBadge.hidden = true; el.exportCurrent.hidden = true;
  try {
    const { result, source } = await evaluate(input);
    const rec = { id: `ev-${Date.now().toString(36)}`, createdAt: new Date().toISOString(), source, weights: { ...state.weights }, input, result };
    state.current = rec;
    state.saved = [rec, ...state.saved.filter((s) => s.id !== rec.id)].slice(0, SAVED_LIMIT);
    store.set(SAVED_KEY, state.saved);
    state.claimFilter = 'all';
    renderResult(rec); renderSaved();
  } catch (err) {
    el.resultEmpty.hidden = false; showError(err.message || 'Something went wrong.');
  } finally {
    el.submit.disabled = false; el.resultLoading.hidden = true;
  }
});

function dots(n) { return `<span class="dots" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`; }

function renderResult(rec) {
  const { result, input, weights } = rec;
  const totals = { A: weightedTotal(result.answers.A.scores, weights), B: weightedTotal(result.answers.B.scores, weights) };
  const rubricWinner = pickWinner(totals.A, totals.B);
  const verdict = result.winner || rubricWinner;
  el.sourceBadge.textContent = rec.source;
  el.sourceBadge.className = `badge ${rec.source.startsWith('Gemini') ? 'badge-accent' : ''}`;
  el.sourceBadge.hidden = false; el.exportCurrent.hidden = false;

  const rows = RUBRIC.map((r) => {
    const a = result.answers.A.scores[r.id]; const b = result.answers.B.scores[r.id];
    const cell = (s, lab, other) => `<td class="col-${lab}">${dots(s.score)}<strong>${s.score}/5</strong>${s.score > other.score ? '<span class="badge badge-good better">better</span>' : ''}<div class="reason">${escapeHTML(s.reason)}</div></td>`;
    return `<tr><td>${r.label}<small>weight ${weights[r.id]}</small></td>${cell(a, 'A', b)}${cell(b, 'B', a)}</tr>`;
  }).join('');

  const claims = result.claims.map((c, i) => ({ ...c, i }));
  const shown = claims.filter((c) => state.claimFilter === 'all' || c.answer === state.claimFilter);
  const riskOrder = { high: 0, medium: 1, low: 2 };
  shown.sort((x, y) => riskOrder[x.risk] - riskOrder[y.risk]);
  const riskBadge = { high: 'bad', medium: 'warn', low: 'good' };
  const claimsHTML = claims.length ? `<ul class="claims">${shown.map((c) => `<li class="claim-item">
      <span><span class="pill pill-${c.answer.toLowerCase()}">${c.answer}</span></span>
      <div><span class="badge badge-${riskBadge[c.risk]}">${c.risk} risk</span> <q>${escapeHTML(c.quote)}</q></div>
      <p class="reason">${escapeHTML(c.reason || 'Verify before relying on this.')}</p></li>`).join('')}</ul>`
    : '<p class="muted small" style="margin-bottom:20px">No factual claims flagged. Nothing in either answer needs outside verification.</p>';

  const winnerLabel = verdict === 'tie' ? 'Tie' : `Answer ${verdict}`;
  el.result.innerHTML = `
    <div class="verdict">
      <div class="winner-tile"><div class="label">Better answer</div><div class="who ${verdict}">${winnerLabel}</div></div>
      <div>
        <div class="totals">${LABELS.map((l) => `<div class="total-row ${l}"><span class="pill pill-${l.toLowerCase()}">${l}</span><div class="meter"><span style="width:${totals[l]}%"></span></div><span>${totals[l]}</span></div>`).join('')}</div>
        <p>${escapeHTML(result.rationale || '')}</p>
        ${result.winner && result.winner !== rubricWinner ? `<p class="notice disagree small">With your current weights the rubric totals point to <strong>${rubricWinner === 'tie' ? 'a tie' : 'Answer ' + rubricWinner}</strong>, while the evaluator picked <strong>${result.winner === 'tie' ? 'a tie' : 'Answer ' + result.winner}</strong>. Worth a second look.</p>` : ''}
      </div>
    </div>
    <div class="section-title">Rubric scores</div>
    <div class="table-wrap"><table class="score-table"><thead><tr><th>Criterion</th><th><span class="pill pill-a">A</span> Answer A</th><th><span class="pill pill-b">B</span> Answer B</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="claims-head"><div class="section-title">Claims to check <span class="badge">${claims.length}</span></div><span class="spacer"></span>
      ${claims.length ? ['all', 'A', 'B'].map((f) => `<button class="btn btn-sm chip" type="button" data-filter="${f}" aria-pressed="${state.claimFilter === f}">${f === 'all' ? 'All' : 'Answer ' + f}</button>`).join('') : ''}</div>
    ${claimsHTML}
    <div class="section-title">Answers with claims highlighted</div>
    <div class="grid-2">${LABELS.map((l) => `<div class="answer-view"><h3><span class="pill pill-${l.toLowerCase()}">${l}</span> Answer ${l}</h3>${highlightClaims(input['answer' + l], claims.filter((c) => c.answer === l))}</div>`).join('')}</div>`;

  el.result.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => { state.claimFilter = b.dataset.filter; renderResult(rec); }));
  el.result.querySelectorAll('mark.claim').forEach((m) => { const c = claims[Number(m.dataset.claim)]; if (c) m.title = `${c.risk} risk: ${c.reason}`; });
  el.resultEmpty.hidden = true; el.result.hidden = false;
}

el.exportCurrent.addEventListener('click', (e) => {
  const kind = e.target.closest('[data-export]')?.dataset.export; if (!kind || !state.current) return;
  if (kind === 'csv') download(`evaluation-${stamp()}.csv`, toCSV([state.current]), 'text/csv');
  else download(`evaluation-${stamp()}.json`, toJSON([state.current]), 'application/json');
});

/* ---------- Saved ---------- */

function renderSaved() {
  const list = state.saved;
  $('#saved-count').textContent = list.length;
  $('#saved-empty').hidden = list.length > 0;
  $('#saved-actions').hidden = list.length === 0;
  $('#saved-list').innerHTML = list.map((s) => {
    const tA = weightedTotal(s.result.answers.A.scores, s.weights); const tB = weightedTotal(s.result.answers.B.scores, s.weights);
    const w = s.result.winner || pickWinner(tA, tB);
    const date = new Date(s.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    return `<li class="saved-item"><button class="saved-open" type="button" data-open="${s.id}">
      <span class="badge ${w === 'tie' ? '' : 'badge-accent'}">${w === 'tie' ? 'Tie' : 'Winner ' + w}</span>
      <span class="saved-main"><span class="title">${escapeHTML(s.input.prompt)}</span><span class="meta">${escapeHTML(date)} · A ${tA} vs B ${tB} · ${escapeHTML(s.source)}</span></span></button>
      <button class="btn btn-sm btn-ghost" type="button" data-delete="${s.id}" aria-label="Delete evaluation">✕</button></li>`;
  }).join('');
}
$('#saved-list').addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]'); const del = e.target.closest('[data-delete]');
  if (open) {
    const rec = state.saved.find((s) => s.id === open.dataset.open);
    state.current = rec; state.claimFilter = 'all'; fillInput(rec.input); setActiveExample(null); renderResult(rec);
    $('#result-title').scrollIntoView({ behavior: 'smooth' });
  } else if (del) {
    state.saved = state.saved.filter((s) => s.id !== del.dataset.delete); store.set(SAVED_KEY, state.saved); renderSaved();
  }
});
$('#export-all-csv').addEventListener('click', () => download(`evaluations-${stamp()}.csv`, toCSV(state.saved), 'text/csv'));
$('#export-all-json').addEventListener('click', () => download(`evaluations-${stamp()}.json`, toJSON(state.saved), 'application/json'));
$('#saved-clear').addEventListener('click', () => {
  if (!confirm('Delete all saved evaluations from this browser?')) return;
  state.saved = []; store.set(SAVED_KEY, []); renderSaved();
});

/* ---------- Settings ---------- */

function openSettings() { el.apiKey.value = keys.getKey(); el.model.value = keys.getModel(); el.settings.showModal(); }
$('#settings-btn').addEventListener('click', openSettings);
$('#notice-settings').addEventListener('click', openSettings);
$('#reveal-key').addEventListener('click', (e) => {
  const show = el.apiKey.type === 'password'; el.apiKey.type = show ? 'text' : 'password'; e.currentTarget.textContent = show ? 'Hide' : 'Show';
});
$('#forget-key').addEventListener('click', () => { keys.clearKey(); el.apiKey.value = ''; toast('Key removed from this browser'); renderModeUI(); });
el.settings.addEventListener('close', () => {
  if (el.settings.returnValue !== 'save') return;
  keys.setKey(el.apiKey.value); keys.setModel(el.model.value);
  if (keys.getKey()) { el.demoToggle.checked = false; store.set(DEMO_KEY, false); }
  renderModeUI(); toast(keys.getKey() ? 'Saved. Demo mode is off.' : 'Settings saved');
});

/* ---------- Init ---------- */

initTheme($('#theme-btn'));
el.demoToggle.checked = store.get(DEMO_KEY, null) ?? !keys.getKey();
renderModeUI(); renderWeights(); renderSaved(); updateCounts();
if (isDemo()) { fillInput(DEMO_EXAMPLES[0].input); setActiveExample(DEMO_EXAMPLES[0].id); }
