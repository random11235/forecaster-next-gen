import { describe, expect, it } from 'vitest'
import { boardsOf, layOut, pageUrl, toArtboard, type CanvasConfig, type CanvasIndex } from '../../scripts/canvasArtboards.ts'

const CONFIG: CanvasConfig = {
  title: 'Settings page: two variants',
  route: '/settings',
  variants: { A: 'List', B: 'Tabs' },
  states: { off: 'Off', on: 'On' },
}
const BOARDS = boardsOf(CONFIG)
const [MAIN, A_ON, B_OFF, B_ON] = BOARDS

/** A page as the app serves it, with `main` inside its shell. */
function page(main: string): string {
  return `<!doctype html><html><head><style id="fonts">@font-face { src: url(data:font/woff2;base64,AAAA) }</style>
<style>
    body {
      margin: 0; min-height: 100vh; display: grid;
    }
    a { color: teal; }
</style></head>
<body>
  <nav><a href="/inputs" aria-current="page">Inputs</a></nav>
  <main>${main}</main>
  <script>document.title = 'x'</script>
</body></html>`
}

describe('boardsOf', () => {
  it('makes a board of each variant in each state, the first one Main', () => {
    expect(BOARDS.map((board) => [board.file, board.title])).toEqual([
      ['Main.dc.html', 'A: Off'],
      ['A-on.dc.html', 'A: On'],
      ['B-off.dc.html', 'B: Off'],
      ['B-on.dc.html', 'B: On'],
    ])
  })
})

describe('pageUrl', () => {
  it('asks the route for the board in canvas mode', () => {
    expect(pageUrl('http://127.0.0.1:5199/', CONFIG.route, B_ON!)).toBe('http://127.0.0.1:5199/settings?variant=B&state=on&canvas=1')
  })
})

describe('toArtboard', () => {
  const artboard = (main: string, board = MAIN!): string => toArtboard(page(main), board, BOARDS, 1400)

  it('is a fluid page as tall as the measured page, in the canvas format', () => {
    const made = artboard('<p>Hi</p>')
    expect(made).toContain('<script src="./support.js"></script>')
    expect(made).toContain('<title>A: Off</title>')
    expect(made).toContain(`data-props='{"$preview":{"width":1280,"height":1400}}'`)
    expect(made).toContain('class Component extends DCLogic')
    expect(made).toContain('<div class="app" style="position: relative">')
  })

  it("moves the page's style onto the board, without its inline fonts or full-window height", () => {
    const made = artboard('<style>.proto { gap: 8px; }</style><p class="proto">Hi</p>')
    expect(made).toContain('.app {')
    expect(made).toContain('.proto { gap: 8px; }')
    expect(made).toContain('fonts.googleapis.com')
    expect(made).not.toContain('@font-face')
    expect(made).not.toContain('min-height: 100vh')
    expect(made).not.toMatch(/^\s*body \{\n/m)
  })

  it("drops the page's scripts, event handlers, comments and form targets", () => {
    const made = artboard('<!-- note --><form method="post" action="/save"><button onclick="go()">Save</button></form>')
    expect(made).not.toContain("document.title = 'x'")
    expect(made).not.toContain('onclick')
    expect(made).not.toContain('note')
    expect(made).toContain('<form><button>Save</button></form>')
  })

  it('points a link to another variant or state at its board, and an app link nowhere', () => {
    const made = artboard('<a href="?variant=B&amp;state=on">B on</a><a href="?state=on">on</a><a href="?variant=C&amp;state=on">gone</a>', B_OFF)
    expect(made).toContain('<a href="B-on.dc.html">B on</a>')
    expect(made).toContain('<a href="B-on.dc.html">on</a>')
    expect(made).toContain('<a href="#">gone</a>')
    expect(made).toContain('<a href="#" aria-current="page">Inputs</a>')
  })

  it('keeps text in double braces as text, not a hole', () => {
    const made = artboard('<code>GH_TOKEN: ${{ github.token }}</code>', A_ON)
    expect(made).toContain('<code>GH_TOKEN: ${{literal0}}</code>')
    expect(made).toContain('literal0: "{{ github.token }}"')
  })
})

describe('layOut', () => {
  const NOW = '2026-12-08T10:00:00Z'
  const tall = { 'Main.dc.html': 1000, 'A-on.dc.html': 1500, 'B-off.dc.html': 900, 'B-on.dc.html': 900 }

  it('starts a canvas with a row for each variant, titled, the rows far enough apart', () => {
    const index = layOut(undefined, CONFIG, BOARDS, tall, NOW)
    expect(index.createdOnFiles).toEqual({ v: 1, at: NOW })
    expect(index.title).toBe(CONFIG.title)
    expect(index.order).toEqual(['Main.dc.html', 'A-on.dc.html', 'B-off.dc.html', 'B-on.dc.html'])
    expect(index.boards['A-on.dc.html']).toEqual({
      x: 1360,
      y: 0,
      w: 1280,
      h: 1500,
      title: 'A: On',
      expand: 'fill',
      is_interactive: true,
    })
    expect(index.boards['B-off.dc.html']).toMatchObject({ x: 0, y: 1920 })
    expect(index.notes['rowA']).toEqual({ x: 0, y: -260, text: 'A: List', kind: 'title1', maxW: 2640 })
    expect(index.notes['rowB']).toMatchObject({ y: 1660, text: 'B: Tabs' })
  })

  it('keeps what a person placed or added, and moves what sits below the rows when they grow', () => {
    const before = layOut(undefined, CONFIG, BOARDS, tall, NOW)
    const placed: CanvasIndex = {
      ...before,
      title: 'Renamed',
      boards: { ...before.boards, 'A-on.dc.html': { ...before.boards['A-on.dc.html']!, x: 1500 }, 'Extra.dc.html': { x: 0, y: 4000, w: 800, h: 600 } },
      order: [...before.order, 'Extra.dc.html'],
      notes: { ...before.notes, rowA: { ...before.notes['rowA']!, size: 'l' }, sticky: { x: 900, y: 4000, text: 'Question' } },
    }
    const after = layOut(placed, CONFIG, BOARDS, { ...tall, 'B-on.dc.html': 1200 }, NOW)
    expect(after.title).toBe('Renamed')
    expect(after.createdOnFiles).toEqual(before.createdOnFiles)
    expect(after.boards['A-on.dc.html']).toMatchObject({ x: 1500 })
    expect(after.notes['rowA']).toMatchObject({ size: 'l' })
    expect(after.boards['B-on.dc.html']).toMatchObject({ h: 1200 })
    expect(after.boards['Extra.dc.html']).toMatchObject({ y: 4300 })
    expect(after.notes['sticky']).toMatchObject({ y: 4300 })
    expect(after.order).toEqual(['Main.dc.html', 'A-on.dc.html', 'B-off.dc.html', 'B-on.dc.html', 'Extra.dc.html'])
  })

  it('puts a new state at the end of its row', () => {
    const before = layOut(undefined, CONFIG, BOARDS, tall, NOW)
    const three = { ...CONFIG, states: { ...CONFIG.states, broken: 'Broken' } }
    const after = layOut(before, three, boardsOf(three), { ...tall, 'A-broken.dc.html': 900, 'B-broken.dc.html': 900 }, NOW)
    expect(after.boards['A-broken.dc.html']).toMatchObject({ x: 2720, y: 0 })
    expect(after.order).toEqual([...before.order, 'A-broken.dc.html', 'B-broken.dc.html'])
  })
})
