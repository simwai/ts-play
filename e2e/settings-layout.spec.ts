import { test, expect } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'
import { SettingsModal } from '../src/components/SettingsModal'
import { DEFAULT_TSCONFIG } from '../src/lib/constants'
import React from 'react'

// Regression guard for the phone-width settings layout. Root cause of
// the original breakage: the Button size classes are fixed squares
// built for icon buttons (sm = w-6 h-6), so the text-labelled footer
// buttons rendered as 24px boxes whose nowrap labels spilled out and
// ran over each other (Reset to Default clipped at the left edge,
// Cancel and Save Changes merged); on desktop the wide row merely
// spread the spilling boxes far enough apart to hide it. The footer
// buttons must therefore carry w-auto, the rows must be allowed to
// wrap, and the branding wordmark must keep its clearance margin
// before the GitHub icon.
test('Settings modal fits a 390px phone viewport without overlap', async () => {
  await page.viewport(390, 844)
  const noop = () => {}
  const { container } = await render(
    React.createElement(SettingsModal, {
      isOpen: true,
      onClose: noop,
      tsConfigString: DEFAULT_TSCONFIG,
      onSave: noop,
      trueColorEnabled: true,
      setTrueColorEnabled: noop,
      lineWrap: true,
      setLineWrap: noop,
      showNodeWarnings: true,
      setShowNodeWarnings: noop,
      isDarkMode: true,
      preferredDarkTheme: 'mocha',
      setPreferredDarkTheme: noop,
      preferredLightTheme: 'latte',
      setPreferredLightTheme: noop,
    })
  )

  const modal = container.querySelector('[data-testid="settings-modal"]')
  expect(modal).not.toBeNull()
  const modalBox = (modal as Element).getBoundingClientRect()

  const byText = (text: string) =>
    [...(modal as Element).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(text)
    ) as HTMLButtonElement
  const reset = byText('Reset to Default')
  const cancel = byText('Cancel')
  const save = byText('Save Changes')
  expect(reset).toBeTruthy()
  expect(cancel).toBeTruthy()
  expect(save).toBeTruthy()

  const overlaps = (a: DOMRect, b: DOMRect) =>
    a.left < b.right - 1 &&
    b.left < a.right - 1 &&
    a.top < b.bottom - 1 &&
    b.top < a.bottom - 1
  const insideModal = (box: DOMRect) =>
    box.left >= modalBox.left - 0.5 && box.right <= modalBox.right + 0.5

  const boxes = [reset, cancel, save].map((b) => b.getBoundingClientRect())
  for (const box of boxes) expect(insideModal(box)).toBe(true)
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(overlaps(boxes[i], boxes[j])).toBe(false)
    }
  }

  // This repo's vitest config runs component specs without the
  // Tailwind plugin, so utilities never reach computed style here and
  // geometry alone cannot catch a missing wrap. The structural half
  // of the fix is therefore asserted as the class contract on the
  // rendered DOM: both footer rows must carry flex-wrap. Without it,
  // wider system fonts (the report came from Android) push the
  // nowrap buttons straight over each other; the geometry assertions
  // above bite as soon as the harness serves real CSS.
  const buttonGroup = cancel.parentElement as HTMLElement
  const footerRow = buttonGroup.parentElement as HTMLElement
  expect(footerRow.classList.contains('flex-wrap')).toBe(true)
  expect(buttonGroup.classList.contains('flex-wrap')).toBe(true)
  // The width contract from the root cause above: a text button
  // without w-auto collapses to the icon-button square and its label
  // spills over its neighbours. md:w-auto matters too — twMerge does
  // not treat the base w-auto as conflicting with the size class's
  // md:w-8, so without it the squeeze returns on desktop widths.
  for (const b of [reset, cancel, save]) {
    expect(b.classList.contains('w-auto')).toBe(true)
    expect(b.classList.contains('md:w-auto')).toBe(true)
  }

  const github = (modal as Element).querySelector(
    'a[aria-label="GitHub Repository"]'
  ) as HTMLAnchorElement
  const wordmark = (modal as Element).querySelector(
    'span.font-graffonti'
  ) as HTMLSpanElement
  expect(github).toBeTruthy()
  expect(wordmark).toBeTruthy()
  const githubBox = github.getBoundingClientRect()
  const wordmarkBox = wordmark.getBoundingClientRect()
  expect(insideModal(githubBox)).toBe(true)
  expect(overlaps(wordmarkBox, githubBox)).toBe(false)
  // The wordmark's glyphs overhang their box; when icon and wordmark
  // share a line, the row must leave a visible gap before the icon
  // instead of letting them run together. (Wrapping the icon onto its
  // own line is the other acceptable outcome — no shared line, no
  // possible collision.)
  const sameLine =
    githubBox.top < wordmarkBox.bottom - 1 &&
    wordmarkBox.top < githubBox.bottom - 1
  if (sameLine) {
    expect(githubBox.left - wordmarkBox.right).toBeGreaterThanOrEqual(4)
  }
  // The clearance itself: the wordmark span carries a right margin so
  // its glyph overhang has somewhere to go (no margin before the fix).
  expect(wordmark.classList.contains('mr-2')).toBe(true)
})
