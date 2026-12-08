#!/usr/bin/env node
/**
 * mock-gmail.js: runs the organizer against a fake Gmail, no Google account needed.
 *
 * gmail-organizer-kit
 * Shannon Eldridge-Kuehn, 2026-12-07
 *
 * Usage:  node tests/mock-gmail.js
 *
 * Loads src/Config.gs, src/Organizer.gs and src/Discover.gs into a sandbox with
 * fake GmailApp, ScriptApp and friends, then checks the paths that matter:
 * normal filing, people and starred mail left alone, Gmail rejecting batches,
 * a thread Gmail always refuses, running out of time, and dry run.
 * Handy after you change Organizer.gs. Rule queries are matched loosely
 * (by sender domain and category), so this tests the engine, not Gmail's search.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const SRC = path.join(__dirname, '..', 'src');

function makeSandbox({ failBulkCalls = 0, refuse = [], configOverride = {}, tuningOverride = {} } = {}) {
  let clock = 0;
  let bulkFailuresLeft = failBulkCalls;
  const refused = new Set(refuse);
  const logs = [];
  const triggers = [];
  const props = {};
  const labels = [{ name: 'Shopping/Amazon', threads: new Set() }];

  // 200 inbox threads: shopping, promotions, people, dev notifications, plus one starred.
  const mail = [];
  const add = (n, kind, from, category) => {
    for (let i = 0; i < n; i++) mail.push({ id: `${kind}${i}`, kind, from, category, inbox: true, starred: false });
  };
  add(100, 'amazon', 'Amazon.com <auto-confirm@amazon.com>', 'updates');
  add(40, 'promo', 'Deals <news@mail.example-shop.co.uk>', 'promotions');
  add(30, 'person', 'Pat <pat@gmail.com>', 'primary');
  add(30, 'github', 'GitHub <notifications@github.com>', 'updates');
  mail[0].starred = true;

  const matches = (t, q) => {
    if (/in:inbox/.test(q) && !t.inbox) return false;
    if (/-is:starred/.test(q) && t.starred) return false;
    const from = q.match(/from:\(?([^\s)]+)/);
    if (from && !t.from.includes('@' + from[1]) && !t.from.includes('.' + from[1])) return false;
    const cat = q.match(/category:(\w+)/);
    if (cat && t.category !== cat[1]) return false;
    return Boolean(from || cat) || q.trim() === 'in:inbox';
  };
  const wrapThread = t => ({
    getId: () => t.id,
    getFirstMessageSubject: () => `Subject ${t.id}`,
    moveToArchive() { if (refused.has(t.id)) throw new Error('Gmail operation not allowed.'); t.inbox = false; },
    _t: t,
  });
  const wrapLabel = l => ({
    getName: () => l.name,
    addToThreads: ts => ts.forEach(x => l.threads.add(x._t.id)),
    addToThread: x => { if (refused.has(x._t.id)) throw new Error('Gmail operation not allowed.'); l.threads.add(x._t.id); },
  });
  const newTrigger = handler => {
    const t = { handler, getHandlerFunction: () => handler };
    Object.assign(t, {
      timeBased: () => t, after: ms => (t.afterMs = ms, t), onWeekDay: d => (t.day = d, t),
      atHour: h => (t.hour = h, t), inTimezone: z => (t.tz = z, t), create: () => (triggers.push(t), t),
    });
    return t;
  };

  const sandbox = {
    GmailApp: {
      search(q, start, max) { clock += 300; return mail.filter(t => matches(t, q)).slice(start, start + max).map(wrapThread); },
      moveThreadsToArchive(ts) {
        clock += 500;
        if (bulkFailuresLeft > 0) { bulkFailuresLeft--; throw new Error('Gmail operation not allowed.'); }
        if (ts.some(x => refused.has(x._t.id))) throw new Error('Gmail operation not allowed.');
        ts.forEach(x => { x._t.inbox = false; });
      },
      getUserLabelByName: n => { const l = labels.find(x => x.name === n); return l ? wrapLabel(l) : null; },
      createLabel: n => { const l = { name: n, threads: new Set() }; labels.push(l); return wrapLabel(l); },
      getUserLabels: () => labels.map(wrapLabel),
      getMessagesForThreads: ts => ts.map(x => [{ getFrom: () => x._t.from }]),
    },
    ScriptApp: {
      WeekDay: { SUNDAY: 'SUNDAY' },
      newTrigger,
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); },
    },
    Session: { getScriptTimeZone: () => 'America/Chicago' },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; },
    }) },
    Utilities: { sleep: ms => { clock += ms; } },
    console: { log: m => logs.push(String(m)), warn: m => logs.push('WARN ' + m) },
    Date: { now: () => clock },
  };
  vm.createContext(sandbox);
  for (const f of ['Config.gs', 'Organizer.gs', 'Discover.gs']) {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), sandbox, { filename: f });
  }
  // Swap in test-sized rules and apply overrides.
  vm.runInContext(`
    RULES.length = 0;
    RULES.push({ name: 'Amazon', query: 'from:amazon.com', label: 'Shopping/Amazon' });
    RULES.push({ name: 'GitHub', query: 'from:github.com category:updates', label: 'Dev/GitHub' });
    CATCH_ALLS.length = 0;
    CATCH_ALLS.push({ name: 'Old promotions', query: 'category:promotions older_than:30d' });
  `, sandbox);
  Object.assign(vm.runInContext('SETTINGS', sandbox), configOverride);
  Object.assign(vm.runInContext('TUNING', sandbox), tuningOverride);

  return {
    run: fn => vm.runInContext(`${fn}()`, sandbox),
    inbox: kind => mail.filter(t => t.inbox && (!kind || t.kind === kind)).length,
    labelCount: name => (labels.find(l => l.name === name) || { threads: new Set() }).threads.size,
    triggers: () => triggers.map(t => t.handler + (t.afterMs ? `@${t.afterMs}ms` : '') + (t.day ? `@${t.day}` : '')),
    logs,
  };
}

const tests = {
  'files mail, leaves people and starred alone'() {
    const g = makeSandbox();
    g.run('organize');
    assert.strictEqual(g.inbox('amazon'), 1, 'only the starred Amazon thread stays');
    assert.strictEqual(g.inbox('person'), 30, 'mail from people stays');
    assert.strictEqual(g.inbox('promo'), 0);
    assert.strictEqual(g.inbox('github'), 0);
    assert.strictEqual(g.labelCount('Shopping/Amazon'), 99);
    assert.strictEqual(g.labelCount('Dev/GitHub'), 30, 'missing label gets created');
    assert.deepStrictEqual(g.triggers(), [], 'no leftover continuation after a clean run');
  },
  'setup installs one weekly trigger plus a kickoff'() {
    const g = makeSandbox();
    g.run('setup');
    assert.deepStrictEqual(g.triggers().sort(), ['continueOrganize@60000ms', 'organize@SUNDAY']);
  },
  'retries ride out a couple of rejected batches'() {
    const g = makeSandbox({ failBulkCalls: 2 });
    g.run('organize');
    assert.strictEqual(g.inbox(), 31);
    assert.ok(!g.logs.some(l => l.includes('fallback')), 'retries were enough');
  },
  'falls back to one at a time when bulk keeps failing'() {
    const g = makeSandbox({ failBulkCalls: 50 });
    g.run('organize');
    assert.strictEqual(g.inbox(), 31);
    assert.ok(g.logs.some(l => l.includes('one-at-a-time fallback')));
    assert.deepStrictEqual(g.triggers(), [], 'recovered batches do not trigger a retry run');
  },
  'skips a thread Gmail always refuses without stalling'() {
    const g = makeSandbox({ refuse: ['amazon5', 'amazon6'] });
    g.run('organize');
    assert.strictEqual(g.inbox('amazon'), 3, 'starred + two refused');
    assert.strictEqual(g.inbox('github'), 0, 'later rules still run');
    assert.ok(g.logs.some(l => l.includes('2 thread(s) skipped')));
  },
  'continues later when it runs out of time'() {
    const g = makeSandbox({ tuningOverride: { maxRuntimeMs: 3000 } });
    g.run('organize');
    assert.ok(g.inbox() > 31, 'stopped partway');
    assert.deepStrictEqual(g.triggers(), ['continueOrganize@60000ms']);
    g.run('continueOrganize');
    g.run('continueOrganize');
    g.run('continueOrganize');
    assert.strictEqual(g.inbox(), 31, 'finished across runs');
  },
  'dry run moves nothing'() {
    const g = makeSandbox({ configOverride: { dryRun: true } });
    g.run('organize');
    assert.strictEqual(g.inbox(), 200);
    assert.ok(g.logs.some(l => l.startsWith('Amazon -> Shopping/Amazon: 99')));
  },
  'suggestRules matches senders to existing labels'() {
    const g = makeSandbox();
    g.run('suggestRules');
    const out = g.logs.join('\n');
    assert.ok(out.includes("query: 'from:amazon.com', label: 'Shopping/Amazon'"));
    assert.ok(out.includes("from:example-shop.co.uk"), 'handles co.uk style domains');
    assert.ok(!out.includes('gmail.com'), 'personal domains are skipped');
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`  ok   ${name}`); }
  catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
}
console.log(failed ? `\n${failed} test(s) failed.` : `\nAll ${Object.keys(tests).length} tests passed.`);
process.exit(failed ? 1 : 0);
