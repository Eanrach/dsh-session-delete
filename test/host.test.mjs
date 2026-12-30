/** In-process Host harness for the DSH 0.4 WorkspaceRegistry.deleteSession flow. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply, CHANNEL, collectDeletionSet, createRuntime } from '../index.js'

const testDir = dirname(fileURLToPath(import.meta.url))
const baseTemp = join(testDir, '.tmp')
mkdirSync(baseTemp, { recursive: true })

function createWorld() {
  const home = mkdtempSync(join(baseTemp, 'world-'))
  process.env.DSH_HOME = home
  const snapshots = new Map()
  const live = new Map()
  const agents = new Map()
  const projections = new Map()
  const events = []
  const handlers = new Map()
  const logs = []
  const disposers = []
  const captured = { channel: null, handler: null }
  const registry = {
    calls: [],
    deleteImpl: null,
    async deleteSession(id) {
      this.calls.push(String(id))
      if (this.deleteImpl !== null) return this.deleteImpl(id)
      return defaultDelete(world, id)
    },
  }
  const capabilities = { delete: true }
  const projectionTable = {
    get(id) { return projections.get(id) },
    async delete(id) { return projections.delete(id) },
  }
  const persistence = {
    async stat(id) { return snapshots.get(id) },
    async list() { return [...snapshots.values()] },
    capabilities() { return capabilities },
  }
  const sessions = {
    get(id) { return live.get(id) },
    list() { return [...live.values()] },
  }
  const agentService = {
    get(id) { return agents.get(id) },
    list() { return [...agents.values()] },
    async create(options = {}) {
      return installLiveHandle(world, options.sessionId, options)
    },
    async resume(options = {}) {
      return installLiveHandle(world, options.resumeSessionId ?? options.sessionId, options)
    },
    async createFromData(_data, options = {}) {
      return installLiveHandle(world, options.sessionId, options)
    },
  }
  const connection = {
    rpc: {
      handle(channel, handler) {
        captured.channel = channel
        captured.handler = handler
        return async () => {}
      },
    },
  }
  const services = {
    workspaceRegistry: registry,
    sessionPersistence: persistence,
    sessions,
    agents: agentService,
    sessionProjectionCache: { table: projectionTable },
    connection,
    webServer: {},
  }
  const ctx = {
    workspaceRegistry: registry,
    sessionPersistence: persistence,
    agents: agentService,
    logger: { warn(...args) { logs.push(args.join(' ')) }, info() {}, error(...args) { logs.push(args.join(' ')) } },
    get(key) { return services[key] },
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, new Set())
      handlers.get(name).add(fn)
      return () => handlers.get(name)?.delete(fn)
    },
    emit(name, ...args) {
      events.push([name, ...args])
      for (const fn of [...(handlers.get(name) ?? [])]) fn(...args)
    },
    async parallel(name, ...args) {
      const callbacks = [...(handlers.get(name) ?? [])]
      const settled = await Promise.allSettled(callbacks.map((fn) => fn(...args)))
      const failures = settled.filter((item) => item.status === 'rejected').map((item) => item.reason)
      if (failures.length > 0) throw new AggregateError(failures, `parallel listeners failed: ${name}`)
      return settled.map((item) => item.value)
    },
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') disposers.push(cleanup)
      return () => {}
    },
    inject(deps, cb) {
      if (deps.every((key) => services[key] !== undefined)) cb(ctx)
      return () => {}
    },
  }
  const world = {
    home, ctx, registry, persistence, sessions, agents: agentService, capabilities,
    snapshots, live, agentMap: agents, projections, events, logs, disposers, captured,
  }
  world.addSession = (id, options = {}) => addSession(world, id, options)
  world.makeLive = (id, options = {}) => makeLive(world, id, options)
  world.handler = () => captured.handler
  world.removeSessionDirectory = (id) => {
    const directory = join(home, 'sessions', id)
    rmSync(directory, { recursive: true, force: true })
  }
  // Stand-in for ApiSessionController's `session/disposed` -> api-session/removed forwarding.
  ctx.on('session/disposed', (session) => {
    const sessionId = session?.id ?? session?.session?.id
    if (sessionId !== undefined) ctx.emit('api-session/removed', String(sessionId))
  })
  return world
}

function sessionDir(world, id) {
  return join(world.home, 'sessions', id)
}

function addSession(world, id, options = {}) {
  const directory = sessionDir(world, id)
  mkdirSync(directory, { recursive: true })
  const artifact = join(directory, 'session.v5.jsonl.zstd')
  const bytes = options.sizeBytes ?? 1024
  writeFileSync(artifact, Buffer.alloc(Math.max(1, Math.min(bytes, 65536)), 7))
  const header = {
    id,
    version: 5,
    createdAt: options.createdAt ?? 1700000000000,
    isSeeded: false,
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    ...(options.parentSession === undefined ? {} : { parentSession: options.parentSession }),
    ...(options.origin === undefined ? {} : { origin: options.origin }),
    ...(options.delegationDepth === undefined ? {} : { delegationDepth: options.delegationDepth }),
  }
  world.snapshots.set(id, {
    header,
    sizeBytes: bytes,
    revision: 'rev-1',
    location: { kind: 'jsonl', path: artifact },
  })
  if (options.projection !== false) world.projections.set(id, { identity: { id }, rows: { title: 'cached' } })
  if (options.live === true || options.running === true) makeLive(world, id, options)
  return header
}

function makeLive(world, id, options = {}) {
  let snapshotHeader = world.snapshots.get(id)?.header
  if (snapshotHeader === undefined) {
    snapshotHeader = { id, version: 5, createdAt: 1700000000000, isSeeded: false }
    if (options.header !== undefined) Object.assign(snapshotHeader, options.header)
    world.snapshots.set(id, { header: snapshotHeader, sizeBytes: 0, revision: 'live', location: undefined })
  }
  world.live.set(id, { id, header: snapshotHeader })
  world.agentMap.set(id, { id, status: options.running === true ? 'running' : 'idle', session: { header: snapshotHeader } })
}

/**
 * Create the owner-side AgentHandle the real AgentRegistry returns. Disposing
 * it removes the Agent and emits the same lifecycle edges as production.
 */
function installLiveHandle(world, id, options = {}) {
  if (typeof id !== 'string') throw new Error('installLiveHandle needs a session id')
  let snapshot = world.snapshots.get(id)
  if (snapshot === undefined) {
    const header = { id, version: 5, createdAt: 1700000000000, isSeeded: false }
    snapshot = { header, sizeBytes: 0, revision: 'live', location: undefined }
    world.snapshots.set(id, snapshot)
  }
  const header = snapshot.header
  const session = { id, header }
  const agent = { id, status: options.running === true ? 'running' : 'idle', session: { header } }
  world.live.set(id, session)
  world.agentMap.set(id, agent)
  let disposed = false
  let disposing
  return {
    agent,
    dispose() {
      if (disposing !== undefined) return disposing
      disposing = (async () => {
        if (disposed) return
        disposed = true
        world.live.delete(id)
        world.agentMap.delete(id)
        world.ctx.emit('agent/disposed', { agent })
        world.ctx.emit('session/disposed', session)
      })()
      return disposing
    },
  }
}

function addBackup(world, id, bytes = 10, suffix = 'feedface.zstd') {
  const directory = join(world.home, 'workspace-mover', 'backups')
  mkdirSync(directory, { recursive: true })
  const file = join(directory, `${id}.1797689814748.${suffix}`)
  writeFileSync(file, 'x'.repeat(bytes))
  return file
}

function headerOf(world, id) {
  return world.snapshots.get(id)?.header ?? world.live.get(id)?.header
}

/** Stand-in for WorkspaceRegistry.deleteSession's documented effect on this fake world. */
async function defaultDelete(world, rootId) {
  const headers = []
  for (const snapshot of world.snapshots.values()) headers.push(snapshot.header)
  for (const session of world.live.values()) headers.push(session.header)
  const exists = headers.some((header) => String(header.id) === String(rootId))
  if (!exists) {
    const error = new Error(`cannot delete session '${rootId}': no such session`)
    error.name = 'WorkspaceUnknownSessionError'
    throw error
  }
  const ids = collectDeletionSet(String(rootId), headers)
  // The registry asks every owner to stop and release each deletion-set member.
  await world.ctx.parallel('workspace/session-stop', { sessionIds: ids })
  // Then it takes each member's write lock. In DSH 0.4.0-rc.1 an ordinary live
  // Agent whose handle nobody disposed still owns that lock.
  const stillLive = ids.filter((id) => world.live.has(id))
  if (stillLive.length > 0) {
    const error = new Error(`session "${stillLive[0]}" is already owned by an active write handle`)
    error.name = 'SessionAlreadyOwnedError'
    error.sessionId = stillLive[0]
    throw error
  }
  // Stored history is removed without touching projections or operator backups.
  for (const id of [...ids].reverse()) {
    world.snapshots.delete(id)
    world.removeSessionDirectory(id)
  }
  return ids
}

function freshWorld() {
  const world = createWorld()
  globalThis[Symbol.for('dsh.session-delete.agent-handles')] = new Map()
  apply(world.ctx)
  return world
}

function removalEvents(world) {
  return world.events.filter(([name]) => name === 'api-session/removed').map((entry) => String(entry[1]))
}

test('apply mounts the /session-delete RPC handler', () => {
  const world = freshWorld()
  assert.equal(world.captured.channel, CHANNEL)
  assert.equal(typeof world.handler(), 'function')
  for (const cleanup of world.disposers.splice(0).reverse()) cleanup()
})

test('collectDeletionSet keeps only subagent and side descendants', () => {
  const headers = [
    { id: 'root' },
    { id: 'sub', parentSession: 'root', origin: 'subagent' },
    { id: 'side', parentSession: 'root', origin: 'side' },
    { id: 'side-child', parentSession: 'side', origin: 'subagent' },
    { id: 'fork', parentSession: 'root', origin: 'rewind' },
    { id: 'ordinary-fork', parentSession: 'root' },
  ]
  assert.deepEqual(collectDeletionSet('root', headers), ['root', 'sub', 'side', 'side-child'])
})

test('preview reports the cascading deletion set, sizes, caches and backups without mutating', async () => {
  const world = freshWorld()
  world.addSession('session-root', { sizeBytes: 4000 })
  world.addSession('session-sub', { sizeBytes: 1000, parentSession: 'session-root', origin: 'subagent' })
  world.addSession('session-side', { sizeBytes: 500, parentSession: 'session-sub', origin: 'side' })
  world.addSession('session-fork', { sizeBytes: 9000, parentSession: 'session-root' })
  for (const id of ['session-root', 'session-sub', 'session-side', 'session-fork']) addBackup(world, id, 10)
  world.addSession('session-unrelated', { sizeBytes: 8000 })
  addBackup(world, 'session-unrelated', 20)

  const result = await world.handler()('preview', { sessionId: 'session-root', displayTitle: 'Root' })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(result.value.sessionId, 'session-root')
  assert.equal(result.value.title, 'Root')
  assert.equal(result.value.canDelete, true)
  assert.equal(result.value.reason, null)
  assert.equal(result.value.live, false)
  assert.equal(result.value.running, false)
  assert.equal(result.value.descendantCount, 2)
  assert.equal(result.value.sessionBytes, 5500)
  assert.ok(result.value.projectionBytes > 0)
  assert.equal(result.value.backupCount, 3)
  assert.equal(result.value.backupBytes, 30)
  assert.equal(world.registry.calls.length, 0)
  assert.ok(world.snapshots.has('session-root'))
  assert.ok(existsSync(sessionDir(world, 'session-root')))
  assert.equal(world.projections.size, 5)
})

test('preview marks a live running session as deletable and reports running work', async () => {
  const world = freshWorld()
  world.addSession('session-running', { live: true, running: true, sizeBytes: 777 })
  const result = await world.handler()('preview', { sessionId: 'session-running' })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(result.value.canDelete, true)
  assert.equal(result.value.live, true)
  assert.equal(result.value.running, true)
})

test('delete delegates to workspaceRegistry.deleteSession and cleans the side-car stores', async () => {
  const world = freshWorld()
  const id = 'session-root'
  world.addSession(id, { sizeBytes: 3000 })
  world.addSession('session-sub', { sizeBytes: 2000, parentSession: id, origin: 'subagent' })
  addBackup(world, id)
  addBackup(world, 'session-sub')
  addBackup(world, 'session-other')
  world.events.length = 0

  const result = await world.handler()('delete', { sessionId: id, displayTitle: 'Root' })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.deepEqual(world.registry.calls, [id], 'must go through the official registry API once')
  assert.deepEqual(result.value.deletedSessionIds, [id, 'session-sub'])
  assert.equal(result.value.removedProjectionCount, 2)
  assert.equal(result.value.removedBackups, 2)
  assert.deepEqual(result.value.warnings, [])
  assert.equal(world.snapshots.has(id), false)
  assert.equal(world.snapshots.has('session-sub'), false)
  assert.equal(existsSync(sessionDir(world, id)), false)
  assert.equal(world.projections.has(id), false)
  assert.equal(world.projections.has('session-sub'), false)
  assert.equal(existsSync(join(world.home, 'workspace-mover', 'backups', `${id}.1797689814748.feedface.zstd`)), false)
  assert.equal(existsSync(join(world.home, 'workspace-mover', 'backups', 'session-other.1797689814748.feedface.zstd')), true)
  assert.deepEqual(removalEvents(world).sort(), ['session-root', 'session-sub'])
})

test('a live-disposed session does not get a duplicate api-session/removed event', async () => {
  const world = freshWorld()
  const id = 'session-live'
  world.addSession(id, { sizeBytes: 500 })
  world.addSession('session-child', { parentSession: id, origin: 'side' })
  const handle = await world.agents.create({ sessionId: id })
  world.events.length = 0

  const result = await world.handler()('delete', { sessionId: id })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.deepEqual(result.value.deletedSessionIds, [id, 'session-child'])
  assert.equal(world.registry.calls.length, 1)
  assert.equal(removalEvents(world).filter((entry) => entry === id).length, 1, 'controller event plus our skip')
  assert.equal(removalEvents(world).filter((entry) => entry === 'session-child').length, 1, 'cold child event emitted by us')
  assert.equal(world.live.has(id), false)
  assert.equal(handle.agent.status, 'idle')
})

test('a live Agent whose handle this plugin never saw surfaces as busy', async () => {
  const world = freshWorld()
  const id = 'session-unsaved-live'
  world.addSession(id, { live: true, sizeBytes: 600 })
  world.events.length = 0

  const result = await world.handler()('delete', { sessionId: id })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'busy')
  assert.equal(world.registry.calls.length, 1)
  assert.ok(existsSync(sessionDir(world, id)), 'the registry refused before touching stored history')
  assert.ok(world.projections.has(id))
})

test('a subagent session with a living creator is blocked in preview and maps its error', async () => {
  const world = freshWorld()
  world.addSession('session-parent')
  world.addSession('session-sub', { parentSession: 'session-parent', origin: 'subagent' })
  const preview = await world.handler()('preview', { sessionId: 'session-sub' })
  assert.equal(preview.ok, true)
  assert.equal(preview.value.canDelete, false)
  assert.equal(preview.value.reason, 'subagent')

  world.registry.deleteImpl = async () => {
    const error = new Error('a subagent session is deleted only with the session that created it')
    error.name = 'WorkspaceSessionDeleteOriginError'
    throw error
  }
  const deleted = await world.handler()('delete', { sessionId: 'session-sub' })
  assert.equal(deleted.ok, false)
  assert.equal(deleted.error.code, 'subagent')

  world.addSession('session-orphan-sub', { parentSession: 'session-parent-is-gone', origin: 'subagent' })
  world.registry.deleteImpl = null
  const orphanPreview = await world.handler()('preview', { sessionId: 'session-orphan-sub' })
  assert.equal(orphanPreview.ok, true)
  assert.equal(orphanPreview.value.canDelete, true)
})

test('an unsupported storage backend is refused in preview and mapped from delete', async () => {
  const world = freshWorld()
  world.addSession('session-x')
  world.capabilities.delete = false
  const preview = await world.handler()('preview', { sessionId: 'session-x' })
  assert.equal(preview.ok, true)
  assert.equal(preview.value.canDelete, false)
  assert.equal(preview.value.reason, 'unsupported')

  world.capabilities.delete = true
  world.registry.deleteImpl = async () => {
    const error = new Error('the session persistence backend does not support deletion')
    error.name = 'WorkspaceSessionDeleteUnsupportedError'
    throw error
  }
  const deleted = await world.handler()('delete', { sessionId: 'session-x' })
  assert.equal(deleted.ok, false)
  assert.equal(deleted.error.code, 'unsupported')
})

test('WorkspaceRegistry deletion failures map onto stable preview codes', async () => {
  const world = freshWorld()
  world.addSession('session-x')
  const cases = [
    ['WorkspaceUnknownSessionError', 'missing'],
    ['WorkspaceSessionDeleteOriginError', 'subagent'],
    ['WorkspaceSessionDeleteUnsupportedError', 'unsupported'],
    ['WorkspaceSessionReleaseTimeoutError', 'timeout'],
    ['SessionAlreadyOwnedError', 'busy'],
    ['WorkspaceSessionDeleteFailedError', 'failed'],
  ]
  for (const [name, code] of cases) {
    world.registry.deleteImpl = async () => {
      const error = new Error(name)
      error.name = name
      if (name === 'WorkspaceSessionDeleteFailedError') error.remainingSessionIds = ['session-x']
      throw error
    }
    const result = await world.handler()('delete', { sessionId: 'session-x' })
    assert.equal(result.ok, false, name)
    assert.equal(result.error.code, code, name)
  }
  world.registry.deleteImpl = async () => { throw new Error('something unexpected') }
  const unexpected = await world.handler()('delete', { sessionId: 'session-x' })
  assert.equal(unexpected.ok, false)
  assert.equal(unexpected.error.code, 'internal-error')
})

test('a partial deletion failure cleans up the members that are gone', async () => {
  const world = freshWorld()
  const id = 'session-root'
  world.addSession(id, { sizeBytes: 2000 })
  world.addSession('session-gone-child', { parentSession: id, origin: 'side', sizeBytes: 500 })
  addBackup(world, id)
  addBackup(world, 'session-gone-child')
  world.events.length = 0
  world.registry.deleteImpl = async () => {
    // Simulate the registry removing the child, then failing before the root is gone.
    world.snapshots.delete('session-gone-child')
    world.removeSessionDirectory('session-gone-child')
    const error = new Error('deleting the session failed')
    error.name = 'WorkspaceSessionDeleteFailedError'
    error.remainingSessionIds = [id]
    throw error
  }

  const result = await world.handler()('delete', { sessionId: id, displayTitle: 'Root' })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'failed')
  assert.deepEqual(result.error.details.remainingSessionIds, [id])
  assert.equal(world.projections.has('session-gone-child'), false)
  assert.equal(world.projections.has(id), true, 'the remaining root keeps its cache')
  assert.equal(existsSync(join(world.home, 'workspace-mover', 'backups', `${id}.1797689814748.feedface.zstd`)), true)
  assert.equal(existsSync(join(world.home, 'workspace-mover', 'backups', 'session-gone-child.1797689814748.feedface.zstd')), false)
  assert.deepEqual(removalEvents(world), ['session-gone-child'])
})

test('invalid, missing, unknown endpoint and concurrent-delete inputs are rejected', async () => {
  const world = freshWorld()
  for (const bad of ['../outside', 'a/b', '', '..', null, 42]) {
    const preview = await world.handler()('preview', { sessionId: bad })
    assert.equal(preview.ok, false)
    assert.equal(preview.error.code, 'invalid')
  }
  const missingPreview = await world.handler()('preview', { sessionId: 'session-nope' })
  assert.equal(missingPreview.ok, true)
  assert.equal(missingPreview.value.canDelete, false)
  assert.equal(missingPreview.value.reason, 'missing')
  const missingDelete = await world.handler()('delete', { sessionId: 'session-nope' })
  assert.equal(missingDelete.ok, false)
  assert.equal(missingDelete.error.code, 'missing')
  const unknown = await world.handler()('what', {})
  assert.equal(unknown.ok, false)
  assert.equal(unknown.error.code, 'bad-request')

  world.addSession('session-slow')
  const gate = Promise.withResolvers()
  world.registry.deleteImpl = async () => {
    await gate.promise
    return ['session-slow']
  }
  const first = world.handler()('delete', { sessionId: 'session-slow' })
  await new Promise((resolve) => setTimeout(resolve, 0))
  const second = await world.handler()('delete', { sessionId: 'session-slow' })
  assert.equal(second.ok, false)
  assert.equal(second.error.code, 'busy')
  gate.resolve()
  const firstResult = await first
  assert.equal(firstResult.ok, true, JSON.stringify(firstResult))
})

test('prunes dangling workspace members and defensively strips a legacy path field, then deletes successfully', async () => {
  const world = freshWorld()
  const id = 'session-record-repair'
  world.addSession(id)
  world.addSession('session-older')
  world.addSession('session-unrelated')

  const records = new Map([
    ['w-legacy', {
      title: '综合项目',
      defaultEnvironmentId: 'env-1',
      sessionIds: [id, 'session-older', 'session-stale'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-12-30T12:03:51.586Z',
      path: 'D:\\DSH_workspaces\\DSH_workspace',
    }],
    ['w-other', {
      title: '其他项目',
      defaultEnvironmentId: 'env-2',
      sessionIds: [id],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }],
  ])
  world.registry.headers = new Map([[id, {}], ['session-older', {}]])
  let state = {
    initialized: true,
    workspaceIds: ['w-legacy', 'w-other'],
    archivedSessionIds: ['session-stale'],
    pinnedSessionIds: ['session-stale'],
  }
  world.registry.table = {
    entries() { return records.entries() },
    async update(key, fn) {
      const next = fn(records.get(key))
      records.set(key, next)
      return next
    },
  }
  world.registry.enqueueOperation = async (fn) => fn()
  world.registry.requireState = () => state
  world.registry.setState = async (next) => { state = next }
  world.projections.set('session-stale', { identity: { id: 'session-stale' }, rows: {} })
  addBackup(world, 'session-stale')

  let seen = null
  world.registry.deleteImpl = async (rootId) => {
    const legacy = records.get('w-legacy')
    seen = {
      hasPath: Object.prototype.hasOwnProperty.call(legacy, 'path'),
      legacyIds: [...legacy.sessionIds],
      otherIds: [...records.get('w-other').sessionIds],
      archived: [...state.archivedSessionIds],
      pinned: [...state.pinnedSessionIds],
    }
    if (seen.hasPath) {
      // Reproduce the rc.2 failure: history is already gone, then the registry
      // update hits currentWorkspaceRecord() on the v2-shaped v3 record.
      world.snapshots.delete(rootId)
      world.removeSessionDirectory(rootId)
      const error = new Error("workspace 'w-legacy' still has its version 2 record")
      error.name = 'WorkspaceSessionDeleteFailedError'
      error.remainingSessionIds = [rootId]
      throw error
    }
    world.snapshots.delete(rootId)
    world.removeSessionDirectory(rootId)
    return [rootId]
  }
  world.events.length = 0

  const result = await world.handler()('delete', { sessionId: id, displayTitle: 'Repair' })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(seen.hasPath, false, 'the legacy path field is stripped before deleteSession')
  assert.deepEqual(seen.legacyIds.sort(), [id, 'session-older'].sort(), 'stale member ids are pruned')
  assert.deepEqual(seen.otherIds, [id])
  assert.deepEqual(seen.archived, [])
  assert.deepEqual(seen.pinned, [])
  assert.equal(result.value.repairedWorkspaceRecords, 1)
  assert.deepEqual(result.value.cleanedStaleSessionIds, ['session-stale'])
  assert.equal(world.projections.has(id), false)
  assert.equal(world.projections.has('session-stale'), false)
  assert.equal(existsSync(join(world.home, 'workspace-mover', 'backups', 'session-stale.1797689814748.feedface.zstd')), false)
  assert.deepEqual(removalEvents(world).sort(), [id, 'session-stale'].sort())
})

test('captured Agent handles survive a plugin reload', async () => {
  const world = freshWorld()
  const id = 'session-hmr'
  world.addSession(id)
  const handle = await world.agents.create({ sessionId: id })
  const shared = globalThis[Symbol.for('dsh.session-delete.agent-handles')]
  assert.equal(shared.size, 1)
  assert.equal(shared.get(id).handle, handle)

  // Stand-in for the next module instance after an HMR reload: it must see
  // the previous instance's captured handle for a still-live Agent.
  const next = createRuntime(world.ctx)
  assert.equal(next.handles, shared)
  assert.equal(next.handles.get(id).handle, handle)
  next.dispose()

  const result = await world.handler()('delete', { sessionId: id })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(world.live.has(id), false)
})

test.after(() => {
  rmSync(baseTemp, { recursive: true, force: true })
})
