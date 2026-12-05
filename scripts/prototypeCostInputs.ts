// PROTOTYPE, throwaway: never merge. Map "Cost forecasting" (#435), ticket "Where are agent setups and usage entered?"
// (https://github.com/random11235/forecaster-next-gen/issues/450).
//
// Three variants of where the EM enters the team's agent setups (harness, model from models.dev, effort, pricing plan,
// price overrides) and their usage per ticket (four ranges, typed or measured), and picks the costed setup:
// A, a section on Inputs; B, a screen of its own; C, add-a-setup steps like the tracker's setup. Switch with
// `?variant=A|B|C` or ← → in the bar; `?scenario=three|one|none`. The app's own frame and stylesheet (`htmlPage`);
// sample catalogue and usage; all state in memory. Run: `npm run prototype:cost-inputs`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const { htmlPage }: typeof import('../src/app/html.js') = await import(new URL('../dist/app/html.js', import.meta.url).href)

const read = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8')

const STYLE = `<style>${read('./prototypeCostLook.css')}${read('./prototypeCostInputs.css')}</style>`
const SCRIPT = [read('./prototypeCostInputs.shared.js'), read('./prototypeCostInputs.variants.js'), 'draw()'].join('\n')
const MAIN = `    ${STYLE}
    <p class="proto-banner">PROTOTYPE · where agent setups are entered (#450) · sample catalogue and usage · nothing saved</p>
    <div id="proto"></div>
    <details class="pf-state"><summary>State</summary><pre id="state"></pre></details>
    <div class="switcher" id="switcher"></div>`

const out = new URL('../dist/prototype/cost-inputs.html', import.meta.url)
mkdirSync(new URL('.', out), { recursive: true })
writeFileSync(out, htmlPage('/inputs', { heading: 'Inputs' }, MAIN, SCRIPT))
const file = fileURLToPath(out)
console.log(`Wrote ${file}\nVariants: ?variant=A|B|C   Scenarios: ?scenario=three|one|none`)
if (!process.env.NO_OPEN) spawn('open', [file], { stdio: 'ignore', detached: true }).unref()
