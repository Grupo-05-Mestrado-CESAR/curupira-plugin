// Pure: file texts in, plain JSON view out. Formats: skills/knowledge-base/SKILL.md.
import type { Block, MigrationView } from '../types'
import { loadAll } from './vendor/js-yaml.mjs'

// undefined: the file is missing or empty. null: it exists and could not be read.
export type MigrationFiles = Partial<Record<'note' | 'scope' | 'review' | 'plan', string | null>>

type Mapping = Record<string, unknown>

// A block is absent when `get` returns undefined and unreadable when it throws.
function block<T>(text: string | null | undefined, get: (text: string) => T | undefined): Block<T> {
  try {
    if (text === null) return { state: 'unreadable' }
    const data = text?.trim() ? get(text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')) : undefined
    return data === undefined ? { state: 'absent' } : { state: 'ok', data }
  } catch {
    return { state: 'unreadable' }
  }
}

function mapping(value: unknown): Mapping {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('not a mapping')
  return value as Mapping
}

// A missing or empty key is an empty list; anything else that isn't a list is a wrong shape.
function list(doc: Mapping, key: string): unknown[] {
  const value = doc[key]
  if (value == null) return []
  if (!Array.isArray(value)) throw new Error(`${key} is not a list`)
  return value
}

const text = (value: unknown) => (value == null ? undefined : String(value))

function yaml(source: string): Mapping | undefined {
  const doc = loadAll(source)[0]
  return doc == null ? undefined : mapping(doc)
}

// From a YAML document, only when it has at least one of `keys`.
function fromYaml<T>(source: string | null | undefined, keys: string[], get: (doc: Mapping) => T | undefined) {
  return block(source, s => {
    const doc = yaml(s)
    return doc && keys.some(key => key in doc) ? get(doc) : undefined
  })
}

// Without a closing `---`, the frontmatter ends at the first heading.
function frontmatter(note: string) {
  const open = /^---\n/.exec(note)
  if (!open) return undefined
  const rest = note.slice(open[0].length)
  const end = /^---[ \t]*$/m.exec(rest) ?? /^#{1,6} /m.exec(rest)
  return yaml(rest.slice(0, end?.index))
}

// The lines under a heading, up to the next heading of level 1 to 3.
function section(note: string, heading: string) {
  const lines = note.split('\n')
  const start = lines.findIndex(line => line.trimEnd() === heading)
  if (start < 0) return ''
  const body = lines.slice(start + 1)
  const end = body.findIndex(line => /^#{1,3} /.test(line))
  return body.slice(0, end < 0 ? undefined : end).join('\n').trim()
}

export function readMigration(name: string, system: string, files: MigrationFiles): MigrationView {
  const { note, scope, review, plan } = files
  return {
    name,
    system,
    header: block(note, s => {
      const front = frontmatter(s)
      return front && { status: text(front.status), created: text(front.created) }
    }),
    goal: block(note, s => section(s, '### Ponto B') || undefined),
    log: block(note, s => {
      const entries = section(s, '## Status Log').split('\n').filter(line => line.startsWith('- '))
      return entries.length ? entries.slice(0, 5).map(line => line.slice(2).trim()) : undefined
    }),
    scope: fromYaml(scope, ['in_scope', 'out_of_scope'], doc => ({
      inScope: list(doc, 'in_scope').map(String),
      outOfScope: list(doc, 'out_of_scope').length,
    })),
    rules: fromYaml(scope, ['rules'], doc => {
      const rules = list(doc, 'rules').map(mapping)
      const byStatus: Record<string, number> = {}
      for (const { status } of rules) {
        if (status != null) byStatus[String(status)] = (byStatus[String(status)] ?? 0) + 1
      }
      return { total: rules.length, covered: rules.filter(r => r.covered === true).length, byStatus }
    }),
    baseline: fromYaml(scope, ['baseline'], doc => {
      if (doc.baseline == null) return undefined
      const baseline = mapping(doc.baseline)
      return {
        status: text(baseline.status),
        reason: text(baseline.reason) || undefined,
        passed: typeof baseline.passed === 'number' ? baseline.passed : 0,
        failed: list(baseline, 'failed').length,
        flaky: list(baseline, 'flaky').length,
      }
    }),
    review: block(review, s => {
      // Only the last round counts: an unfinished one never borrows the previous verdict.
      const [, round, body] = [...s.matchAll(/^## Round (\d+)([\s\S]*?)(?=^## Round |(?![\s\S]))/gm)].at(-1) ?? []
      if (round === undefined) return undefined
      // `|` after the name is the template line listing the options.
      const verdict = /^### Verdict[ \t]*\n\s*[*`]*(APPROVE(?:[- ]WITH[- ]NITS)?|REQUEST[- ]CHANGES)(?![-\w])(?![*`]*[ \t]*\|)/m.exec(body!)
      return { round: Number(round), verdict: verdict?.[1]!.replace(/ /g, '-') }
    }),
    plan: fromYaml(plan, ['strategy', 'tests', 'phases'], doc => {
      const tests = list(doc, 'tests').map(mapping)
      return {
        strategy: text(doc.strategy),
        existing: tests.filter(t => t.status === 'existing').length,
        toWrite: tests.filter(t => t.status === 'to-write').length,
        phases: list(doc, 'phases').map(mapping).map(phase => ({
          id: text(phase.id),
          name: text(phase.name),
          dependsOn: list(phase, 'depends_on').map(String),
        })),
      }
    }),
  }
}
