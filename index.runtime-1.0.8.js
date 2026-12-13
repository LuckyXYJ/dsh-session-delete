import { join } from 'node:path'
import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'

export const inject = ['webServer', 'workspaceRegistry', 'sessionPersistence']

function encodeSegment(raw) {
  return raw.replace(/[^A-Za-z0-9._-]/g, char => `~${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
}

function projectKey(cwd) {
  const readable = cwd.replace(/[\\/:]+/g, '-').replace(/[^A-Za-z0-9._-]/g, char => `~${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`).replace(/^-+/, '') || 'root'
  return `--${readable.slice(0, 251)}--`
}

function dshHome() {
  return process.env.DSH_HOME || join(homedir(), '.dsh')
}

function fallbackSessionDirectory(header, sessionId) {
  const project = header?.cwd === undefined ? '_no-cwd' : projectKey(header.cwd)
  return join(dshHome(), 'sessions', project, encodeSegment(sessionId))
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/session-delete',
    auth: ({ method }) => method === 'GET' ? 'anonymous' : 'required',
    async resource(request) {
      if (request.method === 'GET') return Response.json({ ready: true })
      if (request.method !== 'DELETE') {
        return new Response(null, { status: 405, headers: { Allow: 'DELETE' } })
      }
      let sessionId
      try {
        ({ sessionId } = await request.json())
      } catch {
        return Response.json({ error: 'Invalid delete request.' }, { status: 400 })
      }
      if (typeof sessionId !== 'string' || sessionId.length === 0) {
        return Response.json({ error: 'A session id is required.' }, { status: 400 })
      }
      const snapshot = await ctx.sessionPersistence.stat(sessionId)
      const directory = snapshot?.location === undefined
        ? snapshot?.header === undefined ? undefined : fallbackSessionDirectory(snapshot.header, sessionId)
        : join(snapshot.location.path, '..')
      if (directory !== undefined) await rm(directory, { recursive: true, force: true })
      await rm(join(dshHome(), 'storages', 'session_projcache', 'sessions', `${encodeSegment(sessionId)}.json`), { force: true })
      if (ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
        await ctx.workspaceRegistry.unarchiveSession(sessionId)
      }
      return Response.json({ deleted: true })
    },
  }), 'session-delete: web route')
}
