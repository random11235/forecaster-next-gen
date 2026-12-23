// The Recording usage page's script (spec #489). The page works without it: a dialog the server rendered open stays
// open, its Cancel a link. With it, the dialog is modal, so focus stays in it and Escape closes it; the address goes
// back to the page's own as it opens, so Back and Reload never open it again; and each text to copy has a Copy button.
// After one of the page's forms, the part it changed is focused, and its query goes from the address.

/** The page's query that focuses the line saying whether recording is on. */
export const STATUS_FOCUS = 'focus=status'

/** The page's query that focuses Post to your tickets. */
export const POSTING_FOCUS = 'focus=posting'

/** The page's script, for the page at `page`. */
export const recordingUsageScript = (page: string): string => `
(() => {
  const first = document.querySelector('main [autofocus]')
  if (first) first.focus()

  if (navigator.clipboard) {
    for (const figure of document.querySelectorAll('figure.recording-copy')) {
      const button = figure.querySelector('button')
      let reset
      button.hidden = false
      button.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(figure.querySelector('code').textContent)
          button.textContent = 'Copied'
        } catch {
          button.textContent = 'Not copied'
        }
        clearTimeout(reset)
        reset = setTimeout(() => (button.textContent = 'Copy'), 1500)
      })
    }
  }

  if (['?${STATUS_FOCUS}', '?${POSTING_FOCUS}'].includes(location.search)) history.replaceState(null, '', '${page}')

  const dialog = document.querySelector('dialog.recording-dialog')
  if (!dialog) return
  const opener = [...document.querySelectorAll('main a')].find((link) => link.getAttribute('href') === location.pathname + location.search)
  dialog.removeAttribute('open')
  try {
    dialog.showModal()
  } catch {
    dialog.setAttribute('open', '')
    return
  }
  dialog.querySelector('h2').focus()
  history.replaceState(null, '', '${page}')
  dialog.querySelector('a.recording-cancel').addEventListener('click', (event) => {
    event.preventDefault()
    dialog.close()
  })
  dialog.addEventListener('close', () => opener && opener.focus())
  // shown again from the browser's back-forward cache, the page is as it was before the dialog's form was sent
  addEventListener('pageshow', (event) => event.persisted && location.reload())
})()
`
