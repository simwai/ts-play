import { describe, it, expect } from 'vitest'
import { playgroundStore } from './state-manager'

describe('playgroundStore', () => {
  it('adds and removes toasts', () => {
    const id = playgroundStore.addToast('success', 'it worked')
    const toasts = playgroundStore.getState().toasts
    expect(toasts.some((t) => t.id === id && t.message === 'it worked')).toBe(
      true
    )

    playgroundStore.removeToast(id)
    expect(playgroundStore.getState().toasts.some((t) => t.id === id)).toBe(
      false
    )
  })

  it('notifies subscribers on toast changes', () => {
    const seen: number[] = []
    const unsubscribe = playgroundStore.subscribe((state) => {
      seen.push(state.toasts.length)
    })
    const id = playgroundStore.addToast('info', 'hello')
    playgroundStore.removeToast(id)
    unsubscribe()
    expect(seen.length).toBe(2)
    expect(seen[1]).toBe(seen[0] - 1)
  })

  it('runs enqueued actions one at a time, in order', async () => {
    const order: string[] = []
    const slow = playgroundStore.enqueue('slow', async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
      order.push('slow')
      return 'slow-result'
    })
    const fast = playgroundStore.enqueue('fast', async () => {
      order.push('fast')
      return 'fast-result'
    })

    await expect(slow).resolves.toBe('slow-result')
    await expect(fast).resolves.toBe('fast-result')
    expect(order).toEqual(['slow', 'fast'])
  })

  it('keeps the queue alive after a failed action', async () => {
    await expect(
      playgroundStore.enqueue('boom', async () => {
        throw new Error('kaboom')
      })
    ).rejects.toThrow('kaboom')

    await expect(
      playgroundStore.enqueue('after', async () => 'still running')
    ).resolves.toBe('still running')
  })
})
