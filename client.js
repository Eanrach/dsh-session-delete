window.__ModuleLoader__.load({
  id: '@local/session-delete',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState, useSyncExternalStore } = React

    const CHANNEL = '/session-delete'
    const NS = 'sessionDelete'
    const ICON_KEY = 'sessionDelete.trash'

    const DICTS = {
      en: {
        'menu.delete': 'Delete session…',
        'dialog.title': 'Delete this session?',
        'dialog.titleBlocked': 'Can’t delete this session',
        'dialog.titleFailed': 'Deletion didn’t finish',
        'dialog.titleDeleting': 'Deleting session…',
        'dialog.loading': 'Checking the session’s files…',
        'dialog.body': '“{title}” and its session files will be permanently deleted. This can’t be undone.',
        'dialog.listLabel': 'This removes:',
        'dialog.itemFiles': 'Conversation log and session files ({size})',
        'dialog.itemCache': 'Cached session details (for example the title)',
        'dialog.itemMembership': 'Remove it from its workspace and clear its pin and archive status',
        'dialog.itemBackups': 'Migration backups for this session and its descendants ({size})',
        'dialog.itemDescendants': 'Subagent and side-conversation sessions created by this session ({count})',
        'dialog.keep': 'The workspace folder and DSH’s shared attachment store are kept.',
        'dialog.runningNote': 'Work still running in this session is stopped before deletion.',
        'dialog.deleting': 'Removing the session’s files…',
        'dialog.close': 'Close',
        'dialog.cancel': 'Cancel',
        'dialog.delete': 'Delete permanently',
        'dialog.retry': 'Try again',
        'dialog.untitled': 'Untitled session',
        'reason.subagent': 'This is a subagent session. Delete the session that created it to remove this one too.',
        'reason.unsupported': 'DSH’s current session storage backend can’t delete sessions.',
        'reason.missing': 'No session files were found. They may already have been deleted.',
        'error.busy': 'This session is busy or still owned by an open writer. If this keeps happening, restart DeepSeek Harness and try again.',
        'error.timeout': 'The session didn’t stop in time. Wait a moment and try again.',
        'error.failed': 'Deletion didn’t finish; some sessions may already be gone. Try again to remove the rest.',
        'error.invalid': 'This session can’t be deleted because its identifier is invalid.',
        'error.preview': 'Couldn’t check this session’s files. Try again.',
        'error.internal': 'Deletion didn’t finish. Some files or records may already have been removed.',
        'notify.deleted': 'Deleted “{title}”',
        'notify.deletedWarnings': 'Deleted “{title}”, but some cleanup steps failed. Some cached data or backups may remain.',
        'notify.failed': 'Couldn’t delete the session: {reason}',
      },
      zh: {
        'menu.delete': '删除会话…',
        'dialog.title': '删除这个会话？',
        'dialog.titleBlocked': '无法删除此会话',
        'dialog.titleFailed': '删除未完成',
        'dialog.titleDeleting': '正在删除会话…',
        'dialog.loading': '正在检查会话文件…',
        'dialog.body': '“{title}”及其会话文件将被永久删除，此操作无法撤销。',
        'dialog.listLabel': '将删除：',
        'dialog.itemFiles': '对话记录与会话文件（{size}）',
        'dialog.itemCache': '缓存的会话信息（如标题）',
        'dialog.itemMembership': '从工作区移除，并清除置顶和归档状态',
        'dialog.itemBackups': '此会话及其后代会话的迁移备份（{size}）',
        'dialog.itemDescendants': '由该会话创建的子代理及侧边对话会话（{count} 个）',
        'dialog.keep': '工作区文件夹与 DSH 的共享附件库会保留。',
        'dialog.runningNote': '删除前会停止此会话中仍在运行的工作。',
        'dialog.deleting': '正在删除会话文件…',
        'dialog.close': '关闭',
        'dialog.cancel': '取消',
        'dialog.delete': '永久删除',
        'dialog.retry': '重试',
        'dialog.untitled': '未命名会话',
        'reason.subagent': '这是一个子代理会话。删除创建它的会话时，它也会被一并删除。',
        'reason.unsupported': '当前 DSH 的会话存储后端不支持删除。',
        'reason.missing': '未找到会话文件，可能已被删除。',
        'error.busy': '此会话正忙或仍有未释放的写入句柄。如果反复出现，请重启 DeepSeek Harness 后再试。',
        'error.timeout': '会话未在限定时间内停止，请稍等片刻后重试。',
        'error.failed': '删除未完成，部分会话可能已被移除。请重试以删除剩余内容。',
        'error.invalid': '会话标识无效，无法删除。',
        'error.preview': '无法检查此会话的文件，请重试。',
        'error.internal': '删除未完成，部分文件或记录可能已被移除。',
        'notify.deleted': '已删除“{title}”',
        'notify.deletedWarnings': '已删除“{title}”，但部分清理步骤失败，可能仍有缓存数据或备份残留。',
        'notify.failed': '无法删除会话：{reason}',
      },
    }

    const CSS = [
      '.sd-layer{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}',
      '.sd-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent))}',
      '.sd-dialog{position:relative;z-index:1;box-sizing:border-box;width:min(420px,100%);max-height:calc(100vh - 48px);max-height:calc(100dvh - 48px);overflow:auto;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:0 18px 48px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);font:inherit}',
      '.sd-dialog:focus{outline:none}',
      '.sd-header{display:flex;align-items:flex-start;gap:12px;padding:20px 20px 0}',
      '.sd-badge{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:10px;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent)}',
      '.sd-title{margin:6px 0 0;flex:1;min-width:0;font-size:16px;line-height:24px;font-weight:600;overflow-wrap:anywhere}',
      '.sd-close{flex:none;margin:-4px -6px 0 0;width:28px;height:28px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '@media (hover:hover){.sd-close:hover:not(:disabled){background:var(--dsw-alias-bg-layer-1)}}',
      '.sd-close:disabled{opacity:.4;cursor:not-allowed}',
      '.sd-body{padding:12px 20px 0;display:flex;flex-direction:column;gap:14px;font-size:13.5px;line-height:21px}',
      '.sd-text{margin:0;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.sd-muted{margin:0;color:var(--dsw-alias-label-secondary)}',
      '.sd-list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:7px}',
      '.sd-list li{display:flex;gap:8px;align-items:flex-start;overflow-wrap:anywhere}',
      '.sd-dot{flex:none;width:5px;height:5px;margin-top:8px;border-radius:50%;background:var(--dsw-alias-label-secondary)}',
      '.sd-note{margin:0;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.sd-status{display:flex;align-items:center;gap:10px;color:var(--dsw-alias-label-secondary);font-size:13px}',
      '.sd-spinner{flex:none;width:16px;height:16px;border-radius:50%;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);animation:sd-spin .8s linear infinite}',
      '@keyframes sd-spin{to{transform:rotate(360deg)}}',
      '.sd-footer{display:flex;justify-content:flex-end;gap:8px;padding:20px}',
      '.sd-button{appearance:none;box-sizing:border-box;height:36px;padding:0 14px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer}',
      '.sd-button:focus-visible,.sd-close:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.sd-button-secondary{border-color:var(--dsw-alias-border-l2)}',
      '@media (hover:hover){.sd-button-secondary:hover:not(:disabled){background:var(--dsw-alias-bg-layer-1)}}',
      '.sd-button-danger{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-state-error-primary)}',
      '@media (hover:hover){.sd-button-danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent)}}',
      '.sd-button:disabled{opacity:.45;cursor:not-allowed}',
      '@media (prefers-reduced-motion:reduce){.sd-spinner{animation:none}}',
      '@media (max-width:480px){.sd-layer{padding:12px}.sd-dialog{max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px)}}',
    ].join('')

    /** Trash glyph: used in the context-menu icon slot and in the dialog badge. */
    function TrashGlyph(props) {
      const size = props && typeof props.size === 'number' ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false',
      },
        h('path', { d: 'M4 7h16' }),
        h('path', { d: 'M9 7V4.8c0-.4.3-.8.8-.8h4.4c.5 0 .8.4.8.8V7' }),
        h('path', { d: 'M6.5 7l.9 12.2c.1 1 .9 1.8 1.9 1.8h5.4c1 0 1.8-.8 1.9-1.8L17.5 7' }),
        h('path', { d: 'M10 11v6' }),
        h('path', { d: 'M14 11v6' }),
      )
    }

    function CloseGlyph() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
        'aria-hidden': true, focusable: 'false',
      },
        h('path', { d: 'M4 4l8 8M12 4l-8 8' }),
      )
    }

    return {
      inject: ['connection', 'contextMenus', 'slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'session-delete: locale')
        const t = ctx.locale.bind(NS)

        let dialog = null
        let deletedForFocus = null
        let generation = 0
        const listeners = new Set()
        const publish = (next) => {
          dialog = next
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch (error) {
              console.error('[session-delete] dialog subscriber failed:', error)
            }
          }
        }
        const subscribeDialog = (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        }
        const readDialog = () => dialog
        ctx.effect(() => () => {
          generation += 1
          if (dialog !== null) publish(null)
        }, 'session-delete: dialog state')

        const titleOf = (value) => (typeof value === 'string' && value.trim() !== '' ? value : t('dialog.untitled'))
        const activeLocale = () => {
          try {
            return ctx.locale.getSnapshot()?.active
          } catch {
            return undefined
          }
        }
        const formatBytes = (bytes) => {
          const value = Number(bytes)
          if (!Number.isFinite(value) || value <= 0) return '0 B'
          if (value < 1024) return `${Math.round(value)} B`
          const units = ['KB', 'MB', 'GB', 'TB']
          let n = value / 1024
          let index = 0
          while (n >= 1024 && index < units.length - 1) {
            n /= 1024
            index += 1
          }
          const digits = n >= 100 ? 0 : 1
          let text
          try {
            text = new Intl.NumberFormat(activeLocale(), { maximumFractionDigits: digits }).format(n)
          } catch {
            text = n.toFixed(digits)
          }
          return `${text} ${units[index]}`
        }
        const reasonText = (code) => {
          if (code === 'subagent' || code === 'missing' || code === 'unsupported') {
            return t(`reason.${code}`)
          }
          return null
        }
        const failureText = (error) => {
          const code = error?.code
          const reason = reasonText(code)
          if (reason !== null) return reason
          if (code === 'busy') return t('error.busy')
          if (code === 'timeout') return t('error.timeout')
          if (code === 'failed') return t('error.failed')
          if (code === 'invalid') return t('error.invalid')
          return t('error.internal')
        }
        const previewFailureText = (error) => {
          const code = error?.code
          const reason = reasonText(code)
          if (reason !== null) return reason
          if (code === 'busy') return t('error.busy')
          if (code === 'invalid') return t('error.invalid')
          return t('error.preview')
        }
        const call = (endpoint, payload) => ctx.connection.rpc.call(CHANNEL, endpoint, payload)

        const closeDialog = () => {
          if (dialog === null) return
          generation += 1
          publish(null)
        }

        const beginDelete = async (target) => {
          const sessionId = String(target.sessionId)
          const title = typeof target.displayTitle === 'string' ? target.displayTitle : ''
          const mine = ++generation
          publish({ phase: 'loading', sessionId, title })
          try {
            const result = await call('preview', { sessionId, displayTitle: title })
            if (mine !== generation) return
            if (!result?.ok) {
              publish({ phase: 'blocked', sessionId, title, message: previewFailureText(result?.error) })
              return
            }
            const preview = result.value ?? {}
            publish({
              phase: preview.canDelete === true ? 'confirm' : 'blocked',
              sessionId, title, preview,
              reason: preview.reason ?? null,
            })
          } catch (error) {
            if (mine !== generation) return
            console.warn('[session-delete] preview failed:', error)
            publish({ phase: 'blocked', sessionId, title, message: t('error.preview') })
          }
        }

        const clearDeletedView = (sessionId) => {
          try {
            const ui = ctx.get?.('uiWorkspace')
            const current = ui?.selection?.getSnapshot?.()?.sessionId
            if (current !== undefined && String(current) === sessionId && typeof ui.clearMain === 'function') {
              ui.clearMain()
            }
          } catch (error) {
            console.warn('[session-delete] clearing the deleted session view failed:', error)
          }
        }

        /**
         * Keyboard fallback after a successful delete: the invoking menu item
         * and its row are gone, so land focus on the next surviving sidebar
         * session row (the selected one if one is still selected, else the
         * first). The sidebar row exposes `data-row-key="session:<id>"` and is
         * focusable; if the host ever changes that hook this is a silent no-op.
         */
        const focusSurvivingSessionRow = (deletedId) => {
          try {
            const rows = [...document.querySelectorAll('[data-row-key^="session:"]')]
              .filter((row) => row.isConnected && row.getAttribute('data-row-key') !== `session:${deletedId}`)
            const target = rows.find((row) => row.getAttribute('aria-selected') === 'true') ?? rows[0]
            if (target instanceof HTMLElement) {
              target.focus({ preventScroll: true })
              if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' })
            }
          } catch (error) {
            console.warn('[session-delete] could not move focus to a surviving session row:', error)
          }
        }

        const confirmDelete = async () => {
          const current = dialog
          if (current === null || current.phase !== 'confirm') return
          const { sessionId, title } = current
          const mine = ++generation
          publish({ phase: 'deleting', sessionId, title })
          try {
            const result = await call('delete', { sessionId, displayTitle: title })
            if (mine !== generation) return
            if (!result?.ok) {
              const message = failureText(result?.error)
              publish({ phase: 'failed', sessionId, title, message })
              ctx.contextMenus.notify(t('notify.failed', { reason: message }), false)
              return
            }
            const value = result.value ?? {}
            deletedForFocus = sessionId
            publish(null)
            clearDeletedView(sessionId)
            const warnings = Array.isArray(value.warnings) ? value.warnings.length : 0
            if (warnings > 0) {
              ctx.contextMenus.notify(t('notify.deletedWarnings', { title: titleOf(title) }), false)
            } else {
              ctx.contextMenus.notify(t('notify.deleted', { title: titleOf(title) }), true)
            }
          } catch (error) {
            if (mine !== generation) return
            console.warn('[session-delete] delete failed:', error)
            const message = t('error.internal')
            publish({ phase: 'failed', sessionId, title, message })
            ctx.contextMenus.notify(t('notify.failed', { reason: message }), false)
          }
        }

        /** The accessible confirmation dialog. Subscribes to the module-lifetime dialog state above. */
        function DeleteDialog() {
          const state = useSyncExternalStore(subscribeDialog, readDialog, readDialog)
          const dialogRef = useRef(null)
          const returnFocus = useRef(null)
          const [, setLocaleTick] = useState(0)
          useEffect(() => ctx.locale.subscribe(() => setLocaleTick((value) => value + 1)), [])
          const open = state !== null
          const phase = state === null ? null : state.phase

          useEffect(() => {
            if (!open) return undefined
            deletedForFocus = null
            const active = document.activeElement
            returnFocus.current = active instanceof HTMLElement
              && active !== document.body && active !== document.documentElement ? active : null
            const node = dialogRef.current
            if (node !== null) {
              const initial = node.querySelector('[data-sd-autofocus]') ?? node
              try {
                initial.focus({ preventScroll: true })
              } catch {
                // focus is a convenience; the dialog is still operable
              }
            }
            const onKeyDown = (event) => {
              if (event.defaultPrevented) return
              const current = readDialog()
              if (current === null) return
              if (event.key === 'Escape' && !event.shiftKey) {
                if (current.phase === 'deleting') return
                event.preventDefault()
                closeDialog()
                return
              }
              if (event.key !== 'Tab') return
              const dialogNode = dialogRef.current
              if (dialogNode === null) return
              const items = [...dialogNode.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')]
                .filter((item) => !item.closest('[hidden], [inert]'))
              if (items.length === 0) {
                event.preventDefault()
                dialogNode.focus()
                return
              }
              const first = items[0]
              const last = items[items.length - 1]
              const active = document.activeElement
              const atEdge = event.shiftKey ? active === first || !dialogNode.contains(active) : active === last
              if (atEdge || !dialogNode.contains(active)) {
                event.preventDefault()
                ;(event.shiftKey ? last : first).focus()
              }
            }
            document.addEventListener('keydown', onKeyDown, true)
            return () => {
              document.removeEventListener('keydown', onKeyDown, true)
              const previous = returnFocus.current
              returnFocus.current = null
              const deletedId = deletedForFocus
              deletedForFocus = null
              if (deletedId !== null) {
                // The trigger (and usually its row) was removed; land on a
                // surviving row instead of the detached element or <body>.
                focusSurvivingSessionRow(deletedId)
              } else if (previous !== null && previous.isConnected && typeof previous.focus === 'function') {
                try {
                  previous.focus({ preventScroll: true })
                } catch {
                  // the invoking menu item may have already been unmounted
                }
              }
            }
          }, [open])

          useEffect(() => {
            if (!open) return
            const node = dialogRef.current
            if (node !== null && !node.contains(document.activeElement)) {
              const target = node.querySelector('[data-sd-autofocus]') ?? node
              try {
                target.focus({ preventScroll: true })
              } catch {
                // ignore
              }
            }
          }, [open, phase])

          if (state === null) return null
          const currentPhase = state.phase
          const title = titleOf(state.title)
          const blocked = currentPhase === 'blocked'
          const failed = currentPhase === 'failed'
          const hasDescription = blocked || failed || currentPhase === 'confirm'
          const heading = failed
            ? t('dialog.titleFailed')
            : blocked
              ? t('dialog.titleBlocked')
              : currentPhase === 'deleting'
                ? t('dialog.titleDeleting')
                : t('dialog.title')
          const stop = () => {
            if (currentPhase !== 'deleting') closeDialog()
          }
          const cancelLabel = blocked || failed ? t('dialog.close') : t('dialog.cancel')

          const header = h('div', { className: 'sd-header' },
            h('span', { className: 'sd-badge', 'aria-hidden': true }, h(TrashGlyph, { size: 18 })),
            h('h2', { id: 'sd-title', className: 'sd-title' }, heading),
            currentPhase === 'deleting'
              ? null
              : h('button', {
                  type: 'button', className: 'sd-close', 'aria-label': t('dialog.close'),
                  onClick: closeDialog,
                }, h(CloseGlyph)),
          )

          let body
          let footer
          if (currentPhase === 'loading' || currentPhase === 'deleting') {
            body = h('div', { className: 'sd-body' },
              h('div', { className: 'sd-status', role: 'status' },
                h('span', { className: 'sd-spinner', 'aria-hidden': true }),
                h('span', null, currentPhase === 'deleting' ? t('dialog.deleting') : t('dialog.loading')),
              ),
            )
            footer = currentPhase === 'loading'
              ? h('div', { className: 'sd-footer' },
                  h('button', {
                    type: 'button', className: 'sd-button sd-button-secondary', 'data-sd-autofocus': '',
                    onClick: stop,
                  }, t('dialog.cancel')),
                )
              : undefined
          } else if (blocked || failed) {
            body = h('div', { className: 'sd-body' },
              h('p', { className: 'sd-text', id: 'sd-desc' },
                state.message ?? reasonText(state.reason) ?? t('error.internal')),
            )
            footer = h('div', { className: 'sd-footer' },
              h('button', {
                type: 'button', className: 'sd-button sd-button-secondary', 'data-sd-autofocus': '',
                onClick: closeDialog,
              }, cancelLabel),
              failed
                ? h('button', {
                    type: 'button', className: 'sd-button sd-button-secondary',
                    onClick: () => {
                      void beginDelete({ sessionId: state.sessionId, displayTitle: state.title })
                    },
                  }, t('dialog.retry'))
                : null,
            )
          } else {
            const preview = state.preview ?? {}
            const sessionSize = Number(preview.sessionBytes) || 0
            const backupCount = Number(preview.backupCount) || 0
            const backupBytes = Number(preview.backupBytes) || 0
            const descendantCount = Number(preview.descendantCount) || 0
            const running = preview.running === true
            const items = [
              h('li', { key: 'files' },
                h('span', { className: 'sd-dot', 'aria-hidden': true }),
                h('span', null, t('dialog.itemFiles', { size: formatBytes(sessionSize) })),
              ),
              h('li', { key: 'cache' },
                h('span', { className: 'sd-dot', 'aria-hidden': true }),
                h('span', null, t('dialog.itemCache')),
              ),
              h('li', { key: 'membership' },
                h('span', { className: 'sd-dot', 'aria-hidden': true }),
                h('span', null, t('dialog.itemMembership')),
              ),
            ]
            if (backupCount > 0) {
              items.push(h('li', { key: 'backups' },
                h('span', { className: 'sd-dot', 'aria-hidden': true }),
                h('span', null, t('dialog.itemBackups', { size: formatBytes(backupBytes) })),
              ))
            }
            if (descendantCount > 0) {
              items.push(h('li', { key: 'descendants' },
                h('span', { className: 'sd-dot', 'aria-hidden': true }),
                h('span', null, t('dialog.itemDescendants', { count: descendantCount })),
              ))
            }
            body = h('div', { className: 'sd-body' },
              h('p', { className: 'sd-text', id: 'sd-desc' }, t('dialog.body', { title })),
              h('div', null,
                h('p', { className: 'sd-muted' }, t('dialog.listLabel')),
                h('ul', { className: 'sd-list' }, items),
              ),
              h('p', { className: 'sd-note' }, t('dialog.keep')),
              running ? h('p', { className: 'sd-note' }, t('dialog.runningNote')) : null,
            )
            footer = h('div', { className: 'sd-footer' },
              h('button', {
                type: 'button', className: 'sd-button sd-button-secondary', 'data-sd-autofocus': '',
                onClick: closeDialog,
              }, cancelLabel),
              h('button', {
                type: 'button', className: 'sd-button sd-button-danger',
                onClick: () => { void confirmDelete() },
              }, t('dialog.delete')),
            )
          }

          return h('div', { className: 'sd-layer' },
            h('div', { className: 'sd-mask', 'aria-hidden': true, onClick: stop }),
            h('div', {
              ref: dialogRef, className: 'sd-dialog', role: 'dialog', 'aria-modal': 'true',
              'aria-labelledby': 'sd-title', 'aria-describedby': hasDescription ? 'sd-desc' : undefined,
              tabIndex: -1,
              'aria-busy': currentPhase === 'loading' || currentPhase === 'deleting' ? 'true' : undefined,
            },
              h('style', null, CSS),
              header,
              body,
              footer,
            ),
          )
        }

        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon', key: ICON_KEY,
        }, TrashGlyph))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'session-delete-dialog', order: 1000,
        }, DeleteDialog))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'sessionDelete.delete',
          target: 'session',
          order: 550,
          observe: () => [ctx.locale],
          resolve: (target) => [{
            id: 'delete-session',
            label: t('menu.delete'),
            icon: { key: ICON_KEY },
            danger: true,
            separatorBefore: true,
            run: () => { void beginDelete(target) },
          }],
        }), 'session-delete: session menu')
      },
    }
  },
})
