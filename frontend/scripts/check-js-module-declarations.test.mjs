/**
 * P1-6：check-js-module-declarations.mjs 的自测（node:test）。
 * 覆盖：一致 exit 0、缺失+多余 exit 1、声明目标缺失/已迁移 .ts exit 1、re-export 源失效 exit 1、真实仓库 exit 0。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url))
const SCRIPT = path.join(SCRIPTS_DIR, 'check-js-module-declarations.mjs')

function makeFixture(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gx-js-decl-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(root, relPath)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content, 'utf8')
  }
  return root
}

function run(args) {
  const res = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  return { status: res.status, output: `${res.stdout || ''}\n${res.stderr || ''}` }
}

test('一致时 exit 0（含 default、函数/常量、re-export 源校验）', (t) => {
  const root = makeFixture(t, {
    'src/types/js-modules.types.ts': `
declare module '@/utils/demo' {
  export function foo(): void
  export const BAR: number
  const flags: { a: boolean }
  export default flags
}
declare module '@/composables/demo' {
  export function useDemo(): void
  export { reShared } from '@/composables/shared'
}
`,
    'src/utils/demo.js': `
export function foo() {}
export const BAR = 1
export default { a: true }
`,
    'src/composables/shared.js': `export function reShared() {}\n`,
    'src/composables/demo.js': `
export { reShared } from './shared'
export function useDemo() {}
`,
  })
  const { status, output } = run(['--root', root])
  assert.equal(status, 0, output)
  assert.match(output, /PASS/)
  assert.match(output, /2\/2 个 declare module 块/)
})

test('不一致时 exit 1：声明有 JS 无（缺失）+ JS 有声明无（多余）', (t) => {
  const root = makeFixture(t, {
    'src/types/js-modules.types.ts': `
declare module '@/utils/demo' {
  export function foo(): void
  export function ghost(): void
}
`,
    'src/utils/demo.js': `
export function foo() {}
export function extraOne() {}
`,
  })
  const { status, output } = run(['--root', root])
  assert.equal(status, 1, output)
  assert.match(output, /FAIL/)
  assert.match(output, /@\/utils\/demo/)
  assert.match(output, /缺失（声明有、JS 无）：ghost/)
  assert.match(output, /多余（JS 有、声明未写）：extraOne/)
})

test('声明块目标不存在（已迁移 .ts）时 exit 1', (t) => {
  const root = makeFixture(t, {
    'src/types/js-modules.types.ts': `
declare module '@/utils/gone' {
  export function foo(): void
}
`,
    'src/utils/gone.ts': 'export function foo(): void {}\n',
  })
  const { status, output } = run(['--root', root])
  assert.equal(status, 1, output)
  assert.match(output, /已迁移为 \.ts/)
})

test('re-export 源模块未导出目标名字时 exit 1', (t) => {
  const root = makeFixture(t, {
    'src/types/js-modules.types.ts': `
declare module '@/composables/demo' {
  export { stale } from '@/composables/shared'
}
`,
    'src/composables/shared.js': 'export function fresh() {}\n',
    'src/composables/demo.js': `export { stale } from './shared'\n`,
  })
  const { status, output } = run(['--root', root])
  assert.equal(status, 1, output)
  assert.match(output, /stale/)
  assert.match(output, /未导出 'stale'/)
})

test('真实仓库 frontend：12 个声明块与 .js 实际导出一致 exit 0', () => {
  const { status, output } = run([])
  assert.equal(status, 0, output)
  assert.match(output, /PASS/)
  assert.match(output, /12\/12 个 declare module 块/)
})
