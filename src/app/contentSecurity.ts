/**
 * The Content-Security-Policy the Worker serves the web build's page with (#541, spec #399's "The page"): scripts and
 * styles only the page's own inline ones, each allowed by its hash. Each screen's script and style is a fixed join of
 * the app's constant ones, so every one a screen can render is listed here, and hashed with the page's bundle.
 * test/app/workerAssets.test.ts walks the screens to check none is missing: a screen that renders a new one adds it here.
 */
import { createHash } from 'node:crypto'
import { SHELL_STYLES } from './html.js'
import { FORECAST_SCREEN_SCRIPT } from './milestoneForecastScreen.js'
import { INPUTS_SCREEN_SCRIPTS } from './inputsScreen.js'
import { AGENT_SETUPS_SCRIPT, AGENT_SETUPS_STYLE } from './agentSetupsScreen.js'
import { FORECAST_COST_STYLE } from './lib/forecastCost.js'
import { RECORDING_USAGE_SCRIPT, RECORDING_USAGE_STYLE } from './lib/recordingUsage.js'

/** No page of the app's shows in another's frame, where a click could be led onto its buttons: the Worker's policy, and the local server's (launch.ts). */
export const FRAME_ANCESTORS = "frame-ancestors 'none'"

const SCRIPTS: readonly string[] = [FORECAST_SCREEN_SCRIPT, ...INPUTS_SCREEN_SCRIPTS, AGENT_SETUPS_SCRIPT, RECORDING_USAGE_SCRIPT]
const STYLES: readonly string[] = [...SHELL_STYLES, FORECAST_COST_STYLE, AGENT_SETUPS_STYLE, RECORDING_USAGE_STYLE]

/** The CSP source allowing an inline script or style that holds exactly `code`. */
const hashOf = (code: string): string => `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`

/**
 * The `_headers` file the Worker serves the web build's `page` with: its CSP, no referrer to other sites, and no content
 * sniffing. The referrer policy is `same-origin`, not `no-referrer`: under `no-referrer` a browser sends `Origin: null`
 * on the page's own form POSTs (Disconnect, Sign out), which the backend's Origin check refuses (#578).
 */
export function workerHeaders(page: string): string {
  const bundle = page.match(/<script>([^]*)<\/script>\n<\/body>/)?.[1]
  if (bundle === undefined) throw new Error('The page has no script at its end to hash.')
  return ['/*', `  Content-Security-Policy: ${contentSecurityPolicy(bundle)}`, '  Referrer-Policy: same-origin', '  X-Content-Type-Options: nosniff', ''].join(
    '\n',
  )
}

/**
 * The policy for a page whose own script is `bundle`. Beyond its code: its fonts and icon are `data:` URLs; it fetches
 * only from itself and the model prices costing reads (models.dev); its forms post to itself, or to GitHub's sign-in.
 * Style attributes are allowed inline: the graphs size their bars with them, and with nothing else allowed to load, a
 * style can't fetch or send anything.
 */
function contentSecurityPolicy(bundle: string): string {
  const hashes = (codes: readonly string[]): string => [...new Set(codes.map(hashOf))].join(' ')
  return [
    "default-src 'none'",
    `script-src ${hashes([bundle, ...SCRIPTS])}`,
    `style-src ${hashes(STYLES)}`,
    "style-src-attr 'unsafe-inline'",
    'img-src data:',
    'font-src data:',
    "connect-src 'self' https://models.dev/api.json",
    "form-action 'self' https://github.com",
    FRAME_ANCESTORS,
    "base-uri 'none'",
  ].join('; ')
}
