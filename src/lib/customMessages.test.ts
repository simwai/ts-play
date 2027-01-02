import { describe, it, expect } from 'vitest'
import * as TS from 'typescript'
import { handleCustomMessage } from './customMessages'
import { createInitialState } from './languageService'
import { DEFAULT_TSCONFIG } from './constants'

describe('UPDATE_CONFIG / VALIDATE_CONFIG share one parse', () => {
  it('accepts the shipped default tsconfig in both handlers', async () => {
    const state = createInitialState()
    const updated = await handleCustomMessage(
      'UPDATE_CONFIG',
      { type: 'UPDATE_CONFIG', tsconfig: DEFAULT_TSCONFIG },
      state
    )
    expect(updated).toBe(true)

    const validated = await handleCustomMessage(
      'VALIDATE_CONFIG',
      { type: 'VALIDATE_CONFIG', tsconfig: DEFAULT_TSCONFIG },
      state
    )
    expect(validated).toEqual({ valid: true })
  })

  it('applies parsed options over the base options', async () => {
    const state = createInitialState()
    const updated = await handleCustomMessage(
      'UPDATE_CONFIG',
      {
        type: 'UPDATE_CONFIG',
        tsconfig: '{ "compilerOptions": { "strict": false } }',
      },
      state
    )
    expect(updated).toBe(true)
    expect(state.compilerOptions.strict).toBe(false)
    // Service requirements the user config never mentions stay in place.
    expect(state.compilerOptions.declaration).toBe(true)
  })

  it('drops options the user removed instead of merging forever', async () => {
    const state = createInitialState()
    await handleCustomMessage(
      'UPDATE_CONFIG',
      {
        type: 'UPDATE_CONFIG',
        tsconfig: '{ "compilerOptions": { "target": "ES2015" } }',
      },
      state
    )
    expect(state.compilerOptions.target).toBe(TS.ScriptTarget.ES2015)

    await handleCustomMessage(
      'UPDATE_CONFIG',
      { type: 'UPDATE_CONFIG', tsconfig: '{ "compilerOptions": {} }' },
      state
    )
    // Back to the base option (ES2020), not stuck at the removed ES2015.
    expect(state.compilerOptions.target).toBe(TS.ScriptTarget.ES2020)
  })

  it('rejects malformed JSON in both handlers', async () => {
    const state = createInitialState()
    const updated = await handleCustomMessage(
      'UPDATE_CONFIG',
      { type: 'UPDATE_CONFIG', tsconfig: '{oops' },
      state
    )
    expect(updated).toBe(false)

    const validated = (await handleCustomMessage(
      'VALIDATE_CONFIG',
      { type: 'VALIDATE_CONFIG', tsconfig: '{oops' },
      state
    )) as { valid: boolean; error?: string }
    expect(validated.valid).toBe(false)
    expect(validated.error).toBeTruthy()
  })

  it('rejects an unknown compiler option in both handlers', async () => {
    const state = createInitialState()
    const tsconfig =
      '{ "compilerOptions": { "definitelyNotAnOption": true } }'
    const updated = await handleCustomMessage(
      'UPDATE_CONFIG',
      { type: 'UPDATE_CONFIG', tsconfig },
      state
    )
    expect(updated).toBe(false)

    const validated = (await handleCustomMessage(
      'VALIDATE_CONFIG',
      { type: 'VALIDATE_CONFIG', tsconfig },
      state
    )) as { valid: boolean; error?: string }
    expect(validated.valid).toBe(false)
    expect(validated.error).toContain('definitelyNotAnOption')
  })
})

async function detectImports(code: string): Promise<string[]> {
  const state = createInitialState()
  const result = await handleCustomMessage(
    'DETECT_IMPORTS',
    { type: 'DETECT_IMPORTS', code },
    state
  )
  return result as string[]
}

describe('DETECT_IMPORTS', () => {
  it('finds static imports and collapses subpaths and scopes', async () => {
    const imports = await detectImports(
      [
        `import { map } from 'lodash-es/fp'`,
        `import type { Thing } from '@scope/pkg/sub/path'`,
        `import './local'`,
      ].join('\n')
    )
    expect(imports).toEqual(['lodash-es', '@scope/pkg'])
  })

  it('finds dynamic import() specifiers', async () => {
    const imports = await detectImports(
      `const dayjs = await import('dayjs')`
    )
    expect(imports).toEqual(['dayjs'])
  })

  it('finds require() specifiers', async () => {
    const imports = await detectImports(`const { nanoid } = require('nanoid')`)
    expect(imports).toEqual(['nanoid'])
  })

  it('finds re-export specifiers', async () => {
    const imports = await detectImports(`export { helper } from 'semver'`)
    expect(imports).toEqual(['semver'])
  })

  it('skips relative and absolute specifiers in every form', async () => {
    const imports = await detectImports(
      [
        `import { a } from './a'`,
        `const b = await import('/abs/path')`,
        `const c = require('../up')`,
      ].join('\n')
    )
    expect(imports).toEqual([])
  })

  it('ignores non-literal specifiers', async () => {
    const imports = await detectImports(
      'const name = "dayjs";\nconst m = await import(name)'
    )
    expect(imports).toEqual([])
  })
})
