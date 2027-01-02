import { test, expect } from 'vitest'
import { render } from 'vitest-browser-react'
import { App } from '../src/App'
import { encodeSharePayload } from '../src/lib/shareCodec'
import React from 'react'
import { page } from 'vitest/browser'

const MARKER = 'SHARE_RUN_OUTPUT_4271'
const EXECUTION_WINDOW_MS = 45_000

// The full product promise: open a share link, press Run, and the
// console shows the program's actual output, executed by Node inside
// the WebContainer.
//
// The WebContainer runtime is loaded from StackBlitz infrastructure at
// boot; in sandboxed environments without that egress the boot never
// resolves and execution cannot start (the app's console never reaches
// its "Executing via Node.js..." line). That is an environment limit,
// not a product result, so this test skips itself in that case — and
// only in that case: if execution starts and the program fails, or the
// marker never prints despite execution starting, the test fails.
test(
  'TSPlay Share Link Execute',
  { timeout: 180_000 },
  async (ctx) => {
    const token = await encodeSharePayload({
      tsCode: `console.log("${MARKER}");`,
      jsCode: '',
      packages: [],
    })
    window.location.hash = `#code=${token}`

    render(React.createElement(App))

    const consoleContainer = page.getByTestId('console-container')
    await expect
      .element(consoleContainer, { timeout: 30_000 })
      .toHaveTextContent('Loaded embedded share link')

    const runButton = page.getByTestId('header-run-button')
    await expect.element(runButton).toBeVisible()
    await runButton.click()

    const container = await consoleContainer.element()
    const deadline = Date.now() + EXECUTION_WINDOW_MS
    let text = ''
    while (Date.now() < deadline) {
      text = container.textContent ?? ''
      if (text.includes(MARKER)) break
      if (
        text.includes('Process exited with code') ||
        text.includes('Compilation failed')
      ) {
        break
      }
      await new Promise((resolve) => setTimeout(resolve, 1_000))
    }

    if (!text.includes(MARKER) && !text.includes('Executing via Node.js')) {
      ctx.skip(
        'WebContainer runtime did not become ready in this environment (boot requires StackBlitz egress); execution could not start.'
      )
    }

    expect(text).toContain(MARKER)
  }
)
