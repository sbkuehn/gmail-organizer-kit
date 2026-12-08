/**
 * Config.gs: the only file you need to edit.
 *
 * gmail-organizer-kit
 * Shannon Eldridge-Kuehn, 2026-12-07
 *
 * How to fill this in:
 *   1. Run listMyLabels() (in Discover.gs) to print every label you already have.
 *   2. Run suggestRules() to see who fills your inbox, with starter rules you can paste below.
 *   3. Edit RULES and CATCH_ALLS, save, and run previewCounts() to see what would move.
 *   4. Run setup() when the counts look right.
 *
 * Every rule is a Gmail search plus a label. Anything you can type into the Gmail
 * search bar works here: from:, subject:, category:, older_than:, has:attachment,
 * OR, parentheses, and minus to exclude. Test a query in Gmail first if you're unsure.
 */

// ---------------------------------------------------------------------------
// RULES: matching inbox threads get the label, then get archived.
//
//   name   Anything you like. Shows up in the logs.
//   query  A Gmail search. Don't add in:inbox; the organizer adds it for you.
//   label  The label to apply. Use "/" for nesting, exactly as it appears in Gmail
//          (for example "Shopping/Amazon"). Missing labels are created for you
//          unless you turn that off in SETTINGS.
//
// Order matters: rules run top to bottom, and once a thread is archived the
// rules below it won't see it. Put your most specific rules first.
// ---------------------------------------------------------------------------
const RULES = [
  { name: 'Amazon orders',
    query: 'from:amazon.com -AWS -"Amazon Web Services"',  // keeps AWS mail out of shopping
    label: 'Shopping/Amazon' },

  { name: 'Shipping notices',
    query: 'from:(usps.com OR ups.com OR fedex.com OR dhl.com)',
    label: 'Shopping/Shipping' },

  { name: 'Rideshare',
    query: 'from:(uber.com OR lyft.com)',
    label: 'Travel/Rideshare' },

  { name: 'Hotels',
    query: 'from:(marriott.com OR hilton.com OR hyatt.com)',
    label: 'Travel/Hotels' },

  { name: 'Payment receipts',
    query: 'from:(stripe.com OR squareup.com OR paypal.com) subject:receipt',
    label: 'Finance/Receipts' },

  // Tip: add category:updates to company-wide domains so mail from real people
  // at that company stays in your inbox and only the automated stuff moves.
  { name: 'GitHub notifications',
    query: 'from:github.com category:updates',
    label: 'Dev/GitHub' },
];

// ---------------------------------------------------------------------------
// CATCH_ALLS: run after RULES. These archive without adding a label.
// The mail stays in All Mail and in search, and keeps its Promotions or
// Updates category. Delete this list (leave it as []) if you don't want any.
// ---------------------------------------------------------------------------
const CATCH_ALLS = [
  { name: 'Old promotions', query: 'category:promotions older_than:30d' },
  { name: 'Old updates',    query: 'category:updates older_than:30d' },
];

// ---------------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------------
const SETTINGS = {
  // When the weekly run happens. Apps Script starts it sometime within that hour.
  weeklyDay: ScriptApp.WeekDay.SUNDAY,
  weeklyHour: 6,                          // 0-23, so 6 is 6 AM
  timeZone: Session.getScriptTimeZone(),  // or a name like 'America/Chicago'

  // Create labels from RULES that don't exist yet. Set to false if you'd rather
  // the organizer skip a rule (with a warning) than create a label you mistyped.
  createMissingLabels: true,

  // Never touch starred threads. Starring is the easiest way to keep something
  // in your inbox no matter which rule it matches.
  skipStarred: true,

  // Dry run: the scheduled run only reports what it would move and changes nothing.
  // Handy for your first week. Run setup() again after you flip it to false.
  dryRun: false,
};
