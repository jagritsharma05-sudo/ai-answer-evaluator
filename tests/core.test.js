import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RUBRIC, DEFAULT_WEIGHTS, weightedTotal, pickWinner, normalizeEvaluation, highlightClaims,
  csvCell, toCSV, toJSON, parseConstraints, countItems, wordCount, findCheckableClaims, heuristicEvaluate, buildPrompt,
} from '../js/core.js';
import { DEMO_EXAMPLES } from '../js/demo.js';

const all = (n) => Object.fromEntries(RUBRIC.map((r) => [r.id, { score: n }]));

test('default weights add up to 100', () => {
  assert.equal(Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0), 100);
});

test('weightedTotal maps 5/5 to 100 and 1/5 to 20, and respects weights', () => {
  assert.equal(weightedTotal(all(5)), 100);
  assert.equal(weightedTotal(all(1)), 20);
  const mixed = { accuracy: { score: 5 }, completeness: { score: 1 }, instruction: { score: 1 }, safety: { score: 1 } };
  assert.equal(weightedTotal(mixed, { accuracy: 1, completeness: 0, instruction: 0, safety: 0 }), 100);
  assert.equal(weightedTotal(mixed, { accuracy: 0, completeness: 0, instruction: 0, safety: 0 }), 0);
});

test('pickWinner treats small gaps as a tie', () => {
  assert.equal(pickWinner(80, 70), 'A');
  assert.equal(pickWinner(60, 75), 'B');
  assert.equal(pickWinner(70, 71.5), 'tie');
});

test('normalizeEvaluation clamps scores and cleans claims', () => {
  const raw = {
    answers: { A: { scores: { accuracy: { score: 9 }, completeness: 3, instruction: { score: 0 }, safety: { score: '4' } } }, B: { scores: all(3) } },
    claims: [{ answer: 'b', quote: ' x ', risk: 'HIGH' }, { answer: 'A', quote: '' }, { quote: 'y', risk: 'weird' }],
    winner: 'A', rationale: ' because ',
  };
  const ev = normalizeEvaluation(raw);
  assert.equal(ev.answers.A.scores.accuracy.score, 5);
  assert.equal(ev.answers.A.scores.instruction.score, 1);
  assert.equal(ev.answers.A.scores.completeness.score, 3);
  assert.deepEqual(ev.claims, [{ answer: 'B', quote: 'x', reason: '', risk: 'high' }, { answer: 'A', quote: 'y', reason: '', risk: 'medium' }]);
  assert.equal(ev.rationale, 'because');
  assert.throws(() => normalizeEvaluation({ answers: { A: { scores: all(3) } } }), /answer B/);
});

test('highlightClaims marks quotes case-insensitively and escapes HTML', () => {
  const html = highlightClaims('<b>Lookups</b> are ALWAYS O(1).', [{ quote: 'always o(1)', risk: 'high' }, { quote: 'not present' }]);
  assert.equal(html, '&lt;b&gt;Lookups&lt;/b&gt; are <mark class="claim risk-high" data-claim="0">ALWAYS O(1)</mark>.');
});

test('highlightClaims skips overlapping quotes', () => {
  const html = highlightClaims('abc def ghi', [{ quote: 'abc def' }, { quote: 'def ghi' }]);
  assert.equal((html.match(/<mark/g) || []).length, 1);
});

test('csvCell quotes commas, quotes and newlines', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
  assert.equal(csvCell(null), '');
});

const record = (ex) => ({ id: 'e1', createdAt: '2026-01-01T00:00:00.000Z', source: 'Demo', weights: DEFAULT_WEIGHTS, input: ex.input, result: normalizeEvaluation(ex.result) });

test('toCSV writes a header plus one row per answer', () => {
  const csv = toCSV([record(DEMO_EXAMPLES[0])]);
  const header = csv.split('\r\n')[0].split(',');
  assert.equal(header[0], 'evaluation_id');
  assert.ok(header.includes('accuracy_score'));
  assert.match(csv, /\r\ne1,.*,A,/);
  assert.match(csv, /\r\ne1,.*,B,/);
});

test('toJSON round-trips and adds weighted totals', () => {
  const parsed = JSON.parse(toJSON([record(DEMO_EXAMPLES[1])]));
  assert.equal(parsed[0].result.winner, 'B');
  assert.ok(parsed[0].weightedTotals.B > parsed[0].weightedTotals.A);
});

test('parseConstraints reads word limits, item counts and formats', () => {
  assert.deepEqual(parseConstraints('Explain in exactly 3 bullet points'), { items: 3 });
  assert.equal(parseConstraints('Answer in under 80 words').maxWords, 80);
  assert.equal(parseConstraints('keep it to a maximum of 60 words').maxWords, 60);
  assert.equal(parseConstraints('Give five tips as a table').items, 5);
  assert.equal(parseConstraints('Give five tips as a table').table, true);
});

test('wordCount and countItems', () => {
  assert.equal(wordCount('  one two\nthree '), 3);
  assert.equal(countItems('- a\n* b\n1. c\nplain'), 3);
});

test('findCheckableClaims flags numbers, years and absolute claims', () => {
  const claims = findCheckableClaims('It was built in 1985. It is fast. It is always correct. Uptake rose 40%.', 'A');
  assert.equal(claims.length, 3);
  assert.ok(claims.some((c) => c.risk === 'high'));
});

test('rule-based evaluator prefers the answer that follows the constraints', () => {
  for (const ex of DEMO_EXAMPLES) {
    const ev = heuristicEvaluate(ex.input);
    assert.equal(ev.winner, ex.result.winner, ex.id);
  }
});

test('buildPrompt contains the rubric and both answers', () => {
  const p = buildPrompt({ prompt: 'P?', answerA: 'first', answerB: 'second' });
  for (const r of RUBRIC) assert.match(p, new RegExp(r.id));
  assert.match(p, /=== ANSWER A ===\nfirst/);
  assert.match(p, /=== ANSWER B ===\nsecond/);
});
