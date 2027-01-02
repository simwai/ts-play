import { useState, useEffect, useCallback } from 'react'
import { IconButton } from './ui/IconButton'
import { Button } from './ui/Button'
import { CodeEditor } from './CodeEditor'
import { DEFAULT_TSCONFIG } from '../lib/constants'
import { formatJson } from '../lib/formatter'
import { workerClient } from '../lib/workerClient'
import { playgroundStore } from '../lib/state-manager'
import { Github } from 'lucide-react'
import {
  THEME_LABELS,
  type ThemeMode,
  DARK_THEMES,
  LIGHT_THEMES,
} from '../lib/theme'
import { webContainerService } from '../lib/webcontainer'
import { WHATS_NEW, type WhatsNewEntry } from '../lib/whats-new.generated'
import { Badge } from './ui/Badge'
import { cn } from '../utils/cn'

const WHATS_NEW_BADGE_VARIANT: Record<
  WhatsNewEntry['type'],
  'default' | 'warn' | 'info'
> = {
  feat: 'info',
  fix: 'warn',
  perf: 'default',
}

function formatWhatsNewDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed)
}

type SettingsModalProps = {
  isOpen: boolean
  onClose: () => void
  tsConfigString: string
  onSave: (newConfig: string) => void
  trueColorEnabled: boolean
  setTrueColorEnabled: (val: boolean) => void
  lineWrap: boolean
  setLineWrap: (val: boolean) => void
  showNodeWarnings: boolean
  setShowNodeWarnings: (val: boolean) => void
  isDarkMode: boolean
  preferredDarkTheme: ThemeMode
  setPreferredDarkTheme: (theme: ThemeMode) => void
  preferredLightTheme: ThemeMode
  setPreferredLightTheme: (theme: ThemeMode) => void
}

function fixLooseJson(code: string): string {
  return code.replace(/([a-zA-Z_$][\w$]*)\s*:/g, (match, key, offset, str) => {
    let i = offset - 1
    while (i >= 0 && /\s/.test(str[i])) i--
    if (str[i] === '"' || str[i] === "'") return match
    return `"${key}":`
  })
}

export function SettingsModal({
  isOpen,
  onClose,
  tsConfigString,
  onSave,
  trueColorEnabled,
  setTrueColorEnabled,
  lineWrap,
  setLineWrap,
  showNodeWarnings,
  setShowNodeWarnings,
  isDarkMode,
  preferredDarkTheme,
  setPreferredDarkTheme,
  preferredLightTheme,
  setPreferredLightTheme,
}: SettingsModalProps) {
  const [temporaryTsConfig, setTemporaryTsConfig] = useState(tsConfigString)
  const [isValid, setIsValid] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setTemporaryTsConfig(tsConfigString)
      setIsValid(true)
      setErrorMsg(null)
    }
  }, [isOpen, tsConfigString])

  useEffect(() => {
    if (!isOpen) return
    const timer = setTimeout(async () => {
      try {
        const res = await workerClient.validateConfig(temporaryTsConfig)
        if (!res.valid) {
          const fixed = fixLooseJson(temporaryTsConfig)
          if (fixed !== temporaryTsConfig) {
            const fixedRes = await workerClient.validateConfig(fixed)
            if (fixedRes.valid) {
              setIsValid(true)
              setErrorMsg(
                'Syntax will be auto-formatted on save (e.g., adding missing quotes).'
              )
              return
            }
          }
        }
        setIsValid(res.valid)
        setErrorMsg(res.error || null)
      } catch {
        setIsValid(false)
        setErrorMsg('Validation failed')
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [temporaryTsConfig, isOpen])

  const handleSave = useCallback(async () => {
    // No early exit based on debounced isValid – we will re-validate inside the queue.
    onClose()

    playgroundStore.enqueue('Update TSConfig', async () => {
      try {
        let toSave = temporaryTsConfig
        const res = await workerClient.validateConfig(toSave)
        if (!res.valid) {
          const fixed = fixLooseJson(toSave)
          const fixedRes = await workerClient.validateConfig(fixed)
          if (fixedRes.valid) toSave = fixed
          else throw new Error(res.error || 'Invalid configuration')
        }
        const formatted = await formatJson(toSave)
        // At this point formatted is already valid JSON; the second fixLooseJson is unnecessary.
        await webContainerService.writeFile('tsconfig.json', formatted)
        onSave(formatted)
        playgroundStore.addToast('success', 'TSConfig updated successfully')
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error)
        playgroundStore.addToast('error', `Failed to save TSConfig: ${msg}`)
      }
    })
  }, [temporaryTsConfig, onClose, onSave])

  if (!isOpen) return null

  const availableThemes = isDarkMode ? DARK_THEMES : LIGHT_THEMES
  const currentTheme = isDarkMode ? preferredDarkTheme : preferredLightTheme
  const setTheme = isDarkMode ? setPreferredDarkTheme : setPreferredLightTheme

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-crust/80 backdrop-blur-sm p-4'>
      <div
        className='bg-mantle border border-surface1 rounded-xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden max-h-[90dvh]'
        data-testid='settings-modal'
      >
        <div className='flex items-center justify-between px-5 py-3 border-b border-surface0 bg-base shrink-0'>
          <h2 className='text-base font-bold text-text'>Settings</h2>
          <IconButton
            onClick={onClose}
            size='sm'
            variant='ghost'
            className='-mr-2'
            data-testid='settings-cancel-button'
          >
            <span className='text-xl leading-none'>&times;</span>
          </IconButton>
        </div>

        <div className='flex-1 overflow-y-auto min-h-0'>
          <div className='px-5 py-6 flex flex-col gap-6'>
            <div className='flex flex-col gap-4'>
              <div className='flex flex-col gap-2'>
                <label className='text-sm font-bold text-subtext0'>
                  Syntax Theme
                </label>
                <select
                  value={currentTheme}
                  onChange={(e) => setTheme(e.target.value as ThemeMode)}
                  className='bg-surface0 border border-surface1 rounded-md px-3 py-2 text-sm text-text outline-none focus:border-mauve transition-colors'
                >
                  {availableThemes.map((value) => (
                    <option
                      key={value}
                      value={value}
                    >
                      {THEME_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>

              <div className='flex flex-col gap-2'>
                <label className='text-sm font-bold text-subtext0'>
                  TypeScript Version
                </label>
                <div className='flex gap-2 items-center'>
                  <select
                    disabled
                    className='bg-surface0 border border-surface1 rounded-md px-3 py-2 text-sm text-text outline-none opacity-60 cursor-not-allowed flex-1'
                  >
                    <option>5.9.3 (Default)</option>
                  </select>
                  <span className='text-xs text-mauve font-medium'>STABLE</span>
                </div>
                <span className='text-xs text-overlay0'>
                  Version switching is not yet supported.
                </span>
              </div>

              <div className='flex items-center justify-between group'>
                <label className='text-sm font-bold text-subtext0 group-hover:text-text transition-colors'>
                  Interpret ANSI Escapes
                </label>
                <input
                  type='checkbox'
                  checked={trueColorEnabled}
                  onChange={(e) => setTrueColorEnabled(e.target.checked)}
                  className='w-5 h-5 accent-mauve cursor-pointer'
                  data-testid='settings-ansi-toggle'
                />
              </div>

              <div className='flex items-center justify-between group'>
                <label className='text-sm font-bold text-subtext0 group-hover:text-text transition-colors'>
                  Line Wrapping
                </label>
                <input
                  type='checkbox'
                  checked={lineWrap}
                  onChange={(e) => setLineWrap(e.target.checked)}
                  className='w-5 h-5 accent-mauve cursor-pointer'
                  data-testid='settings-wrap-toggle'
                />
              </div>

              <div className='flex items-center justify-between group'>
                <label className='text-sm font-bold text-subtext0 group-hover:text-text transition-colors'>
                  Show Node.js Warnings
                </label>
                <input
                  type='checkbox'
                  checked={showNodeWarnings}
                  onChange={(e) => setShowNodeWarnings(e.target.checked)}
                  className='w-5 h-5 accent-mauve cursor-pointer'
                  data-testid='settings-node-warnings-toggle'
                />
              </div>
            </div>

            <div className='flex flex-col gap-2'>
              <label className='text-sm font-bold text-subtext0'>
                tsconfig.json
              </label>
              <div className='border border-surface1 rounded-md overflow-hidden bg-base focus-within:border-mauve transition-colors h-48 md:h-64 shrink-0'>
                <CodeEditor
                  path='file:///tsconfig.json'
                  language='json'
                  value={temporaryTsConfig}
                  onChange={setTemporaryTsConfig}
                  hideGutter={false}
                  hideTypeInfo={true}
                  fontSizeOverride={12}
                  disableAutocomplete={true}
                  disableDiagnostics={true}
                  lineWrap={lineWrap}
                  themeMode={currentTheme}
                />
              </div>
              {errorMsg && (
                <div
                  className={cn(
                    'px-3 py-2 rounded-md text-xs border flex gap-2',
                    isValid
                      ? 'bg-yellow/10 border-yellow/30 text-yellow'
                      : 'bg-red/10 border-red/30 text-red'
                  )}
                >
                  <div className='shrink-0 font-bold'>
                    {isValid ? '⚠️' : '❌'}
                  </div>
                  <span className='whitespace-pre-wrap'>{errorMsg}</span>
                </div>
              )}
            </div>

            <div className='flex flex-col gap-2'>
              <label className='text-sm font-bold text-subtext0'>
                What&apos;s New
              </label>
              {WHATS_NEW.length === 0 ? (
                <p className='text-xs text-overlay0'>
                  No updates to show yet.
                </p>
              ) : (
                <ul
                  className='flex flex-col divide-y divide-surface0 border border-surface1 rounded-md bg-base overflow-hidden'
                  data-testid='whats-new-list'
                >
                  {WHATS_NEW.map((entry, index) => (
                    <li
                      key={`${entry.date}-${index}`}
                      className='flex items-baseline gap-3 px-3 py-2'
                    >
                      <span className='text-[10px] text-overlay0 shrink-0 w-20'>
                        {formatWhatsNewDate(entry.date)}
                      </span>
                      <Badge
                        label={entry.type}
                        variant={WHATS_NEW_BADGE_VARIANT[entry.type]}
                      />
                      <span className='text-xs text-text'>
                        {entry.scope ? `${entry.scope}: ` : ''}
                        {entry.subject}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className='flex flex-col shrink-0'>
          <div className='flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-surface0 bg-base'>
            {/* The size classes are fixed squares built for icon
                buttons; text buttons must free the width at both
                breakpoints (w-auto + md:w-auto via twMerge) or their
                labels spill out of a 24px box and run over the
                neighbouring buttons. */}
            <Button
              onClick={() => setTemporaryTsConfig(DEFAULT_TSCONFIG)}
              variant='danger'
              size='sm'
              className='w-auto px-3 md:w-auto text-red hover:bg-red/10'
            >
              Reset to Default
            </Button>
            <div className='flex flex-wrap gap-3'>
              <Button
                onClick={onClose}
                variant='secondary'
                size='sm'
                className='w-auto px-3 md:w-auto'
                data-testid='settings-cancel-button'
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                variant='primary'
                size='sm'
                className='w-auto px-3 md:w-auto'
                disabled={!isValid}
                data-testid='settings-save-button'
              >
                Save Changes
              </Button>
            </div>
          </div>

          <div className='px-5 py-3 border-t border-surface0 bg-mantle flex flex-col items-center gap-2'>
            <div className='flex flex-wrap items-center justify-center gap-x-2 gap-y-1'>
              <p className='flex flex-wrap items-center justify-center text-xs text-subtext0'>
                Made with 💜 by
                {/* Graffonti's scanline stripes alias at small sizes; the
                    offset clone interleaves both phases so the glyphs read
                    solid while both layers keep the animated gradient.
                    The mr-2 leaves room for the glyphs' ink overhang so
                    the wordmark never runs under the GitHub icon. */}
                <span className='relative ml-1 mr-2 inline-block font-graffonti text-xl leading-relaxed'>
                  <span
                    aria-hidden='true'
                    className='bg-lit-gradient animate-lit-gradient absolute left-0 top-0 translate-y-[0.3px]'
                  >
                    simwai
                  </span>
                  <span className='bg-lit-gradient animate-lit-gradient relative'>
                    simwai
                  </span>
                </span>
              </p>
              <a
                href='https://github.com/simwai/ts-play'
                target='_blank'
                rel='noopener noreferrer'
                className='text-subtext0 hover:text-mauve transition-colors'
                aria-label='GitHub Repository'
              >
                <Github size={16} />
              </a>
            </div>
            <p className='text-[10px] text-overlay0 uppercase tracking-[0.2em]'>
              TypeScript Playground
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
