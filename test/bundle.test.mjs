/** Client registration smoke test plus display-resource checks; no DOM render. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const pkg = readJson(join(root, 'package.json'))
const en = readJson(join(root, 'locale/en.json'))
const zh = readJson(join(root, 'locale/zh.json'))

function flatten(value, prefix = '', out = {}) {
  for (const [key, entry] of Object.entries(value)) {
    const name = prefix === '' ? key : `${prefix}.${key}`
    if (typeof entry === 'string') out[name] = entry
    else flatten(entry, name, out)
  }
  return out
}

const stringsOf = (locale) => {
  const { meta, ...rest } = locale
  return flatten(rest)
}

test('manifest, display metadata and packaged runtime files are consistent', () => {
  assert.equal(pkg.name, '@local/session-delete')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.version, '1.1.2')
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.1')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.client.immediately, true)
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-slots'))
  for (const key of ['.', './client', './icon', './locale/*.json']) assert.ok(pkg.exports[key], key)
  for (const entry of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'locale/*.json']) {
    assert.ok(pkg.files.includes(entry), `files missing ${entry}`)
  }
  for (const entry of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'locale/en.json', 'locale/zh.json']) {
    assert.ok(existsSync(join(root, entry)), `missing ${entry}`)
  }
  const title = (locale) => locale.meta.title
  const desc = (locale) => locale.meta.description
  assert.ok(title(en).length > 3 && title(zh).length > 3)
  assert.ok(desc(en).includes('Delete session…') && desc(zh).includes('删除会话…'))
  assert.equal(en.meta.detail, undefined)
  assert.deepEqual(Object.keys(stringsOf(en)).sort(), Object.keys(stringsOf(zh)).sort())

  const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /insert:/)
  assert.match(patch, /name: '@local\/session-delete'/)
})

test('icon is a small, self-contained 36px SVG without text or scripts', () => {
  const raw = readFileSync(join(root, 'icon.svg'))
  assert.ok(raw.byteLength <= 256 * 1024)
  const text = raw.toString('utf8')
  assert.match(text, /viewBox="0 0 36 36"/)
  assert.match(text, /width="36"/)
  assert.match(text, /height="36"/)
  assert.doesNotMatch(text, /<(text|style|script|foreignObject|image)\b/i)
  assert.doesNotMatch(text, /\son\w+\s*=/i)
  assert.doesNotMatch(text, /(?:href|src)\s*=\s*["']https?:/i)
})

test('Client half registers the context-menu item, icon and dialog slot', async () => {
  const loaded = []
  globalThis.window = { __ModuleLoader__: { load(spec) { loaded.push(spec) } } }
  await import('../client.js')
  const spec = loaded.find((candidate) => candidate.id === pkg.name)
  assert.ok(spec, 'factory id must equal the package name')
  assert.equal(typeof spec.factory, 'function')

  const reactStub = {
    createElement() {},
    useEffect() {},
    useRef() {},
    useState() {},
    useSyncExternalStore() {},
  }
  const mod = spec.factory((name) => {
    if (name === 'react') return reactStub
    throw new Error(`unexpected client require: ${name}`)
  })
  assert.ok(Array.isArray(mod.inject))
  assert.equal(typeof mod.apply, 'function')
  for (const service of ['connection', 'contextMenus', 'slots', 'locale']) assert.ok(mod.inject.includes(service))

  const dictionaries = {}
  const registrations = []
  const injections = []
  const menus = []
  const cleanups = []
  let active = 'en'
  let notifyCalls = 0

  const locale = {
    register(ns, dicts) {
      registrations.push({ ns, dicts })
      dictionaries[ns] = dicts
      return () => { delete dictionaries[ns] }
    },
    bind(ns) {
      return (key, params) => {
        const dict = dictionaries[ns]?.[active] ?? dictionaries[ns]?.en ?? {}
        let value = dict[key] ?? key
        if (params !== undefined) {
          value = value.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
        }
        return value
      }
    },
    getSnapshot: () => ({ active }),
    subscribe: () => () => {},
  }
  const slots = {
    inject(key, callback) {
      injections.push(key)
      const result = callback()
      if (typeof result === 'function') cleanups.push(result)
      return () => {}
    },
    register(options, component) {
      registrations.push({ options, component })
      return () => {}
    },
  }
  const contextMenus = {
    register(contribution) {
      menus.push(contribution)
      return () => {}
    },
    notify() { notifyCalls += 1 },
  }
  const ctx = {
    locale, slots, contextMenus,
    connection: { rpc: { call: async () => ({ ok: false, error: { code: 'cancelled', message: 'not called' } }) } },
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return () => {}
    },
    get() { return undefined },
  }
  mod.apply(ctx)

  assert.deepEqual(registrations.filter((entry) => entry.ns === 'sessionDelete').length, 1, 'one locale namespace')
  assert.deepEqual(Object.keys(dictionaries.sessionDelete).sort(), ['en', 'zh'])
  for (const language of ['en', 'zh']) {
    const strings = stringsOf(language === 'en' ? en : zh)
    assert.deepEqual(
      Object.keys(dictionaries.sessionDelete[language]).sort(),
      Object.keys(strings).sort(),
      `${language} dictionary keys match the locale file`,
    )
    assert.deepEqual(dictionaries.sessionDelete[language], strings, `${language} text matches`)
  }

  const iconSlot = registrations.find((entry) => entry.options?.name === 'contextMenu.icon')
  assert.equal(iconSlot?.options.key, 'sessionDelete.trash')
  assert.equal(typeof iconSlot.component, 'function')
  const overlaySlot = registrations.find((entry) => entry.options?.name === 'shell.overlay')
  assert.equal(overlaySlot?.options.id, 'session-delete-dialog')
  assert.equal(typeof overlaySlot.component, 'function')
  assert.deepEqual(injections.sort(), ['contextMenu.icon', 'shell.overlay'])

  assert.equal(menus.length, 1)
  const menu = menus[0]
  assert.equal(menu.id, 'sessionDelete.delete')
  assert.equal(menu.target, 'session')
  assert.equal(menu.order, 550)
  assert.ok(menu.observe({ sessionId: 's', displayTitle: 'S' }).includes(ctx.locale))

  const target = { sessionId: 'session-x', displayTitle: 'Buy milk' }
  const actionsEn = menu.resolve(target, new AbortController().signal)
  assert.equal(actionsEn.length, 1)
  assert.equal(actionsEn[0].label, 'Delete session…')
  assert.equal(actionsEn[0].danger, true)
  assert.equal(actionsEn[0].separatorBefore, true)
  assert.equal(actionsEn[0].icon.key, 'sessionDelete.trash')
  assert.equal(typeof actionsEn[0].run, 'function')
  active = 'zh'
  assert.equal(menu.resolve(target, new AbortController().signal)[0].label, '删除会话…')
  assert.equal(notifyCalls, 0)
  for (const cleanup of cleanups.reverse()) {
    if (typeof cleanup === 'function') cleanup()
  }
})
