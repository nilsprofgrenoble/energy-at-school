import test from 'node:test';
import assert from 'node:assert/strict';
import { analyserQuestion, analyserBilan, texteBilan } from './analyse.js';
import { QUESTIONS } from './questions.js';

const q = { bonne: 1, choix: ['a', 'b', 'c', 'd'] };

test('conception erronée : une mauvaise réponse choisie avec assurance', () => {
  const r = analyserQuestion(q, { n: 20, rep: [10, 5, 3, 2], sur: [8, 4, 1, 0] });
  assert.equal(r.categorie, 'conception');
  assert.equal(r.fausse.indice, 0);
});
test('manque : réponses dispersées, peu sûres', () => {
  const r = analyserQuestion(q, { n: 20, rep: [5, 6, 5, 4], sur: [1, 2, 1, 0] });
  assert.equal(r.categorie, 'manque');
});
test('manque : bonne réponse majoritaire mais la moitié « pas sûre »', () => {
  const r = analyserQuestion(q, { n: 20, rep: [2, 16, 1, 1], sur: [1, 5, 0, 0] });
  assert.equal(r.categorie, 'manque');
});
test('acquis et partiel', () => {
  assert.equal(analyserQuestion(q, { n: 20, rep: [2, 16, 1, 1], sur: [1, 14, 1, 0] }).categorie, 'acquis');
  assert.equal(analyserQuestion(q, { n: 20, rep: [4, 12, 2, 2], sur: [3, 9, 1, 1] }).categorie, 'partiel');
});
test('sans réponse', () => {
  assert.equal(analyserQuestion(q, { n: 0, rep: [0, 0, 0, 0], sur: [0, 0, 0, 0] }).categorie, 'vide');
});
test('bilan complet et texte', () => {
  const stats = QUESTIONS.map(x => ({ n: 10, rep: x.choix.map((_, i) => (i === x.bonne ? 8 : i === (x.bonne + 1) % x.choix.length ? 2 : 0)), sur: x.choix.map((_, i) => (i === x.bonne ? 7 : 1)) }));
  stats[3] = { n: 10, rep: [6, 0, 1, 3].map((v, i) => (i === 3 ? 3 : v)), sur: [5, 0, 0, 2] };   // éolienne : 60 % « une énergie renouvelable », sûrs
  const bilan = { classe: '2nde 3', nb_eleves: 10, cree_le: '2026-12-03T10:00:00Z', questions: QUESTIONS, stats, questions_classe: ['Pourquoi pas le solaire partout ?'] };
  const A = analyserBilan(bilan);
  assert.equal(A.conceptions.length, 1);
  assert.equal(A.conceptions[0].i, 3);
  const t = texteBilan(bilan);
  assert.match(t, /2nde 3/);
  assert.match(t, /Pourquoi pas le solaire/);
  assert.match(t, /une énergie renouvelable/);
});
test('jeu de questions : 10 questions valides, adossées à la conférence', () => {
  assert.equal(QUESTIONS.length, 10);
  assert.equal(new Set(QUESTIONS.map(x => x.id)).size, QUESTIONS.length);
  for (const x of QUESTIONS) {
    assert.ok(x.bonne >= 0 && x.bonne < x.choix.length, x.id);
    assert.ok(x.diapo && x.cible && x.explication && x.theme, x.id);
    assert.ok(x.enonce.length <= 400 && x.explication.length <= 800 && x.choix.every(c => c.length >= 1 && c.length <= 200), x.id);
  }
  const positions = new Set(QUESTIONS.map(x => x.bonne));
  assert.equal(positions.size, 4);                     // bonnes réponses réparties sur A, B, C et D
});
