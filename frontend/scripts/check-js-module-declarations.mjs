#!/usr/bin/env node
/**
 * P1-6 / R-04：校验 frontend/src/types/js-modules.types.ts 中所有 declare module 的运行时导出名
 * 与对应 `.js` 模块的真实导出名是否一致，防止「JS 增删导出，声明未同步」的漂移。
 *
 * 校验口径：
 * - 声明侧取运行时导出（function / const / class / export { ... } / default），跳过 interface / type。
 * - JS 侧取真实导出，并对 `export { x } from '...'`、`export { x }`（本地/导入绑定）与 `export * from '...'`
 *   递归校验来源模块是否真的导出该名字；声明目标必须是现存 `.js`（若已迁移为 `.ts` 应删除 declare module 块）。
 * - 只比对导出名，不比对字段/签名类型（类型级由 vue-tsc + R-04 人工评审保证）。
 *
 * 用法：node scripts/check-js-module-declarations.mjs [--root <frontendDir>]
 * 退出码：0 一致；1 存在漂移或声明块无法解析；2 参数错误。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_ROOT = path.resolve(__dirname, '..')
const TYPES_REL = 'src/types/js-modules.types.ts'

function rel(rootDir, file) {
  return path.relative(rootDir, file).split(path.sep).join('/')
}

function hasModifier(node, kind) {
  return Boolean(node.modifiers && node.modifiers.some((m) => m.kind === kind))
}

function parseFile(file) {
  const text = fs.readFileSync(file, 'utf8')
  const ext = path.extname(file)
  const kind = ext === '.ts' || ext === '.tsx' ? ts.ScriptKind.TS : ts.ScriptKind.JS
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
}

function lineOf(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
}

/** 解析 declare module 块：模块路径 + 位置 + 运行时导出名集合（类型导出单列，不参与比对） */
function collectDeclaredModules(typesFile, rootDir) {
  const sf = parseFile(typesFile)
  const modules = []
  const errors = []
  const typesRel = rel(rootDir, typesFile)
  for (const stmt of sf.statements) {
    if (!ts.isModuleDeclaration(stmt) || !ts.isStringLiteral(stmt.name)) continue
    const spec = stmt.name.text
    const line = lineOf(sf, stmt)
    const runtime = new Set()
    const types = new Set()
    const body = stmt.body
    if (!body || !ts.isModuleBlock(body)) {
      errors.push(`${typesRel}:${line} declare module '${spec}' 无模块体，无法校验`)
      continue
    }
    for (const s of body.statements) {
      const exported = hasModifier(s, ts.SyntaxKind.ExportKeyword)
      const isDefault = hasModifier(s, ts.SyntaxKind.DefaultKeyword)
      if (ts.isFunctionDeclaration(s) && exported) {
        runtime.add(isDefault ? 'default' : s.name ? s.name.text : 'default')
      } else if (ts.isClassDeclaration(s) && exported) {
        runtime.add(isDefault ? 'default' : s.name ? s.name.text : 'default')
      } else if (ts.isVariableStatement(s) && exported) {
        for (const decl of s.declarationList.declarations) {
          if (ts.isIdentifier(decl.name)) runtime.add(decl.name.text)
          else errors.push(`${typesRel}:${lineOf(sf, s)} declare module '${spec}' 存在无法解析的变量声明`)
        }
      } else if (ts.isInterfaceDeclaration(s) && exported) {
        types.add(s.name.text)
      } else if (ts.isTypeAliasDeclaration(s) && exported) {
        types.add(s.name.text)
      } else if (ts.isExportAssignment(s)) {
        runtime.add('default')
      } else if (ts.isExportDeclaration(s)) {
        if (s.isTypeOnly) continue
        if (s.exportClause && ts.isNamedExports(s.exportClause)) {
          for (const el of s.exportClause.elements) {
            if (el.isTypeOnly) continue
            runtime.add(el.name.text)
          }
        } else if (s.exportClause && ts.isNamespaceExport(s.exportClause)) {
          runtime.add(s.exportClause.name.text)
        } else {
          errors.push(`${typesRel}:${lineOf(sf, s)} declare module '${spec}' 使用了 export *，脚本无法逐名校验，请改为显式导出名`)
        }
      }
    }
    modules.push({ spec, line, runtime, types })
  }
  return { modules, errors }
}

function resolveModuleFile(fromFile, spec, rootDir) {
  let base
  if (spec.startsWith('@/')) base = path.join(rootDir, 'src', spec.slice(2))
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(fromFile), spec)
  else return { external: true, file: null }
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, `${base}.vue`,
    path.join(base, 'index.ts'), path.join(base, 'index.js')]
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return { external: false, file: c }
  }
  return { external: false, file: null }
}

/** 提取 JS/TS 模块的真实导出（含 re-export 源递归校验） */
function collectActualExports(file, rootDir, cache) {
  if (cache.has(file)) return cache.get(file)
  const result = { exports: new Map(), errors: [] }
  cache.set(file, result)
  const sf = parseFile(file)
  const localBindings = new Map()

  const addLocalBinding = (name, origin) => {
    if (name) localBindings.set(name, origin || { local: true })
  }
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name) addLocalBinding(stmt.name.text)
    else if (ts.isClassDeclaration(stmt) && stmt.name) addLocalBinding(stmt.name.text)
    else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) if (ts.isIdentifier(decl.name)) addLocalBinding(decl.name.text)
    } else if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const spec = stmt.moduleSpecifier.text
      const clause = stmt.importClause
      if (!clause) continue
      if (clause.name) addLocalBinding(clause.name.text, { spec, importedName: 'default' })
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          addLocalBinding(el.name.text, { spec, importedName: el.propertyName ? el.propertyName.text : el.name.text })
        }
      }
    }
  }

  /** 校验 sourceSpec 指向的模块是否导出 originName；返回错误信息或 null */
  const verifyOrigin = (fromFile, sourceSpec, originName) => {
    const resolved = resolveModuleFile(fromFile, sourceSpec, rootDir)
    if (resolved.external) return null
    if (!resolved.file) return `源模块 '${sourceSpec}' 不存在`
    const origin = collectActualExports(resolved.file, rootDir, cache)
    for (const e of origin.errors) result.errors.push(e)
    if (!origin.exports.has(originName)) return `源模块 ${rel(rootDir, resolved.file)} 未导出 '${originName}'`
    return null
  }

  for (const stmt of sf.statements) {
    const exported = hasModifier(stmt, ts.SyntaxKind.ExportKeyword)
    const isDefault = hasModifier(stmt, ts.SyntaxKind.DefaultKeyword)
    if (ts.isFunctionDeclaration(stmt) && exported) {
      result.exports.set(isDefault ? 'default' : stmt.name ? stmt.name.text : 'default', { kind: 'function' })
    } else if (ts.isClassDeclaration(stmt) && exported) {
      result.exports.set(isDefault ? 'default' : stmt.name ? stmt.name.text : 'default', { kind: 'class' })
    } else if (ts.isVariableStatement(stmt) && exported) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) result.exports.set(decl.name.text, { kind: 'const' })
        else result.errors.push(`${rel(rootDir, file)}:${lineOf(sf, stmt)} 存在无法解析的导出变量声明`)
      }
    } else if (ts.isExportAssignment(stmt)) {
      result.exports.set('default', { kind: 'default' })
    } else if (ts.isExportDeclaration(stmt)) {
      const loc = `${rel(rootDir, file)}:${lineOf(sf, stmt)}`
      if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
        for (const el of stmt.exportClause.elements) {
          const exportedName = el.name.text
          const originName = el.propertyName ? el.propertyName.text : el.name.text
          if (stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
            const err = verifyOrigin(file, stmt.moduleSpecifier.text, originName)
            if (err) result.errors.push(`${loc} export { ${exportedName} } from '${stmt.moduleSpecifier.text}': ${err}`)
            else result.exports.set(exportedName, { kind: 'reexport' })
          } else {
            const binding = localBindings.get(originName)
            if (!binding) {
              result.errors.push(`${loc} export { ${exportedName} }: 本地未定义 '${originName}'`)
            } else if (binding.spec) {
              const err = verifyOrigin(file, binding.spec, binding.importedName)
              if (err) result.errors.push(`${loc} export { ${exportedName} }: ${err}`)
              else result.exports.set(exportedName, { kind: 'reexport-import' })
            } else {
              result.exports.set(exportedName, { kind: 'export-list' })
            }
          }
        }
      } else if (stmt.exportClause && ts.isNamespaceExport(stmt.exportClause)) {
        if (stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
          const resolved = resolveModuleFile(file, stmt.moduleSpecifier.text, rootDir)
          if (!resolved.external && !resolved.file) {
            result.errors.push(`${loc} export * as ${stmt.exportClause.name.text}: 源模块 '${stmt.moduleSpecifier.text}' 不存在`)
            continue
          }
        }
        result.exports.set(stmt.exportClause.name.text, { kind: 'namespace-reexport' })
      } else if (stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const spec = stmt.moduleSpecifier.text
        const resolved = resolveModuleFile(file, spec, rootDir)
        if (resolved.external) {
          result.errors.push(`${loc} export * from '${spec}': 第三方包无法静态校验，请改为显式导出`)
        } else if (!resolved.file) {
          result.errors.push(`${loc} export * from '${spec}': 源模块不存在`)
        } else {
          const origin = collectActualExports(resolved.file, rootDir, cache)
          for (const e of origin.errors) result.errors.push(e)
          for (const name of origin.exports.keys()) if (name !== 'default') result.exports.set(name, { kind: 'star-reexport' })
        }
      }
    }
  }
  return result
}

/** 主检查入口：返回 { ok, total, checked, drifted, modules, errors, typesFile } */
export function checkDeclarations({ rootDir = DEFAULT_ROOT } = {}) {
  const typesFile = path.join(rootDir, TYPES_REL)
  const result = { ok: false, rootDir, typesFile, total: 0, checked: 0, drifted: 0, modules: [], errors: [] }
  if (!fs.existsSync(typesFile)) {
    result.errors.push(`声明文件不存在：${rel(rootDir, typesFile)}`)
    return result
  }
  const declared = collectDeclaredModules(typesFile, rootDir)
  result.total = declared.modules.length
  result.errors.push(...declared.errors)
  if (declared.modules.length === 0) result.errors.push(`${TYPES_REL} 中未找到任何 declare module 块`)

  const cache = new Map()
  for (const m of declared.modules) {
    const entry = { spec: m.spec, line: m.line, target: null, declared: [...m.runtime].sort(), actual: [], missing: [], extra: [], errors: [] }
    let targetFile = null
    if (m.spec.endsWith('.js')) {
      const candidate = m.spec.startsWith('@/') ? path.join(rootDir, 'src', m.spec.slice(2)) : null
      if (candidate && fs.existsSync(candidate)) targetFile = candidate
    } else if (m.spec.startsWith('@/')) {
      const base = path.join(rootDir, 'src', m.spec.slice(2))
      if (fs.existsSync(`${base}.js`)) targetFile = `${base}.js`
      else if (fs.existsSync(`${base}.ts`)) entry.errors.push(`declare module '${m.spec}' 的目标 ${rel(rootDir, `${base}.ts`)} 已迁移为 .ts，请删除对应声明块`)
      else entry.errors.push(`declare module '${m.spec}' 的目标 ${rel(rootDir, `${base}.js`)} 不存在`)
    } else {
      entry.errors.push(`declare module '${m.spec}' 路径需以 @/ 开头（R-04：tsconfig paths 映射 src/*）`)
    }
    if (targetFile) {
      entry.target = rel(rootDir, targetFile)
      const actual = collectActualExports(targetFile, rootDir, cache)
      entry.actual = [...actual.exports.keys()].sort()
      entry.errors.push(...actual.errors)
      entry.missing = entry.declared.filter((n) => !entry.actual.includes(n))
      entry.extra = entry.actual.filter((n) => !entry.declared.includes(n))
    }
    const bad = entry.errors.length > 0 || entry.missing.length > 0 || entry.extra.length > 0
    if (bad) result.drifted += 1
    else result.checked += 1
    result.modules.push(entry)
    result.errors.push(...entry.errors)
  }
  result.ok = result.drifted === 0 && result.errors.length === 0 && result.total > 0
  return result
}

export function formatReport(result) {
  const lines = []
  const typesRel = rel(result.rootDir, result.typesFile)
  if (result.ok) {
    lines.push(`PASS  JS 模块类型声明一致：${result.checked}/${result.total} 个 declare module 块与对应 .js 实际导出逐名一致`)
    lines.push(`      声明文件：${typesRel}`)
    return lines.join('\n')
  }
  lines.push(`FAIL  JS 模块类型声明漂移：${result.drifted}/${result.total} 个模块不一致`)
  lines.push(`      声明文件：${typesRel}`)
  let idx = 0
  for (const m of result.modules) {
    const bad = m.errors.length > 0 || m.missing.length > 0 || m.extra.length > 0
    if (!bad) continue
    idx += 1
    lines.push('')
    lines.push(`[${idx}] ${m.spec}  (${typesRel}:${m.line}${m.target ? ` -> ${m.target}` : ''})`)
    lines.push(`    声明导出（${m.declared.length}）：${m.declared.join(', ') || '（无）'}`)
    lines.push(`    实际导出（${m.actual.length}）：${m.actual.join(', ') || '（无）'}`)
    if (m.missing.length) lines.push(`    缺失（声明有、JS 无）：${m.missing.join(', ')}`)
    if (m.extra.length) lines.push(`    多余（JS 有、声明未写）：${m.extra.join(', ')}`)
    for (const e of m.errors) lines.push(`    错误：${e}`)
  }
  if (result.errors.length && result.drifted === 0) {
    lines.push('')
    lines.push('[其他错误]')
    for (const e of result.errors) lines.push(`  - ${e}`)
  }
  return lines.join('\n')
}

function isMainModule() {
  if (!process.argv[1]) return false
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMainModule()) {
  let rootDir = DEFAULT_ROOT
  const argv = process.argv.slice(2)
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--root') {
      const val = argv[i + 1]
      if (!val) { console.error('FAIL  --root 缺少目录参数'); process.exit(2) }
      rootDir = path.resolve(val)
      i += 1
    } else if (a.startsWith('--root=')) {
      rootDir = path.resolve(a.slice('--root='.length))
    } else if (a === '--help' || a === '-h') {
      console.log('用法：node scripts/check-js-module-declarations.mjs [--root <frontendDir>]')
      process.exit(0)
    } else {
      console.error(`FAIL  未知参数：${a}`)
      process.exit(2)
    }
  }
  const report = checkDeclarations({ rootDir })
  console.log(formatReport(report))
  process.exit(report.ok ? 0 : 1)
}
