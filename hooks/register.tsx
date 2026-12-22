import { atom, read, update } from 'claude-code'
import type { EngineInterface, FsEntry, Register } from 'claude-code'

import type { Found, MigrationView, PaneState } from '../types'
import { readMigration, type MigrationFiles } from './migration'

const ID = 'curupira-status'
// Change the shape tag when PaneState changes: stored values outlive a reload.
const pane = atom({ plugin: 'curupira', key: 'pane' } as const, null, { shape: 'pane-1' })
// The default pane fill is a mid grey on ANSI themes: dim and accent text get unreadable.
const PANE = { id: ID, title: 'Migration', backgroundColor: 'transparent' } as const

type Listed = Found & { mtimeMs: number }

// Every migration of every system, the one whose <Name>.md changed last first.
// Only <system>/Migrations is read, so Archive/ stays out.
async function findMigrations($: EngineInterface, vault: string) {
  const found: Listed[] = []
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

// undefined: missing or empty. null: it could not be read.
async function readFile($: EngineInterface, dir: string, entries: FsEntry[], file: string) {
  if (!entries.some(e => e.name === file && e.kind === 'file' && e.size > 0)) return undefined
  try {
    return String(await $.fs.read(`${dir}/${file}`))
  } catch {
    return null
  }
}

async function loadView($: EngineInterface, { system, name, path }: Found) {
  const entries = await $.fs.list(path)
  if (!entries.some(e => e.name === `${name}.md`)) return null
  const read = (file: string) => readFile($, path, entries, file)
  const files: MigrationFiles = {
    note: await read(`${name}.md`),
    scope: await read('scope.yml'),
    review: await read('review.md'),
    plan: await read('plan.yml'),
  }
  return readMigration(name, system, files)
}

// A migration that vanished since it was listed is shown in the pane, not thrown.
async function show($: EngineInterface, { system, folder, name, path }: Found) {
  let view: MigrationView | null = null
  try {
    view = await loadView($, { system, folder, name, path })
  } catch {
    view = null
  }
  await update($, pane, (): PaneState => ({ screen: 'migration', found: { system, folder, name, path }, view }))
}

async function showList($: EngineInterface, all: Listed[]) {
  const rows = await Promise.all(
    all.map(async ({ system, folder, name, path }) => {
      let note: string | null | undefined
      try {
        note = await readFile($, path, await $.fs.list(path), `${name}.md`)
      } catch {
        note = null
      }
      return { system, folder, name, path, header: readMigration(name, system, { note }).header }
    }),
  )
  await update($, pane, (): PaneState => ({ screen: 'list', rows }))
}

// <system>/<name>, or the folder name where a system repeats a name.
function label(m: Listed, all: Listed[]) {
  const twin = all.some(o => o !== m && o.system === m.system && o.name === m.name)
  return `${m.system}/${twin ? m.folder : m.name}`
}

async function open($: EngineInterface, vault: string, wanted: string) {
  if (!(await $.fs.exists(vault))) return `CURUPIRA_VAULT points to a folder that does not exist: ${vault}`

  const all = await findMigrations($, vault)
  if (!all.length) return `No migration found in ${vault}. Start one with /curupira:discover.`

  if (!wanted) {
    await showList($, all)
    // focus: arrows and Enter work at once. rows: inline, the three-line rows show without scrolling.
    await $.ui.open({ ...PANE, focus: true, rows: all.length * 3 })
    return `Migrations listed in the pane: ${all.length}.`
  }

  const query = wanted.toLowerCase()
  const matches = all.filter(m =>
    [m.name, m.folder, `${m.system}/${m.name}`, `${m.system}/${m.folder}`].some(key => key.toLowerCase() === query),
  )
  const names = (list: Listed[]) => list.map(m => label(m, all)).join(', ')
  if (!matches.length) return `No migration matches "${wanted}". Available: ${names(all)}.`
  if (matches.length > 1) return `"${wanted}" matches several migrations, pick one: ${names(matches)}.`

  await show($, matches[0]!)
  await $.ui.open(PANE)
  return `Migration status pane opened: ${matches[0]!.name}.`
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
    const { Box, Button, Text } = $.ui.resolve(e)
    const state = await read($, pane)
    if (!state) return <Text dimColor>Run /{ID} to list the migrations.</Text>

    if (state.screen === 'list') {
      const choose = async (found: Found) => {
        await show($, found)
        // There is no call to hand the keyboard back: closing and reopening without focus does.
        await $.ui.close({ id: ID })
        await $.ui.open(PANE)
      }
      return (
        <Box flexDirection="column">
          {state.rows.map((row, i) => (
            <Button
              key={`${row.system}/${row.folder}`}
              plain
              autoFocus={i === 0 ? true : undefined}
              onPress={() => choose(row)}
            >
              <Box flexDirection="column">
                <Text bold>{row.name}</Text>
                <Text dimColor>{row.system}</Text>
                {row.header.state === 'unreadable' ? (
                  <Text color="warning">⚠ can't read note</Text>
                ) : (
                  <Text color="claude">{(row.header.state === 'ok' && row.header.data.status) || 'no status'}</Text>
                )}
              </Box>
            </Button>
          ))}
        </Box>
      )
    }

    const { found, view } = state
    if (!view) {
      return (
        <Text color="warning">
          ⚠ {found.name} is gone or can't be read. Run /{ID} for the list.
        </Text>
      )
    }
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
