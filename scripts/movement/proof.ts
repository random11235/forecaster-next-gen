// The movement recorder proved in Chrome (spec #641): small pages whose moves are known, each with an `act()` that
// does one thing, and the moves the recorder must find. Only a real browser lays out a page, so only it can prove that
// the recorder sees what moved and nothing else.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { movesIn, WINDOW_SCROLL, type Move } from './moves.ts'
import type { Page } from './page.ts'

interface ProofPage {
  name: string
  body: string
  /** The script defining `act()`. */
  act: string
  moves: Move[]
}

const PAGES: readonly ProofPage[] = [
  {
    name: 'nothing moves',
    body: '<p id="still">Still</p>',
    act: `document.getElementById('still').style.color = 'red'`,
    moves: [],
  },
  {
    name: 'scroll only',
    body: '<div style="height: 3000px"><p>Tall</p></div>',
    act: 'window.scrollTo(0, 300)',
    moves: [{ element: WINDOW_SCROLL, kind: 'once', offsets: [[0, 300]], others: [] }],
  },
  {
    name: 'a bounce',
    body: '<p id="bounces">Bounces</p>',
    act: `const pushes = document.createElement('div')
      pushes.style.height = '20px'
      document.body.prepend(pushes)
      setTimeout(() => pushes.remove(), 300)`,
    moves: [
      {
        element: '#bounces',
        kind: 'returns',
        offsets: [
          [0, 20],
          [0, 0],
        ],
        others: [],
      },
    ],
  },
  {
    name: 'a replaced section',
    body: '<section id="replaced"><p>One</p><p>Two</p></section>',
    act: `const now = document.getElementById('replaced')
      const next = now.cloneNode(true)
      next.insertAdjacentHTML('afterbegin', '<div style="height: 20px"></div>')
      now.replaceWith(next)`,
    moves: [{ element: '#replaced > p "One"', kind: 'once', offsets: [[0, 20]], others: ['#replaced > p "Two"'] }],
  },
  {
    name: 'a single shift',
    body: '<main><p>Below</p></main>',
    act: `document.body.insertAdjacentHTML('afterbegin', '<div style="height: 30px"></div>')`,
    moves: [{ element: 'body > main', kind: 'once', offsets: [[0, 30]], others: [] }],
  },
]

/** Checks the recorder on each proof page, written to `scratch`, throwing on the first it gets wrong. */
export function proveRecorder(page: Page, scratch: string): void {
  for (const proof of PAGES) {
    const file = join(scratch, `movement-${PAGES.indexOf(proof)}.html`)
    writeFileSync(
      file,
      `<!doctype html><html><head><style>body { margin: 0; font: 16px/20px sans-serif } p { margin: 0 }</style></head>` +
        `<body>${proof.body}<script>function act() { ${proof.act} }</script></body></html>`,
    )
    page.run('open', pathToFileURL(file).href)
    const moves = movesIn(page.record(() => page.eval('act()')))
    if (JSON.stringify(moves) !== JSON.stringify(proof.moves))
      throw new Error(`The movement recorder got "${proof.name}" wrong. It should find:\n${JSON.stringify(proof.moves)}\nIt found:\n${JSON.stringify(moves)}`)
  }
}

export const PROOF_NAMES = PAGES.map(({ name }) => name)
