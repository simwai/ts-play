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
