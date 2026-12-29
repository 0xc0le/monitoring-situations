# Monitoring Situations

Landing page for monitoringsituations.xyz: one card per situation, each with its current status, latest event and a link to its tracker.

Plain HTML and JavaScript with no build step, hosted on GitHub Pages from `main`, root folder.

- `index.html`: page and styles
- `app.js`: draws the cards and refreshes them every 10 minutes
- `taiwan.js`: the Taiwan card. Reads the data published by [taiwan-tracker](https://github.com/0xc0le/taiwan-tracker). Its status rules are copied from that repo's `status.js`.
- `cuba.js`: the Cuba card. Reads the data published by [cuba-flight-tracker](https://github.com/0xc0le/cuba-flight-tracker), from `cuba.monitoringsituations.xyz` or, if that isn't answering, the `github.io` address.

The status rules in `cuba.js` are copied from the tracker's `public/app.js`. If they change there, change them here too, or the two pages can disagree.

If the data can't be loaded, a card says "Status unavailable".

## Adding a situation

Write a file like `cuba.js` and add it to `SITUATIONS` in `app.js`.

## Telegram alerts

`alerts/send.js` runs about every 15 minutes in GitHub Actions. It reads both trackers' published data and posts big changes to the channel named in `alerts/config.json`. `alerts/rules.js` decides what counts, and `alerts/state.json` remembers what has been posted. It needs the repo secret `TELEGRAM_BOT_TOKEN` and does nothing until that and the channel are set.
