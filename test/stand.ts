// What every test stands on: a made-up chat, and a computer where nothing plays, spends, or touches a real file.

export const HOME = '/Users/someone'
export const PANE = {
  plugin: 'catch', component: 'Pane', requestId: 'catch', surface: 'desktop',
  props: { title: 'Catch', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 44 }, view: {} },
} as const
export const MENU = { plugin: 'catch', surface: 'desktop', component: 'ContextMenu' } as const

export const LAST = 'The app now waits 10 seconds for Google, then opens a new connection to our server.'
export const TALK = [
  { role: 'user', text: 'Fix the Google login that keeps loading', toolUses: [], uuid: 'u1' },
  { role: 'assistant', text: LAST, toolUses: [], uuid: 'u2' },
]
export const part = (say: string, proof: string) => ({ say, proof, kind: 'path', things: [{ icon: 'phone', label: 'The app' }, { icon: 'server', label: 'Our server' }], links: ['ok'], from: '', to: '', note: '' })
export const GOOD = { title: 'The login fix', parts: [part('The app waits 10 seconds for Google.', 'waits 10 seconds for Google'), part('Then it opens a new connection.', 'opens a new connection to our server')] }
export const MADE_UP = { title: 'The login fix', parts: [part('It saved you $500.', 'saved them five hundred dollars'), part('Everyone loves it.', 'users love this very much')] }

export const CODE = 'catch-abcdefghj-kmnpqrstv-wxyz23456'

// The real service refuses these, so the stand-in does too: it once accepted a template the service wouldn't.
export const isLawful = (s: any): boolean => !s || typeof s !== 'object' || (Array.isArray(s) ? s.every(isLawful) : !['maxItems', 'minimum', 'maximum', 'minLength', 'maxLength'].some(k => k in s) && !(s.minItems > 1) && (s.type !== 'object' || s.additionalProperties === false) && Object.values(s).every(isLawful))

// Every sound, model call, recording, search and note is caught here: a test never plays, spends, or touches a real file.
export function stand(on: any, opt: { replies?: any[]; noWindow?: boolean; muted?: boolean; hold?: boolean; noVoice?: boolean; voice?: string; code?: string; id?: string; platform?: string; noDaniel?: boolean; talk?: any[]; find?: string; cwd?: string; gone?: boolean; missing?: string[]; files?: Record<string, string> } = {}) {
  const log = { gitFrom: [] as any[], spoken: [] as string[], by: [] as string[], paid: [] as any[], checked: [] as string[], toasts: [] as string[], opened: 0, asked: [] as any[], ran: [] as string[][], stored: { ...(opt.muted && { kept: { isMuted: true } }), ...(opt.code !== '' && { code: opt.code ?? CODE }) } as Record<string, any>, cut: 0, slept: [] as number[], notes: [] as string[], answer: () => {}, changed: {} as Record<string, number> }
  let tick = 0
  const replies = [...(opt.replies ?? [GOOD])]
  on('command.register', () => ({ value: { command: 'catch' } }))
  on('tool.register', (_: unknown, e: any) => ({ value: { tool: `mcp__catch__${e.name}` } }))
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: opt.id ?? 'me' }))
  on('session.version', () => ({ value: { version: '2.1.358' } }))
  on('session.info', () => ({ value: { platform: opt.platform ?? 'macos' } }))
  on('ui.toast', (_: unknown, e: any) => { log.toasts.push(JSON.stringify(e)); return { value: undefined } })
  on('session.cwd', () => ({ value: opt.cwd ?? HOME }))
  on('session.messages', (_: unknown, e: any) => { if (opt.gone && e.after) return { value: { deny: 'gone' } }; const all = opt.talk ?? TALK, at = all.findIndex((m: any) => m.uuid === e.after); return { value: e.after ? all.slice(at + 1) : all } })
  on('ui.open', () => { log.opened++; return { value: opt.noWindow ? { isPlaced: false, reason: 'no window' } : { isPlaced: true } } })
  on('ui.close', () => ({ value: undefined }))
  on('fs.read', (_: unknown, e: any) => (/\.(webp|mp3)$/.test(e.path) ? { value: { base64: 'AAAA' } } : e.path.endsWith('plugin.json') ? { value: '{"version":"9.9.9"}' } : opt.files ? { value: opt.files[e.path.replace(/^.*(?=[A-Za-z]:[\\/])/, '').replace(/\\/g, '/')] ?? '' } : { value: `const a = 1\n// ${LAST}\n` }))
  on('store.get', (_: unknown, e: any) => ({ value: log.stored[e.key] }))
  // As the real one: a copy is kept, and everything together has to fit in 4 MiB.
  on('store.set', (_: unknown, e: any) => {
    if (JSON.stringify({ ...log.stored, [e.key]: e.value }).length > 4 * 1024 * 1024) throw new Error('store full')
    log.stored[e.key] = JSON.parse(JSON.stringify(e.value))
    return { value: undefined }
  })
  on('store.keys', () => ({ value: Object.keys(log.stored) }))
  on('store.delete', (_: unknown, e: any) => { delete log.stored[e.key]; return { value: undefined } })
  on('process.run', (_: unknown, e: any) => {
    if (e.argv[0] === 'git') log.gitFrom.push(e.init?.cwd)
    // A Mac's own command doesn't exist on Windows.
    if (opt.platform === 'windows' && e.argv[0].startsWith('/')) throw new Error(`no ${e.argv[0]} here`)
    log.ran.push(e.argv)
    const run = e.argv[0], out = (stdout: string) => ({ value: { exitCode: 0, stderr: '', stdout } })
    const last = e.argv.lastIndexOf('-f') + 1, when = (paths: string[]) => out(paths.map(p => `${log.changed[p] ?? 1}|${p}\n`).join(''))
    if (run.endsWith('stat') && e.argv[last] === '%Fm|%N') return when(e.argv.slice(last + 1))
    if (run.endsWith('stat') && e.argv[last] === '%HT|%N') return out(e.argv.slice(last + 1).filter((p: string) => !opt.missing?.includes(p)).map((p: string) => `Directory|${p}\n`).join(''))
    if (e.argv.includes('-mtime')) return when((opt.find ?? '').split('\n').filter(Boolean))
    if (run.endsWith('stat')) return out(`Directory|20|${HOME}/shop/.git\nDirectory|10|${HOME}/notes\nDirectory|30|${HOME}/shop-keys\nRegular File|40|${HOME}/shop-login/.git\n`)
    if (run.endsWith('git')) return out('2026-12-09\n')
    if (run.endsWith('/sh')) return out(`${HOME}/shop/login.ts:2:// ${LAST}\n${HOME}/shop/.env:1:KEY=abc\n${HOME}/shop/api-keys.ts:1:KEY=abc\n`)
    return out(`${HOME}/shop/.git\n${HOME}/notes\n${HOME}/shop-keys\n${HOME}/shop-login/.git\n`)
  })
  // The long ones are only there to give up on a slow answer, so here they never ring.
  on('clock.sleep', (_: unknown, e: any) => { if (e.ms >= 45000) return new Promise(() => {}); log.slept.push(e.ms); return { value: undefined } })
  // The voice service. Its clip is just the words, so a test can tell which line was played.
  on('http.fetch', (_: unknown, e: any) => {
    const b = JSON.parse(e.init.body), code = e.init.headers['x-catch-code'], say = (status: number, body: object | string) => ({ value: { status, ok: status === 200, headers: {}, text: typeof body === 'string' ? body : JSON.stringify(body) } })
    if (b.check) { log.checked.push(code); return opt.voice === 'down' ? say(502, '<html>') : code === CODE ? say(200, { ok: true }) : say(401, { error: 'bad_code' }) }
    log.paid.push({ url: e.url, code, ...b })
    if (opt.voice === 'stuck') return new Promise(() => {})
    if (opt.voice === 'slow') return new Promise(ok => { log.answer = () => ok(say(200, { clips: b.lines.map((l: string) => btoa(l)) })) })
    if (opt.noVoice || opt.voice === 'down') return say(502, '<html>')
    if (opt.voice) return say(429, { error: opt.voice })
    return say(200, { clips: b.lines.map((l: string) => btoa(l)), left_today: 4 })
  })
  on('audio.play', (_: unknown, e: any, next: any) => {
    log.spoken.push(atob(e.clip.base64)); log.by.push('his')
    return opt.hold ? new Promise(ok => next.signal.addEventListener('abort', () => { log.cut++; ok({ value: undefined }) })) : { value: undefined }
  })
  on('audio.speak', (_: unknown, e: any, next: any) => {
    if (opt.noVoice || (opt.noDaniel && e.voice === 'Daniel')) throw new Error('no such voice')
    log.spoken.push(e.text); log.by.push('mac')
    return opt.hold ? new Promise((_, no) => next.signal.addEventListener('abort', () => { log.cut++; no(new Error('cut')) })) : { value: { synthesizer: 'say' } }
  })
  on('model.complete', (_: unknown, e: any) => {
    log.asked.push(e)
    if (e.schema && !isLawful(e.schema)) return { value: { isAnswered: false, reason: 'api-error', status: 400, error: 'invalid_request' } }
    const r = replies.length > 1 ? replies.shift() : replies[0]
    if (r === 'down') return { value: { isAnswered: false, reason: 'api-error', status: 500, error: 'overloaded' } }
    return { value: { isAnswered: true, text: typeof r === 'string' ? r : r.calls ? '' : JSON.stringify(r), content: r.calls ?? [], usage: { input: 1, output: 1 }, model: 'x' } }
  })
  on('tool.call', (_: unknown, e: any) => { if (e.file_path) log.changed[e.file_path] = ++tick * 10; return { result: 'ok' } })
  on('ui.log', (_: unknown, e: any) => { log.notes.push(JSON.stringify(e)); return { value: undefined } })
  return log
}
export const settle = (ms = 30) => new Promise(ok => setTimeout(ok, ms))
export const start = async ($: any) => { await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true }); await settle() }
export const words = async (ui: any) => JSON.stringify(await ui.drawn()).replace(/"source":"(?:[^"\\]|\\.)*"/g, '"source":"…"')
export const mod = async ($: any) => { await start($); return $.ui.mount(PANE) }
/** Claude changes these files in the shop project. */
export const changes = async ($: any, ...names: string[]) => { for (const n of names) await $.tool.call({ tool: 'Write', file_path: `${HOME}/shop/${n}.ts`, content: '' }); await settle() }

export const callAndSay = async ($: any, ui: any) => { await $.command.run({ command: 'catch', args: '' } as any); await settle(); await ui.press({ key: 'yes' }); await settle(60) }
// The same file changed again, or Claude said more: the old story isn't the news any more.
export const heardOne = async ($: any, ui: any) => { await ui.press({ key: 'catch-me-up' }); await settle(60); await ui.press({ key: 'show' }); await settle(60) }
export const said = (uuid: string, text: string, tool?: string) => ({ role: 'assistant', text, toolUses: tool ? [{ tool_use_id: uuid, tool, input: {} }] : [], uuid })
// What the Claude app puts back when it starts again: only what was written with `lasts`. The screen he was on isn't.
export function restored(on: any, kept: Record<string, any>) {
  const written = new Set<string>()
  on('state.set', (_: unknown, e: any, next: any) => { written.add(e.key); return next(e) })
  // Version 0, because the test's own engine has never seen a write to it and checks the first one against that.
  on('state.get', (_: unknown, e: any, next: any) => (e.key in kept && !written.has(e.key) ? { value: { value: kept[e.key], version: 0 } } : next(e)))
}
export const KEPT = {
  pile: { shape: 'pile-1', value: { files: [`${HOME}/a.ts`], isNew: false, upTo: null } },
  told: { shape: 'told-1', value: { ...GOOD, voice: 'catch', covers: { files: [`${HOME}/a.ts`], upTo: 'u2' } } },
}
export const PAID = { at: 1, lines: Object.fromEntries(['The app waits ten seconds for Google.', 'Then it opens a new connection.'].map(l => [l, btoa(l)])) }
