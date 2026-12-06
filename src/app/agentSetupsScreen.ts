import type { AgentSetupsView } from '../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml, htmlPage, type PageHeader } from './html.js'

/** The Agent setups screen: the team's agent setups, or, until the EM adds one, its empty state. */
export function renderAgentSetupsScreen(view: AgentSetupsView): string {
  const shell = { sidebar: { agentSetups: true } }
  if (view.setups.length === 0) return htmlPage(AGENT_SETUPS_PATH, EMPTY_STATE_HEADER, '', shell)
  const setups = view.setups.map(({ name }) => `        <li>${escapeHtml(name)}</li>`).join('\n')
  const list = `    <section aria-label="Agent setups">
      <ul class="agent-setups">
${setups}
      </ul>
    </section>`
  return htmlPage(AGENT_SETUPS_PATH, HEADER, list, shell)
}

const HEADER: PageHeader = {
  heading: 'Agent setups',
  lede: 'The ways your team builds its tickets with AI agents, and what each bills.',
}

const EMPTY_STATE_HEADER: PageHeader = { ...HEADER, heading: 'No agent setups yet.' }
