// PROTOTYPE, throwaway: never merge. Map "Cost forecasting"
// (https://github.com/random11235/forecaster-next-gen/issues/435): what cost should look like on the Milestone forecast
// screen, in the app's own 1b "Weekly brief" look.
//
// Three variants on the Milestone forecast screen, switchable via `?variant=A|B|C` or ← → in the bar at the bottom;
// `?scenario=` picks the team's agent setups. The page is the app's own frame and stylesheet (`htmlPage` from the build);
// the numbers come from the logic prototype's pure model (`prototypeCostForecast.model.js`), with sample prices and
// usage. All state is in memory. Run: `npm run prototype:cost` (builds, writes dist/prototype/cost.html, opens it).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const { htmlPage }: typeof import('../src/app/html.js') = await import(new URL('../dist/app/html.js', import.meta.url).href)

const read = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8')

const STYLE = `<style>${read('./prototypeCostLook.css')}</style>`

const SCRIPT = [
  read('./prototypeCostForecast.model.js'),
  read('./prototypeCostLook.shared.js'),
  read('./prototypeCostLook.variantA.js'),
  read('./prototypeCostLook.variantB.js'),
  read('./prototypeCostLook.variantC.js'),
  read('./prototypeCostLook.switcher.js'),
].join('\n')

const MAIN = `    ${STYLE}
    <p class="proto-banner">PROTOTYPE · cost forecasting (#435) · sample prices and usage</p>
    <div id="proto"></div>
    <div class="switcher" id="switcher"></div>`

const header = { context: 'Launch', heading: 'Loading the prototype…' }

const out = new URL('../dist/prototype/cost.html', import.meta.url)
mkdirSync(new URL('.', out), { recursive: true })
writeFileSync(out, htmlPage('/', header, MAIN, SCRIPT))
const file = fileURLToPath(out)
console.log(`Wrote ${file}\nVariants: ?variant=A|B|C   Scenarios: ?scenario=one|three|mixed|stale|none`)
if (!process.env.NO_OPEN) spawn('open', [file], { stdio: 'ignore', detached: true }).unref()
