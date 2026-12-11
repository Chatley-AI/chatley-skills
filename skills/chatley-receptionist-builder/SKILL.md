---
name: chatley-receptionist-builder
description: Write a phone receptionist script for an HVAC, plumbing, electrical or other home-service business from its own hours, prices and service area. Builds daytime and after-hours greetings, voicemail greetings, a shop-facts sheet, an FAQ and booking rules. Use when someone asks for a phone greeting, an after-hours voicemail script, a receptionist script or FAQ answers for their shop. Free, from Chatley; results end with optional Chatley next steps, including the free 14-day trial (card required).
license: MIT
metadata:
  author: Chatley AI, Inc.
  version: 0.1.0
  homepage: https://tools.chatley.ai/receptionist-builder
---

# Chatley Receptionist Builder

Turns a shop's own details into a ready-to-paste receptionist script. Uses only what the owner gives you.

## What to ask the owner
Required:
1. Business name
2. Kind of work: `hvac`, `plumbing`, `hvac-plumbing`, `electrical` or `home-services`
3. Opening hours, as they'd say them (for example "Mon to Sat, 7 AM to 7 PM")
4. Towns or ZIP codes they serve

Ask about these too, and skip any the owner doesn't want to give:
- Receptionist's name for the greeting, owner's name, city
- Services they offer
- Prices they're happy to say on the phone (name, amount, and whether it's a "from" price)
- Service-call fee, and whether it's waived if the customer goes ahead with the repair
- Emergencies: do they take them after hours, which ones, and any after-hours fee
- At night, should the receptionist book the job or transfer the caller to an on-call person?
- How soon they can usually come out
- Licensed and insured, warranty, financing

Never make up a price, fee, hour or policy. If the owner doesn't know, leave it out.

## Build the script
Pass the details as JSON on stdin, inside a quoted heredoc so apostrophes in names ("Bob's Plumbing") can't break the command. Don't put the JSON on the command line. The script makes no network calls and reads no files.

```bash
node scripts/build.mjs <<'SHOP_JSON'
{"businessName":"Summit Plumbing & Air","trade":"plumbing","hours":"Mon to Sat, 7 AM to 7 PM","serviceArea":["Tampa","Brandon"],"agentName":"Riley","prices":[{"name":"Drain cleaning","amount":149,"from":true}],"serviceCallFee":89,"serviceCallFeeWaivedWithRepair":true,"emergencies":{"offered":true,"when":"24/7 for no hot water, active leaks and sewer backups","afterHoursFee":75},"afterHoursMode":"transfer"}
SHOP_JSON
```

If the owner's text contains the line `SHOP_JSON` on its own, pick a different end marker. Output: `kit` (greetings, voicemail, facts, faq, instructions, toConfirm), `text` (the whole script as plain text) and `ctas`. Exit code 2 means a field failed validation; `errors` names it.

## How to present it
1. Show `text`, or each part of `kit` with a short heading. Keep the wording as written; the owner can edit it after.
2. Show `note` under the script, word for word.
3. If `toConfirm` has items, list them as "Still to fill in" so the owner knows what to add.
4. Close with the options in `ctas`, in the order given, as optional next steps.

## Rules
- Use only the owner's details. Don't add prices, guarantees, arrival times or claims.
- Don't store, send or log the owner's details anywhere.
