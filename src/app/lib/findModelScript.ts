/**
 * Add a setup's find box (#475): models.dev lists a model under dozens of providers, so typing in the box narrows the
 * model picker to the models whose name, provider or id holds each word typed, case aside, a provider left with none
 * dropped. The model picked, and the blank, stay whatever is typed; Enter in the box doesn't add the setup. Without the script the box stays hidden, the picker
 * whole. It begins with `;`, as it follows the Inputs script in one `<script>`.
 */
export const FIND_MODEL_SCRIPT = `;
(() => {
  const select = document.querySelector('select[name=pick]')
  const box = document.querySelector('label.find-model')
  if (!select || !box) return
  const blank = select.querySelector(':scope > option')
  const groups = [...select.querySelectorAll('optgroup')].map((group) => ({ group, options: [...group.children] }))
  box.hidden = false
  const input = box.querySelector('input')
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault()
  })
  input.addEventListener('input', (event) => {
    const picked = select.value
    const words = event.target.value.toLowerCase().split(/\\s+/).filter(Boolean)
    const shown = (option) => option.value === picked || words.every((word) => option.textContent.toLowerCase().includes(word))
    const kept = groups.filter(({ group, options }) => {
      group.replaceChildren(...options.filter(shown))
      return group.children.length > 0
    })
    select.replaceChildren(...(blank ? [blank] : []), ...kept.map(({ group }) => group))
    select.value = picked
  })
})()
`
