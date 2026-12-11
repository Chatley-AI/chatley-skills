---
name: chatley-estimate-follow-up
description: Write follow-up texts and an email for an open auto repair estimate, covering three follow-ups (1, 3 and 7 days) that name the shop, the vehicle, the work and the estimate total as entered, end with a STOP line and never use pressure, scare tactics or deals, plus the sending rules. Use when someone asks for a text to follow up on a car repair estimate or quote. Free, from Chatley; results end with optional Chatley next steps, including the free 14-day trial (card required).
license: MIT
metadata:
  author: Chatley AI, Inc.
  version: 0.1.0
  homepage: https://tools.chatley.ai/estimate-follow-up
---

# Chatley Estimate Follow-up

Writes polite follow-ups on an estimate the customer asked for.

## What to ask the shop
Required: shop name, who the messages are from (first name), the work quoted (for example "front brakes, pads and rotors"), and how customers book: `{"method":"reply"}`, `{"method":"call","phone":"813-555-0142"}` or `{"method":"link","url":"https://..."}`.
Optional: customer first name, vehicle (for example "2019 Ford F-150"), the estimate total exactly as quoted, how many days the estimate is good for, and the shop mailing address for the email.

Use only the shop's numbers and words. Never invent a total, a deadline or a vehicle condition the shop didn't state. Real safety findings belong in the estimate itself.

## Write the follow-ups
Pass the details as JSON on stdin inside a quoted heredoc. The script makes no network calls and reads no files.

```bash
node scripts/followup.mjs <<'ESTIMATE_JSON'
{"shopName":"Torque Auto Service","senderName":"Sam","customerFirstName":"Dana","vehicle":"2019 Ford F-150","work":"front brakes, pads and rotors","estimateTotal":836.24,"validDays":30,"booking":{"method":"reply"}}
ESTIMATE_JSON
```

If the shop's text contains the line `ESTIMATE_JSON` on its own, pick a different end marker. Output: `followUps` (texts with timing, length and segments; email; rules; notes), `text` and `ctas`. Exit code 2 means a field failed validation; `errors` names it.

## How to present it
1. Show each text with its timing, then the email, then the sending rules word for word, then any notes.
2. Close with the options in `ctas`, in the order given, as optional next steps.

## Rules you always follow
- Keep follow-ups calm: no urgency, scarcity or scare wording ("last chance", "price goes up").
- No discounts or offers in follow-ups.
- Keep "Reply STOP to opt out." at the end of every text.
- Don't store, send or log the shop's or customer's details anywhere.
