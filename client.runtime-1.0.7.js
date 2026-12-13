window.__ModuleLoader__.load({
  id: '@local/session-delete',
  factory() {
    const en = {
      action: 'Delete session',
      confirm: 'Permanently delete “{name}”? This cannot be undone.',
      unnamed: 'this session',
      failure: 'Failed to delete the session.',
    }
    const zh = {
      action: '删除会话',
      confirm: '确定永久删除“{name}”吗？此操作不可恢复。',
      unnamed: '此会话',
      failure: '删除会话失败。',
    }

    return {
      inject: ['contextMenus', 'locale', 'connection', 'sessions'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('sessionDelete', { en, zh }), 'session-delete: locale')
        const t = ctx.locale.bind('sessionDelete')
        const deleteSession = async (sessionId) => {
          const response = await fetch('/session-delete', {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId }),
          })
          if (!response.ok) {
            const error = await response.json().catch(() => undefined)
            throw new Error(error?.error || t('failure'))
          }
        }
        ctx.effect(() => ctx.contextMenus.register({
          id: 'session-delete',
          target: 'session',
          order: 700,
          resolve: ({ sessionId, displayTitle }) => [{
            id: 'delete',
            label: t('action'),
            icon: { key: 'workspace.delete' },
            danger: true,
            separatorBefore: true,
            afterContent: true,
            run: async () => {
              const name = displayTitle || t('unnamed')
              if (!window.confirm(t('confirm', { name }))) return
              try {
                await deleteSession(sessionId)
                ctx.sessions.binding(sessionId)?.session.handleRemoved(true)
                ctx.connection.reconnect()
              } catch (error) {
                window.alert(error instanceof Error ? error.message : t('failure'))
              }
            },
          }],
        }), 'session-delete: context menu 1.0.7')
      },
    }
  },
})
