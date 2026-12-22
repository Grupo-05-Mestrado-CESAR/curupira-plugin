import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { readMigration, type MigrationFiles } from './migration'

const ID = 'curupira-status'
// Change the shape tag when MigrationView changes: stored values outlive a reload.
const migration = atom({ plugin: 'curupira', key: 'migration' } as const, null, {
  shape: 'migration-2',
})

type Found = { system: string; folder: string; name: string; path: string; mtimeMs: number }

// Every migration of every system, the one whose <Name>.md changed last first.
// Only <system>/Migrations is read, so Archive/ stays out.
async function findMigrations($: EngineInterface, vault: string) {
  const found: Found[] = []
  for (const system of await $.fs.list(vault)) {
    const root = `${vault}/${system.name}/Migrations`
    if (system.kind !== 'dir' || system.name === '_Removed' || !(await $.fs.exists(root))) continue
    for (const folder of await $.fs.list(root)) {
      if (folder.kind !== 'dir') continue
      const name = folder.name.replace(/^\d{6} - /, '')
      const path = `${root}/${folder.name}`
      const note = (await $.fs.list(path)).find(f => f.name === `${name}.md`)
      if (note) found.push({ system: system.name, folder: folder.name, name, path, mtimeMs: note.mtimeMs })
    }
  }
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs)
}

async function loadView($: EngineInterface, { system, name, path }: Found) {
  const entries = await $.fs.list(path)
  const read = async (file: string) => {
    if (!entries.some(e => e.name === file && e.kind === 'file' && e.size > 0)) return undefined
    try {
      return String(await $.fs.read(`${path}/${file}`))
    } catch {
      return null
    }
  }
  const files: MigrationFiles = {
    note: await read(`${name}.md`),
    scope: await read('scope.yml'),
    review: await read('review.md'),
    plan: await read('plan.yml'),
  }
  return readMigration(name, system, files)
}

// <system>/<name>, or the folder name where a system repeats a name.
function label(m: Found, all: Found[]) {
  const twin = all.some(o => o !== m && o.system === m.system && o.name === m.name)
  return `${m.system}/${twin ? m.folder : m.name}`
}

async function open($: EngineInterface, vault: string, wanted: string) {
  if (!(await $.fs.exists(vault))) return `CURUPIRA_VAULT points to a folder that does not exist: ${vault}`

  const all = await findMigrations($, vault)
  if (!all.length) return `No migration found in ${vault}. Start one with /curupira:discover.`

  const query = wanted.toLowerCase()
  const matches = query
    ? all.filter(m =>
        [m.name, m.folder, `${m.system}/${m.name}`, `${m.system}/${m.folder}`].some(
          key => key.toLowerCase() === query,
        ),
      )
    : all.slice(0, 1)
  const names = (list: Found[]) => list.map(m => label(m, all)).join(', ')
  if (!matches.length) return `No migration matches "${wanted}". Available: ${names(all)}.`
  if (matches.length > 1) return `"${wanted}" matches several migrations, pick one: ${names(matches)}.`

  const view = await loadView($, matches[0]!)
  await update($, migration, () => view)
  // The default pane fill is a mid grey on ANSI themes: dim and accent text get unreadable.
  await $.ui.open({ id: ID, title: 'Migration', backgroundColor: 'transparent' })
  const others = all.filter(m => m !== matches[0])
  return `Migration status pane opened: ${view.name}.${others.length ? ` Others: ${names(others)}.` : ''}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: ID,
      description: 'Show where a curupira migration stands, in a pane',
      argumentHint: '[migration name]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: ID }, async ($, e) => {
    const vault = await $.env.get('CURUPIRA_VAULT')
    if (!vault) return { text: 'CURUPIRA_VAULT is not set in the shell that started Claude Code.' }
    try {
      return { text: await open($, vault, e.args.trim().replace(/^(["'])(.*)\1$/, '$2')) }
    } catch (error) {
      return { text: `Could not read ${vault}: ${error instanceof Error ? error.message : error}` }
    }
  })

  on('ui.render', { component: 'Pane', requestId: ID }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const view = await read($, migration)
    if (!view) return <Text dimColor>Run /{ID} to load a migration.</Text>

    return (
      <Box flexDirection="column">
        <Text bold>{view.name}</Text>
        <Text dimColor>{view.system}</Text>
        {view.header.state === 'ok' ? (
          <Text bold color="claude">{view.header.data.status ?? 'not there yet'}</Text>
        ) : view.header.state === 'absent' ? (
          <Text dimColor>not there yet</Text>
        ) : (
          <Text color="warning">⚠ can't read {view.name}.md right now</Text>
        )}
        <Text dimColor>Model: {await $.session.model()}</Text>
      </Box>
    )
  })
}
