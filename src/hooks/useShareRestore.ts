import { useEffect } from 'react'
import { decodeSharePayload } from '../lib/shareCodec'
import { loadSharedSnippet } from '../lib/api'
import { toErrorMessage } from '../lib/errors'
import type { ConsoleMessageType } from '../lib/types'

// Restores a shared snippet from the URL on mount: embedded (#code= or
// ?code=) or server-side (?share=).
export function useShareRestore({
  setTsCode,
  setJsCode,
  addMessage,
}: {
  setTsCode: (code: string) => void
  setJsCode: (code: string) => void
  addMessage: (type: ConsoleMessageType, args: unknown[]) => void
}) {
  useEffect(() => {
    ;(async () => {
      const parameters = new URLSearchParams(globalThis.location.search)
      const embedded =
        parameters.get('code') ||
        globalThis.location.hash.replace(/^#code=/, '')
      if (embedded) {
        try {
          const payload = await decodeSharePayload(embedded)
          setTsCode(payload.tsCode || '')
          setJsCode(payload.jsCode || '')
          addMessage('info', [
            'Loaded embedded share link (client-side, no server storage).',
          ])
        } catch (error) {
          addMessage('error', [
            `Failed to load embedded share link: ${toErrorMessage(error)}`,
          ])
        }
        return
      }

      const shareId = parameters.get('share')
      if (shareId) {
        try {
          const data = await loadSharedSnippet(shareId)
          if (data.success) {
            if (typeof data.tsCode === 'string') setTsCode(data.tsCode)
            if (typeof data.jsCode === 'string') setJsCode(data.jsCode)
            addMessage('info', [
              `✓ Loaded shared snippet (${data.remainingDays} days remaining)`,
            ])
            const url = new URL(globalThis.location.href)
            url.searchParams.delete('share')
            globalThis.history.replaceState({}, '', url.toString())
            return
          }
          addMessage('error', [
            `Failed to load shared snippet: ${
              typeof data.error === 'string' ? data.error : 'Unknown error'
            }`,
          ])
        } catch (error) {
          addMessage('error', [
            `Failed to load shared snippet: ${toErrorMessage(error)}`,
          ])
        }
      }
    })()
  }, [addMessage, setTsCode, setJsCode])
}
