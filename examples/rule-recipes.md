# Rule recipes

Copy any of these into `RULES` in `src/Config.gs` and swap the label for one of yours. Every `query` is a regular Gmail search, so you can paste it into the Gmail search bar first to see exactly what it matches.

A few patterns worth knowing before you start:

| Pattern | Example | What it does |
|---|---|---|
| Group senders | `from:(uber.com OR lyft.com)` | One rule, several senders |
| Automated mail only | `from:microsoft.com category:updates` | Leaves mail from real people at that company alone |
| Exclude words | `from:amazon.com -AWS` | Keeps AWS mail out of your shopping label |
| Narrow by subject | `from:paypal.com subject:receipt` | Files receipts, leaves security alerts in the inbox |
| Age gate | `from:linkedin.com older_than:7d` | Gives you a week to see it first |
| Attachments | `from:mybank.com has:attachment` | Statements, not marketing |

## Shopping

```javascript
{ name: 'Amazon',           query: 'from:amazon.com -AWS -"Amazon Web Services"',    label: 'Shopping/Amazon' },
{ name: 'Shipping',         query: 'from:(usps.com OR ups.com OR fedex.com OR dhl.com OR narvar.com)', label: 'Shopping/Shipping' },
{ name: 'Shopify stores',   query: 'from:shopifyemail.com',                            label: 'Shopping/Orders' },
{ name: 'Food delivery',    query: 'from:(doordash.com OR grubhub.com OR ubereats.com)', label: 'Shopping/Food Delivery' },
```

## Travel

```javascript
{ name: 'Airlines',   query: 'from:(united.com OR aa.com OR delta.com OR southwest.com)', label: 'Travel/Flights' },
{ name: 'Hotels',     query: 'from:(marriott.com OR hilton.com OR hyatt.com OR ihg.com)', label: 'Travel/Hotels' },
{ name: 'Rideshare',  query: 'from:(uber.com OR lyft.com)',                                label: 'Travel/Rideshare' },
{ name: 'Stays',      query: 'from:(airbnb.com OR vrbo.com)',                               label: 'Travel/Stays' },
```

## Money

Be choosy here. Security alerts and "unusual sign-in" emails should stay in front of you, so these lean on `subject:` and `has:attachment` to file only the routine stuff.

```javascript
{ name: 'Receipts',    query: 'from:(stripe.com OR squareup.com OR paypal.com) subject:(receipt OR invoice)', label: 'Finance/Receipts' },
{ name: 'Statements',  query: 'subject:(statement is ready) older_than:3d',                                    label: 'Finance/Statements' },
{ name: 'Venmo',       query: 'from:venmo.com -subject:(request)',                                            label: 'Finance/Venmo' },
```

## Developer and IT notifications

AWS sends a lot of its mail from amazon.com addresses, so if you use AWS, put the AWS rule above your Amazon shopping rule. Rules run top to bottom, and the first match wins.

```javascript
{ name: 'GitHub',      query: 'from:github.com category:updates',         label: 'Dev/GitHub' },
{ name: 'Azure',       query: 'from:(azure-noreply@microsoft.com OR microsoft.com) category:updates', label: 'Dev/Azure' },
{ name: 'AWS',         query: 'from:amazon.com ("Amazon Web Services" OR AWS)', label: 'Dev/AWS' },
{ name: 'Google Cloud',query: 'from:google.com "Google Cloud"',             label: 'Dev/Google Cloud' },
```

## Newsletters

Most newsletter platforms send from their own domain, which makes them easy to catch without naming every writer you follow.

```javascript
{ name: 'Newsletters', query: 'from:(substack.com OR beehiiv.com OR buttondown.email OR ghost.io)', label: 'Reading/Newsletters' },
```

## Catch-alls

These go in `CATCH_ALLS`, not `RULES`. They archive without a label, and the mail keeps its Gmail category, so it's still one click away under Promotions or Updates.

```javascript
{ name: 'Old promotions', query: 'category:promotions older_than:30d' },
{ name: 'Old updates',    query: 'category:updates older_than:30d' },
{ name: 'Old social',     query: 'category:social older_than:14d' },
{ name: 'Old forums',     query: 'category:forums older_than:30d' },
```
