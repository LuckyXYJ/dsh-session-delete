import { Service } from '@deepseek-ai/cordis'
import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import { dirname, join } from 'node:path'
import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'

export const inject = ['remoteAccess', 'typert', 'workspaceRegistry', 'sessionPersistence', 'sessions']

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

function __runInitializers(thisArg, initializers, value) {
  const useValue = arguments.length > 2
  for (const initializer of initializers) value = useValue ? initializer.call(thisArg, value) : initializer.call(thisArg)
  return useValue ? value : undefined
}

const __esDecorate = (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) => {
  const kind = contextIn.kind
  const key = kind === 'getter' ? 'get' : kind === 'setter' ? 'set' : 'value'
  const target = !descriptorIn && ctor ? contextIn.static ? ctor : ctor.prototype : null
  const descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {})
  let done = false
  for (let i = decorators.length - 1; i >= 0; i--) {
    const context = {}
    for (const p in contextIn) context[p] = p === 'access' ? {} : contextIn[p]
    for (const p in contextIn.access) context.access[p] = contextIn.access[p]
    context.addInitializer = initializer => { if (done) throw new TypeError('Cannot add initializers after decoration has completed'); extraInitializers.push(initializer) }
    const result = decorators[i](kind === 'accessor' ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context)
    if (kind === 'accessor') {
      if (result === undefined) continue
      if (result === null || typeof result !== 'object') throw new TypeError('Object expected')
      if (result.get) descriptor.get = result.get
      if (result.set) descriptor.set = result.set
      if (result.init) initializers.unshift(result.init)
    } else if (result !== undefined) {
      if (typeof result !== 'function') throw new TypeError('Function expected')
      descriptor[key] = result
    }
  }
  if (target) Object.defineProperty(target, contextIn.name, descriptor)
  done = true
}

let SessionDeleteService = (() => {
  let instanceInitializers = []
  let deleteDecorators
  return class SessionDeleteService extends Service {
    static {
      deleteDecorators = [Remote('delete')]
      __esDecorate(this, null, deleteDecorators, {
        kind: 'method', name: 'delete', static: false, private: false,
        access: { has: object => 'delete' in object, get: object => object.delete },
      }, null, instanceInitializers)
    }

    initialized = __runInitializers(this, instanceInitializers)

    constructor(ctx) {
      super(ctx, 'sessionDeleteV106')
      this.typertRemote = Object.freeze({
        service: this,
        serviceKey: 'sessionDeleteV106',
        namespace: 'sessionDeleteV106',
      })
    }

    async delete(request) {
      const sessionId = request?.sessionId
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw new Error('A session id is required.')
      const snapshot = await this.ctx.sessionPersistence.stat(sessionId)
      const location = snapshot?.location
      const directory = location === undefined ? snapshot?.header === undefined ? undefined : fallbackSessionDirectory(snapshot.header, sessionId) : dirname(location.path)
      if (directory !== undefined) await rm(directory, { recursive: true, force: true })
      await rm(join(dshHome(), 'storages', 'session_projcache', 'sessions', `${encodeSegment(sessionId)}.json`), { force: true })
      if (this.ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
        await this.ctx.workspaceRegistry.unarchiveSession(sessionId)
      }
      return { deleted: true }
    }
  }
})()

export function apply(ctx) {
  ctx.inject(inject, (scope) => {
    new SessionDeleteService(scope)
  })
}
