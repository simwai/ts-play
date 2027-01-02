import * as TS from 'typescript'

// tsconfig error 18003 ("No inputs were found in config file") is not a
// config defect here: the playground always supplies /main.ts itself, so
// a config that names no inputs is still valid.
export const NO_INPUTS_FOUND_ERROR = 18003

export type TsConfigParseResult =
  | { valid: true; options: TS.CompilerOptions }
  | { valid: false; error: string }

// The one tsconfig parse behind every consumer: the Monaco defaults in
// App, the worker's UPDATE_CONFIG and VALIDATE_CONFIG. These used to be
// three separate parse implementations (the two worker handlers each
// carried their own copy of the parse host), so the editor's diagnostics
// and the language service could silently disagree about what the same
// config string means.
export function parseTsConfig(
  tsconfig: string,
  host: TS.ParseConfigHost
): TsConfigParseResult {
  const parsed = TS.parseConfigFileTextToJson('tsconfig.json', tsconfig)
  if (parsed.error) {
    return {
      valid: false,
      error: TS.flattenDiagnosticMessageText(parsed.error.messageText, '\n'),
    }
  }
  const { options, errors } = TS.parseJsonConfigFileContent(
    parsed.config,
    host,
    '/'
  )
  const fatal = errors.filter((e) => e.code !== NO_INPUTS_FOUND_ERROR)
  if (fatal.length > 0) {
    return {
      valid: false,
      error: fatal
        .map((e) => TS.flattenDiagnosticMessageText(e.messageText, '\n'))
        .join('\n'),
    }
  }
  return { valid: true, options }
}

// Parse for consumers without a virtual file system (the Monaco defaults
// in App). The host serves the config text itself, as the inline host in
// App did before; only the resulting compiler options are consumed.
// Returns null for an invalid config, in which case the caller keeps its
// previous options — the same refusal the worker's UPDATE_CONFIG makes,
// so both sides stay on the same options for the same config string.
export function parseTsConfigStandalone(
  tsconfig: string
): TS.CompilerOptions | null {
  const result = parseTsConfig(tsconfig, {
    useCaseSensitiveFileNames: true,
    readDirectory: () => [],
    fileExists: () => true,
    readFile: () => tsconfig,
  })
  return result.valid ? result.options : null
}

// The options Monaco's typescript defaults must carry: the parsed user
// config, plus moduleDetection 'force'. The force is the editor-side
// twin of the module marker the worker's UPDATE_FILE appends to code
// without imports/exports (customMessages.ts): user code is always a
// module in this app, so its top-level names live in module scope.
// Monaco's checker reads the raw model text instead, and without the
// force it treats marker-less code as a script — top-level declarations
// then collide with the DOM lib globals (a user's `const open` reads
// as a redeclaration of window.open, and every use of it type-checks
// against the DOM function). The user's own moduleDetection setting
// cannot be allowed to reopen that gap, so it is overridden here the
// same way UPDATE_FILE overrides the file's script status.
export function buildMonacoCompilerOptions(
  tsconfig: string
): TS.CompilerOptions | null {
  const options = parseTsConfigStandalone(tsconfig)
  if (!options) return null
  return { ...options, moduleDetection: TS.ModuleDetectionKind.Force }
}
