// The page left on GitHub Pages at the web build's old address, https://random11235.github.io/forecaster-next-gen/
// (#542, spec #399's "Moving from the Pages site"): it sends the EM to the new address, handing over the data their
// browser keeps at the old one first (src/app/pagesMove.ts). Run with `npm run build:pages-move -- <new address>`,
// which builds the app first; it writes dist/pages/, the site: the page as index.html, and again as 404.html, so any
// old path still finds it. Published once, by hand, by .github/workflows/pages-move.yml; Pages then keeps serving it.
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const site = new URL('../dist/pages/', import.meta.url)

const { escapeHtml }: typeof import('../src/app/html.js') = await import(new URL('../dist/app/html.js', import.meta.url).href)

/** `address` as the new address the page sends the EM to: an `https` origin's root, refused as anything else. */
export function newAddress(address: string | undefined): string {
  const url = URL.canParse(address ?? '') ? new URL(address ?? '') : undefined
  if (url?.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`Give the new address as an https origin's root, such as https://forecaster.example.workers.dev/, not ${JSON.stringify(address)}.`)
  }
  return url.href
}

/** The page left at the old address, sending the EM to `newUrl`, with `script` (`offerMove`'s bundle) at its end. */
export function pagesMovePage(newUrl: string, script: string): string {
  const link = `<a href="${escapeHtml(newUrl)}">${escapeHtml(newUrl)}</a>`
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>The Forecaster has moved</title>
  <style>
    body { font-family: system-ui, sans-serif; color: #1c1c1e; background: #fafafa; margin: 0; }
    main { max-width: 36rem; margin: 4rem auto; padding: 0 1.5rem; line-height: 1.5; }
    h1 { font-size: 1.5rem; }
    button { font: inherit; padding: 0.5rem 1rem; border-radius: 6px; border: 1px solid #1c1c1e; background: #1c1c1e; color: #fff; cursor: pointer; }
    [role="status"] { min-height: 1.5em; }
  </style>
</head>
<body>
  <main>
    <h1>The Forecaster has moved</h1>
    <p>Its new address is ${link}. Update your bookmarks to it.</p>
    <section id="move" hidden>
      <p>Your teams, inputs and forecast ledger are kept in this browser, at the old address. Move them to the new one: once it has them, they are deleted here and you are taken there.</p>
      <button type="button">Move my data</button>
      <p role="status"></p>
    </section>
  </main>
  <script>${script}</script>
</body>
</html>
`
}

/** The page left at the old address, sending the EM to `address`, its script bundled in. */
export async function pagesMoveSite(address: string): Promise<string> {
  const newUrl = newAddress(address)
  const bundled = await build({
    absWorkingDir: root,
    stdin: {
      contents: `import { offerMove } from './src/app/pagesMove.ts'\nofferMove(window, ${JSON.stringify(newUrl)})`,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    write: false,
    logLevel: 'warning',
  })
  const script = bundled.outputFiles[0]?.text ?? ''
  if (script.includes('</script')) throw new Error('The bundled script would close its <script> tag early.')
  return pagesMovePage(newUrl, script)
}

if (import.meta.main) {
  const page = await pagesMoveSite(process.argv[2] ?? '')
  mkdirSync(site, { recursive: true })
  for (const file of ['index.html', '404.html']) writeFileSync(new URL(file, site), page)
  console.log(`Wrote the page left on GitHub Pages to ${fileURLToPath(site)}`)
}
