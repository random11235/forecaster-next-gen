// Claude Code's transcripts, read strictly (ADR 0009, as amended by #596 and #615): the harness's adapter, giving
// harness-neutral turns with an opaque response key. Only each assistant entry's `message.model`, `message.id`,
// `requestId`, `timestamp`, the four token counts, `iterations`' types, and, where a step other than `message` is
// among them, each step's model and four counts, `gitBranch`, `version`, `effort`, and, where present,
// `requestSessionId` and `forkedFrom.sessionId` are read: never a message's content, nor anything else.

/** One line of a response, as recorded: what a ledger line is built from, its branch read but never kept. */
export interface Turn {
  /** The response's key, `message.id` (ADR 0011): lines with one key are one response. */
  key: string
  /** The session that made the request. */
  sessionId: string
  time: string
  harnessVersion: string
  /** The turn's `effort`, never `perTurnEffort`; null where it names none. */
  effort: string | null
  branch: string
  /**
   * The response's tokens by model, each its own ledger line: one for a plain response, and one more for each other
   * model its steps ran on (an advisor's, a fallback's), by the rule in `byModel`.
   */
  models: ModelTokens[]
}

/** Uncached input, cache reads, cache writes and output, as the transcript counts them. */
export interface Tokens {
  input: number
  cacheRead: number
  cacheWrite: number
  output: number
}

/** One model's share of a response, under its key: the response's for its own model, else the response's and the model's. */
export interface ModelTokens {
  key: string
  model: string
  tokens: Tokens
}

/** What one transcript line is to a reader. */
export type TranscriptLine =
  /** Not an assistant entry: read past. */
  | { kind: 'other' }
  /** `<synthetic>`, or a compaction's copy with its four counts 0: read past, counted nowhere. */
  | { kind: 'dropped' }
  /**
   * An assistant entry missing a field read, or with one of the wrong kind: the cursor stops here, and at its response.
   * With the Claude Code version that wrote it, where it names one.
   */
  | { kind: 'held'; key: string | undefined; version: string | undefined }
  /** Not JSON: before the last line, lost for good; the last line, a write in progress. */
  | { kind: 'notJson' }
  | { kind: 'turn'; turn: Turn }

const COUNTS = ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'output_tokens'] as const

/** One line of a Claude Code transcript of session `sessionId`. */
export function readTranscriptLine(line: string, sessionId: string): TranscriptLine {
  let entry: unknown
  try {
    entry = JSON.parse(line)
  } catch {
    return { kind: 'notJson' }
  }
  if (!isObject(entry) || entry.type !== 'assistant') return { kind: 'other' }
  const message = entry.message
  const writtenBy = isText(entry.version) ? entry.version : undefined
  if (!isObject(message)) return { kind: 'held', key: undefined, version: writtenBy }
  const held: TranscriptLine = { kind: 'held', key: isText(message.id) ? message.id : undefined, version: writtenBy }
  if (message.model === '<synthetic>') return { kind: 'dropped' }
  const usage = message.usage
  if (!isObject(usage)) return held
  const total = tokensOf(usage)
  if (total === undefined) return held
  if (KINDS.every((kind) => total[kind] === 0)) return { kind: 'dropped' }
  const steps = stepsOf(usage.iterations)
  if (steps === 'held') return held
  const { requestId, timestamp, gitBranch, version, effort, requestSessionId, forkedFrom } = entry
  if (![message.model, message.id, requestId, timestamp, version].every(isText) || typeof gitBranch !== 'string') return held
  if (effort !== undefined && effort !== null && !isText(effort)) return held
  if (requestSessionId !== undefined && !isText(requestSessionId)) return held
  if (forkedFrom !== undefined && !(isObject(forkedFrom) && isText(forkedFrom.sessionId))) return held
  return {
    kind: 'turn',
    turn: {
      key: message.id as string,
      sessionId: (requestSessionId as string | undefined) ?? (isObject(forkedFrom) ? (forkedFrom.sessionId as string) : sessionId),
      time: timestamp as string,
      harnessVersion: version as string,
      effort: typeof effort === 'string' ? effort : null,
      branch: gitBranch as string,
      models: byModel(message.id as string, message.model as string, total, steps),
    },
  }
}

/** The step types whose counts are read: the response's own, an advisor call's, a fallback's and a compaction's. */
const STEP_TYPES = new Set(['message', 'advisor_message', 'fallback_message', 'compaction'])

/** A step of a response, on the model it names, or the response's own where it names none. */
interface Step {
  model: string | undefined
  tokens: Tokens
}

/**
 * A usage's `iterations`, read: none where it lists no step but the response's own (`message`), whose counts the
 * top-level ones already are; else every step, each of a type read with its four counts and, where it names one, its
 * model. A type no rule reads, or a step missing a count, is held.
 */
function stepsOf(iterations: unknown): Step[] | 'held' {
  if (iterations === undefined) return []
  if (!Array.isArray(iterations) || !iterations.every((item) => isObject(item) && STEP_TYPES.has(item.type as string))) return 'held'
  if (iterations.every((item: Record<string, unknown>) => item.type === 'message')) return []
  const steps: Step[] = []
  for (const item of iterations as Record<string, unknown>[]) {
    const tokens = tokensOf(item)
    if (tokens === undefined || (item.model !== undefined && !isText(item.model))) return 'held'
    steps.push({ model: item.model as string | undefined, tokens })
  }
  return steps
}

const KINDS = ['input', 'cacheRead', 'cacheWrite', 'output'] as const

/** A usage's or a step's four counts; none where one isn't a count. */
function tokensOf(usage: Record<string, unknown>): Tokens | undefined {
  const [input, cacheRead, cacheWrite, output] = COUNTS.map((key) => usage[key])
  return isCount(input) && isCount(cacheRead) && isCount(cacheWrite) && isCount(output) ? { input, cacheRead, cacheWrite, output } : undefined
}

/**
 * A response's tokens by model (ADR 0009, as #615 amends it), from its `total` (the top-level counts) and its steps,
 * each count on its own: each model other than the response's `own` at its own steps added up, and `own` at the higher
 * of its own steps added up and the total less the other models' steps. Right whether the total includes the steps or
 * leaves them out, and a step on another model, such as an advisor's, counts once, under its model.
 */
function byModel(key: string, own: string, total: Tokens, steps: readonly Step[]): ModelTokens[] {
  if (steps.length === 0) return [{ key, model: own, tokens: total }]
  const zero = (): Tokens => ({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0 })
  const ownSteps = zero()
  const others = new Map<string, Tokens>()
  for (const step of steps) {
    const model = step.model ?? own
    const sum = model === own ? ownSteps : (others.get(model) ?? zero())
    for (const kind of KINDS) sum[kind] += step.tokens[kind]
    if (model !== own) others.set(model, sum)
  }
  const ownTokens = zero()
  for (const kind of KINDS) {
    const rest = total[kind] - [...others.values()].reduce((sum, tokens) => sum + tokens[kind], 0)
    ownTokens[kind] = Math.max(ownSteps[kind], rest)
  }
  // another model's line is keyed by the response and the model, so every recorder writes the same ids (ADR 0011)
  return [{ key, model: own, tokens: ownTokens }, ...[...others].map(([model, tokens]) => ({ key: `${key}\n${model}`, model, tokens }))]
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
