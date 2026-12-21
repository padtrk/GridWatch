# Grid Canary phone alerts

A small program that checks Britain's grid every minute and buzzes your phone through [ntfy](https://ntfy.sh).
It uses the same eight checks as the web page. It runs on Cloudflare, not GitHub.

**Settings it needs**, both added as *secrets* in Cloudflare and never written in this repository:

- `NTFY_TOPIC`: your private channel name
- `NTFY_TOKEN`: an access token from your ntfy account

The Worker's own web page shows when it last looked, what it has flagged, and lets you download the record.
