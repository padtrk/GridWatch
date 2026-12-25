# Grid Canary

A live view of Britain's electricity grid, with early warning signs of trouble: https://padtrk.github.io/GridWatch/

Five pages, no build step:

- `index.html`: the control room (home), with the alerts, the seven steps and the eight checks
- `power/`: demand against forecast, and where power comes from
- `market/`: the wholesale price, and who is paid to turn up or down
- `cables/`: imports, exports and prices next door
- `map/`: where power is made, used and stuck

`app.js` and `style.css` are shared by all five. After changing either, raise the `?v=` number in every page.

A time can go in any page's address, such as `map/?t=2026-12-25T11:30Z` (in UTC), and the menu carries it from page to page.

`alerts/` holds the phone alerts. `tools/` and `.github/workflows/` collect prices abroad once a day.
