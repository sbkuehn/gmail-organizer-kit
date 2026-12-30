# Gmail Organizer Kit

**Shannon Eldridge-Kuehn · December 7, 2026**

A Google Apps Script that files your Gmail inbox into labels and archives the clutter once a week, on Google's servers, while you're busy doing literally anything else.

You describe your rules in one file (a Gmail search plus a label), preview what they'd move, and turn on a weekly schedule. The first run chews through your backlog, however big it is, and every Sunday after that it handles whatever piled up during the week.

Companion code for the Wrong Roads Worth Taking post [*Teaching Gmail to File Itself Every Sunday*](https://wrongroadsworthtaking.com/post/teaching-gmail-to-file-itself-every-sunday/).

![How a weekly run works](images/weekly-run-flow.png)

## What it does (and doesn't do)

- **Labels and archives.** Matching inbox threads get your label, then leave the inbox. That's the Gmail version of "move to a folder."
- **Never deletes.** Archiving only removes the Inbox label. Everything stays in All Mail, in its label, and in search.
- **Leaves starred mail alone.** Star anything you want kept in front of you.
- **Handles big backlogs.** Apps Script stops any single run at 6 minutes, so the organizer picks up where it left off a minute later until the inbox is done.
- **Rides out Gmail pushback.** Bulk calls retry, then fall back to one thread at a time, and a thread Gmail refuses outright gets skipped instead of stalling the run.
- **No server, no app passwords, no third-party access.** It runs inside your own Google account with your own permissions.

## What's in here

```
src/
  Config.gs         Your rules, catch-alls and schedule. The only file you edit.
  Organizer.gs      The engine: weekly run, batching, retries, continuation.
  Discover.gs       listMyLabels() and suggestRules() for filling in Config.gs.
  appsscript.json   Manifest (V8 runtime, Gmail and trigger scopes).
single-file/
  Code.gs           All three src/ files merged into one, for a single copy and paste.
examples/
  rule-recipes.md       Copy-paste rules for shopping, travel, money, dev mail, newsletters.
  Config.minimal.gs     One rule, one catch-all, dry run on. A gentle start.
scripts/
  deploy.sh             Push src/ with clasp, if you'd rather work from your terminal.
  build-single-file.sh  Rebuild single-file/Code.gs after changing anything in src/.
tests/
  mock-gmail.js     Runs the engine against a fake Gmail. No Google account needed.
images/             Diagrams used in this README.
```

## Quick start (copy and paste, about 10 minutes)

You need a computer and the Gmail account you want organized. Nothing to install.

**Two ways to paste it in.** The three-file version below keeps your rules in their own file, so you can update the engine later without touching them. If you'd rather paste once and be done, use [`single-file/Code.gs`](single-file/Code.gs) instead: replace everything in the new project's `Code.gs` with it, save, and skip to step 5. It's the same code, with your rules at the top under PART 1. Apps Script treats every file in a project as one shared script, so both versions behave identically.

1. Go to [script.google.com](https://script.google.com), sign in with that Gmail account, and click **New project**. Name it something like *Gmail Organizer*.
2. The project starts with one file, `Code.gs`. Rename it to `Config` and paste in [`src/Config.gs`](src/Config.gs).
3. Click the **+** next to *Files*, choose **Script**, name it `Organizer`, and paste in [`src/Organizer.gs`](src/Organizer.gs). Do the same for `Discover` with [`src/Discover.gs`](src/Discover.gs).
4. Save (Cmd+S or Ctrl+S).
5. Fill in your rules. The next section walks through it.
6. In the function dropdown next to **Run**, choose `previewCounts` and click **Run**. Google asks for permission the first time; see [the permission screen](#the-permission-screen) below. The log at the bottom shows what each rule would move. Nothing changes yet.
7. When the counts look right, choose `setup` and click **Run**. You'll see a message confirming the weekly schedule, and the first run starts about a minute later.

That's the whole setup. You don't need to click Deploy, and you don't need to build anything on the Triggers page. Running `setup` creates the schedule for you, and the Triggers page (the alarm clock icon) is just where you can see it.

## Filling in Config.gs with your labels

![Filling in Config.gs with your labels](images/populate-your-rules.png)

Every rule is three fields:

```javascript
{ name: 'Rideshare', query: 'from:(uber.com OR lyft.com)', label: 'Travel/Rideshare' },
```

`name` is for the logs. `query` is any Gmail search, exactly as you'd type it in the search bar. `label` is the label to apply, with `/` for nesting. You don't add `in:inbox` to the query; the organizer adds it for you.

The `Discover.gs` helpers do most of the work of writing these:

**1. See the labels you already have.** Run `listMyLabels()`. It prints every label, quoted and ready to paste into a rule.

**2. See who fills your inbox.** Run `suggestRules()`. It reads your newest 1,000 inbox threads, counts senders by domain, skips personal addresses like gmail.com, and prints the top 25 as ready-made rules. When a sender's name matches one of your labels, the label is filled in for you; otherwise it says `TODO`.

```text
{ name: 'amazon.com',   query: 'from:amazon.com',   label: 'Order Confirmations/Amazon' },  // 614 threads
{ name: 'uber.com',     query: 'from:uber.com',     label: 'Order Confirmations/Uber' },    // 218 threads
{ name: 'usps.com',     query: 'from:usps.com',     label: 'TODO' },                        // 216 threads
```

**3. Shape the rules.** Paste the ones you want into `RULES`, swap each `TODO` for a label, and tidy up:

- **Group related senders** into one rule: `from:(usps.com OR ups.com OR fedex.com)`.
- **Add `category:updates` to big company domains** like microsoft.com or github.com. Gmail puts automated mail in Updates and mail from people in Primary, so this files the notifications and leaves your actual coworkers alone.
- **Exclude what doesn't belong**: `from:amazon.com -AWS` keeps AWS mail out of your shopping label.
- **Put specific rules first.** Rules run top to bottom, and once a thread is archived the rules below never see it.

[`examples/rule-recipes.md`](examples/rule-recipes.md) has a pile of rules to start from.

**4. Preview, then turn it on.** Run `previewCounts()` to see counts and a few sample subjects per rule, adjust anything that looks off, then run `setup()`.

If you'd like a week of reports before anything moves, set `dryRun: true` in `SETTINGS`, run `setup()`, and check the Executions log after Sunday. Flip it back to `false` and run `setup()` again when you're happy.

## Settings

All in `Config.gs`:

| Setting | Default | What it does |
|---|---|---|
| `weeklyDay` | `SUNDAY` | Day of the weekly run (`ScriptApp.WeekDay.MONDAY`, etc.) |
| `weeklyHour` | `6` | Hour of the run, 0 to 23. Apps Script starts it sometime within that hour. |
| `timeZone` | your project's | Or a name like `'America/Chicago'` |
| `createMissingLabels` | `true` | Create labels named in rules that don't exist yet. Set `false` to skip those rules instead (catches typos). |
| `skipStarred` | `true` | Never touch starred threads |
| `dryRun` | `false` | Report only; move nothing |

Run `setup()` again after changing `weeklyDay`, `weeklyHour`, `timeZone` or `dryRun`. Rule changes take effect on the next run with no setup needed; run `organize()` by hand if you don't want to wait.

## Day-to-day

| You want to | Do this |
|---|---|
| Keep an email in the inbox | Star it |
| Find something that got filed | Open its label, or just search Gmail |
| Undo a filing | Open the thread and click **Move to Inbox** |
| Add or change a rule | Edit `Config.gs`, save, optionally run `organize()` |
| Run it right now | Run `organize()` |
| Pause everything | Run `removeTriggers()` |
| Start again | Run `setup()` |

## The permission screen

The first time you run anything, Google shows *"Google hasn't verified this app."* That's expected for a script you wrote (or pasted) yourself, since it isn't a published app. Click **Advanced**, then **Go to Gmail Organizer (unsafe)**, then **Allow**.

The script asks for two scopes, listed in `appsscript.json`: full Gmail access (needed to search, label and archive) and permission to manage its own triggers (needed for the weekly schedule). It doesn't send email, and it doesn't talk to anything outside your Google account.

## Limits worth knowing

Apps Script has daily quotas, and these are the ones this script bumps into on a big first run. Numbers are from Google's [Apps Script quotas page](https://developers.google.com/apps-script/guides/services/quotas) and can change.

| Limit | Personal (gmail.com) | Google Workspace |
|---|---|---|
| One run | 6 min | 6 min |
| Triggered runs, total per day | 90 min | 6 hr |
| Gmail read/write operations per day | 20,000 | 50,000 |

A backlog of a few thousand threads clears in one sitting. A really big one (tens of thousands) may spread over a couple of days on a personal account. Either way the organizer keeps resuming on its own.

## Troubleshooting

**`Exception: Gmail operation not allowed.`** Gmail pushing back on a burst of bulk calls. The organizer retries, falls back to one thread at a time, and tries the whole run again in 15 minutes if a rule stopped early. If you still see it often, lower `batchSize` in the `TUNING` block at the top of `Organizer.gs`.

**`setup` isn't in the dropdown.** The file hasn't been saved since you pasted it. Save, and the dropdown refreshes.

**A rule isn't catching what you expect.** Paste its `query` into the Gmail search bar with `in:inbox` in front. Whatever Gmail shows there is exactly what the rule will move.

**`Service using too much computer time for one day.`** You've used the daily trigger budget, which mostly happens during a huge first backlog. It resets within 24 hours, and the next run picks up from there.

**It filed something I wanted.** Click **Move to Inbox** on it, and either star it or tighten the rule (add `category:updates`, a `subject:`, or a `-word` exclusion).

## Working from the terminal (optional)

If you keep scripts in Git, [clasp](https://github.com/google/clasp) pushes this repo straight into your Apps Script project.

```bash
npm install -g @google/clasp
clasp login                          # also turn on the Apps Script API at script.google.com/home/usersettings
cp .clasp.json.example .clasp.json   # paste your Script ID (Project Settings > IDs)
./scripts/deploy.sh                  # pushes src/, then run previewCounts and setup in the editor
```

`.clasp.json` holds your Script ID and is in `.gitignore`, so your fork won't leak which project it points at.

## Testing changes to the engine

If you tweak `Organizer.gs` or `Discover.gs`, run the test harness before pushing it to your real inbox. It needs Node 18 or newer and nothing else:

```bash
node tests/mock-gmail.js
```

It loads the three script files into a sandbox with a fake Gmail and checks normal filing, people and starred mail staying put, rejected batches, a thread Gmail always refuses, running out of time mid-backlog, dry run, and `suggestRules()`.

## License

MIT. See [LICENSE](LICENSE).
