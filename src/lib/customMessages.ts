import * as TS from 'typescript'
import * as esbuild from 'esbuild-wasm'
import { toErrorMessage } from './errors'
import { LanguageServiceState } from './languageService'
import { generateAmbientDeclarations } from './languageService'
import { BASE_COMPILER_OPTIONS } from './languageService'
import { createConfigHost } from './virtualFs'
import { parseTsConfig } from './tsconfig'
import type {
  CustomMessageType,
  UpdateFilePayload,
  UpdateExtraLibsPayload,
  UpdateConfigPayload,
  ValidateConfigPayload,
  CompilePayload,
  DetectImportsPayload,
} from './workerProtocol'

function assertUpdateFile(payload: unknown): UpdateFilePayload {
  return payload as UpdateFilePayload
}
function assertUpdateExtraLibs(payload: unknown): UpdateExtraLibsPayload {
  return payload as UpdateExtraLibsPayload
}
function assertUpdateConfig(payload: unknown): UpdateConfigPayload {
  return payload as UpdateConfigPayload
}
function assertValidateConfig(payload: unknown): ValidateConfigPayload {
  return payload as ValidateConfigPayload
}
function assertCompile(payload: unknown): CompilePayload {
  return payload as CompilePayload
}
function assertDetectImports(payload: unknown): DetectImportsPayload {
  return payload as DetectImportsPayload
}

export async function handleCustomMessage(
  type: CustomMessageType,
  payload: unknown,
  state: LanguageServiceState
): Promise<unknown> {
  switch (type) {
    case 'UPDATE_FILE': {
      const { content = '', filename = '/main.ts' } = assertUpdateFile(payload)
      const normalized = filename.startsWith('/') ? filename : '/' + filename
      // Add module marker to avoid global conflicts
      const hasModuleMarker = /^\s*(import|export)\s/m.test(content)
      const finalContent = hasModuleMarker
        ? content
        : content + '\nexport {};\n'
      const fileState = state.virtualFiles[normalized]
      if (!fileState || fileState.content !== finalContent) {
        state.virtualFiles[normalized] = {
          version: (fileState?.version || 0) + 1,
          content: finalContent,
        }
      }
      return true
    }
    case 'UPDATE_EXTRA_LIBS': {
      const rawLibs = assertUpdateExtraLibs(payload).libs ?? {}
      const wrappedLibs: Record<string, string> = {}
      for (const [path, content] of Object.entries(rawLibs)) {
        const isDeclarationFile = path.endsWith('.d.ts')
        const hasModuleMarker = /^\s*(import|export)\s/m.test(content)
        wrappedLibs[path] =
          isDeclarationFile && !hasModuleMarker
            ? content + '\nexport {};\n'
            : content
      }
      state.externalPackageDefinitions = wrappedLibs
      state.externalPackageVersion += 1
      if (state.virtualFiles['/main.ts'])
        state.virtualFiles['/main.ts'].version += 1
      return true
    }
    case 'UPDATE_CONFIG': {
      const { tsconfig = '' } = assertUpdateConfig(payload)
      const result = parseTsConfig(
        tsconfig,
        createConfigHost(state.externalPackageDefinitions)
      )
      if (!result.valid) return false
      // Rebuild from the base options on every update instead of merging
      // into the previous result: an option the user removed from the
      // tsconfig must lose its effect, not linger from the last config.
      state.compilerOptions = { ...BASE_COMPILER_OPTIONS, ...result.options }
      if (state.virtualFiles['/main.ts'])
        state.virtualFiles['/main.ts'].version += 1
      return true
    }
    case 'VALIDATE_CONFIG': {
      const { tsconfig = '' } = assertValidateConfig(payload)
      const result = parseTsConfig(
        tsconfig,
        createConfigHost(state.externalPackageDefinitions)
      )
      return result.valid
        ? { valid: true }
        : { valid: false, error: result.error }
    }
    case 'COMPILE': {
      const { code = '' } = assertCompile(payload)
      state.virtualFiles['/main.ts'] = {
        version: (state.virtualFiles['/main.ts']?.version || 0) + 1,
        content: code,
      }
      const compiled = await esbuild.build({
        bundle: false,
        format: 'esm',
        target: 'es2023',
        write: false,
        stdin: {
          contents: code,
          loader: 'ts',
          sourcefile: '/main.ts',
        },
      })
      let dts = ''
      if (state.languageService) {
        const output = state.languageService.getEmitOutput('/main.ts', true)
        const dtsFile = output.outputFiles.find((f) => f.name.endsWith('.d.ts'))
        if (dtsFile) dts = dtsFile.text
      }
      if (!dts) dts = generateAmbientDeclarations(code)
      // The d.ts text becomes an editor model inside Monaco's TS program.
      // Without a module marker its script-scope ambient declarations
      // collide with the same globals in main.ts (false TS2451 markers).
      const dtsIsModule = /^\s*(import|export)\s/m.test(dts)
      if (!dtsIsModule) dts = dts + '\nexport {};\n'
      return { js: compiled.outputFiles?.[0]?.text || '', dts }
    }
    case 'DETECT_IMPORTS': {
      const { code = '' } = assertDetectImports(payload)
      const sourceFile = TS.createSourceFile(
        'temp.ts',
        code,
        TS.ScriptTarget.Latest,
        true
      )
      const imports = new Set<string>()
      const addSpecifier = (specifier: string) => {
        if (specifier.startsWith('.') || specifier.startsWith('/')) return
        const parts = specifier.split('/')
        imports.add(
          specifier.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0] || ''
        )
      }
      const visit = (node: TS.Node) => {
        if (
          TS.isImportDeclaration(node) &&
          TS.isStringLiteral(node.moduleSpecifier)
        ) {
          addSpecifier(node.moduleSpecifier.text)
        } else if (
          TS.isExportDeclaration(node) &&
          node.moduleSpecifier &&
          TS.isStringLiteral(node.moduleSpecifier)
        ) {
          addSpecifier(node.moduleSpecifier.text)
        } else if (TS.isCallExpression(node)) {
          // Dynamic import('pkg') and require('pkg') load a package at
          // runtime exactly like a static import. Detecting only static
          // imports meant these packages were never installed and the
          // code failed later inside Node with a module-not-found the UI
          // never explained.
          const isDynamicImport =
            node.expression.kind === TS.SyntaxKind.ImportKeyword
          const isRequire =
            TS.isIdentifier(node.expression) &&
            node.expression.text === 'require'
          const firstArg = node.arguments[0]
          if (
            (isDynamicImport || isRequire) &&
            firstArg &&
            TS.isStringLiteral(firstArg)
          ) {
            addSpecifier(firstArg.text)
          }
        }
        TS.forEachChild(node, visit)
      }
      visit(sourceFile)
      return [...imports].filter(Boolean)
    }
    default:
      throw new Error(`Unknown custom message type: ${type}`)
  }
}
