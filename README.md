# Monitoring Situations

Landing page for monitoringsituations.xyz: one card per situation, each with its current status, latest event and a link to its tracker.

Plain HTML and JavaScript with no build step, hosted on GitHub Pages from `main`, root folder.

- `index.html`: page and styles
- `app.js`: draws the cards and refreshes them every 10 minutes
- `taiwan/`: the Taiwan page. `taiwan.js` is its card.
- `cuba.js`: the Cuba card. Reads the data published by [cuba-flight-tracker](https://github.com/0xc0le/cuba-flight-tracker), from `cuba.monitoringsituations.xyz` or, if that isn't answering, the `github.io` address.

The status rules in `cuba.js` are copied from the tracker's `public/app.js`. If they change there, change them here too, or the two pages can disagree.

If the data can't be loaded, a card says "Status unavailable".

## Taiwan page

- `taiwan/collect.mjs` runs hourly in GitHub Actions and saves `taiwan/data/`: daily Chinese military activity (Taiwan's Ministry of National Defense, compiled by [Taiwan Strait Watch](https://taiwanstraitwatch.org/data/), CC BY 4.0) and Polymarket odds. No keys, no cost.
- `taiwan/situation.json` (headline status, travel advice) and `taiwan/events.json` (timeline) are edited by hand or by a scheduled check. If the status is over 14 hours old, the page says "Not checked recently".

## Adding a situation

Write a file like `cuba.js` and add it to `SITUATIONS` in `app.js`.
