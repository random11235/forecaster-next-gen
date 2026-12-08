// What scripts/prototypeCanvas.ts makes from a UI prototype, without a server or a browser: each variant in each state
// as an artboard of a Design canvas, and the canvas's index laying them out, one row per variant. The canvas's format
// is the Design type's (its instructions, and their reference/format.md).

/** What the prototype's canvas shows: its route, and the name of each `?variant=` and `?state=` it renders. */
export interface CanvasConfig {
  /** The canvas's title, for a canvas this makes. */
  title: string
  /** The prototype's route, e.g. `/agent-setups/recording-usage`. */
  route: string
  /** Each variant's key, to its name. The canvas has a row for each, in this order. */
  variants: Record<string, string>
  /** Each state's key, to its name. Each row has a board for each, in this order. */
  states: Record<string, string>
}

/** One artboard: a variant in one state. */
export interface Board {
  variant: string
  state: string
  /** Its path under `project/`. The first board is `Main.dc.html`, the canvas's entry. */
  file: string
  title: string
}

/** The canvas's index, `project/canvas.json`. Keys this doesn't name are kept as they are. */
export interface CanvasIndex {
  [key: string]: unknown
  title: string
  boards: Record<string, Frame>
  order: string[]
  notes: Record<string, Note>
}

/** A board's frame on the canvas, in CSS px. */
export interface Frame {
  [key: string]: unknown
  x: number
  y: number
  w: number
  h: number
}

/** A note on the canvas: a row's title, or a person's sticky or drawing. */
export interface Note {
  [key: string]: unknown
  x: number
  y: number
  text?: string
}

/** Every board is a page this wide. */
export const WIDTH = 1280
/** Between two boards in a row. */
const GAP = 80
/** Between one row's tallest board and the next row's title. */
const ROW_GAP = 120
/** From a row's title down to its boards. */
const TITLE_HEIGHT = 300
/** How far above its boards a row's title sits. */
const TITLE_ABOVE = 260

/** Each variant in each state, as an artboard. */
export function boardsOf(config: CanvasConfig): Board[] {
  return Object.keys(config.variants)
    .flatMap((variant) =>
      Object.entries(config.states).map(([state, name]) => ({ variant, state, file: `${variant}-${state}.dc.html`, title: `${variant}: ${name}` })),
    )
    .map((board, index) => (index === 0 ? { ...board, file: 'Main.dc.html' } : board))
}

/** Where the app serves `board`: the prototype's route with its variant and state, and `canvas=1`. */
export function pageUrl(app: string, route: string, board: Board): string {
  const url = new URL(route, app)
  url.search = new URLSearchParams({ variant: board.variant, state: board.state, canvas: '1' }).toString()
  return url.href
}

/**
 * The artboard for `board`, from the page the app served for it, `height` px tall at {@link WIDTH}. It keeps the page's
 * markup and style and drops its scripts, so the board is the page as it first renders. A link to another variant or
 * state goes to that one's board in Play, and any other link to the app goes nowhere.
 */
export function toArtboard(page: string, board: Board, boards: Board[], height: number): string {
  const css = [...page.matchAll(/<style>([\s\S]*?)<\/style>/g)]
    .map((match) => match[1])
    .join('\n')
    .replace(/(^|[\s}])body\s*\{/g, '$1.app {')
    .replace(/min-height:\s*100vh;?\s*/g, '')
  const literals: string[] = []
  const body = (page.match(/<body[^>]*>([\s\S]*)<\/body>/)?.[1] ?? '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\son[a-z]+="[^"]*"/gi, '')
    .replace(/<form\b[^>]*>/g, '<form>')
    .replace(/href="([^"]*)"/g, (_, href: string) => `href="${boardHref(href, board, boards)}"`)
    // the canvas reads `{{…}}` as a hole to fill: text that has them comes back through one
    .replace(/\{\{[\s\S]*?\}\}/g, (text) => `{{literal${literals.push(text) - 1}}}`)
  const vals = literals.map((text, index) => `literal${index}: ${JSON.stringify(text).replace(/</g, '\\u003c')}`).join(', ')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${board.title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700&amp;family=Geist+Mono&amp;display=swap" rel="stylesheet">
<style>
body{margin:0}
${css}
.app { width: 100%; }
</style>
</helmet>
<div class="app" style="position: relative">
${body.trim()}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${WIDTH},"height":${height}}}'>
class Component extends DCLogic {
renderVals() {
return { ${vals} };
}
}
</script>
</body>
</html>
`
}

/** Where a link on `board`'s page goes on the canvas. */
function boardHref(href: string, board: Board, boards: Board[]): string {
  if (href.startsWith('/')) return '#'
  if (!href.startsWith('?')) return href
  const query = new URLSearchParams(href.slice(1).replace(/&amp;/g, '&'))
  const variant = query.get('variant') ?? board.variant
  const state = query.get('state') ?? board.state
  return boards.find((other) => other.variant === variant && other.state === state)?.file ?? '#'
}

/**
 * The canvas's index with `boards` laid out, each `heights[file]` px tall: one row per variant, titled with its name,
 * each state left to right. A board or row title a person moved sideways stays there, and so does every other board
 * and note, except that what sits below the rows moves down or up as far as the rows grew or shrank. A new state's
 * board goes at the end of its row. `existing` is the index the canvas has, or nothing for a new canvas.
 */
export function layOut(existing: CanvasIndex | undefined, config: CanvasConfig, boards: Board[], heights: Record<string, number>, now: string): CanvasIndex {
  const index = existing ?? newIndex(config.title, now)
  const ours = new Set(boards.map((board) => board.file))
  const placed = boards.flatMap((board) => index.boards[board.file] ?? [])
  const oldBottom = placed.length > 0 ? Math.max(...placed.map((frame) => frame.y + frame.h)) : 0

  const frames: Record<string, Frame> = {}
  const titles: Record<string, Note> = {}
  let top = placed.length > 0 ? Math.min(...placed.map((frame) => frame.y)) : 0
  for (const [variant, name] of Object.entries(config.variants)) {
    const row = boards.filter((board) => board.variant === variant)
    let right = Math.max(-GAP, ...row.flatMap((board) => index.boards[board.file] ?? []).map((frame) => frame.x + frame.w))
    for (const board of row) {
      const frame = index.boards[board.file]
      const x = frame ? frame.x : (right += GAP)
      if (!frame) right += WIDTH
      const h = heights[board.file] ?? frame?.h ?? 900
      frames[board.file] = { ...frame, x, y: top, w: WIDTH, h, title: board.title, expand: 'fill', is_interactive: true }
    }
    const lefts = row.map((board) => frames[board.file]!.x)
    const rights = row.map((board) => frames[board.file]!.x + WIDTH)
    const id = `row${variant}`
    titles[id] = {
      text: `${variant}: ${name}`,
      kind: 'title1',
      ...index.notes[id],
      x: index.notes[id]?.x ?? Math.min(...lefts),
      y: top - TITLE_ABOVE,
      maxW: Math.max(...rights) - Math.min(...lefts),
    }
    top += Math.max(...row.map((board) => frames[board.file]!.h)) + ROW_GAP + TITLE_HEIGHT
  }
  const newBottom = top - ROW_GAP - TITLE_HEIGHT
  const below = <T extends { y: number }>(item: T): T => (placed.length > 0 && item.y >= oldBottom ? { ...item, y: item.y + newBottom - oldBottom } : item)

  const others = <T extends { y: number }>(items: Record<string, T>, skip: (key: string) => boolean): Record<string, T> =>
    Object.fromEntries(Object.entries(items).flatMap(([key, item]) => (skip(key) ? [] : [[key, below(item)]])))
  return {
    ...index,
    boards: { ...others(index.boards, (file) => ours.has(file)), ...frames },
    order: [...index.order, ...boards.map((board) => board.file).filter((file) => !index.order.includes(file))],
    notes: { ...others(index.notes, (id) => id in titles), ...titles },
  }
}

/** The index of a canvas this makes, as the Design type sets it out. */
function newIndex(title: string, now: string): CanvasIndex {
  return {
    v: 3,
    createdOnFiles: { v: 1, at: now },
    title,
    launch: { view: 'canvas' },
    pages: [],
    boards: {},
    order: [],
    notes: {},
    designSystems: [],
  }
}
