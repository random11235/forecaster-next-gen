// The movement check's actions on the Agent setups screen (#651): adding a setup, then saving its sections as they
// change, as Inputs does, opening its prices to override them, and opening a typed price's chip.
import { BOTH, centre, enter, enterAt, fillAt, screen, type Action } from './drive.ts'

const ADD = '#add-setup form button[type=submit]'
/** The usage form's fields, in the order the EM fills them in. */
const USAGE = ['input', 'output', 'cacheWrite', 'cacheRead'].flatMap((kind) => [`${kind}-low`, `${kind}-high`])
const usageField = (name: string): string => `#usage input[name=${name}]`
const plan = (chosen: 'metered' | 'subscription'): string => `#plan input[name=plan][value=${chosen}]`
const OVERRIDE = '#prices details.override > summary'
/** The chip on the Input price typed below, which models.dev reads differently. */
const INPUT_CHIP = '#prices details.reads-differently[data-kind=input] > summary'

export const AGENT_SETUP_ACTIONS: readonly Action[] = [
  {
    name: 'adds an agent setup',
    builds: BOTH,
    prepare: (page) => {
      screen(page, 'Agent setups')
      // the web build shows the screen in place, after the page's own load
      page.run('wait', '.setup-list a.add')
      centre(page, '.setup-list a.add')
      page.run('click', '.setup-list a.add')
      page.run('wait', ADD)
      page.run('select', '#add-setup select[name=harness]', 'claudeCode')
      page.run('select', '#add-setup select[name=effort]', 'medium')
      page.run('fill', '#add-setup input[name=provider]', 'anthropic')
      page.run('fill', '#add-setup input[name=model]', 'claude-opus-5-5')
      centre(page, ADD)
    },
    act: (page) => page.run('click', ADD),
    landed: (page) => {
      page.run('wait', '#usage')
    },
  },
  {
    name: "saves usage per ticket's first field before the others",
    builds: BOTH,
    prepare: (page) => centre(page, '#usage table.usage'),
    act: (page) => enterAt(page, usageField(USAGE[0]!), '1000'),
  },
  {
    // the rest but the last are filled in unrecorded, the focus staying in the form, so its last field completes it
    name: "saves usage per ticket's last field, completing it",
    builds: BOTH,
    prepare: (page) => {
      for (const [at, name] of USAGE.slice(1, -1).entries()) fillAt(page, usageField(name), String(2000 + at * 1000))
      page.run('focus', usageField(USAGE[USAGE.length - 1]!))
      page.run('wait', '--load', 'networkidle')
      centre(page, '#usage table.usage')
    },
    act: (page) => enterAt(page, usageField(USAGE[USAGE.length - 1]!), '90000'),
  },
  {
    name: 'switches the pricing plan to a subscription',
    builds: BOTH,
    prepare: (page) => centre(page, '#plan'),
    act: (page) => page.run('click', plan('subscription')),
  },
  {
    name: "saves a subscription's seats before its fee",
    builds: BOTH,
    prepare: (page) => centre(page, '#plan'),
    act: (page) => enter(page, 'Seats', '3'),
  },
  {
    name: 'switches the pricing plan back to metered',
    builds: BOTH,
    prepare: (page) => centre(page, '#plan'),
    act: (page) => page.run('click', plan('metered')),
  },
  {
    name: 'opens Override prices',
    builds: BOTH,
    prepare: (page) => centre(page, OVERRIDE),
    act: (page) => page.run('click', OVERRIDE),
  },
  {
    name: 'saves an overriding price',
    builds: BOTH,
    prepare: (page) => centre(page, '#prices input[name=input]'),
    act: (page) => enterAt(page, '#prices input[name=input]', '5'),
  },
  {
    // its panel floats over the table, so opening it moves nothing (#681)
    name: "opens a typed price's chip",
    builds: BOTH,
    prepare: (page) => {
      page.run('wait', INPUT_CHIP)
      centre(page, INPUT_CHIP)
    },
    act: (page) => page.run('click', INPUT_CHIP),
  },
]
