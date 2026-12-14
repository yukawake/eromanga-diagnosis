import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, scoreDiagnosis, filterWorks, mergeState, moveItem, dedupeWorks } from '../assets/logic.js';

test('scoring: all agree gives code and top tags', () => {
  const answers = Object.fromEntries(QUESTIONS.map(q => [q.id, 2]));
  const r = scoreDiagnosis(answers, ['同棲', 'お姉さん']);
  assert.equal(r.code.length, 8);
  assert.equal(r.axes.length, 8);
  assert.ok(r.topTags.includes('同棲'));
  assert.ok(r.typeName.includes('タイプ'));
});
test('scoring: neutral answers stay near 50', () => {
  const answers = Object.fromEntries(QUESTIONS.map(q => [q.id, 0]));
  const r = scoreDiagnosis(answers, []);
  assert.ok(r.axes.every(a => a.pct === 50));
});
test('NG: recommend filters NTR synonym in description, manual does not', () => {
  const works = [
    { id:'1', title:'甘い同棲', description:'彼女と同棲する話', tags:['同棲'] },
    { id:'2', title:'秘密', description:'彼女が他の男と関係を持つ', tags:[] },
  ];
  assert.deepEqual(filterWorks(works,{mode:'recommend',ng:['NTR']}).map(w=>w.id), ['1']);
  assert.deepEqual(filterWorks(works,{mode:'manual',ng:['NTR']}).map(w=>w.id), ['1','2']);
});
test('minors excluded in both modes', () => {
  const works = [{ id:'1', title:'女子高生の話', description:'', tags:[] },
                 { id:'2', title:'OLの話', description:'', tags:[] }];
  assert.deepEqual(filterWorks(works,{mode:'manual'}).map(w=>w.id), ['2']);
  assert.deepEqual(filterWorks(works,{mode:'recommend'}).map(w=>w.id), ['2']);
});
test('state merge restores saved screen, fills defaults', () => {
  const s = mergeState({ tab:'explore', searchQuery:'メイド', listPage:3, scrollY:420,
    quiz:{ answers:{q1:2} } });
  assert.equal(s.tab,'explore'); assert.equal(s.searchQuery,'メイド');
  assert.equal(s.listPage,3); assert.equal(s.scrollY,420);
  assert.equal(s.quiz.answers.q1,2); assert.equal(s.quiz.aiPref,'any');
  assert.equal(mergeState(null).tab,'home');
});
test('saved search reorder + dedupe', () => {
  assert.deepEqual(moveItem(['a','b','c'],0,1), ['b','a','c']);
  assert.deepEqual(moveItem(['a'],0,-1), ['a']);
  assert.equal(dedupeWorks([{title:'同じ 作品'},{title:'同じ作品'}]).length,1);
});
