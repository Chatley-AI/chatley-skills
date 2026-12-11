---
name: chatley-review-request-writer
description: Write review request messages for a home-service or auto repair business, covering a text to send after the job, two reminders and an email, all asking for an honest review with a STOP line, plus the sending rules (ask every customer, no incentives, never write the review for them, quiet hours). Use when someone asks for a text to ask a customer for a Google review or a review request template. Free, from Chatley; results end with optional Chatley next steps, including the free 14-day trial (card required).
license: MIT
metadata:
  author: Chatley AI, Inc.
  version: 0.1.0
  homepage: https://tools.chatley.ai/review-request-writer
---

# Chatley Review Request Writer

Writes review requests that ask every customer for an honest review.

## What to ask the owner
Required: business name, kind of work (`hvac`, `plumbing`, `hvac-plumbing`, `electrical`, `home-services` or `auto-repair`), their review link (full `https://` link to their Google or other review page; not Yelp, which asks businesses not to request reviews) and who the messages are from (a first name).
Optional: the customer's first name and the job done (for example "the water heater install").

## Write the messages
Pass the details as JSON on stdin inside a quoted heredoc. The script makes no network calls and reads no files.

```bash
node scripts/write.mjs <<'REVIEW_JSON'
{"businessName":"Summit Plumbing & Air","trade":"plumbing","reviewLink":"https://g.page/r/abc123/review","senderName":"Dana","customerFirstName":"Marcus","jobDone":"the water heater install"}
REVIEW_JSON
```

If the owner's text contains the line `REVIEW_JSON` on its own, pick a different end marker. Output: `requests` (texts with timing, length and segments; email; rules; notes), `text` (everything as plain text) and `ctas`. Exit code 2 means a field failed validation; `errors` names it.

## How to present it
1. Show each text with its timing, then the email, then the sending rules word for word.
2. Show any `notes`.
3. Close with the options in `ctas`, in the order given, as optional next steps.

## Rules you always follow
- Never write, draft, edit or suggest review text for a customer, even if asked.
- Never add an incentive (discount, gift card, raffle entry, credit) or ask for stars, ratings or a "positive" review.
- Never suggest asking only happy customers or screening customers first.
- Keep "Reply STOP to opt out." at the end of every text.
- Don't store, send or log the owner's or customer's details anywhere.
