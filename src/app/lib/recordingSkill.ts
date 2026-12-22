import { escapeHtml } from '../html.js'
import type { CiStep } from './ciRecorder.js'
import { ciStepYaml } from './recordingCiStep.js'

// The Forecaster skill (spec #489, "The Recording usage page"; #610): a Claude Code skill the Off page offers to copy
// into `~/.claude/skills/`, written by this copy of the app with its own address and its CI step. Asked to turn on
// recording, Claude opens the address's Recording usage page with its Turn on recording dialog open, for the developer
// to confirm there (a GET only shows it: only the page's own POST turns recording on, architecture-security.md), or
// says to start the app if it isn't answering; and it adds the CI step to the team's workflow as a change for them to
// commit. It installs nothing and posts nothing.

/** Where the skill is copied to. */
const SKILL_FILE = '~/.claude/skills/forecaster/SKILL.md'

/** The skill's text, for the app served at `address` (`http://127.0.0.1:5180`), whose page is at `page` and its dialog at `dialog`. */
function forecasterSkill(address: string, { page, dialog }: { page: string; dialog: string }, step: CiStep | undefined): string {
  const pageAt = `${address}${page}`
  return `---
name: forecaster
description: Turns on Forecaster’s recording of Claude Code usage, and adds its CI step to the team’s GitHub Actions workflow. Use when the developer asks to turn on recording, record usage on tickets, or measure what tickets take with Forecaster.
---

# Turn on Forecaster’s recording

Forecaster, the app on this computer at ${address}, records each Claude Code session’s token usage on the ticket its branch names. The developer turns recording on in Forecaster’s own page: this skill opens it for them, and adds the CI step. It installs nothing and posts nothing.

## 1. Open the Turn on recording dialog

1. Check that Forecaster answers:

   curl -fsS -o /dev/null ${pageAt}

   If ${pageAt} doesn’t answer, ask the developer to start the Forecaster app (\`npm start\` in the folder it was cloned into, or \`node dist/app/main.js\` in an unpacked release), then try again. Don’t start it yourself.
2. Open this address in the developer’s browser: with \`open\` on macOS, \`xdg-open\` on Linux, or \`rundll32 url.dll,FileProtocolHandler\` on Windows.

   ${address}${dialog}

3. Tell the developer the dialog shows the lines it adds to their own Claude Code settings and the past sessions it records, and that they turn recording on by pressing **Turn on recording** there. Never turn recording on yourself: don’t edit Claude Code’s settings, and don’t send the page’s form.

## 2. Add the CI step to the team’s workflow

${step === undefined ? noStep : stepSaid(step)}
`
}

const noStep =
  'This copy of Forecaster can’t name a release for the CI step, so skip it: tell the developer the step comes with a released Forecaster app, on its Recording usage page.'

function stepSaid(step: CiStep): string {
  return `If the repo runs a Claude Code agent in GitHub Actions (a workflow under \`.github/workflows/\` with a step that runs \`claude\` or \`anthropics/claude-code-action\`), add this step right after the agent’s step, in the same job, indented as the job’s other steps are. Give the job \`issues: write\` in its \`permissions\`, keeping the others it has. The step downloads Forecaster’s v${step.version} CI recorder from ${step.repo}’s release and runs it only if it matches the sha256 written in it, so copy it exactly:

\`\`\`yaml
${ciStepYaml(step)}
\`\`\`

Change nothing else. Don’t commit, push or open a pull request: tell the developer which file you changed, for them to review and commit. If no workflow runs an agent, or one already has a step that runs \`forecaster-ci-recorder.mjs\`, say so and change nothing.`
}

/**
 * The page's block, after the steps and as wide as them: where to copy the skill, what it does, and the skill, for the
 * app served at `address`, whose page is at `paths.page` and its dialog at `paths.dialog`.
 */
export function skillSection(address: string, paths: { page: string; dialog: string }, step: CiStep | undefined): string {
  const skill = forecasterSkill(address, paths, step)
  return `    <section class="recording-step recording-skill" aria-labelledby="recording-skill">
        <h2 id="recording-skill">The Forecaster skill</h2>
        <p>Or let Claude Code turn it on. Save this skill as ${code(SKILL_FILE)}, then ask Claude to turn on Forecaster’s recording. It opens this page’s Turn on recording dialog for you to confirm, and adds the CI step to your team’s workflow for you to commit. It installs nothing and posts nothing.</p>
        <figure aria-label="The Forecaster skill"><pre><code>${escapeHtml(skill)}</code></pre></figure>
        <p class="hint">It names this app’s address, ${code(address)}. Started on another port, copy it again.</p>
    </section>
`
}

const code = (text: string): string => `<code>${escapeHtml(text)}</code>`
