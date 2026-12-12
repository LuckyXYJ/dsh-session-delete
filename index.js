import { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { dirname } from 'node:path'
import { rm } from 'node:fs/promises'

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
  return class SessionDeleteService extends TypertRemoteService {
    static {
      deleteDecorators = [Remote('delete')]
      __esDecorate(this, null, deleteDecorators, {
        kind: 'method', name: 'delete', static: false, private: false,
        access: { has: object => 'delete' in object, get: object => object.delete },
      }, null, instanceInitializers)
    }

    static inject = ['remoteAccess', 'typert', 'workspaceRegistry', 'sessionPersistence', 'sessions']
    initialized = __runInitializers(this, instanceInitializers)

    constructor(ctx) {
      super(ctx, 'sessionDelete', { namespace: 'sessionDelete' })
    }

    async delete(request) {
      const sessionId = request?.sessionId
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw new Error('A session id is required.')
      if (!this.ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
        throw new Error('Only archived sessions can be permanently deleted.')
      }
      if (this.ctx.sessions.get(sessionId) !== undefined) {
        throw new Error('The session is still active and cannot be deleted.')
      }
      const handle = await this.ctx.sessionPersistence.open(sessionId, 'write')
      await handle.flush()
      const snapshot = await this.ctx.sessionPersistence.stat(sessionId)
      const location = snapshot?.location
      if (location === undefined) {
        await handle.close()
        throw new Error('This persistence backend does not expose a deletable session log.')
      }
      const directory = dirname(location.path)
      await handle.close()
      await rm(directory, { recursive: true, force: false })
      await this.ctx.workspaceRegistry.unarchiveSession(sessionId)
      return { deleted: true }
    }
  }
})()

export function apply(ctx) {
  ctx.plugin(SessionDeleteService)
}
