# Grid Canary

A live view of Britain's electricity grid, with early warning signs of trouble: https://padtrk.github.io/GridWatch/

Seven pages, no build step:

- `index.html`: the control room (home), with the alerts, the seven steps and the eight checks
- `power/`: demand against forecast, and where power comes from
- `market/`: the wholesale price, and who is paid to turn up or down
- `cables/`: imports, exports and prices next door
- `map/`: where power is made, used and stuck
- `bill/`: what a typical home pays, who gets it, and who the companies are
- `how/`: how it all works, in eight steps from a kettle to a bill

`app.js` and `style.css` are shared by all of them. After changing either, raise the `?v=` number in every page.

A time can go in any page's address, such as `map/?t=2026-12-25T11:30Z` (in UTC), and the menu carries it from page to page.

`alerts/` holds the phone alerts. `tools/` and `.github/workflows/` collect two things once a day:

- **Prices abroad**, saved on the `data` branch.
- **Bill figures** from Ofgem, saved on the `bills` branch. If Ofgem's figures don't add up, or its files change shape, the job fails and the last good figures stay. The page says so once they run out.

The list of what each company does, in `bill/index.html`, is updated by hand.
