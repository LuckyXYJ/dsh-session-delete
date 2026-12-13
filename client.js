window.__ModuleLoader__.load({
  id: '@local/session-delete',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const CHANNEL = '/session-delete'
    const en = {
      action: 'Delete session',
      unnamed: 'this session',
      confirmTitle: 'Delete session',
      confirmDesc: 'Permanently delete “{name}”? This cannot be undone.',
      blockedTitle: 'Cannot delete this session',
      blockedDesc: '“{name}” cannot be deleted here.',
      forceAction: 'Delete anyway',
      forceWarning: 'This session is still in memory. Deleting anyway only removes the log on disk: the list hides it for this run, but messages sent to it may not be saved. Restart DeepSeek Harness to make the deletion final.',
      deleting: 'Deleting…',
      deleted: 'Session deleted.',
      failure: 'Failed to delete the session.',
      cancel: 'Cancel',
      close: 'Close',
      loaded: 'This session is still loaded by the running app. Quit and reopen DeepSeek Harness, without opening it again, then delete it — or archive it instead.',
      running: 'This session is running a turn; wait for it to finish and try again.',
      forceUnavailable: 'Forced deletion is unavailable in this DSH build.',
      invalid: 'This is not a valid stored-session identity.',
      subagent: 'A subagent conversation belongs to its parent and cannot be deleted here.',
      storage: 'This storage backend keeps sessions in a form this plugin cannot delete.',
    }
    const zh = {
      action: '删除会话',
      unnamed: '此会话',
      confirmTitle: '删除会话',
      confirmDesc: '确定永久删除“{name}”吗？此操作不可恢复。',
      blockedTitle: '无法删除该会话',
      blockedDesc: '“{name}”无法在这里删除。',
      forceAction: '仍然删除',
      forceWarning: '该会话仍在本次运行的内存中。强制删除只会移除磁盘上的日志：本次运行内列表会隐藏它，但它仍在使用时，新消息可能无法保存。重启 DeepSeek Harness 后删除才会彻底生效。',
      deleting: '正在删除…',
      deleted: '会话已删除。',
      failure: '删除会话失败。',
      cancel: '取消',
      close: '关闭',
      loaded: '该会话仍被当前运行的应用加载，无法安全删除。请完全退出并重新打开 DeepSeek Harness，期间不要打开该会话，再执行删除；也可以改用归档。',
      running: '该会话正在运行回合，请等它结束后再试。',
      forceUnavailable: '当前 DSH 版本不支持强制删除。',
      invalid: '这不是有效的已存储会话标识。',
      subagent: '子代理会话属于其父会话，不能在这里删除。',
      storage: '当前存储后端保存会话的方式不支持本插件删除。',
    }
    // Copied from the shipped Modal and Button styles, renamed under this
    // plugin's prefix and limited to theme tokens.
    const CSS = `
.sdv-layer{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:max(24px,var(--dsh-frame-overlay-top,24px)) 24px;pointer-events:auto}
.sdv-mask{position:absolute;inset:var(--dsh-frame-chrome-top,0px) 0 0;backdrop-filter:var(--dsw-mask-blur,none);background:var(--dsw-alias-bg-mask-1,rgb(0 0 0 / 32%))}
.sdv-dialog{position:relative;z-index:1;box-sizing:border-box;display:flex;flex-direction:column;gap:20px;width:min(380px,100%);max-height:100%;overflow:hidden;padding:0 0 24px;border-radius:var(--dsw-radius-panel,12px);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent,0 16px 48px rgb(0 0 0 / 35%));color:var(--dsw-alias-label-primary);animation:sdvEnter var(--ds-transition-duration,160ms) var(--ds-ease-in-out,ease)}
@keyframes sdvEnter{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.sdv-dialog{animation:none}}
.sdv-dialog:focus{outline:none}
.sdv-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 24px 12px}
.sdv-title{margin:0;font-size:16px;line-height:24px;font-weight:500}
.sdv-close{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm,6px);background:transparent;cursor:pointer;color:var(--dsw-alias-label-secondary)}
.sdv-close:disabled{cursor:not-allowed;opacity:.4}
.sdv-desc{margin:0;padding:0 24px;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.sdv-body{padding:0 24px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.sdv-status{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.sdv-warning{margin-top:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-state-warn-primary)}
.sdv-error{margin-top:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.sdv-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:0 24px}
.sdv-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 14px;border:none;border-radius:var(--dsw-radius-md,8px);cursor:pointer;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary);background:transparent}
.sdv-btn:disabled{cursor:not-allowed;opacity:.4}
.sdv-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.sdv-outline{border:.5px solid transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l3,var(--dsw-alias-border-l2)))}
.sdv-danger:not(:disabled){color:var(--dsw-alias-state-error-primary)}
@media(hover:hover){.sdv-outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.sdv-close:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
`
    const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'

    /**
     * Minimal snapshot store: one dialog state, synchronous readers.
     * @param initial - initial state, or null while closed.
     */
    function createStore(initial) {
      let state = initial
      const listeners = new Set()
      return {
        get: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set(next) {
          state = next
          for (const listener of [...listeners]) listener()
        },
      }
    }

    return {
      inject: ['contextMenus', 'locale', 'connection', 'slots'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('sessionDelete', { en, zh }), 'session-delete: locale dictionaries')
        const t = ctx.locale.bind('sessionDelete')
        const store = createStore(null)

        const reasonText = (reason) => {
          switch (reason) {
            case 'loaded': return t('loaded')
            case 'subagent': return t('subagent')
            case 'storage': return t('storage')
            case 'invalid': return t('invalid')
            default: return t('failure')
          }
        }
        // Why the Host could not offer the force button; shown in place of it.
        const forceBlockedText = (reason) => {
          switch (reason) {
            case 'running': return t('running')
            case 'unavailable': return t('forceUnavailable')
            case 'storage': return t('storage')
            case 'subagent': return t('subagent')
            default: return null
          }
        }
        const failureText = (error) => {
          switch (error.code) {
            case 'session-delete/loaded': return t('loaded')
            case 'session-delete/subagent': return t('subagent')
            case 'session-delete/unsupported-storage': return t('storage')
            case 'session-delete/invalid-request': return t('invalid')
            case 'session-delete/running': return t('running')
            case 'session-delete/force-unavailable': return t('forceUnavailable')
            // Transport and unexpected Host failures keep a generic line; the
            // detail stays in the browser and Host consoles.
            default: return t('failure')
          }
        }
        const call = async (endpoint, sessionId, extra) => {
          const response = await ctx.connection.rpc.call(CHANNEL, endpoint, { sessionId, ...extra })
          if (response.ok) return response.value
          throw Object.assign(new Error(response.error.message), { code: response.error.code })
        }
        const notifyFailure = (error) => {
          console.error('[session-delete]', error)
          ctx.contextMenus.notify(failureText(error), false)
        }

        // Opening a confirm for a session the Host already rejects would ask for
        // an irreversible decision that cannot succeed, so probe first. Each
        // probe carries a generation so a slow, stale answer cannot replace a
        // newer dialog (and vice versa).
        let generation = 0
        const request = async (sessionId, name) => {
          const token = ++generation
          try {
            const probe = await call('probe', sessionId)
            if (token !== generation) return
            store.set(probe.deletable
              ? { mode: 'confirm', sessionId, name, busy: false, error: null, forceable: false }
              : {
                mode: 'blocked',
                sessionId,
                name,
                reason: probe.reason,
                busy: false,
                error: null,
                forceable: probe.forceable === true,
                forceBlocked: probe.forceBlocked,
              })
          } catch (error) {
            if (token === generation) notifyFailure(error)
          }
        }
        const close = () => {
          const state = store.get()
          if (state !== null && state.busy === true) return
          generation++
          store.set(null)
        }
        const runDelete = async (force) => {
          const state = store.get()
          if (state === null || state.busy === true) return
          if (!force && state.mode !== 'confirm') return
          if (force && !(state.mode === 'blocked' && state.forceable === true)) return
          store.set({ ...state, busy: true, error: null })
          try {
            await call('delete', state.sessionId, force ? { force: true } : undefined)
            store.set(null)
            ctx.contextMenus.notify(t('deleted'), true)
          } catch (error) {
            console.error('[session-delete] delete failed', error)
            store.set({ ...state, busy: false, error: failureText(error) })
          }
        }

        function Dialog() {
          const state = React.useSyncExternalStore(store.subscribe, store.get)
          const dialog = React.useRef(null)
          const open = state !== null
          const closeRef = React.useRef(close)
          closeRef.current = close
          React.useLayoutEffect(() => {
            if (!open || dialog.current === null) return undefined
            const element = dialog.current
            const document = element.ownerDocument
            const previous = document.activeElement
            const initial = element.querySelector('[data-sdv-autofocus]')
              ?? element.querySelector(FOCUSABLE) ?? element
            if (!element.contains(document.activeElement)) initial.focus()
            const onKeyDown = (event) => {
              // Same guards the shipped modal layer applies: a handled event,
              // an IME composition, or a modifier chord belongs to the page or
              // to a newer foreground dialog, not to this one.
              if (event.defaultPrevented || event.isComposing
                || event.ctrlKey || event.altKey || event.metaKey) return
              const foreground = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].at(-1)
              if (foreground !== element) return
              if (event.key === 'Escape' && !event.shiftKey) {
                event.preventDefault()
                closeRef.current()
                return
              }
              if (event.key !== 'Tab') return
              const items = [...element.querySelectorAll(FOCUSABLE)].filter(item => !item.closest('[inert], [hidden]'))
              const first = items[0] ?? element
              const last = items[items.length - 1] ?? element
              const atEdge = event.shiftKey ? document.activeElement === first : document.activeElement === last
              if (document.activeElement === element || !element.contains(document.activeElement) || atEdge) {
                event.preventDefault()
                ;(event.shiftKey ? last : first).focus()
              }
            }
            document.addEventListener('keydown', onKeyDown)
            return () => {
              document.removeEventListener('keydown', onKeyDown)
              // The menu that opened this dialog is gone by now, so the captured
              // element is often <body>; only restore a real control.
              if (previous instanceof HTMLElement && previous !== document.body && previous.isConnected) {
                previous.focus()
              }
            }
          }, [open])
          // A refused delete re-enables the button after it lost focus; return
          // focus to it so the dialog stays keyboard-reachable without a click.
          React.useEffect(() => {
            if (state == null || state.error == null || dialog.current === null) return
            dialog.current.querySelector('[data-sdv-confirm]')?.focus()
          }, [state?.error])

          if (state === null) return null
          const blocked = state.mode === 'blocked'
          const title = blocked ? t('blockedTitle') : t('confirmTitle')
          const description = blocked
            ? t('blockedDesc', { name: state.name })
            : t('confirmDesc', { name: state.name })
          return h(React.Fragment, null,
            h('style', { key: 'css' }, CSS),
            h('div', { key: 'layer', className: 'sdv-layer', role: 'presentation' },
              h('div', { className: 'sdv-mask', 'aria-hidden': true, onClick: close }),
              h('div', {
                ref: dialog,
                tabIndex: -1,
                className: 'sdv-dialog',
                role: 'dialog',
                'aria-modal': true,
                'aria-label': title,
              },
                h('div', { className: 'sdv-header' },
                  h('h2', { className: 'sdv-title' }, title),
                  h('button', {
                    type: 'button',
                    className: 'sdv-close',
                    'aria-label': t('close'),
                    disabled: state.busy === true,
                    onClick: close,
                  }, h('svg', {
                    width: 14,
                    height: 14,
                    viewBox: '0 0 14 14',
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 1.5,
                    strokeLinecap: 'round',
                    'aria-hidden': true,
                  }, h('path', { d: 'M3 3l8 8M11 3l-8 8' }))),
                ),
                h('p', { className: 'sdv-desc' }, description),
                (blocked || state.busy === true || state.error != null) && h('div', { className: 'sdv-body' },
                  blocked && h('div', null, reasonText(state.reason)),
                  blocked && state.forceable === true && h('div', { className: 'sdv-warning' }, t('forceWarning')),
                  blocked && state.forceable !== true && forceBlockedText(state.forceBlocked) !== null
                    && h('div', { className: 'sdv-status' }, forceBlockedText(state.forceBlocked)),
                  state.busy === true && h('div', { className: 'sdv-status', role: 'status' }, t('deleting')),
                  state.error != null && h('div', { className: 'sdv-error', role: 'alert' }, state.error),
                ),
                h('div', { className: 'sdv-footer' },
                  blocked
                    ? h(React.Fragment, null,
                      h('button', {
                        type: 'button',
                        className: 'sdv-btn sdv-outline',
                        'data-sdv-autofocus': true,
                        disabled: state.busy === true,
                        onClick: close,
                      }, t('close')),
                      state.forceable === true && h('button', {
                        type: 'button',
                        className: 'sdv-btn sdv-outline sdv-danger',
                        'data-sdv-confirm': true,
                        disabled: state.busy === true,
                        onClick: () => { void runDelete(true) },
                      }, t('forceAction')),
                    )
                    : h(React.Fragment, null,
                      h('button', {
                        type: 'button',
                        className: 'sdv-btn sdv-outline',
                        'data-sdv-autofocus': true,
                        disabled: state.busy === true,
                        onClick: close,
                      }, t('cancel')),
                      h('button', {
                        type: 'button',
                        className: 'sdv-btn sdv-outline sdv-danger',
                        'data-sdv-confirm': true,
                        disabled: state.busy === true,
                        onClick: () => { void runDelete(false) },
                      }, t('action')),
                    ),
                ),
              ),
            ),
          )
        }

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'session-delete.dialog',
          order: 60,
          // Declaring the namespace makes the slot re-render this entry when the
          // active language changes; the component reads the closure `t`.
          locale: 'sessionDelete',
        }, Dialog))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session-delete.delete',
          target: 'session',
          order: 700,
          observe: () => [ctx.locale],
          resolve: ({ sessionId, displayTitle }) => [{
            id: 'delete',
            label: t('action'),
            icon: { key: 'workspace.delete' },
            danger: true,
            separatorBefore: true,
            afterContent: true,
            run: () => request(sessionId, displayTitle || t('unnamed')),
          }],
        }), 'session-delete: session menu action')
      },
    }
  },
})
