# hramdasan.github.io

Personal website of Hari Ramadasan. Next.js (static export), no other dependencies.
One screen, no scrolling. Conway's Game of Life runs faintly in the background from the moment the page
opens; the nearest living cells condense into the first letter, and your name is written letter by letter like a language model
predicting the next token (candidates appear, lines run from recent letters to each candidate, densest to
the most likely one, and the winner moves into place). The line and links appear with the first letter and
move up next to the name once it is complete. Life keeps running behind the name (`BG_ALPHA`, dimmer around
the text), with a small random patch added every few seconds (`SEED_EVERY`) so it never settles.
Set `LIFE_S` above 0 to show Life alone for a few seconds first.

## Work page

`/work` fills the page with the bifurcation diagram of the logistic map, iterated live in cells. The selected
project's note floats in the empty corner, tied to its marker by a thin line, and a cobweb plot of the
map at that r draws itself in the top-left corner (`components/Cobweb.tsx`). The projects sit at:
the first bifurcation, the two branches of the second (one project on each; `branch` highlights only that
half of the map), the band-merging point in the chaotic regime, and the period-3 window. A guided tour visits each landmark on arrival; any click ends it. After the last
landmark a Future button plays complete chaos (every column driven to r = 4), then converges into
the ending: counter-rotating rings around a centre labelled AI, with a note titled "A cognitive Copernican
revolution" (after Copernicus and Emmy Noether's theorem). The last node's `core` and `rings` set the
labels on the figure; its `where`, `title` and `body` set the note. `HOLD` in `components/Bifurcation.tsx` sets how complete each ring is. Edit the projects
in `app/work/page.tsx`. The front page links to it from the links under the name.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static site in ./out
```

## Deploy to GitHub Pages

1. Create a public repo named `hramdasan.github.io` and push this folder to `main`.
2. In the repo: Settings > Pages > Source: **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, which builds and publishes `./out`.

## Where to edit

- `app/page.tsx`: name (also the text the last stage generates), one-line bio and links shown at the end.
- `components/forms.ts`: the name animation (`nameGen`). The earlier forms (spectrum, protein, signal peptides, agents) are still there, unused, if you want one back.
- `components/LifeField.tsx`: Life speed and density, and the timeline (`LIFE_S` seconds of Life, `GATHER_S` seconds to gather).
- `app/globals.css`: palette (light and dark) and type.
- Put `cv.pdf` in `public/`.

## Link previews and contact
- `app/layout.tsx` sets the description and the Open Graph / Twitter tags, so pasted links show a preview card.
  The card image is `public/og.png` (1200 x 630); replace it to change the card.
- The Email link copies the address and shows it under the links, rather than opening a mail app.
- The CV opens in a new tab, as a PDF in the browser.
- Under the bio, a line of project names (`PROJECTS` in `app/page.tsx`) links straight to each project on the Work
  page, e.g. `/work/#narsil`. Each Work node's `id` sets its link; the address follows the selected project.

## Search engines
- `app/layout.tsx`: the description and structured data (schema.org Person: name, alternate name, affiliations,
  and the GitHub and Scholar profiles in `sameAs`; add an ORCID link there if you have one).
- `app/work/page.tsx`: every project's text is also in the page as hidden text, for crawlers and screen readers.
- `public/robots.txt` and `public/sitemap.xml`: update the `lastmod` dates when the content changes a lot.

