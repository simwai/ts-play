import { useState, useEffect, useCallback, useRef } from 'react'

const PERSIST_DELAY_MS = 300

export function useLocalStorage<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const item = localStorage.getItem(key)
      if (item === null) return initialValue
      const parsed = JSON.parse(item) as T
      // A stored entry can parse to a different primitive type than the
      // one this key holds — e.g. the tsconfig coming back as an object
      // instead of a string when an older build (or anything else that
      // touched this origin's storage) wrote it in another shape.
      // Consumers trust the declared type (Monaco's createModel throws
      // "t.create is not a function" on a non-string value), so a
      // primitive mismatch falls back to the initial value; the persist
      // effect below then rewrites the entry in the correct shape.
      if (
        (typeof initialValue === 'string' ||
          typeof initialValue === 'number' ||
          typeof initialValue === 'boolean') &&
        typeof parsed !== typeof initialValue
      ) {
        return initialValue
      }
      // The same failure class one shape up: for an object- or
      // array-valued key, a stored value of the other shape class (or a
      // primitive, or null) parses fine and used to pass through
      // untouched, leaving the consumer to crash on the wrong shape.
      // The shape class must match the initial value's; anything deeper
      // than that needs a schema this hook does not have.
      if (initialValue !== null && typeof initialValue === 'object') {
        const shapeMatches =
          parsed !== null &&
          typeof parsed === 'object' &&
          Array.isArray(parsed) === Array.isArray(initialValue)
        if (!shapeMatches) {
          return initialValue
        }
      }
      return parsed
    } catch {
      return initialValue
    }
  })

  const valueRef = useRef(value)
  valueRef.current = value

  // Trailing-debounce persistence – keystroke-heavy editors would otherwise
  // stringify and write on every change.
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(valueRef.current))
      } catch {}
    }, PERSIST_DELAY_MS)
    return () => clearTimeout(timer)
  }, [key, value])

  // Flush the pending debounce on unmount or key switch so nothing is lost.
  useEffect(() => {
    return () => {
      try {
        localStorage.setItem(key, JSON.stringify(valueRef.current))
      } catch {}
    }
  }, [key])

  const setStoredValue = useCallback((newValue: T | ((prev: T) => T)) => {
    setValue(newValue)
  }, [])

  return [value, setStoredValue] as const
}
