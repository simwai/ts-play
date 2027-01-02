import { useEffect } from 'react'
import * as monaco from 'monaco-editor'
import { parseTsConfigStandalone } from '../lib/tsconfig'

// Applies the parsed user tsconfig to Monaco's typescript defaults —
// the same parse the worker runs (lib/tsconfig), so the editor's
// diagnostics and the language service cannot disagree about what the
// config string means. An invalid config leaves the previous options in
// place, matching the worker's UPDATE_CONFIG refusal.
export function useMonacoCompilerOptions(tsConfigString: string) {
  useEffect(() => {
    const options = parseTsConfigStandalone(tsConfigString)
    if (!options) return
    monaco.typescript.typescriptDefaults.setCompilerOptions(
      options as unknown as Parameters<
        typeof monaco.typescript.typescriptDefaults.setCompilerOptions
      >[0]
    )
  }, [tsConfigString])
}
