import type { CatalogueChoice, HarnessChoice } from '../../forecast/index.js'
import { escapeHtml } from '../html.js'

// Add a setup's model picker (spec #451, ticket #459): models.dev's catalogue by provider, in its order (the harnesses'
// own providers first, #475), each model by its name, provider and id, with a box to find one, shown by its script,
// the provider each harness records named, and adding by name beside it; or, with no catalogue, adding by name alone.
// Its markup, script and style are here together, as the script and style find the markup by its classes.

/** An option of a select, chosen where its value is `chosen`. */
export const option = (value: string, label: string, chosen: string): string =>
  `<option value="${escapeHtml(value)}"${value === chosen ? ' selected' : ''}>${escapeHtml(label)}</option>`

/** The model picker over `catalogue`, `pick` chosen, as Add a setup's form shows it, naming each of `harnesses`' providers. */
export function modelPicker(catalogue: readonly CatalogueChoice[], harnesses: readonly HarnessChoice[], pick: string): string {
  // with no catalogue, adding by name is all that's offered
  if (catalogue.length === 0) return `          <p class="hint">models.dev’s catalogue isn’t fetched, so type the model’s provider and id.</p>`
  const providers = [...new Set(catalogue.map(({ provider }) => provider))]
  const modelGroups = providers
    .map(
      (provider) =>
        `<optgroup label="${escapeHtml(provider)}">${catalogue
          .filter((model) => model.provider === provider)
          .map(({ id, name }) => option(`${provider}/${id}`, `${name} · ${provider} · ${id}`, pick))
          .join('')}</optgroup>`,
    )
    .join('')
  const recordedAs = harnesses.map(({ name, provider }) => `${escapeHtml(name)}’s under ${escapeHtml(provider)}`).join(', ')
  return `          <div class="fields">
            <label class="find-model" hidden>Find a model <input type="search" placeholder="opus, gpt, anthropic…" autocomplete="off" spellcheck="false"></label>
            <label>Model <select name="pick"><option value="">Pick one, or add one by name below</option>${modelGroups}</select></label>
          </div>
          <p class="hint">Listed first, the models as the harnesses’ usage records name them: ${recordedAs}. A setup matches its records only on the same provider and id.</p>
          <p class="hint">A model models.dev doesn’t list: add it by its provider and id, and type its prices.</p>`
}

/** The picker's style, beside the screen's own: the find box as the form's other text fields. */
export const MODEL_PICKER_STYLE = `
    .find-model input { font-size: 15px; color: var(--ink); background: transparent; border: 0; border-bottom: 1px solid var(--ink); border-radius: 0; padding: 6px 0; }`

/**
 * Add a setup's find box (#475): models.dev lists a model under dozens of providers, so typing in the box narrows the
 * model picker to the models whose name, provider or id holds each word typed, case aside, a provider left with none
 * dropped. The model picked, and the blank, stay whatever is typed; Enter in the box doesn't add the setup. Without
 * the script the box stays hidden, the picker whole. It begins with `;`, as it follows the Inputs script in one
 * `<script>`.
 */
export const MODEL_PICKER_SCRIPT = `;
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
