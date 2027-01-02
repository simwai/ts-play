import { useEffect } from 'react'
import { useMonaco } from '@monaco-editor/react'
import { buildMonacoCompilerOptions } from '../lib/tsconfig'

// Applies the parsed user tsconfig to Monaco's typescript defaults —
// the same parse the worker runs (lib/tsconfig), so the editor's
// diagnostics and the language service cannot disagree about what the
// config string means. An invalid config leaves the previous options in
// place, matching the worker's UPDATE_CONFIG refusal.
//
// The monaco instance must come from @monaco-editor/react (the loader
// instance the editor is created from). Importing 'monaco-editor'
// directly yields the bundled module instance instead, whose defaults
// no editor ever reads — setCompilerOptions on it silently goes
// nowhere, which is how the parsed config stopped reaching the
// editor's diagnostics when this effect was extracted from App.
export function useMonacoCompilerOptions(tsConfigString: string) {
  const monaco = useMonaco()
  useEffect(() => {
    if (!monaco) return
    const options = buildMonacoCompilerOptions(tsConfigString)
    if (!options) return
    monaco.typescript.typescriptDefaults.setCompilerOptions(
      options as unknown as Parameters<
        typeof monaco.typescript.typescriptDefaults.setCompilerOptions
      >[0]
    )
  }, [monaco, tsConfigString])
}
