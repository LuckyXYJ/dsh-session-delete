/**
 * Host half of the session-delete bundle.
 *
 * One owner-only RPC channel removes the stored log of a Session that this
 * process does not currently have loaded. The channel lives on the shared
 * Connection transport (`ctx.connection.rpc`), which the browser already
 * reaches with its authenticated carrier; the Host half therefore needs no
 * @deepseek-ai import at all.
 */

import { rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute } from 'node:path'

/** Absolute Connection channel owned by this plugin; the Client posts beneath it. */
const CHANNEL = '/session-delete'

/** Services that must exist before the channel is worth mounting. */
export const inject = ['connection', 'sessionPersistence', 'sessions', 'workspaceRegistry']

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
 * @param ctx - Host context carrying Connection, persistence, Sessions, and the Workspace registry.
 */
export function apply(ctx) {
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
        return { ok: true, value: await probeSession(ctx, request.sessionId, signal) }
      }
      return await deleteSession(ctx, request.sessionId, signal)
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
 * @returns `{ deletable: true }`, or `{ deletable: false, reason }` with a {@link REASON}.
 */
async function probeSession(ctx, sessionId, signal) {
  if (!SESSION_ID_PATTERN.test(sessionId)) return { deletable: false, reason: REASON.invalid }
  // Refuse a loaded Session before the user is asked to confirm an irreversible
  // action that cannot succeed.
  if (ctx.sessions.get(sessionId) !== undefined) return { deletable: false, reason: REASON.loaded }
  const snapshot = await ctx.sessionPersistence.stat(sessionId, { signal })
  signal.throwIfAborted()
  // probe and delete share one classifier, so the dialog can never offer a
  // confirmation that delete would refuse afterwards.
  const reason = refusalOf(snapshot, sessionId)
  return reason === undefined ? { deletable: true } : { deletable: false, reason }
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
 * @param sessionId - stored Session identity from the Client.
 * @param signal - request cancellation; observed before every durable step.
 * @returns an RPC result naming the refusal, or success.
 */
async function deleteSession(ctx, sessionId, signal) {
  signal.throwIfAborted()
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    return failure('session-delete/invalid-request', 'The session id is not a valid stored-session identity.')
  }
  // A loaded Session keeps its write handle and stays in the Host session list:
  // an unmaterialized one republishes its directory on the next flush and a
  // materialized one starts failing every append. Refuse instead of leaving
  // either state behind.
  if (ctx.sessions.get(sessionId) !== undefined) {
    return failure(
      'session-delete/loaded',
      'This session is still loaded by the running Host process; restart DeepSeek Harness to delete it.',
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
  return typeof sessionId === 'string' && sessionId.length > 0 ? { sessionId } : undefined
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
