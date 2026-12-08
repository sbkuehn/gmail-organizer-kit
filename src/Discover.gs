/**
 * Discover.gs: helpers for filling in Config.gs. Nothing here changes your mail.
 *
 * gmail-organizer-kit
 * Shannon Eldridge-Kuehn, 2026-12-07
 *
 *   listMyLabels()   Prints every label you have, ready to paste into a rule.
 *   suggestRules()   Looks at your newest inbox mail, ranks the senders, and prints
 *                    starter rules. Where a sender looks like one of your existing
 *                    labels, the label is filled in for you.
 */

// How many of your newest inbox threads suggestRules() looks at, and how many
// sender domains it prints. Raise scanLimit for a bigger picture (slower).
const DISCOVER = {
  scanLimit: 1000,
  topSenders: 25,
  // Domains that are usually people, not companies. Mail from these stays put.
  personalDomains: ['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
                    'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com'],
};

/** Prints all your labels, sorted, as ready-to-paste strings. */
function listMyLabels() {
  const names = GmailApp.getUserLabels().map(l => l.getName()).sort((a, b) => a.localeCompare(b));
  if (!names.length) {
    console.log('No labels yet. Rules can create them for you (see createMissingLabels in Config.gs).');
    return;
  }
  console.log(`You have ${names.length} labels. Copy any of these into a rule's label field:\n\n` +
              names.map(n => `  '${n}'`).join('\n'));
}

/** Ranks the senders filling your inbox and prints starter rules for the top ones. */
function suggestRules() {
  const labels = GmailApp.getUserLabels().map(l => l.getName());
  const counts = {};
  let scanned = 0;

  while (scanned < DISCOVER.scanLimit) {
    const threads = GmailApp.search('in:inbox', scanned, Math.min(100, DISCOVER.scanLimit - scanned));
    if (!threads.length) break;

    GmailApp.getMessagesForThreads(threads).forEach(messages => {
      const domain = senderDomain_(messages[0].getFrom());
      if (domain && !DISCOVER.personalDomains.includes(domain)) {
        counts[domain] = (counts[domain] || 0) + 1;
      }
    });
    scanned += threads.length;
  }

  const top = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, DISCOVER.topSenders);

  if (!top.length) {
    console.log('Nothing to suggest. Your inbox is either empty or all from people.');
    return;
  }

  const lines = top.map(([domain, n]) => {
    const label = guessLabel_(domain, labels);
    const pad = ' '.repeat(Math.max(1, 28 - domain.length));
    return `  { name: '${domain}',${pad}query: 'from:${domain}', label: '${label || 'TODO'}' },  // ${n} threads`;
  });

  console.log(
    `Scanned your newest ${scanned} inbox threads. Top senders, as starter rules:\n\n` +
    lines.join('\n') +
    '\n\nPaste the ones you want into RULES in Config.gs. Replace any TODO with a label ' +
    '(run listMyLabels() to see yours), group related senders with OR, and run ' +
    'previewCounts() before setup().'
  );
}

// "Amazon.com <auto-confirm@amazon.com>" -> "amazon.com"
// "alerts@mail.chase.com" -> "chase.com"; "orders@shop.co.uk" -> "shop.co.uk"
function senderDomain_(from) {
  const match = String(from).match(/@([A-Za-z0-9.-]+)/);
  if (!match) return null;
  const parts = match[1].toLowerCase().split('.');
  const twoPartSuffix = parts.length > 2 && parts[parts.length - 1].length === 2 &&
    ['co', 'com', 'org', 'net', 'gov', 'ac', 'edu'].includes(parts[parts.length - 2]);
  return parts.slice(twoPartSuffix ? -3 : -2).join('.');
}

// Matches "amazon.com" to a label like "Order Confirmations/Amazon".
function guessLabel_(domain, labels) {
  const brand = domain.split('.')[0];
  if (brand.length < 3) return null;
  const hits = labels.filter(l => l.toLowerCase().replace(/[^a-z0-9/]/g, '').includes(brand));
  // Prefer the most specific (deepest) label when several match.
  return hits.sort((a, b) => b.split('/').length - a.split('/').length)[0] || null;
}
