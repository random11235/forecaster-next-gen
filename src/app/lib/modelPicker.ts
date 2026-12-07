import type { CatalogueChoice, HarnessChoice } from '../../forecast/index.js'
import { escapeHtml } from '../html.js'

// Add a setup's model picker (spec #451, ticket #459): models.dev's catalogue by provider, in its order (the harnesses'
// own providers first, #475), each model by its name, provider and id, with a box to find one (findModelScript.ts),
// the provider each harness records named, and adding by name beside it; or, with no catalogue, adding by name alone.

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
