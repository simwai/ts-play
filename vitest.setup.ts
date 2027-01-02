import { afterEach } from 'vitest'

// Third-party runtime loaders reject with the DOM Event of the failed
// load, not an Error: @monaco-editor/react pulls the editor from a CDN
// and the WebContainer runtime loads from StackBlitz infrastructure.
// In an environment where that egress is unavailable those loads fail
// and every App render leaves a handful of Event rejections behind -
// vitest counts them as unhandled errors and exits 1 even when every
// test passes, which would make the CI test gate red by default for a
// reason unrelated to the code. Absorb exactly that class here.
// Anything rejected with a real Error is an application bug: collect
// it and fail the test that was running when it surfaced.
const unexpectedRejections: unknown[] = []

window.addEventListener('unhandledrejection', (event) => {
  if (event.reason instanceof Event) return
  unexpectedRejections.push(event.reason)
})

afterEach(() => {
  if (unexpectedRejections.length === 0) return
  const reasons = unexpectedRejections.splice(0)
  throw new Error(
    `Unhandled promise rejections during this test: ${reasons
      .map((reason) =>
        reason instanceof Error ? reason.message : String(reason)
      )
      .join('; ')}`
  )
})
