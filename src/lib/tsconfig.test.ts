import { describe, it, expect } from 'vitest'
import * as TS from 'typescript'
import {
  buildMonacoCompilerOptions,
  parseTsConfigStandalone,
} from './tsconfig'
import { DEFAULT_TSCONFIG } from './constants'

describe('buildMonacoCompilerOptions', () => {
  it('carries the parsed user config', () => {
    const options = buildMonacoCompilerOptions(DEFAULT_TSCONFIG)
    expect(options).not.toBeNull()
    expect(options?.strict).toBe(true)
    expect(options?.module).toBe(TS.ModuleKind.ESNext)
    expect(options?.target).toBe(TS.ScriptTarget.ESNext)
  })

  it('forces module detection so marker-less user code is a module', () => {
    const options = buildMonacoCompilerOptions(DEFAULT_TSCONFIG)
    expect(options?.moduleDetection).toBe(TS.ModuleDetectionKind.Force)
  })

  it('does not let the user config reopen the script-scope gap', () => {
    const options = buildMonacoCompilerOptions(
      '{ "compilerOptions": { "moduleDetection": "legacy" } }'
    )
    expect(options?.moduleDetection).toBe(TS.ModuleDetectionKind.Force)
  })

  it('returns null for an invalid config, like the standalone parse', () => {
    expect(buildMonacoCompilerOptions('{ not json')).toBeNull()
    expect(parseTsConfigStandalone('{ not json')).toBeNull()
  })
})

// The diagnostics Monaco's checker produces for the editor models. The
// stub lib stands in for lib.dom.d.ts: it declares the two globals the
// reported bug collided with. The sample is the shape of the shared
// snippet that surfaced the bug — top-level Float64Array variables
// named `open` and `close`, passed to a function that takes
// Float64Arrays. Checked as a script (moduleDetection auto), the names
// resolve to the DOM functions instead and every use errors; the app
// treats user code as a module everywhere else (the worker appends
// `export {}`), so the Monaco options must force the same reading.
const STUB_LIB = `
interface Window {}
declare function open(url?: string, target?: string, features?: string): Window
declare function close(): void
interface Float64Array {
  readonly length: number
  [index: number]: number
}
declare const Float64Array: {
  new (length: number): Float64Array
}
declare const console: { log: (...args: unknown[]) => void }
`

const SAMPLE = `
function simulate(open: Float64Array, close: Float64Array): number {
  return open.length + close[0]
}
const open = new Float64Array(4)
const close = new Float64Array(4)
const total = simulate(open, close)
console.log(total)
`

function diagnosticsFor(
  code: string,
  options: TS.CompilerOptions
): string[] {
  const files: Record<string, string> = {
    '/main.ts': code,
    '/lib.dom.d.ts': STUB_LIB,
  }
  const host: TS.CompilerHost = {
    getSourceFile: (fileName, languageVersion) => {
      const text = files[fileName]
      return text !== undefined
        ? TS.createSourceFile(fileName, text, languageVersion, true)
        : undefined
    },
    getDefaultLibFileName: () => '/lib.dom.d.ts',
    getCurrentDirectory: () => '/',
    getCanonicalFileName: (fileName) => fileName,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: (fileName) => files[fileName] !== undefined,
    readFile: (fileName) => files[fileName],
    writeFile: () => {},
  }
  const program = TS.createProgram(['/main.ts'], options, host)
  return program
    .getSemanticDiagnostics()
    .filter((d) => d.file?.fileName === '/main.ts')
    .map((d) => TS.flattenDiagnosticMessageText(d.messageText, ' '))
}

describe('Monaco-side diagnostics for marker-less user code', () => {
  it('reports no errors for top-level open/close under the built options', () => {
    const options = buildMonacoCompilerOptions(DEFAULT_TSCONFIG)
    expect(options).not.toBeNull()
    expect(diagnosticsFor(SAMPLE, options as TS.CompilerOptions)).toEqual([])
  })

  it('would catch the regression: without the force, the same code errors', () => {
    const options = buildMonacoCompilerOptions(DEFAULT_TSCONFIG)
    const unforced = {
      ...(options as TS.CompilerOptions),
      moduleDetection: TS.ModuleDetectionKind.Auto,
    }
    const messages = diagnosticsFor(SAMPLE, unforced)
    expect(
      messages.some((m) =>
        m.includes("Cannot redeclare block-scoped variable 'open'")
      )
    ).toBe(true)
    expect(messages.some((m) => m.includes('Float64Array'))).toBe(true)
  })

  it('still reports genuine type errors under the built options', () => {
    const options = buildMonacoCompilerOptions(DEFAULT_TSCONFIG)
    const messages = diagnosticsFor(
      `${SAMPLE}\nconst bogus: number = 'not a number'\n`,
      options as TS.CompilerOptions
    )
    expect(
      messages.some((m) =>
        m.includes("Type 'string' is not assignable to type 'number'")
      )
    ).toBe(true)
  })
})
