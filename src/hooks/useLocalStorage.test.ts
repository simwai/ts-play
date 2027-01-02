import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useLocalStorage } from './useLocalStorage'

describe('useLocalStorage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('returns the initial value when nothing is stored', () => {
    const { result } = renderHook(() =>
      useLocalStorage('test_key', 'fallback')
    )
    expect(result.current[0]).toBe('fallback')
  })

  it('returns the stored value when its type matches', () => {
    localStorage.setItem('test_key', JSON.stringify('saved code'))
    const { result } = renderHook(() =>
      useLocalStorage('test_key', 'fallback')
    )
    expect(result.current[0]).toBe('saved code')
  })

  it('falls back when the stored JSON parses to an object for a string key', () => {
    // Regression: a tsconfig stored as an object made Settings crash with
    // "t.create is not a function" — Monaco's createModel received the
    // object as the editor value and treated it as a text buffer factory.
    localStorage.setItem(
      'tsplay_tsconfig',
      JSON.stringify({ compilerOptions: { strict: true } })
    )
    const { result } = renderHook(() =>
      useLocalStorage('tsplay_tsconfig', '{ "compilerOptions": {} }')
    )
    expect(result.current[0]).toBe('{ "compilerOptions": {} }')
  })

  it('falls back when the stored JSON parses to a number for a boolean key', () => {
    localStorage.setItem('test_flag', JSON.stringify(1))
    const { result } = renderHook(() => useLocalStorage('test_flag', true))
    expect(result.current[0]).toBe(true)
  })

  it('keeps stored objects for object-valued keys untouched', () => {
    localStorage.setItem('test_obj', JSON.stringify({ a: 1 }))
    const { result } = renderHook(() => useLocalStorage('test_obj', { a: 0 }))
    expect(result.current[0]).toEqual({ a: 1 })
  })

  it('falls back when the stored JSON is an array for an object key', () => {
    localStorage.setItem('test_obj', JSON.stringify([1, 2, 3]))
    const { result } = renderHook(() => useLocalStorage('test_obj', { a: 0 }))
    expect(result.current[0]).toEqual({ a: 0 })
  })

  it('falls back when the stored JSON is an object for an array key', () => {
    localStorage.setItem('test_list', JSON.stringify({ a: 1 }))
    const { result } = renderHook(() => useLocalStorage('test_list', [0]))
    expect(result.current[0]).toEqual([0])
  })

  it('keeps stored arrays for array-valued keys untouched', () => {
    localStorage.setItem('test_list', JSON.stringify([4, 5]))
    const { result } = renderHook(() => useLocalStorage('test_list', [0]))
    expect(result.current[0]).toEqual([4, 5])
  })

  it('falls back when the stored JSON is a primitive for an object key', () => {
    localStorage.setItem('test_obj', JSON.stringify('nope'))
    const { result } = renderHook(() => useLocalStorage('test_obj', { a: 0 }))
    expect(result.current[0]).toEqual({ a: 0 })
  })

  it('falls back when the stored entry is not valid JSON', () => {
    localStorage.setItem('test_key', '{oops')
    const { result } = renderHook(() =>
      useLocalStorage('test_key', 'fallback')
    )
    expect(result.current[0]).toBe('fallback')
  })
})
