/**
 * Host half of the session-delete bundle.
 *
 * One owner-only RPC channel removes the stored log of a Session. A Session
 * the running Host still has loaded keeps its Agent, its session-store entry
 * and its write handle, so its log cannot be deleted cleanly; the Client may
 * still ask for a forced deletion, which removes the log and hides the id from
 * the session list for the rest of this process.
 *
 * The channel lives on the shared Connection transport
 * (`ctx.connection.rpc`), which the browser already reaches with its
 * authenticated carrier; the Host half therefore needs no @deepseek-ai import.
 */

import { rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute } from 'node:path'

/** Absolute Connection channel owned by this plugin; the Client posts beneath it. */
const CHANNEL = '/session-delete'

/** Services that must exist before the channel is worth mounting. */
export const inject = ['connection', 'sessionPersistence', 'sessions', 'agents', 'workspaceRegistry']

/**
 * Session ids are opaque, but every stored one is a safe path segment.
 * Refusing anything else keeps a hostile payload away from the filesystem.
 */
const SESSION_ID_PATTERN = /^[A-Za-z0-9._~-]+$/

/** Why one Session cannot be deleted here; the Client localizes each reason. */
const REASON = Object.freeze({
  invalid: 'invalid',
  loaded: 'loaded',
  subagent: 'subagent',
  storage: 'storage',
})

/**
 * Mount the deletion channel.
 * @param ctx - Host context carrying Connection, persistence, Sessions, Agents, and the Workspace registry.
 */
export function apply(ctx) {
  // Ids whose stored log was force-deleted while the Host still had them
  // loaded. The list filter below keeps them out of every later list response
  // until this process ends, so a page reload cannot resurrect the row.
  const hidden = new Set()
  const filterState = { filter: undefined }
  ctx.effect(() => () => {
    const filter = filterState.filter
    filterState.filter = undefined
    filter?.dispose()
  }, 'session-delete: hidden-session list filter')
  // `sessionController` is a sibling entry whose async init can outlast this
  // plugin's activation; waiting for it here instead of reading it during
  // apply() keeps forced deletion from being disabled by startup order.
  ctx.inject(['sessionController'], (scope) => {
    if (installFilter(scope.get('sessionController')) === undefined) {
      ctx.logger.warn('session-delete: sessionController.list is unavailable; forced deletion is disabled')
    }
  })
  // A probe or delete retries the install once: by the time the owner calls the
  // channel, the controller is certainly active.
  const filterReady = () => filterState.filter !== undefined
    || installFilter(ctx.get('sessionController')) !== undefined

  /**
   * Install the hidden-id list filter once.
   * @param controller - candidate `sessionController` service.
   * @returns the installed filter, or undefined.
   */
  function installFilter(controller) {
    if (filterState.filter !== undefined) return filterState.filter
    const filter = installListFilter(controller, hidden, ctx.logger)
    if (filter !== undefined) filterState.filter = filter
    return filter
  }

  ctx.connection.rpc.handle(CHANNEL, async (endpoint, payload, signal, peer) => {
    // Exact Fetch routes and the generic channels reach the owner's process:
    // deleting durable records is a user action, never a paired browser's.
    if (peer.principal.kind !== 'owner') {
      return failure('session-delete/forbidden', 'Deleting session records requires the Host owner.')
    }
    if (endpoint !== 'delete' && endpoint !== 'probe') {
      return failure('session-delete/unknown-endpoint', `Unknown endpoint ${JSON.stringify(endpoint)}.`)
    }
    const request = readRequest(payload)
    if (request === undefined) {
      return failure('session-delete/invalid-request', 'A session id is required.')
    }
    try {
      if (endpoint === 'probe') {
        return { ok: true, value: await probeSession(ctx, request.sessionId, signal, filterReady()) }
      }
      return await deleteSession(ctx, request, signal, hidden, filterReady())
    } catch (error) {
      // Keep filesystem detail (absolute paths, errno) out of the browser; the
      // owner reads it in the Host log instead of a raw 500 from the carrier.
      ctx.logger.warn(
        `session-delete: ${endpoint} for ${JSON.stringify(request.sessionId)} failed: `
        + (error instanceof Error ? error.message : String(error)),
      )
      return failure('session-delete/failed', 'The session record could not be deleted.')
    }
  })
}

/**
 * Answer whether one Session can be deleted here, without touching storage.
 * @param ctx - Host context.
 * @param sessionId - Session the Client is about to offer.
 * @param signal - request cancellation.
 * @param filterInstalled - whether this process can hide a loaded Session afterwards.
 * @returns `{ deletable, reason?, forceable?, forceBlocked? }`.
 */
async function probeSession(ctx, sessionId, signal, filterInstalled) {
  if (!SESSION_ID_PATTERN.test(sessionId)) return { deletable: false, reason: REASON.invalid }
  const loaded = ctx.sessions.get(sessionId) !== undefined
  const snapshot = await ctx.sessionPersistence.stat(sessionId, { signal })
  signal.throwIfAborted()
  const reason = refusalOf(snapshot, sessionId)
  if (!loaded) {
    return reason === undefined ? { deletable: true } : { deletable: false, reason }
  }
  // A loaded Session is refused by default. Forced deletion needs both the
  // list filter and a deletable stored log, and it waits for a running turn.
  // The Client renders `forceBlocked` in place of a missing force button, so a
  // refusal to offer one is never silent.
  const forceBlocked = !filterInstalled ? 'unavailable'
    : ctx.agents.get(sessionId)?.status === 'running' ? 'running'
      : reason
  return {
    deletable: false,
    reason: REASON.loaded,
    forceable: forceBlocked === undefined,
    ...(forceBlocked === undefined ? {} : { forceBlocked }),
  }
}

/**
 * Classify why one stored Session cannot be deleted here.
 * @param snapshot - persistence snapshot, or undefined when the Session is gone.
 * @param sessionId - Session whose directory is expected.
 * @returns a {@link REASON}, or undefined when the directory is deletable.
 */
function refusalOf(snapshot, sessionId) {
  if (snapshot?.header.origin === 'subagent') return REASON.subagent
  // Already absent: the delete is an idempotent success.
  if (snapshot === undefined) return undefined
  // A backend with no per-session directory (SQLite) or a pending create has
  // no snapshot location; deleting would silently keep the record.
  if (snapshot.location === undefined) return REASON.storage
  if (storedDirectory(snapshot.location, sessionId) === undefined) return REASON.storage
  return undefined
}

/**
 * Delete one stored Session log and clear the indexes that still name it.
 * @param ctx - Host context.
 * @param request - validated `{ sessionId, force }`.
 * @param signal - request cancellation; observed before every durable step.
 * @param hidden - ids force-deleted in this process.
 * @param filterInstalled - whether the list filter is active.
 * @returns an RPC result naming the refusal, or success.
 */
async function deleteSession(ctx, request, signal, hidden, filterInstalled) {
  const { sessionId } = request
  signal.throwIfAborted()
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    return failure('session-delete/invalid-request', 'The session id is not a valid stored-session identity.')
  }
  const loaded = ctx.sessions.get(sessionId) !== undefined
  if (loaded && !request.force) {
    return failure(
      'session-delete/loaded',
      'This session is still loaded by the running Host process; restart DeepSeek Harness to delete it.',
    )
  }
  if (loaded && !filterInstalled) {
    return failure(
      'session-delete/force-unavailable',
      'Forced deletion is unavailable in this DSH build: the session list cannot be filtered.',
    )
  }
  if (loaded && ctx.agents.get(sessionId)?.status === 'running') {
    return failure(
      'session-delete/running',
      'This session is running a turn; wait for it to finish before deleting it.',
    )
  }
  const snapshot = await ctx.sessionPersistence.stat(sessionId, { signal })
  signal.throwIfAborted()
  const refusal = refusalOf(snapshot, sessionId)
  if (refusal === REASON.subagent) {
    return failure(
      'session-delete/subagent',
      'A subagent session record belongs to its parent conversation and cannot be deleted here.',
    )
  }
  if (refusal !== undefined) {
    return failure(
      'session-delete/unsupported-storage',
      'This persistence backend exposes no deletable per-session directory.',
    )
  }
  if (snapshot !== undefined) {
    const directory = storedDirectory(snapshot.location, sessionId)
    // refusalOf already accepted this location; the guard keeps a future change
    // from ever reaching rm() with an absent path.
    if (directory === undefined) {
      return failure('session-delete/unsupported-storage', 'This persistence backend exposes no deletable per-session directory.')
    }
    await rm(directory, { recursive: true, force: true })
  }
  if (loaded) {
    // The in-memory Session cannot be released through any public API, so the
    // list filter is what keeps a later list refresh from showing it again.
    hidden.add(sessionId)
  }
  // The archive and pin sets outlive the log; a dead id would keep resolving in
  // workspace bookkeeping. Both calls are idempotent, and a registry write that
  // fails after the log is gone must not turn a completed deletion into an error.
  if (ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
    await bestEffort(ctx, `unarchive ${sessionId}`, () => ctx.workspaceRegistry.unarchiveSession(sessionId))
  }
  if (ctx.workspaceRegistry.pinnedSessionIds.includes(sessionId)) {
    await bestEffort(ctx, `unpin ${sessionId}`, () => ctx.workspaceRegistry.unpinSession(sessionId))
  }
  // Same notification the Host emits when it disposes a Session: the Client
  // drops the list row in place, without a reconnect or a page reload. A
  // throwing listener must not turn a completed deletion into a failure.
  await bestEffort(ctx, `announce removal of ${sessionId}`, () => { ctx.emit('api-session/removed', sessionId) })
  return { ok: true, value: { deleted: true } }
}

/**
 * Hide force-deleted ids from every later session-list response of this process.
 *
 * The list RPC is the only supported way for a Client to learn rows, so a
 * wrapper on that one method is enough; nothing in the Host session store, the
 * Agent registry, or the persistence handles is touched. The wrapper is
 * best-effort: when the service or its method is not reachable, forced deletion
 * is refused instead of silently leaking a resurrected row.
 * @param controller - the live `sessionController` service.
 * @param hidden - ids to filter.
 * @param logger - Host logger for best-effort diagnostics.
 * @returns the installed filter, or undefined when the list method is unavailable.
 */
function installListFilter(controller, hidden, logger) {
  if (typeof controller !== 'object' || controller === null) return undefined
  const instance = controller[Symbol.for('cordis.original')] ?? controller
  const original = instance.list
  if (typeof original !== 'function') return undefined
  const wrapper = async function sessionDeleteFilteredList(...args) {
    const value = await original.apply(this, args)
    if (hidden.size === 0 || value === null || typeof value !== 'object' || !Array.isArray(value.items)) return value
    try {
      const items = value.items.filter(item => !(item !== null && typeof item === 'object' && hidden.has(item.sessionId)))
      return items.length === value.items.length ? value : { ...value, items }
    } catch (error) {
      // The filter is a convenience; a malformed row must not break the list.
      logger.warn(`session-delete: filtering the session list failed: ${String(error)}`)
      return value
    }
  }
  try {
    instance.list = wrapper
  } catch (error) {
    logger.warn(`session-delete: cannot install the session list filter: ${String(error)}`)
    return undefined
  }
  return {
    dispose() {
      if (instance.list === wrapper) delete instance.list
    },
  }
}

/**
 * Run one post-deletion bookkeeping step without failing the deletion.
 * @param ctx - Host context used for the diagnostic.
 * @param subject - what the step does, for the log line.
 * @param step - the step itself.
 * @returns when the step settles either way.
 */
function bestEffort(ctx, subject, step) {
  return Promise.resolve()
    .then(step)
    .catch((error) => {
      ctx.logger.warn(`session-delete: ${subject} failed after the log was removed: ${String(error)}`)
    })
}

/**
 * Resolve the directory a stored Session owns, refusing any path the JSONL
 * layout did not produce for this exact id.
 * @param location - backend-resolved artifact location.
 * @param sessionId - Session whose directory is expected.
 * @returns the owning directory, or undefined for an unexpected location.
 */
function storedDirectory(location, sessionId) {
  if (location === null || typeof location !== 'object') return undefined
  if (location.kind !== 'jsonl' || typeof location.path !== 'string' || !isAbsolute(location.path)) return undefined
  const directory = dirname(location.path)
  return basename(directory) === sessionId ? directory : undefined
}

/**
 * Read the expected request envelope.
 * @param payload - JSON payload supplied by the Client.
 * @returns the validated request, or undefined.
 */
function readRequest(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return undefined
  const sessionId = payload.sessionId
  if (typeof sessionId !== 'string' || sessionId.length === 0) return undefined
  return { sessionId, force: payload.force === true }
}

/**
 * Build one failed RPC result.
 * @param code - stable machine code the Client switches on.
 * @param message - owner-facing English diagnostic.
 * @returns the wire result.
 */
function failure(code, message) {
  return { ok: false, error: { code, message, details: {} } }
}
