/**
 * Organizer.gs: the engine. You shouldn't need to edit this file.
 *
 * gmail-organizer-kit
 * Shannon Eldridge-Kuehn, 2026-12-07
 *
 * Once a week, for each rule in Config.gs: find matching inbox threads, add the
 * label, archive them. Then run the catch-alls. If a run has more mail than it can
 * finish inside Apps Script's 6-minute limit (like a first big backlog), it
 * schedules itself to continue a minute later until the inbox is done.
 *
 * Nothing is ever deleted. Archiving removes the Inbox label and nothing else.
 */

// Tuning. The defaults are tested against a 19,000-thread inbox.
const TUNING = {
  batchSize: 50,                     // threads per bulk call (Gmail's max is 100)
  pauseBetweenBatchesMs: 500,        // gives Gmail room to breathe between bulk calls
  retryDelaysMs: [2000, 5000],       // waits before retrying a rejected batch
  maxRuntimeMs: 4.5 * 60 * 1000,     // Apps Script stops at 6 min; leave headroom
  continueAfterMs: 60 * 1000,        // next chunk when a run ran out of time
  retryAfterErrorsMs: 15 * 60 * 1000,// next try when Gmail was pushing back
  safetyNetMs: 30 * 60 * 1000,       // restart if a run dies unexpectedly
  maxErrorRetries: 3,                // error runs in a row before waiting for next week
};

// ---------------------------------------------------------------------------
// Public functions (these show up in the editor's function dropdown)
// ---------------------------------------------------------------------------

/** Installs the weekly schedule and starts a first run about a minute later. */
function setup() {
  validateConfig_();
  RULES.forEach(r => resolveLabel_(r.label));
  removeTriggers();
  PropertiesService.getScriptProperties().deleteProperty('errorRuns');

  ScriptApp.newTrigger('organize')
    .timeBased()
    .onWeekDay(SETTINGS.weeklyDay)
    .atHour(SETTINGS.weeklyHour)
    .inTimezone(SETTINGS.timeZone)
    .create();

  scheduleContinue_(TUNING.continueAfterMs);

  console.log(`Weekly run set for ${SETTINGS.weeklyDay} around ${SETTINGS.weeklyHour}:00 ` +
              `${SETTINGS.timeZone}. First run starts in about a minute.` +
              (SETTINGS.dryRun ? ' Dry run is ON, so nothing will move yet.' : ''));
}

/** The weekly job. You can also run it by hand any time. */
function organize() {
  if (SETTINGS.dryRun) {
    console.log('Dry run is on. Reporting only; nothing will move.');
    previewCounts();
    return;
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(0)) {
    console.log('A previous run is still going. Skipping this one.');
    return;
  }

  deleteTriggersFor_('continueOrganize');
  scheduleContinue_(TUNING.safetyNetMs);   // restarts us if this run dies unexpectedly

  const start = Date.now();
  // errors: rules that stopped early (worth a retry). fallbacks: batches that
  // recovered one thread at a time. skipped: single threads Gmail refused.
  const stats = { summary: [], errors: 0, fallbacks: 0, skipped: 0 };

  try {
    for (const rule of RULES) {
      if (outOfTime_(start)) break;
      const label = resolveLabel_(rule.label);
      if (label) runRule_(rule.name, rule.query, label, start, stats);
    }
    for (const rule of CATCH_ALLS) {
      if (outOfTime_(start)) break;
      runRule_(rule.name, rule.query, null, start, stats);
    }
  } finally {
    finishRun_(start, stats);
    lock.releaseLock();
  }
}

/** Shows how many inbox threads each rule would touch, with sample subjects. Moves nothing. */
function previewCounts() {
  validateConfig_();
  const all = RULES.map(r => ({ ...r, target: r.label }))
    .concat(CATCH_ALLS.map(r => ({ ...r, target: '(archive only)' })));

  for (const rule of all) {
    const threads = GmailApp.search(inboxQuery_(rule.query), 0, 500);
    const count = threads.length === 500 ? '500+' : String(threads.length);
    const samples = threads.slice(0, 3).map(t => `"${t.getFirstMessageSubject()}"`).join(', ');
    console.log(`${rule.name} -> ${rule.target}: ${count}${samples ? '  e.g. ' + samples : ''}`);
  }
}

/** Stops everything: the weekly schedule and any pending continuation. */
function removeTriggers() {
  deleteTriggersFor_('organize');
  deleteTriggersFor_('continueOrganize');
  console.log('All organizer triggers removed.');
}

/** Called by the one-shot trigger when a run had more mail than it could finish. */
function continueOrganize() {
  organize();
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

function runRule_(name, query, label, start, stats) {
  try {
    const moved = processQuery_(query, label, start, stats);
    if (moved) stats.summary.push(`${name}: ${moved}`);
  } catch (e) {
    stats.errors++;
    console.warn(`${name}: stopped early (${e.message})`);
  }
}

// Searches from the top each pass, because archived threads drop out of in:inbox.
// Threads Gmail refuses are remembered and stepped over so the loop can't stall.
function processQuery_(query, label, start, stats) {
  const fullQuery = inboxQuery_(query);
  const refused = new Set();
  let offset = 0;
  let total = 0;

  while (!outOfTime_(start)) {
    const threads = GmailApp.search(fullQuery, offset, TUNING.batchSize);
    if (threads.length === 0) break;

    const todo = threads.filter(t => !refused.has(t.getId()));
    if (todo.length === 0) {
      offset += threads.length;
      continue;
    }

    total += fileBatch_(todo, label, refused, stats);
    Utilities.sleep(TUNING.pauseBetweenBatchesMs);
  }
  return total;
}

// Fast path: bulk label + bulk archive, with retries. Slow path: one thread at a time.
// "Gmail operation not allowed" on a bulk call is usually Gmail pushing back on
// volume, and the retries and fallback ride it out.
function fileBatch_(threads, label, refused, stats) {
  for (let attempt = 0; attempt <= TUNING.retryDelaysMs.length; attempt++) {
    try {
      if (label) label.addToThreads(threads);
      GmailApp.moveThreadsToArchive(threads);
      return threads.length;
    } catch (e) {
      if (attempt < TUNING.retryDelaysMs.length) Utilities.sleep(TUNING.retryDelaysMs[attempt]);
    }
  }

  stats.fallbacks++;
  let moved = 0;
  for (const thread of threads) {
    try {
      if (label) label.addToThread(thread);
      thread.moveToArchive();
      moved++;
    } catch (e) {
      refused.add(thread.getId());
      stats.skipped++;
      console.warn(`Skipped "${thread.getFirstMessageSubject()}" (${e.message})`);
    }
  }
  return moved;
}

function finishRun_(start, stats) {
  const props = PropertiesService.getScriptProperties();
  const errorRuns = stats.errors ? Number(props.getProperty('errorRuns') || 0) + 1 : 0;
  props.setProperty('errorRuns', String(errorRuns));

  const secs = Math.round((Date.now() - start) / 1000);
  console.log(stats.summary.length
    ? `Filed in ${secs}s -> ${stats.summary.join(', ')}`
    : `Nothing to file (${secs}s).`);
  if (stats.fallbacks) console.log(`${stats.fallbacks} batch(es) needed the one-at-a-time fallback.`);
  if (stats.skipped) console.log(`${stats.skipped} thread(s) skipped; they stay in the inbox.`);

  deleteTriggersFor_('continueOrganize');   // this run finished, so drop the safety net

  if (outOfTime_(start)) {
    scheduleContinue_(TUNING.continueAfterMs);
    console.log('More mail to file. Continuing in about a minute.');
  } else if (stats.errors && errorRuns <= TUNING.maxErrorRetries) {
    scheduleContinue_(TUNING.retryAfterErrorsMs);
    console.log(`Gmail pushed back. Trying again in 15 minutes (${errorRuns}/${TUNING.maxErrorRetries}).`);
  } else if (stats.errors) {
    console.log('Still hitting errors. Waiting for the next weekly run.');
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function inboxQuery_(query) {
  return `in:inbox ${SETTINGS.skipStarred ? '-is:starred ' : ''}${query}`;
}

function resolveLabel_(name) {
  const existing = GmailApp.getUserLabelByName(name);
  if (existing) return existing;
  if (SETTINGS.createMissingLabels) {
    console.log(`Creating label "${name}".`);
    return GmailApp.createLabel(name);
  }
  console.warn(`Label "${name}" doesn't exist and createMissingLabels is off. Skipping that rule.`);
  return null;
}

function validateConfig_() {
  const problems = [];
  RULES.forEach((r, i) => {
    ['name', 'query', 'label'].forEach(k => {
      if (typeof r[k] !== 'string' || !r[k].trim()) problems.push(`RULES[${i}] is missing "${k}".`);
    });
  });
  CATCH_ALLS.forEach((r, i) => {
    ['name', 'query'].forEach(k => {
      if (typeof r[k] !== 'string' || !r[k].trim()) problems.push(`CATCH_ALLS[${i}] is missing "${k}".`);
    });
  });
  RULES.concat(CATCH_ALLS).forEach(r => {
    if (/\bin:inbox\b/i.test(r.query || '')) {
      console.warn(`"${r.name}": no need for in:inbox in the query; it's added automatically.`);
    }
  });
  if (problems.length) throw new Error('Config.gs needs a fix:\n' + problems.join('\n'));
}

function scheduleContinue_(ms) {
  ScriptApp.newTrigger('continueOrganize').timeBased().after(ms).create();
}

function deleteTriggersFor_(handler) {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === handler)
    .forEach(t => ScriptApp.deleteTrigger(t));
}

function outOfTime_(start) {
  return Date.now() - start > TUNING.maxRuntimeMs;
}
