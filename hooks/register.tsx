import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { MigrationView } from '../types'
import { loadAll } from './vendor/js-yaml.mjs'

const ID = 'curupira-status'
// Change the shape tag when MigrationView changes: stored values outlive a reload.
const migration = atom({ plugin: 'curupira', key: 'migration' } as const, null, {
  shape: 'migration-1',
})

// The migration whose <Name>.md changed last, in any system of the vault.
async function latestNote($: EngineInterface, vault: string) {
  let latest: { name: string; path: string; mtimeMs: number } | undefined
  for (const system of await $.fs.list(vault)) {
    const root = `${vault}/${system.name}/Migrations`
    if (system.kind !== 'dir' || system.name === '_Removed' || !(await $.fs.exists(root))) continue
    for (const folder of await $.fs.list(root)) {
      if (folder.kind !== 'dir') continue
      const name = folder.name.replace(/^\d{6} - /, '')
      const file = (await $.fs.list(`${root}/${folder.name}`)).find(f => f.name === `${name}.md`)
      if (file && (!latest || file.mtimeMs > latest.mtimeMs)) {
        latest = { name, path: `${root}/${folder.name}/${file.name}`, mtimeMs: file.mtimeMs }
      }
    }
  }
  return latest
}

function toView(name: string, note: string): MigrationView {
  const yaml = /^---\r?\n([\s\S]*?)\r?\n---/.exec(note)?.[1] ?? ''
  const front = (loadAll(yaml)[0] ?? {}) as { system?: unknown; status?: unknown }
  return { name, system: String(front.system ?? ''), status: String(front.status ?? '') }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: ID,
      description: 'Show where a curupira migration stands, in a pane',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: ID }, async $ => {
    const vault = await $.env.get('CURUPIRA_VAULT')
    if (!vault) return { text: 'CURUPIRA_VAULT is not set in the shell that started Claude Code.' }

    const note = await latestNote($, vault)
    if (!note) return { text: `No migration found in ${vault}.` }

    const view = toView(note.name, String(await $.fs.read(note.path)))
    await update($, migration, () => view)
    // The default pane fill is a mid grey on ANSI themes: dim and accent text get unreadable.
    await $.ui.open({ id: ID, title: 'Migration', backgroundColor: 'transparent' })
    return { text: `Migration status pane opened: ${view.name}.` }
  })

  on('ui.render', { component: 'Pane', requestId: ID }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const view = await read($, migration)
    if (!view) return <Text dimColor>Run /{ID} to load a migration.</Text>

    return (
      <Box flexDirection="column">
        <Text bold>{view.name}</Text>
        <Text dimColor>{view.system}</Text>
        <Text bold color="claude">{view.status}</Text>
        <Text dimColor>Model: {await $.session.model()}</Text>
      </Box>
    )
  })
}
