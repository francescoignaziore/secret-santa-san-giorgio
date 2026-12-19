# Secret Santa — San Giorgio Version

Phone-first animated Secret Santa page. Plain HTML, CSS and JavaScript, no build step.

- `js/roster.js`: who is in. Set `signed: false` to grey someone out.
- `faces/<id>.jpg`: one square photo per person.
- `node tools/draw.mjs`: runs the draw without showing the result. It writes `js/draw.js`
  (one encrypted result per person) and `private/links.txt` (personal links, never committed).
  Re-running it replaces every link, so only do it before the links are sent.
- `private/hints.json` (never committed): `{ "<id>": "gift hint" }`. A hint is shown, by an elf, only to whoever drew
  that person. After editing it run `node tools/draw.mjs --keep`: same draw, same links, new hints.
- `node tools/serve.mjs`: local preview on http://localhost:8765. Add `#demo` to the address to see a fake reveal.

After changing anything, raise the version in three places to the same number: the `?v=` links in `index.html`, `var V` at the top of `index.html`, and `version.json`. Phones keep old copies for about ten minutes; the page checks `version.json` and reloads itself when a newer version is out.
