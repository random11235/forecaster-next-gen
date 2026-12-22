import { escapeHtml, formatDate } from '../html.js'

// What the Recording usage page's sections share: how it writes an instant, a path or a count, a text to copy, and a
// section closed until it is opened.

/** An instant as the page shows it: `20 Dec 2026, 09:00 UTC`. */
export const shownAt = (at: string): string => `${formatDate(at.slice(0, 10))}, ${at.slice(11, 16)} UTC`

export const code = (text: string): string => `<code>${escapeHtml(text)}</code>`

export const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`

/** `text` to copy, named `label`. Its Copy button shows once the page's script finds a clipboard to write to. */
export function copyable(label: string, text: string): string {
  return `<figure aria-label="${escapeHtml(label)}" class="recording-copy"><pre><code>${escapeHtml(text)}</code></pre><button type="button" hidden>Copy</button></figure>`
}

/** A section at the page's foot, closed: `summary` is the one line that opens it. */
export function closed(summary: string, body: string): string {
  return `      <details>
        <summary>${escapeHtml(summary)}</summary>
        <div>
        ${body}
        </div>
      </details>`
}
