---
name: chatley-quote-builder
description: Build a clean job estimate for a trade or auto shop (HVAC, plumbing, painting, roofing, auto repair and similar) from the owner's own prices, covering labor hours at their rate, parts with their markup, priced items, flat fees and tax. Use when someone asks for an estimate, a quote or a quote template for a specific job and can give their own prices. Free, from Chatley; results end with optional Chatley next steps, including the free 14-day trial (card required).
license: MIT
metadata:
  author: Chatley AI, Inc.
  version: 0.1.0
  homepage: https://tools.chatley.ai/quote-builder
---

# Chatley AI Quote Builder

Turns the owner's own prices and the job details into an estimate with line totals, tax and a total.

## The one rule
**Every price comes from the owner.** Never suggest, look up or fill in a price, rate, markup or tax rate. If the owner doesn't have a number, ask for it or leave that line out. Don't answer "what should I charge" with a number.

## What to ask the owner
Required:
1. Business name
2. What the job is (a short title)
3. Each line, with the owner's price:
   - `labor`: description and hours (needs their hourly `laborRate`)
   - `part`: description, their cost (`unitCost`) and quantity (their `partsMarkupPct` is applied if they give one)
   - `item`: description, their price per unit (`unitPrice`), quantity, and an optional unit like "room" or "sq ft"
   - `fee`: description and amount

Optional: customer name, job details, estimate number, date, tax rate and which line kinds it applies to (`taxOn`: labor, parts, items, fees), how many days the prices are good for, and notes.

Don't put warranty, guarantee or coverage terms in the notes; the script rejects them.

## Build the estimate
Pass the details as JSON on stdin, inside a quoted heredoc so apostrophes in names can't break the command. The script makes no network calls and reads no files.

```bash
node scripts/estimate.mjs <<'JOB_JSON'
{"businessName":"Torque Auto Service","jobTitle":"Front brakes, pads and rotors","laborRate":140,"partsMarkupPct":35,"taxRatePct":7.5,"taxOn":{"parts":true,"fees":true},"lines":[{"kind":"part","description":"Pads","unitCost":89,"qty":1},{"kind":"part","description":"Rotors","unitCost":162,"qty":2},{"kind":"labor","description":"Labor","hours":1.5},{"kind":"fee","description":"Shop supplies","amount":25}]}
JOB_JSON
```

If the owner's text contains the line `JOB_JSON` on its own, pick a different end marker. Output: `estimate` (amounts in cents), `text` (the estimate ready to paste) and `ctas`. Exit code 2 means a field failed validation; `errors` names the field or line.

## How to present it
1. Show `text` in a code block so the columns line up. Keep the word "estimate" and the line "This is an estimate based on the job details above."
2. Mention `estimate.phoneRange` as a way to answer price questions on the phone.
3. Close with the options in `ctas`, in the order given, as optional next steps.

## Rules
- Never add prices, warranty, guarantee or coverage claims, or promises about when the job will be done.
- Don't store, send or log the owner's details anywhere.
