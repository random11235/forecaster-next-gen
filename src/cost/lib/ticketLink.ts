import type { TicketLink } from '../../forecast/costingPort.js'

/** A ticket as a screen names it: `#12` for an issue numbered 12, else the last part of where it is shown (`ABC-12`). */
export function ticketLink(url: string): TicketLink {
  const trimmed = url.replace(/\/+$/, '')
  const last = trimmed.slice(trimmed.lastIndexOf('/') + 1)
  return { url, name: /^\d+$/.test(last) ? `#${last}` : last }
}
