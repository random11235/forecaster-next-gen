# PROTOTYPE: the Milestone forecast's layout, three ways (#639)

Throwaway. The source of the canvas "Forecast page or metrics dashboard": one milestone on example data, shown three ways. Nothing is saved or sent.

- `Main.dc.html`: artboard **A**, a forecast page, date first.
- `Dashboard.dc.html`: artboard **B**, a metrics dashboard.
- `Strip.dc.html`: artboard **C**, the forecast page with a "Worth watching" metrics strip and an Agent cost section.
- `canvas.json`: the canvas's title, the three boards' places and its note.
- **Verdict**: on 2026-12-22 the owner compared the three and, after the date-first rework, commented on C: "I like this". Issue [#639](https://github.com/random11235/forecaster-next-gen/issues/639) states C as the target layout, with what was decided and what is still open.
- **Reading it**: each artboard is a canvas component, not a page that stands alone. It loads `./support.js`, the canvas's runtime, which was not in the folder these files came from and is not kept here. `scripts/canvasArtboards.ts` writes artboards of this shape for `npm run prototype:canvas` (see the `prototype` skill's `UI.md`). The markup and the example figures read plainly as text.

Rescued on 2026-12-31 from the git-ignored folder `reports/prototype-forecast-or-dashboard/project/` in the owner's checkout, where it was on no branch. The four files are byte for byte as found.
