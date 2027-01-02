import { test, expect } from 'vitest'
import { render } from 'vitest-browser-react'
import { App } from '../src/App'
import { encodeSharePayload } from '../src/lib/shareCodec'
import React from 'react'
import { page } from 'vitest/browser'

const MARKER = 'SHARE_RUN_OUTPUT_4271'

// A shared snippet must really load and really compile — the previous
// happy-path spec only asserted that buttons were visible. This spec
// drives the share path end to end: the embedded link is decoded into
// the editor state, Run sends the code through the worker, and the
// compiled JS (type annotation stripped — a string that exists nowhere
// in the source) becomes the app's JS state, which is what the JS tab
// renders and what gets persisted. The Node execution half lives in
// share-execute.spec.ts because it needs the WebContainer runtime;
// this half intentionally does not depend on the Monaco DOM because
// @monaco-editor/react loads the editor itself from a CDN at runtime,
// which sandboxed environments may not reach.
test('TSPlay Share Link Load And Compile', { timeout: 180_000 }, async () => {
  localStorage.clear()
  const token = await encodeSharePayload({
    tsCode: `const marker: string = "${MARKER}";\nconsole.log(marker);`,
    jsCode: '',
    packages: [],
  })
  window.location.hash = `#code=${token}`

  render(React.createElement(App))

  const consoleContainer = page.getByTestId('console-container')

  // The share-restore effect confirms the embedded link was decoded
  // and loaded into the editor state.
  await expect
    .element(consoleContainer, { timeout: 30_000 })
    .toHaveTextContent('Loaded embedded share link')

  const runButton = page.getByTestId('header-run-button')
  await expect.element(runButton).toBeVisible()
  await runButton.click()

  // The compiled output drops the `: string` annotation; that exact
  // line only exists once the worker has really compiled the snippet.
  // The worker answers each request with a 15s timeout and the first
  // compile pays the esbuild/TypeScript warm-up, so under load the
  // first Run can time out before it lands - a user would simply press
  // Run again, and the warm worker then answers in well under a
  // second. Allow exactly that one retry; the assertion itself (the
  // real compiled output in the app's JS state) does not change.
  const readCompiled = (): string => {
    const raw = localStorage.getItem('tsplay_js')
    if (!raw) return ''
    try {
      return JSON.parse(raw) as string
    } catch {
      return ''
    }
  }
  const waitForCompiled = async (windowMs: number): Promise<string> => {
    const deadline = Date.now() + windowMs
    let compiled = readCompiled()
    while (
      !compiled.includes(`const marker = "${MARKER}";`) &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      compiled = readCompiled()
    }
    return compiled
  }

  let compiled = await waitForCompiled(60_000)
  if (!compiled.includes(`const marker = "${MARKER}";`)) {
    await runButton.click()
    compiled = await waitForCompiled(60_000)
  }
  expect(compiled).toContain(`const marker = "${MARKER}";`)
})
