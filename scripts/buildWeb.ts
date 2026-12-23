// The web build (#114): the whole app in one self-contained HTML file, fonts included, shared by sending the file
// (#57). Run with `npm run build:web`, which builds the app first; the file lands at dist/web/forecaster.html.
// The page is the Milestone forecast screen in its empty state, as a first open shows it, with the app's script
// inline at the end: once it runs, it shows the screen and data the EM's browser has kept. `npm run build:web --
// --no-cost` builds it without cost: no Agent setups, and no cost code in the file. It also writes the Worker's assets
// (#541), deployed with wrangler.toml: dist/worker/index.html, the page, and dist/worker/_headers, the headers Cloudflare
// serves it with, its Content-Security-Policy hashing the page's bundle and every script and style its screens render;
// and the Worker's script (#543), the backend that answers /api/*, bundled into dist/backendWorker/worker.js.
import { build, type BuildOptions, type Plugin } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = new URL('../dist/web/forecaster.html', import.meta.url)
const worker = new URL('../dist/worker/', import.meta.url)
const workerScript = new URL('../dist/backendWorker/worker.js', import.meta.url)

const { FONT_FACES }: typeof import('../src/app/fonts.js') = await import(new URL('../dist/app/fonts.js', import.meta.url).href)
const { APP_VERSION }: typeof import('../src/forecast/index.js') = await import(new URL('../dist/forecast/index.js', import.meta.url).href)
const { FEEDBACK_REPO }: typeof import('../src/app/feedbackRepo.js') = await import(new URL('../dist/app/feedbackRepo.js', import.meta.url).href)
const { workerHeaders }: typeof import('../src/app/contentSecurity.js') = await import(new URL('../dist/app/contentSecurity.js', import.meta.url).href)

/**
 * What the bundles get in place of a file, matched by the file an import resolves to: another folder's file of the same
 * name is its own (#280). `src/app/fonts.ts` reads its font files from disk, which a browser can't, so the bundle gets
 * the faces it read. `src/forecast/lib/appVersion.ts` imports `package.json`, which the page is shared without (#57): the
 * bundle gets its version alone, none of its scripts or dependencies. `src/app/feedbackRepo.ts` records no repo, which
 * `npm run build` records in dist/ alone (#370): the bundle gets `feedbackRepo`, the one recorded unless told another.
 * Without `cost`, `src/app/costing.ts`, app/'s one importer of cost/, opens no costing, and the Agent setups screen,
 * which only a costing reaches, draws nothing: the bundle holds no cost code. Without `exports`, `src/app/exporting.ts`,
 * app/'s one importer of export/, opens none: the bundle holds no export code (spec #627).
 */
function inline(feedbackRepo: string | undefined, cost: boolean, exports: boolean): Plugin {
  const inlined: Record<string, string> = {
    [fileURLToPath(new URL('../src/app/fonts.js', import.meta.url))]: `export const FONT_FACES = ${JSON.stringify(FONT_FACES)}`,
    [fileURLToPath(new URL('../package.json', import.meta.url))]: `export default { version: ${JSON.stringify(APP_VERSION)} }`,
    [fileURLToPath(new URL('../src/app/feedbackRepo.js', import.meta.url))]: `export const FEEDBACK_REPO = ${JSON.stringify(feedbackRepo)}`,
    ...(!cost && {
      [fileURLToPath(new URL('../src/app/costing.js', import.meta.url))]: 'export const openAppCosting = () => undefined',
      [fileURLToPath(new URL('../src/app/agentSetupsScreen.js', import.meta.url))]:
        "export const renderAgentSetupsScreen = () => '', AGENT_SETUP_FORMS = new Map(), agentSetupsOpening = () => ({}), agentSetupsPath = () => '', agentSetupsShown = () => ({}), costWarningLines = () => '', RECORDING_USAGE_PATH = '', STATUS_PATH = '', POSTING_PATH = '', RECORDING_FORMS = {}, TURN_ON_DIALOG = {}, REMOVE_DIALOG = '', renderRecordingUsageScreen = () => ''",
    }),
    ...(!exports && { [fileURLToPath(new URL('../src/app/exporting.js', import.meta.url))]: 'export const openAppExporting = () => undefined' }),
  }
  return {
    name: 'inline',
    setup(build) {
      build.onResolve({ filter: /\/(fonts\.js|feedbackRepo\.js|costing\.js|exporting\.js|agentSetupsScreen\.js|package\.json)$/ }, (args) => {
        const file = resolve(args.resolveDir, args.path)
        return file in inlined ? { path: file, namespace: 'inline' } : undefined
      })
      build.onLoad({ filter: /.*/, namespace: 'inline' }, (args) => {
        const contents = inlined[args.path]
        return contents === undefined ? undefined : { contents, loader: 'js' }
      })
    },
  }
}

/**
 * The web build's page, sending Feedback to `feedbackRepo`, or with no Send feedback link for none (#371), and costing
 * unless `cost` is false, and exporting unless `exports` is false. The first page is rendered from a bundle of the app made as the page's script is, so it
 * carries the same repo, and the same sidebar, as the screens the script goes on to show.
 */
export async function webPage(feedbackRepo: string | undefined, { cost = true, exports = true }: { cost?: boolean; exports?: boolean } = {}): Promise<string> {
  const options = {
    plugins: [inline(feedbackRepo, cost, exports)],
    absWorkingDir: root,
    bundle: true,
    target: 'es2022',
    write: false,
    logLevel: 'warning',
  } as const satisfies BuildOptions
  const [browser, renderer] = await Promise.all([
    build({ ...options, entryPoints: ['src/app/webMain.ts'], format: 'iife', platform: 'browser', minify: true }),
    build({
      ...options,
      stdin: {
        contents: [
          "export { openWebApp } from './src/app/webApp.ts'",
          "export { openWebStorage } from './src/storage/webStorage.ts'",
          // `.js`, as the page script imports it, so a build without cost swaps it here too
          "export { openAppCosting } from './src/app/costing.js'",
          "export { systemClock } from './src/app/appContext.ts'",
        ].join('\n'),
        resolveDir: root,
        loader: 'ts',
      },
      format: 'esm',
      platform: 'node',
    }),
  ])
  const script = browser.outputFiles[0]!.text
  if (script.includes('</script')) throw new Error('The bundled script would close its <script> tag early.')

  type Renderer = typeof import('../src/app/webApp.js') &
    typeof import('../src/storage/webStorage.js') &
    typeof import('../src/app/costing.js') &
    typeof import('../src/app/appContext.js')
  const { openWebApp, openWebStorage, openAppCosting, systemClock }: Renderer = await import(
    `data:text/javascript;base64,${Buffer.from(renderer.outputFiles[0]!.text).toString('base64')}`
  )
  const storage = openWebStorage(undefined)
  // the first page fetches nothing: an empty storage has no setup to price
  const costing = openAppCosting(storage, () => Promise.reject(new Error('The first page fetches nothing.')), systemClock())
  const firstOpen = await openWebApp({ storage, ...(costing && { costing }) }).show({ method: 'GET', path: '/' })
  return firstOpen.html.replace('</body>', () => `<script>${script}</script>\n</body>`)
}

if (import.meta.main) {
  const page = await webPage(FEEDBACK_REPO, { cost: !process.argv.includes('--no-cost'), exports: !process.argv.includes('--no-export') })
  mkdirSync(new URL('.', out), { recursive: true })
  writeFileSync(out, page)
  console.log(`Wrote ${fileURLToPath(out)} (${Math.round(page.length / 1024)} KB)`)
  mkdirSync(worker, { recursive: true })
  writeFileSync(new URL('index.html', worker), page)
  writeFileSync(new URL('_headers', worker), workerHeaders(page))
  console.log(`Wrote the Worker's assets to ${fileURLToPath(worker)}`)
  await build({
    absWorkingDir: root,
    entryPoints: ['src/backend/worker.ts'],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    outfile: fileURLToPath(workerScript),
    logLevel: 'warning',
  })
  console.log(`Wrote the Worker's script to ${fileURLToPath(workerScript)}`)
}
