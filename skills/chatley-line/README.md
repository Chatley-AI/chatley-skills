# Chatley Line (free agent skill)

Give your AI agent a phone number. Copy this folder into your agent's skills directory, for example `~/.claude/skills/chatley-line/`, then ask: "get yourself a phone number and call the restaurant to book a table for two at 7."

**Before you install:** this skill uses a paid service to place real calls and send texts to real people. You sign up, pay and approve in your own browser. The skill asks you before every call or text. Call and text content goes to Chatley to place the call or send the text.

Price, as published: $6/month for the number; calls $0.20 per started minute (source: https://www.chatley.ai/skill.md, checked 30 Nov 2026).

To disconnect: delete `~/.config/chatley/line.json` and revoke the key in your Chatley dashboard (or `DELETE /api/v1/auth/keys/{id}`). Cancelling the plan is done by the account owner in the dashboard.

