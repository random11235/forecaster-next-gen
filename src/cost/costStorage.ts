// Where cost/ keeps what it stores, which storage/ implements: types only, so storage/ imports it with `import type`
// and nothing else of cost/ (docs/design/cost.md). It stores nothing yet: agent setups, prices and the costed setup
// join it as the screens that edit them are built (spec #451).

/** What cost/ stores: nothing yet. */
export interface CostStorage {}
