import type { On } from 'claude-code'
import { expect, test, type Engine } from 'claude-code/testing'

import { readMigration } from '../hooks/migration'

const note = `---
type: migration
system: demo-shop
status: planning
created: 2026-12-18
---
# Export

## Brief

### Ponto B
Export reports as a background job.

### Escopo

## Status Log
- [12/21]: f
- [12/20]: e
- [12/20]: d
- [12/19]: c
- [12/18]: b
- [12/17]: a

## Decision Log
- [12/21] **Decision**: not a status line
`

const scope = `migration: Export
in_scope: [reports, storage]
out_of_scope:
  - {module: a, reason: "x"}
  - module: b   # NOTE: a comment
    reason: y
rules:
  - {id: R-001, status: confirmed, covered: true}
  - id: R-002
    status: inferred
    covered: false
  - {id: R-003, status: confirmed, covered: true}
baseline:
  status: ran
  reason: ""
  passed: 41
  failed: ["t1", "t2"]
  flaky: []
`

const review = `# Review: Export
## Round 1 — 2026-12-19
### Verdict
REQUEST-CHANGES — missing rules
## Round 2 — 2026-12-20
### Previous findings
- Round 1 #1: resolved
### Verdict
APPROVE-WITH-NITS — small things
`

const plan = `migration: Export
strategy: incremental
tests:
  - {id: T-001, status: existing}
  - {id: T-002, status: to-write}
  - {id: T-003, status: to-write}
phases:
  - {id: P1, name: equivalence tests, depends_on: []}
  - id: P2
    name: extract service
    depends_on: [P1]
`

const files = { note, scope, review, plan }
const absent = { state: 'absent' }
const unreadable = { state: 'unreadable' }
const ok = (data: unknown) => ({ state: 'ok', data })
const read = (given: Parameters<typeof readMigration>[2]) => readMigration('Export', 'demo-shop', given)

const complete = {
  name: 'Export',
  system: 'demo-shop',
  header: ok({ status: 'planning', created: '2026-12-18' }),
  goal: ok('Export reports as a background job.'),
  log: ok(['[12/21]: f', '[12/20]: e', '[12/20]: d', '[12/19]: c', '[12/18]: b']),
  scope: ok({ inScope: ['reports', 'storage'], outOfScope: 2 }),
  rules: ok({ total: 3, covered: 2, byStatus: { confirmed: 2, inferred: 1 } }),
  baseline: ok({ status: 'ran', passed: 41, failed: 2, flaky: 0 }),
  review: ok({ round: 2, verdict: 'APPROVE-WITH-NITS' }),
  plan: ok({
    strategy: 'incremental',
    existing: 1,
    toWrite: 2,
    phases: [
      { id: 'P1', name: 'equivalence tests', dependsOn: [] },
      { id: 'P2', name: 'extract service', dependsOn: ['P1'] },
    ],
  }),
}

test('a complete migration', () => {
  expect(read(files)).toEqual(complete)
})

test('CRLF line endings and a byte order mark read the same', () => {
  const crlf = (s: string) => '\uFEFF' + s.replace(/\n/g, '\r\n')
  expect(read({ note: crlf(note), scope: crlf(scope), review: crlf(review), plan: crlf(plan) })).toEqual(complete)
})

test('frontmatter without a closing --- ends at the first heading', () => {
  const view = read({ note: note.replace('12-18\n---\n', '12-18\n') })
  expect(view.header).toEqual(complete.header)
  expect(view.goal).toEqual(complete.goal)
})

test('only the note exists, with the template sections empty', () => {
  const template = '---\nstatus: scoping\n---\n# X\n## Brief\n### Ponto B\n\n### Escopo\n\n## Status Log\n\n## Decision Log\n'
  const view = read({ note: template })
  expect(view.header).toEqual(ok({ status: 'scoping' }))
  for (const key of ['goal', 'log', 'scope', 'rules', 'baseline', 'review', 'plan'] as const) {
    expect(view[key]).toEqual(absent)
  }
})

test('empty files are not there yet', () => {
  for (const empty of ['', '  \n', '# a comment only\n']) {
    const view = read({ note: '', scope: empty, review: empty, plan: empty })
    for (const key of ['header', 'goal', 'log', 'scope', 'rules', 'baseline', 'review', 'plan'] as const) {
      expect(view[key]).toEqual(absent)
    }
  }
})

test('YAML cut mid-list breaks only the blocks of that file', () => {
  const view = read({ ...files, scope: 'in_scope: [reports]\nrules:\n  - {id: R-001, status: conf' })
  expect(view.scope).toEqual(unreadable)
  expect(view.rules).toEqual(unreadable)
  expect(view.baseline).toEqual(unreadable)
  expect(view.plan).toEqual(complete.plan)
  expect(view.header).toEqual(complete.header)
})

test('a file that exists but cannot be read', () => {
  const view = read({ ...files, review: null })
  expect(view.review).toEqual(unreadable)
  expect(view.scope).toEqual(complete.scope)
})

test('wrong types break only their own block', () => {
  const view = read({
    ...files,
    scope: scope.replace(/rules:[\s\S]*?(?=baseline:)/, 'rules: null\n'),
    plan: 'phases: just text\n',
  })
  expect(view.rules).toEqual(unreadable)
  expect(view.plan).toEqual(unreadable)
  expect(view.scope).toEqual(complete.scope)
  expect(view.baseline).toEqual(complete.baseline)
  expect(read({ scope: '- a\n- b\n' }).scope).toEqual(unreadable)
  expect(read({ scope: 'just text' }).rules).toEqual(unreadable)
  expect(read({ plan: 'phases:\n  -\n' }).plan).toEqual(unreadable)
  expect(read({ note: '---\nstatus: [\n---\n' }).header).toEqual(unreadable)
})

test('unknown fields are ignored and an unknown status is kept as written', () => {
  const view = read({ note: '---\nstatus: paused\nowner: x\n---\n', scope: 'extra: 1\nrules: []\n' })
  expect(view.header).toEqual(ok({ status: 'paused' }))
  expect(view.rules).toEqual(ok({ total: 0, covered: 0, byStatus: {} }))
})

test('a baseline that did not run keeps its reason', () => {
  const view = read({ scope: 'baseline:\n  status: not-run\n  reason: no database\n' })
  expect(view.baseline).toEqual(ok({ status: 'not-run', reason: 'no database', passed: 0, failed: 0, flaky: 0 }))
})

test('the old plan.yml shape leaves the missing fields out', () => {
  const view = read({ plan: 'phases:\n  - id: P1\n    name: Characterization tests\n    depends_on: []\n' })
  expect(view.plan).toEqual(
    ok({ existing: 0, toWrite: 0, phases: [{ id: 'P1', name: 'Characterization tests', dependsOn: [] }] }),
  )
})

test('an unfinished second round has no verdict', () => {
  for (const tail of ['', '### Verdict\n', '### Verdict\nAPPROVE | APPROVE-WITH-NITS | REQUEST-CHANGES\n']) {
    const view = read({ review: `${review.split('## Round 2')[0]}## Round 2 — 2026-12-20\n### High\n${tail}` })
    expect(view.review).toEqual(ok({ round: 2 }))
  }
  expect(read({ review: '---\ntype: review\n---\n# Review\n' }).review).toEqual(absent)
})

// The command, over a vault answered by the test: path -> text, folders implied by the paths.
function world(on: On, vault: string | undefined, tree: Record<string, string>, mtimes: Record<string, number> = {}) {
  const reads: string[] = []
  const opened: { focus?: true }[] = []
  const closed: string[] = []
  const paths = () => Object.keys(tree)
  on('env.get', () => ({ value: vault }))
  on('fs.exists', (_, e) => ({ value: paths().some(p => p === e.path || p.startsWith(`${e.path}/`)) }))
  on('fs.list', (_, e) => {
    const names = new Set(paths().filter(p => p.startsWith(`${e.path}/`)).map(p => p.slice(e.path.length + 1).split('/')[0]!))
    return {
      value: [...names].map(name => {
        const path = `${e.path}/${name}`
        const content = tree[path]
        return {
          name,
          kind: content === undefined ? ('dir' as const) : ('file' as const),
          size: content?.length ?? 0,
          mtimeMs: mtimes[path] ?? 0,
          isLink: false,
        }
      }),
    }
  })
  on('fs.read', (_, e) => {
    reads.push(e.path)
    return { value: tree[e.path]! }
  })
  on('ui.open', (_, e) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    closed.push(e.id)
    return { value: undefined }
  })
  return { reads, opened, closed }
}

const A = '/v/demo-shop/Migrations/202612 - Export'
const B = '/v/billing/Migrations/202612 - Export'
const C = '/v/billing/Migrations/202611 - Invoices'
const tree = {
  [`${A}/Export.md`]: note,
  [`${A}/scope.yml`]: scope,
  [`${A}/review.md`]: '',
  [`${B}/Export.md`]: note,
  [`${C}/Invoices.md`]: note,
  '/v/billing/Archive/2026/202601 - Old/Old.md': note,
  '/v/_Removed/x/Migrations/202601 - Gone/Gone.md': note,
}
const run = ($: Engine, args = '') =>
  $.command.run({ command: 'curupira-status', args } as Parameters<typeof $.command.run>[0])

const PANE = {
  plugin: 'curupira',
  component: 'Pane',
  requestId: 'curupira-status',
  props: {
    title: 'Migration',
    isFocused: false,
    bodyColumns: 24,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const mtimes = { [`${A}/Export.md`]: 3, [`${C}/Invoices.md`]: 2, [`${B}/Export.md`]: 1 }
const rowA = 'demo-shop/202612 - Export'
const rowB = 'billing/202612 - Export'
const rowC = 'billing/202611 - Invoices'

test('without a name the pane lists the migrations, latest first, with the keyboard', async ($, on) => {
  on('session.model', () => ({ value: 'claude-test' }))
  const { reads, opened } = world(on, '/v', { ...tree }, mtimes)
  expect((await run($)).text).toBe('Migrations listed in the pane: 3.')
  expect(opened.at(-1)?.focus).toBe(true)
  expect(reads).toEqual([`${A}/Export.md`, `${C}/Invoices.md`, `${B}/Export.md`])
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const rows = await ui.findAll({ type: 'Button' })
  expect(rows.map(r => r.key)).toEqual([rowA, rowC, rowB])
  expect(rows[0]!.text).toMatch(/Export[\s\S]*demo-shop[\s\S]*planning/)
  expect(rows[1]!.text).toMatch(/Invoices[\s\S]*billing[\s\S]*planning/)
  await ui.unmount()
})

test('a single migration is still listed, with a fallback for no status', async ($, on) => {
  world(on, '/v', { [`${C}/Invoices.md`]: '' })
  await run($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.findAll({ type: 'Button' })).map(r => r.key)).toEqual([rowC])
  expect(await ui.find({ type: 'Text', text: /no status/ })).toBeDefined()
  await ui.unmount()
})

test('an unreadable note stays in the list', async ($, on) => {
  world(on, '/v', { ...tree, [`${C}/Invoices.md`]: '---\nstatus: [\n---\n' })
  await run($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.findAll({ type: 'Button' })).length).toBe(3)
  expect(await ui.find({ type: 'Text', text: /can't read note/ })).toBeDefined()
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`choosing a row loads it and drops the keyboard, then the command lists again (${surface})`, async ($, on) => {
    on('session.model', () => ({ value: 'claude-test' }))
    const { reads, opened, closed } = world(on, '/v', { ...tree }, mtimes)
    await run($)
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: rowA })
    expect(reads).toContain(`${A}/scope.yml`)
    expect(closed).toEqual(['curupira-status'])
    expect(opened.at(-1)?.focus).toBeUndefined()
    expect(await ui.find({ type: 'Button' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /demo-shop/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /planning/ })).toBeDefined()
    await run($)
    expect((await ui.findAll({ type: 'Button' })).length).toBe(3)
    await ui.unmount()
  })
}

test('a migration that vanished after the listing is said in the pane', async ($, on) => {
  const files: Record<string, string> = { ...tree }
  world(on, '/v', files, mtimes)
  await run($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  delete files[`${A}/Export.md`]
  await ui.press({ key: rowA })
  expect(await ui.find({ type: 'Text', text: /Export is gone or can't be read/ })).toBeDefined()
  await ui.unmount()
})

test('a name picks the migration, in any case and with its system', async ($, on) => {
  const { reads } = world(on, '/v', tree)
  expect((await run($, '"INVOICES"')).text).toMatch(/^Migration status pane opened: Invoices\./)
  expect((await run($, 'Demo-Shop/export')).text).toMatch(/^Migration status pane opened: Export\./)
  expect(reads).toContain(`${A}/scope.yml`)
})

test('a name matching none or several lists them and opens nothing', async ($, on) => {
  const { reads } = world(on, '/v', tree)
  expect((await run($, 'nope')).text).toMatch(/^No migration matches "nope"\. Available: .*billing\/Invoices/)
  const several = (await run($, 'export')).text
  expect(several).toMatch(/matches several/)
  expect(several).toContain('demo-shop/Export')
  expect(several).toContain('billing/Export')
  expect(several).not.toContain('Invoices')
  expect((await run($, 'old')).text).toMatch(/^No migration matches/)
  expect((await run($, 'gone')).text).toMatch(/^No migration matches/)
  expect(reads).toEqual([])
})

test('the same name twice in a system is picked by its folder', async ($, on) => {
  world(on, '/v', { [`${C}/Invoices.md`]: note, '/v/billing/Migrations/202612 - Invoices/Invoices.md': note })
  expect((await run($, 'billing/Invoices')).text).toContain('billing/202611 - Invoices')
  expect((await run($, 'billing/202611 - invoices')).text).toMatch(/^Migration status pane opened/)
})

test('CURUPIRA_VAULT unset', async ($, on) => {
  world(on, undefined, {})
  expect((await run($)).text).toMatch(/CURUPIRA_VAULT is not set/)
})

test('a vault folder that does not exist', async ($, on) => {
  world(on, '/nowhere', tree)
  expect((await run($)).text).toBe('CURUPIRA_VAULT points to a folder that does not exist: /nowhere')
})

test('a vault with no migration points to discover', async ($, on) => {
  world(on, '/v', { '/v/billing/system.yml': 'name: billing' })
  expect((await run($)).text).toBe('No migration found in /v. Start one with /curupira:discover.')
})

test('a vault that cannot be listed is answered, not thrown', async ($, on) => {
  on('env.get', () => ({ value: '/v' }))
  on('fs.exists', () => ({ value: true }))
  on('fs.list', () => ({ deny: 'no access' }))
  expect((await run($)).text).toMatch(/^Could not read \/v: /)
})

test('the pane draws the view, and says when the note cannot be read', async ($, on) => {
  on('session.model', () => ({ value: 'claude-test' }))
  world(on, '/v', { [`${A}/Export.md`]: '---\nstatus: [\n---\n' })
  await run($, 'export')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /demo-shop/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /can't read Export\.md/ })).toBeDefined()
    await ui.unmount()
  }
})
