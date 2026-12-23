import type { DatabaseSync } from 'node:sqlite'
import type { ExportSettingsStorage } from '../storage.js'

/* Each team's export settings in the SQLite file, behind sqliteStorage.ts (#633): the endpoint, a row while the export is on. */

/** The team's export settings, kept in the SQLite file `db`. */
export function exportSettingsTable(db: DatabaseSync): ExportSettingsStorage {
  const upsert = db.prepare('INSERT INTO export_settings (team_id, endpoint) VALUES (?, ?) ON CONFLICT (team_id) DO UPDATE SET endpoint = excluded.endpoint')
  const select = db.prepare('SELECT endpoint FROM export_settings WHERE team_id = ?')
  const remove = db.prepare('DELETE FROM export_settings WHERE team_id = ?')

  return {
    exportEndpoint(teamId) {
      const row = select.get(teamId)
      return row === undefined ? undefined : String(row.endpoint)
    },
    saveExportEndpoint(teamId, endpoint) {
      if (endpoint === undefined) remove.run(teamId)
      else upsert.run(teamId, endpoint)
    },
  }
}
