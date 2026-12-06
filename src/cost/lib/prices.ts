/** The four kinds of token a model bills, each at its own price. */
export type TokenKind = 'input' | 'output' | 'cacheWrite' | 'cacheRead'

/** A model a price source lists: its provider's id, its own id and name, and its price per million tokens of each kind, `undefined` where it lists none. */
export interface CatalogueModel {
  provider: string
  id: string
  name: string
  prices: Record<TokenKind, number | undefined>
}

/** What a read of the price source came to: the models it lists, or why it couldn't be read. */
export type CatalogueRead = { ok: true; models: CatalogueModel[] } | { ok: false; reason: string }

/** Where prices come from: models.dev in both builds (`modelsDev.ts`), a canned source in tests. */
export interface PriceSource {
  read(): Promise<CatalogueRead>
}
