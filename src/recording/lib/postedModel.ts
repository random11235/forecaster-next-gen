import type { UsageRecord } from '../../cost/usageRecord.js'

// The model a usage comment names (ADR 0014). A transcript gives the model as its agent was set to it, which on some
// clouds is an ARN or a resource path holding an account or project id. A ticket can be public, so only a plain model
// id is posted; the ledger, which stays on this computer, keeps the model as the agent wrote it.

/** What a model whose id can't be posted is posted as, so its tokens still count. */
const UNRECOGNISED = 'unrecognised-model'

/** A plain model id: `claude-opus-5-5`, with a date (`@20250514`), a revision (`-v1:0`) or a context size (`[1m]`) after it or none. */
const PLAIN = /^[a-z0-9][a-z0-9._-]{0,99}(@(\d{8}|latest|default))?(:\d{1,3})?(\[\d{1,3}[km]\])?$/i

/** More digits together than a date has, as an account's or a project's number does. */
const LONG_NUMBER = /\d{9}/

const isPlain = (id: string): boolean => PLAIN.test(id) && !LONG_NUMBER.test(id)

/** `line` as it is exported: its model a plain id, or the plain Claude id its ARN or path ends in, else `unrecognised-model`. */
export function withPostedModel(line: UsageRecord): UsageRecord {
  const model = line['gen_ai.response.model']
  if (isPlain(model)) return line
  const last = model.slice(model.lastIndexOf('/') + 1)
  return { ...line, 'gen_ai.response.model': isPlain(last) && /claude/i.test(last) ? last : UNRECOGNISED }
}
