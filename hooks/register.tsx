import { atom, read, update } from 'claude-code'
import type { EngineInterface, FsEntry, Register, RenderChildren } from 'claude-code'

import type { Block, Found, MigrationView, PaneState, Session } from '../types'
import { readMigration, type MigrationFiles } from './migration'

const ID = 'curupira-status'
// Change the shape tag when PaneState changes: stored values outlive a reload.
const pane = atom({ plugin: 'curupira', key: 'pane' } as const, null, { shape: 'pane-2' })
// The default pane fill is a mid grey on ANSI themes: dim and accent text get unreadable.
const PANE = { id: ID, title: 'Migration', backgroundColor: 'transparent' } as const

type Listed = Found & { mtimeMs: number; entries: FsEntry[] }
type ListState = Extract<PaneState, { screen: 'list' }>
type MigrationState = Extract<PaneState, { screen: 'migration' }>

const STAGES = ['scoping', 'researching', 'in-review', 'discovered', 'planning', 'planned']
const RULE_WORDS: Record<string, string> = { 'intentional-change': 'changed', obsolete: 'dropped' }
const VERDICTS: Record<string, [string, 'success' | 'warning' | 'error']> = {
  APPROVE: ['✓', 'success'],
  'APPROVE-WITH-NITS': ['!', 'warning'],
  'REQUEST-CHANGES': ['✗', 'error'],
}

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
      const entries = await $.fs.list(path)
      const note = entries.find(f => f.name === `${name}.md`)
      if (note) found.push({ system: system.name, folder: folder.name, name, path, mtimeMs: note.mtimeMs, entries })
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

// `entries` is the folder listing findMigrations already made, when there is one.
async function loadView($: EngineInterface, { system, name, path, entries: known }: Found & { entries?: FsEntry[] }) {
  const entries = known ?? (await $.fs.list(path))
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

// A figure whose call fails is left out; the rest of the pane still shows.
async function loadSession($: EngineInterface) {
  const session: Session = {}
  try {
    session.model = await $.session.model()
  } catch {}
  try {
    const { cost } = await $.session.usage()
    if (cost) session.cost = { usd: cost.usd, unknown: cost.hasUnknownPrice }
  } catch {}
  try {
    session.agents = (await $.agent.list())
      .filter(a => a.type.startsWith('curupira:') && (a.status === 'running' || a.status === 'waiting'))
      .map(a => ({ type: a.type, model: a.model, usd: a.cost?.usd || undefined }))
  } catch {}
  return session
}

// A migration that vanished since it was listed is shown in the pane, not thrown.
async function loadMigration($: EngineInterface, found: Found & { entries?: FsEntry[] }): Promise<MigrationState> {
  const { system, folder, name, path } = found
  let view: MigrationView | null = null
  try {
    view = await loadView($, found)
  } catch {
    view = null
  }
  return { screen: 'migration', found: { system, folder, name, path }, view, session: await loadSession($) }
}

async function loadList($: EngineInterface, all: Listed[]): Promise<ListState> {
  const rows = await Promise.all(
    all.map(async ({ system, folder, name, path, entries }) => {
      const note = await readFile($, path, entries, `${name}.md`)
      return { system, folder, name, path, header: readMigration(name, system, { note }).header }
    }),
  )
  return { screen: 'list', rows }
}

// Re-reads what is on screen and saves it only if it changed and the screen is still the same.
async function refresh($: EngineInterface) {
  if (!(await $.ui.panes()).some(p => p.id === ID)) return
  const shown = await read($, pane)
  if (!shown) return
  let next: PaneState
  if (shown.screen === 'migration') next = await loadMigration($, shown.found)
  else {
    const vault = await $.env.get('CURUPIRA_VAULT')
    if (!vault) return
    // The focus ring stays on a position, so rows keep theirs while the list is up; new ones go last.
    const order = shown.rows.map(row => row.path)
    const at = ({ path }: Found) => (order.includes(path) ? order.indexOf(path) : order.length)
    next = await loadList($, (await findMigrations($, vault)).sort((a, b) => at(a) - at(b)))
  }
  const before = JSON.stringify(shown)
  if (JSON.stringify(next) === before) return
  await update($, pane, now => (JSON.stringify(now) === before ? next : now))
}

// <system>/<name>, or the folder name where a system repeats a name.
function label(m: Listed, all: Listed[]) {
  const twin = all.some(o => o !== m && o.system === m.system && o.name === m.name)
  return `${m.system}/${twin ? m.folder : m.name}`
}

async function open($: EngineInterface, vault: string, wanted: string, isLatest: () => boolean) {
  if (!(await $.fs.exists(vault))) return `CURUPIRA_VAULT points to a folder that does not exist: ${vault}`

  const all = await findMigrations($, vault)
  if (!all.length) return `No migration found in ${vault}. Start one with /curupira:discover.`

  if (!wanted) {
    const list = await loadList($, all)
    await update($, pane, (): PaneState => list)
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

  const next = await loadMigration($, matches[0]!)
  if (isLatest()) await update($, pane, (): PaneState => next)
  await $.ui.open(PANE)
  return `Migration status pane opened: ${matches[0]!.name}.`
}

export const register: Register = on => {
  let isRefreshing = false
  // Bumped by each command and row choice, so a slow load can't replace a newer screen.
  let latest = 0
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: ID,
      description: 'Show where a curupira migration stands, in a pane',
      argumentHint: '[migration name]',
      immediate: true,
    })
    // Started here so a reload of the mod keeps an open pane refreshing.
    $.clock.every(3000, async () => {
      if (isRefreshing) return
      isRefreshing = true
      try {
        await refresh($)
      } catch {
        // The last screen stays up and the next tick tries again.
      } finally {
        isRefreshing = false
      }
    })
    return next(e)
  })

  on('command.run', { command: ID }, async ($, e) => {
    const vault = await $.env.get('CURUPIRA_VAULT')
    if (!vault) return { text: 'CURUPIRA_VAULT is not set in the shell that started Claude Code.' }
    const turn = ++latest
    try {
      const wanted = e.args.trim().replace(/^(["'])(.*)\1$/, '$2')
      return { text: await open($, vault, wanted, () => turn === latest) }
    } catch (error) {
      return { text: `Could not read ${vault}: ${error instanceof Error ? error.message : error}` }
    }
  })

  on('ui.render', { component: 'Pane', requestId: ID }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    // Every surface the pane draws on has Progress; mobile's table is typed apart.
    const { Progress } = $.ui.resolve(e as typeof e & { surface: 'terminal' })
    const state = await read($, pane)
    if (!state) return <Text dimColor>Run /{ID} to list the migrations.</Text>

    if (state.screen === 'list') {
      const choose = async (found: Found) => {
        const turn = ++latest
        const next = await loadMigration($, found)
        // Dropped if something newer was asked for, or the pane was closed, while loading.
        if (turn !== latest || !(await $.ui.panes()).some(p => p.id === ID)) return
        await update($, pane, (): PaneState => next)
        // There is no call to hand the keyboard back: closing and reopening without focus does.
        await $.ui.close({ id: ID })
        await $.ui.open(PANE)
      }
      if (!state.rows.length) return <Text dimColor>No migration found.</Text>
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

    const { found, view, session } = state
    if (!view) {
      return (
        <Text color="warning">
          ⚠ {found.name} is gone or can't be read. Run /{ID} for the list.
        </Text>
      )
    }

    const note = `${view.name}.md`
    const faded = (line: string) => <Text dimColor>{line}</Text>
    const part = <T,>(data: Block<T>, file: string, draw: (data: T) => RenderChildren) =>
      data.state === 'ok' ? (
        draw(data.data)
      ) : data.state === 'absent' ? (
        faded('not there yet')
      ) : (
        <Text color="warning">⚠ can't read {file} right now</Text>
      )
    const section = (title: string, body: RenderChildren) => (
      <Box flexDirection="column" marginTop={1}>
        <Text bold color="claude">{title}</Text>
        {body}
      </Box>
    )
    const header = view.header.state === 'ok' ? view.header.data : undefined
    const created = header?.created?.replace(/^\d{4}-(\d\d)-(\d\d).*/, '$1/$2')
    const rules = view.rules.state === 'ok' ? view.rules.data : undefined

    return (
      <Box flexDirection="column">
        <Text bold>{view.name}</Text>
        <Text dimColor>{created ? `${view.system} · created ${created}` : view.system}</Text>

        <Box flexDirection="column" marginTop={1}>
          {part(view.header, note, ({ status }) => {
            if (!status) return faded('not there yet')
            const at = STAGES.indexOf(status)
            if (at < 0) return <Text color="claude">status: {status}</Text>
            return (
              <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
                {STAGES.map((stage, i) =>
                  i < at || status === 'planned' ? (
                    <Text color="success">✓ {stage}</Text>
                  ) : i === at ? (
                    <Text bold color="claude">▶ {stage}</Text>
                  ) : (
                    <Text dimColor>○ {stage}</Text>
                  ),
                )}
              </Box>
            )
          })}
        </Box>

        {Object.keys(session).length > 0 &&
          section(
            'This session',
            <Box flexDirection="column">
              {session.model && <Text>model  {session.model}</Text>}
              {session.cost && <Text>cost   US$ {session.cost.usd.toFixed(2)} (estimate)</Text>}
              {session.cost?.unknown && faded('some prices unknown')}
              {session.agents?.map(agent => (
                <Box flexDirection="column">
                  <Text>▶ {agent.type}</Text>
                  {(agent.model || agent.usd) && (
                    <Box paddingLeft={2}>
                      {faded([agent.model, agent.usd && `US$ ${agent.usd.toFixed(2)}`].filter(Boolean).join(' · '))}
                    </Box>
                  )}
                </Box>
              ))}
            </Box>,
          )}

        {section('Goal', part(view.goal, note, goal => <Text>{goal}</Text>))}

        {section(
          'Scope',
          part(view.scope, 'scope.yml', ({ inScope, outOfScope }) => (
            <Box flexDirection="column">
              <Text>modules  {inScope.join(', ') || 'none'}</Text>
              {faded(`${outOfScope} module${outOfScope === 1 ? '' : 's'} out of scope`)}
            </Box>
          )),
        )}

        {section(
          rules ? `Rules (${rules.total})` : 'Rules',
          part(view.rules, 'scope.yml', ({ total, covered, byStatus }) =>
            total ? (
              <Box flexDirection="column">
                <Box width={Math.min(24, e.props.bodyColumns)}>
                  <Progress
                    label={`${covered} of ${total} covered`}
                    value={covered}
                    max={total}
                    valueText=""
                    color={covered === total ? 'success' : 'warning'}
                  />
                </Box>
                {faded(
                  Object.entries(byStatus)
                    .map(([status, count]) => `${RULE_WORDS[status] ?? status} ${count}`)
                    .join(' · '),
                )}
              </Box>
            ) : (
              faded('no rules')
            ),
          ),
        )}

        {section(
          'Baseline',
          part(view.baseline, 'scope.yml', ({ status, reason, passed, failed, flaky }) =>
            status === 'not-run' ? (
              <Text color="warning">~ not-run{reason ? `: ${reason}` : ''}</Text>
            ) : (
              <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
                <Text color={passed ? 'success' : undefined} dimColor={!passed}>✓ {passed} passed</Text>
                <Text color={failed ? 'error' : undefined} dimColor={!failed}>✗ {failed} failed</Text>
                <Text color={flaky ? 'warning' : undefined} dimColor={!flaky}>~ {flaky} flaky</Text>
              </Box>
            ),
          ),
        )}

        {section(
          'Discovery review',
          part(view.review, 'review.md', ({ round, verdict }) => {
            if (!verdict) return faded(`Round ${round}: no verdict yet`)
            const [symbol, color] = VERDICTS[verdict]!
            return (
              <Text>
                round {round}  <Text color={color}>{symbol} {verdict}</Text>
              </Text>
            )
          }),
        )}

        {section(
          'Plan',
          part(view.plan, 'plan.yml', ({ strategy, existing, toWrite, phases }) => (
            <Box flexDirection="column">
              {strategy && <Text>strategy  {strategy}</Text>}
              {existing + toWrite > 0 && <Text>tests     {existing} existing · {toWrite} to write</Text>}
              {phases.map(phase => (
                <Text>
                  {[phase.id, phase.name].filter(Boolean).join(' ')}
                  {phase.dependsOn.length ? ` (after ${phase.dependsOn.join(', ')})` : ''}
                </Text>
              ))}
            </Box>
          )),
        )}

        <Box marginTop={1}>{faded('Execution: not tracked by curupira yet')}</Box>

        {section(
          'Log',
          part(view.log, note, entries => (
            <Box flexDirection="column">
              {entries.map(entry => faded(entry.replace(/^\[(\d\d\/\d\d)\]/, '$1')))}
            </Box>
          )),
        )}
      </Box>
    )
  })
}
