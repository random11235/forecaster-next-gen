import type { AgentSetupsView } from '../forecast/index.js'
import { escapeHtml, htmlPage, type PageHeader } from './html.js'

/** The Agent setups screen: the team's agent setups, or, until the EM adds one, its empty state. */
export function renderAgentSetupsScreen(view: AgentSetupsView): string {
  const sidebar = { agentSetups: true }
  if (view.setups.length === 0) return htmlPage('/agent-setups', EMPTY_STATE_HEADER, '', undefined, sidebar)
  const setups = view.setups.map(({ name }) => `        <li>${escapeHtml(name)}</li>`).join('\n')
  const list = `    <section aria-label="Agent setups">
      <ul class="agent-setups">
${setups}
      </ul>
    </section>`
  return htmlPage('/agent-setups', HEADER, list, undefined, sidebar)
}

const HEADER: PageHeader = {
  heading: 'Agent setups',
  lede: 'The ways your team builds its tickets with AI agents, and what each bills.',
}

const EMPTY_STATE_HEADER: PageHeader = { ...HEADER, heading: 'No agent setups yet.' }
