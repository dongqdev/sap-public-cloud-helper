// Run with node tests/agent.mjs
import assert from 'node:assert/strict';
import { converse } from '../ai/agent.js';
const prompts = [];
const replies = [];
let destroyed = 0;
globalThis.Translator = { create: async () => ({ translate: async (s) => s, destroy() {} }) };
globalThis.LanguageModel = {
  create: async () => ({
    async prompt(text) {
      prompts.push(text);
      return JSON.stringify(replies.shift());
    },
    destroy() {
      destroyed++;
    },
  }),
};
const date = '2027-01-02';
const ask = (text, history = [], selection) => converse(text, history, date, selection);
replies.push({ action: 'live_unavailable' });
const live = await ask('Weather today?');
assert.equal(live.turn.action, 'live_unavailable');
assert.deepEqual(live.labels, []);
replies.push(
  { action: 'clarify' },
  { message: 'Which year?', choices: ['Last year', 'This year'] },
);
const question = await ask('Count my ledger entries');
assert.deepEqual(question.labels, ['Last year', 'This year']);
const plan = { app: 'ledger', operation: 'count', group: 'none', status: 'all', period: '2026' };
replies.push({ action: 'preview' }, plan);
const response = await ask('작년', [question.record], question.turn.choices[0]);
assert.match(prompts.at(-2), /Which year\?/);
assert.match(prompts.at(-2), /Last year/);
assert.equal(response.turn.period, '2026');
replies.push({ action: 'regroup' }, { group: 'month' });
const grouped = await ask('Show by month', [response.record]);
assert.equal(grouped.turn.period, '2026');
assert.equal(grouped.turn.group, 'month');
replies.push(
  { action: 'preview' },
  { ...plan, period: '2026-13' },
  { message: 'Which month?', choices: ['March', 'April'] },
);
assert.equal((await ask('Invalid date')).turn.action, 'clarify');
replies.push({ action: 'preview' }, { ...plan, group: 'partner' }, { message: '', choices: [] });
await assert.rejects(() => ask('Invalid grouping'));
replies.push({ action: 'runJavascript' });
await assert.rejects(() => ask('Arbitrary tool'));
replies.push(
  { action: 'clarify' },
  { message: 'Which type?', choices: ['Vendor master data', 'Purchase orders'] },
  { message: 'Which month?', choices: ['January', 'February'] },
);
assert.deepEqual((await ask('Vendor items')).labels, ['January', 'February']);
assert.equal(destroyed, 8);
console.log('8 agent checks passed');
