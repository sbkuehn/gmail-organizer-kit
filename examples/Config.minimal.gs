/**
 * Config.minimal.gs: the smallest useful setup.
 *
 * gmail-organizer-kit
 * Shannon Eldridge-Kuehn, 2026-12-07
 *
 * Paste this over src/Config.gs if you want to start with one rule and one
 * catch-all, then grow it. Dry run is on, so the first weekly run only reports.
 */

const RULES = [
  { name: 'Amazon', query: 'from:amazon.com -AWS -"Amazon Web Services"', label: 'Shopping/Amazon' },
];

const CATCH_ALLS = [
  { name: 'Old promotions', query: 'category:promotions older_than:30d' },
];

const SETTINGS = {
  weeklyDay: ScriptApp.WeekDay.SUNDAY,
  weeklyHour: 6,
  timeZone: Session.getScriptTimeZone(),
  createMissingLabels: true,
  skipStarred: true,
  dryRun: true,
};
