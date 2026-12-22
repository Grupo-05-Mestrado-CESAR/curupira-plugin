export type MigrationView = { name: string; system: string; status: string }

declare module 'claude-code' {
  interface PluginState {
    curupira: { migration: Shaped<MigrationView | null> }
  }
}
