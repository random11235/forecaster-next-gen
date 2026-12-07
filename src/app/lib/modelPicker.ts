import type { CatalogueChoice } from '../../forecast/index.js'
import { escapeHtml } from '../html.js'

// Add a setup's model picker (spec #451, ticket #459): models.dev's catalogue by provider, each model by its name,
// provider and id, with adding by name beside it; or, with no catalogue, adding by name alone.

/** An option of a select, chosen where its value is `chosen`. */
export const option = (value: string, label: string, chosen: string): string =>
  `<option value="${escapeHtml(value)}"${value === chosen ? ' selected' : ''}>${escapeHtml(label)}</option>`

/** The model picker over `catalogue`, `pick` chosen, as Add a setup's form shows it. */
export function modelPicker(catalogue: readonly CatalogueChoice[], pick: string): string {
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
  return `          <div class="fields">
            <label>Model <select name="pick"><option value="">Pick one, or add one by name below</option>${modelGroups}</select></label>
          </div>
          <p class="hint">A model models.dev doesn’t list: add it by its provider and id, and type its prices.</p>`
}
