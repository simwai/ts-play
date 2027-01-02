import { useEffect } from 'react'
import { workerClient } from '../lib/workerClient'
import { playgroundStore } from '../lib/state-manager'
import { toErrorMessage } from '../lib/errors'

// Keeps the worker's view of the world in step with the editor state:
// the current tsconfig and the current file content.
export function useWorkerSync(tsCode: string, tsConfigString: string) {
  useEffect(() => {
    workerClient.updateConfig(tsConfigString).catch((err) => {
      playgroundStore.addToast('error', toErrorMessage(err))
    })
  }, [tsConfigString])

  useEffect(() => {
    workerClient.updateFile('/main.ts', tsCode).catch((err) => {
      playgroundStore.addToast('error', toErrorMessage(err))
    })
  }, [tsCode])
}
