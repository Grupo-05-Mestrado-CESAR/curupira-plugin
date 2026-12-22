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

declare module 'claude-code' {
  interface PluginState {
    curupira: { migration: Shaped<MigrationView | null> }
  }
}
