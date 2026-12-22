// absent: the file is missing or empty. unreadable: invalid YAML or an unexpected shape.
export type Block<T> = { state: 'ok'; data: T } | { state: 'absent' } | { state: 'unreadable' }

export type MigrationView = {
  name: string
  system: string
  header: Block<{ status?: string; created?: string }>
  goal: Block<string>
  log: Block<string[]>
  scope: Block<{ inScope: string[]; outOfScope: number }>
  rules: Block<{ total: number; covered: number; byStatus: Record<string, number> }>
  baseline: Block<{ status?: string; reason?: string; passed: number; failed: number; flaky: number }>
  review: Block<{ round: number; verdict?: string }>
  plan: Block<{
    strategy?: string
    existing: number
    toWrite: number
    phases: { id?: string; name?: string; dependsOn: string[] }[]
  }>
}

export type Found = { system: string; folder: string; name: string; path: string }

// Figures of the Claude Code session, not of the migration. A field is absent when its call failed.
export type Session = {
  model?: string
  cost?: { usd: number; unknown?: boolean }
  agents?: { type: string; model?: string; usd?: number }[]
}

// What the pane is showing. `view` is null when the chosen migration is gone or its folder can't be read.
export type PaneState =
  | { screen: 'list'; rows: (Found & { header: MigrationView['header'] })[] }
  | { screen: 'migration'; found: Found; view: MigrationView | null; session: Session }

declare module 'claude-code' {
  interface PluginState {
    curupira: { pane: Shaped<PaneState | null> }
  }
}
