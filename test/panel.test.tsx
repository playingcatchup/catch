import { expect, test } from 'claude-code/testing'

import { foldersIn, isCode, isProject, isSecret, worthReading } from '../hooks/changes'
import { check } from '../hooks/story'
import { aloud, codeIn } from '../hooks/voice'

const HOME = '/Users/someone'
const PANE = {
  plugin: 'catch', component: 'Pane', requestId: 'catch', surface: 'desktop',
  props: { title: 'Catch', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 44 }, view: {} },
} as const
const MENU = { plugin: 'catch', surface: 'desktop', component: 'ContextMenu' } as const

const LAST = 'The app now waits 10 seconds for Google, then opens a new connection to our server.'
const TALK = [
  { role: 'user', text: 'Fix the Google login that keeps loading', toolUses: [], uuid: 'u1' },
  { role: 'assistant', text: LAST, toolUses: [], uuid: 'u2' },
]
const part = (say: string, proof: string) => ({ say, proof, kind: 'path', things: [{ icon: 'phone', label: 'The app' }, { icon: 'server', label: 'Our server' }], links: ['ok'], from: '', to: '', note: '' })
const GOOD = { title: 'The login fix', parts: [part('The app waits 10 seconds for Google.', 'waits 10 seconds for Google'), part('Then it opens a new connection.', 'opens a new connection to our server')] }
const MADE_UP = { title: 'The login fix', parts: [part('It saved you $500.', 'saved them five hundred dollars'), part('Everyone loves it.', 'users love this very much')] }

const CODE = 'catch-abcdefghj-kmnpqrstv-wxyz23456'

// The real service refuses these, so the stand-in does too: it once accepted a template the service wouldn't.
const isLawful = (s: any): boolean => !s || typeof s !== 'object' || (Array.isArray(s) ? s.every(isLawful) : !['maxItems', 'minimum', 'maximum', 'minLength', 'maxLength'].some(k => k in s) && !(s.minItems > 1) && (s.type !== 'object' || s.additionalProperties === false) && Object.values(s).every(isLawful))

// Every sound, model call, recording, search and note is caught here: a test never plays, spends, or touches a real file.
function stand(on: any, opt: { replies?: any[]; noWindow?: boolean; muted?: boolean; hold?: boolean; noVoice?: boolean; voice?: string; code?: string; id?: string; platform?: string; noDaniel?: boolean; talk?: any[]; find?: string; cwd?: string; gone?: boolean; missing?: string[] } = {}) {
  const log = { spoken: [] as string[], by: [] as string[], paid: [] as any[], checked: [] as string[], toasts: [] as string[], opened: 0, asked: [] as any[], ran: [] as string[][], stored: { ...(opt.muted && { kept: { isMuted: true } }), ...(opt.code !== '' && { code: opt.code ?? CODE }) } as Record<string, any>, cut: 0, slept: [] as number[], notes: [] as string[], answer: () => {}, changed: {} as Record<string, number> }
  let tick = 0
  const replies = [...(opt.replies ?? [GOOD])]
  on('command.register', () => ({ value: { command: 'catch' } }))
  on('tool.register', (_: unknown, e: any) => ({ value: { tool: `mcp__catch__${e.name}` } }))
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: opt.id ?? 'me' }))
  on('session.info', () => ({ value: { platform: opt.platform ?? 'macos' } }))
  on('ui.toast', (_: unknown, e: any) => { log.toasts.push(JSON.stringify(e)); return { value: undefined } })
  on('session.cwd', () => ({ value: opt.cwd ?? HOME }))
  on('session.messages', (_: unknown, e: any) => { if (opt.gone && e.after) return { value: { deny: 'gone' } }; const all = opt.talk ?? TALK, at = all.findIndex((m: any) => m.uuid === e.after); return { value: e.after ? all.slice(at + 1) : all } })
  on('ui.open', () => { log.opened++; return { value: opt.noWindow ? { isPlaced: false, reason: 'no window' } : { isPlaced: true } } })
  on('ui.close', () => ({ value: undefined }))
  on('fs.read', (_: unknown, e: any) => (e.path.endsWith('.webp') ? { value: { base64: 'AAAA' } } : { value: `const a = 1\n// ${LAST}\n` }))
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
const settle = (ms = 30) => new Promise(ok => setTimeout(ok, ms))
const start = async ($: any) => { await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true }); await settle() }
const words = async (ui: any) => JSON.stringify(await ui.drawn()).replace(/"source":"(?:[^"\\]|\\.)*"/g, '"source":"…"')
const mod = async ($: any) => { await start($); return $.ui.mount(PANE) }
/** Claude changes these files in the shop project. */
const changes = async ($: any, ...names: string[]) => { for (const n of names) await $.tool.call({ tool: 'Write', file_path: `${HOME}/shop/${n}.ts`, content: '' }); await settle() }

test('he never opens by himself; left open, he survives a restart; closed, he stays closed', async ($, on) => {
  const log = stand(on); await mod($)
  expect(log.opened).toBe(0)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  expect(log.opened).toBe(1)
  await start($)
  expect(log.opened).toBe(2)
  delete log.stored['open:me'] // what his close mark does
  await start($); await start($)
  expect(log.opened).toBe(2)
  expect(log.spoken).toHaveLength(0)
  expect(log.asked).toHaveLength(0)
  expect(log.paid).toHaveLength(0)
})

test('off screen he waits, and opens when the chat comes back', async ($, on) => {
  const opt = { noWindow: true }, log = stand(on, opt)
  on('session.attach', (_: unknown, e: any) => ({ clientId: e.clientId }))
  await start($); await $.command.run({ command: 'catch', args: '' } as any); await settle()
  expect(log.stored['open:me'].isOwed).toBe(true)
  opt.noWindow = false
  await ($ as any).session.attach({ surface: 'desktop', clientId: 'desktop:default' }); await settle()
  expect(log.stored['open:me'].isOwed).toBe(false)
})

test('the pile counts real code files, once each, and nothing else', async ($, on) => {
  const log = stand(on, { find: `${HOME}/shop/a.ts\n${HOME}/shop/b.sql\n${HOME}/shop/node_modules/x.js\n${HOME}/shop/photo.png\n` }), ui = await mod($)
  const call = (e: any) => ($ as any).tool.call(e)
  expect(await call({ tool: 'Bash', command: `cd ${HOME}/shop && sed -i '' s/a/b/ a.ts` })).toEqual({ result: 'ok' })
  await settle()
  expect(await words(ui)).toContain('2 changes')
  await call({ tool: 'Edit', file_path: `${HOME}/shop/a.ts`, old_string: 'a', new_string: 'b' }); await settle()
  expect(await words(ui)).toContain('2 changes')
  await call({ tool: 'Write', file_path: `${HOME}/shop/c.tsx`, content: '' }); await settle()
  expect(await words(ui)).toContain('3 changes')
  await call({ tool: 'Write', file_path: `${HOME}/.claude/notes.ts`, content: '' }); await call({ tool: 'Bash', command: 'ls -la' }); await settle()
  expect(await words(ui)).toContain('3 changes')
  expect(log.ran.every(a => !a.includes(HOME))).toBe(true)
})

test('Catch me up: works, waits to be asked, tells it aloud, and the desk is clear', async ($, on) => {
  const log = stand(on), ui = await mod($); await changes($, 'a')
  await ui.press({ key: 'catch-me-up' }); await settle()
  expect(await words(ui)).toContain('Ready')
  expect(log.spoken).toHaveLength(0)
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.spoken).toEqual(['The app waits ten seconds for Google.', 'Then it opens a new connection.'])
  expect(log.by).toEqual(['his', 'his'])
  expect(await words(ui)).toContain('Anything else?')
  await ui.press({ key: 'back' }); await settle()
  expect(await words(ui)).toContain('all caught up')
})

test('put off or cut short, it stays on the pile, and is not made twice', async ($, on) => {
  const log = stand(on, { hold: true }), ui = await mod($); await changes($, 'a')
  await ui.press({ key: 'catch-me-up' }); await settle()
  await ui.press({ key: 'later' }); await settle()
  expect(await words(ui)).toContain('1 change')
  await ui.press({ key: 'catch-me-up' }); await settle()
  expect(await words(ui)).toContain('Ready')
  expect(log.asked).toHaveLength(1)
  expect(log.paid).toHaveLength(1)
  await ui.press({ key: 'show' }); await settle()
  await ui.press({ key: 'stop' }); await settle(60); await ui.press({ key: 'back' }); await settle()
  expect(await words(ui)).toContain('1 change')
})

test('called with nothing to go on, he asks "This one?" about the last thing Claude wrote', async ($, on) => {
  const log = stand(on), ui = await mod($)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  const seen = await words(ui)
  expect(seen).toContain('This one?')
  expect(seen).toContain('The app now waits 10 seconds')
  await ui.press({ key: 'yes' }); await settle()
  expect(log.asked[0].prompt).toContain(LAST)
  expect(await words(ui)).toContain('Ready')
})

test('right-click: one row, straight to work, no question', async ($, on) => {
  const log = stand(on), ui = await mod($)
  const menu = await $.ui.mount({ ...MENU, props: { selection: { text: 'The app now waits 10 seconds for Google, then opens a new connection' } } } as any)
  expect((await menu.find({ key: 'explain' }))?.text).toBe('Catch, explain this')
  await menu.press({ key: 'explain' }); await settle()
  expect(log.asked[0].prompt).toContain('then opens a new connection')
  expect(await words(ui)).toContain('Ready')
  const none = await $.ui.mount({ ...MENU, props: { link: { href: 'https://a.b' } } } as any)
  expect(await none.find({ type: 'Button' })).toBeUndefined()
})

test('right-click on one word of a message explains the message', async ($, on) => {
  const log = stand(on); await mod($)
  const menu = await $.ui.mount({ ...MENU, props: { selection: { text: 'seconds' }, row: { component: 'AssistantMessage', requestId: 'u2' } } } as any)
  await menu.press({ key: 'explain' }); await settle()
  expect(log.asked[0].prompt).toContain(LAST)
  expect(log.asked[0].prompt).toContain('right-clicked on: seconds')
})

test('asked about old code, he reads it himself, never a file that holds keys', async ($, on) => {
  const log = stand(on, { replies: [
    { calls: [{ type: 'tool_use', id: 't1', name: 'find', input: { folder: 'everywhere', words: ['login'] } }] },
    { calls: [{ type: 'tool_use', id: 't2', name: 'read', input: { path: `${HOME}/shop/login.ts`, from: 1 } }, { type: 'tool_use', id: 't3', name: 'read', input: { path: `${HOME}/shop/.env`, from: 1 } }, { type: 'tool_use', id: 't4', name: 'read', input: { path: '/etc/passwd', from: 1 } }] },
    'FOUND', GOOD,
  ] }), ui = await mod($)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  await ui.input({ key: 'ask', text: 'how does login work', kind: 'submit' }); await settle(80)
  const said = JSON.stringify(log.asked)
  expect(said).toContain('off limits')
  expect(said).not.toContain('KEY=abc')
  expect(said).not.toContain('shop-keys')
  expect(log.asked.at(-1).prompt).toContain('From shop, a version last changed on 9 December:')
  expect(log.asked.at(-1).prompt).toContain('Never say anything is live')
  expect(said).toContain(`${HOME}/notes (`)
  expect(said).toContain('shop-login (1970-01-01, copy)')
  expect(JSON.stringify(log.ran.findLast(a => a[0]!.endsWith('/sh')))).not.toContain('shop-login')
  expect(await words(ui)).toContain('Ready')
})

test('he can\'t find it: he says so and asks again', async ($, on) => {
  const log = stand(on, { replies: ['NOT FOUND'] }), ui = await mod($)
  await ($ as any).tool.run({ tool: 'mcp__catch__open', about: 'the moon' }); await settle(60)
  expect(log.stored.lastMade).toBeUndefined()
  expect(await words(ui)).toContain('find that one')
})

test('told "catch me up" in words, he does what the button does', async ($, on) => {
  const log = stand(on), ui = await mod($); await changes($, 'a')
  await ($ as any).tool.run({ tool: 'mcp__catch__open', about: 'Catch me up on this' }); await settle(60)
  expect(log.stored.lastMade).toMatchObject({ by: 'catch-up', how: '2 parts, his voice' })
  expect(await words(ui)).toContain('Ready')
})

test('nothing he can\'t back up is ever said', async ($, on) => {
  const log = stand(on, { replies: [MADE_UP] }), ui = await mod($)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  await ui.press({ key: 'yes' }); await settle()
  expect(log.asked).toHaveLength(2)
  expect(await words(ui)).toContain('rather not say it')
  expect(log.spoken).toHaveLength(0)
  expect(log.paid).toHaveLength(0)
})

test('a failed call says so, and the box still works', async ($, on) => {
  const log = stand(on, { replies: ['down'] }), ui = await mod($)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  await ui.press({ key: 'yes' }); await settle()
  expect(await words(ui)).toContain('Something went wrong')
  expect(log.stored.lastMade.how).toContain('500 overloaded')
  expect(await ui.find({ key: 'ask' })).toBeDefined()
})

test('sound off: captions, no voice; closing him stops him mid-sentence', async ($, on) => {
  const log = stand(on, { hold: true }), ui = await mod($)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  await ui.press({ key: 'yes' }); await settle()
  await ui.press({ key: 'show' }); await settle()
  expect(log.spoken).toHaveLength(1)
  await ui.press({ key: 'sound' }); await settle(60)
  expect(log.cut).toBe(1)
  expect(log.spoken).toHaveLength(1)
  expect(log.stored.kept).toEqual({ isMuted: true })
  expect(await words(ui)).toContain('Anything else?')
  await ui.press({ key: 'again' }); await settle(60)
  expect(log.spoken).toHaveLength(1)
})

test('Stop cuts him off mid-sentence and nothing more is said', async ($, on) => {
  const log = stand(on, { hold: true }), ui = await mod($)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  await ui.press({ key: 'yes' }); await settle()
  await ui.press({ key: 'show' }); await settle()
  await ui.press({ key: 'stop' }); await settle(60)
  expect(log.cut).toBe(1)
  expect(log.spoken).toHaveLength(1)
  expect(await words(ui)).toContain('Anything else?')
})

test('with no voice at all he still finishes, in captions time', async ($, on) => {
  stand(on, { noVoice: true })
  const ui = await mod($)
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  await ui.press({ key: 'yes' }); await settle()
  await ui.press({ key: 'show' }); await settle(60)
  expect(await words(ui)).toContain('Anything else?')
})

const callAndSay = async ($: any, ui: any) => { await $.command.run({ command: 'catch', args: '' } as any); await settle(); await ui.press({ key: 'yes' }); await settle(60) }

test('his real voice: one story, asked for once, only the words and the code sent', async ($, on) => {
  const log = stand(on), ui = await mod($)
  await callAndSay($, ui)
  expect(await words(ui)).toContain('Ready')
  expect(log.paid).toEqual([{ url: 'https://pqvkokbqzjmltqfkfepe.supabase.co/functions/v1/catch-voice', code: CODE, v: 1, lines: ['The app waits ten seconds for Google.', 'Then it opens a new connection.'] }])
  await ui.press({ key: 'show' }); await settle(60)
  await ui.press({ key: 'again' }); await settle(60)
  expect(log.by).toEqual(['his', 'his', 'his', 'his'])
  expect(log.paid).toHaveLength(1)
})

test('sound off when it was made: nothing is spent until the sound goes on', async ($, on) => {
  const log = stand(on, { muted: true }), ui = await mod($)
  await callAndSay($, ui)
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.paid).toHaveLength(0)
  expect(log.spoken).toHaveLength(0)
  log.stored.kept = undefined; await start($)
  await ui.press({ key: 'again' }); await settle(60)
  expect(log.by).toEqual(['his', 'his'])
  expect(log.paid).toHaveLength(1)
})

test('no invite, a dead invite, or out of stories: the Mac reads all of it, he says why, and it is never asked for twice', async ($, on) => {
  const opt: any = { code: '' }, log = stand(on, opt), ui = await mod($)
  let n = 0
  const why = async (text: string, asks: number) => {
    // A new story each time.
    await ($ as any).tool.run({ tool: 'mcp__catch__open' }); await settle()
    if (await ui.find({ key: 'later' })) { await ui.press({ key: 'show' }); await settle(60) }
    n++
    const menu = await $.ui.mount({ ...MENU, props: { selection: { text: `${LAST} And again, ${n} times over.` } } } as any)
    await menu.press({ key: 'explain' }); await settle(60)
    expect(await words(ui)).toContain(text)
    log.by.length = 0
    await ui.press({ key: 'show' }); await settle(60); await ui.press({ key: 'again' }); await settle(60)
    expect(log.by).toEqual(['mac', 'mac', 'mac', 'mac'])
    expect(log.paid).toHaveLength(asks)
  }
  await why('For my real voice, type /catch code and your invite', 0)
  log.stored.code = CODE
  opt.voice = 'bad_code'; await why('invite code doesn\'t work any more', 1)
  opt.voice = 'day_limit'; await why('all my voice for today', 2)
  opt.voice = 'month_limit'; await why('used up for this month', 3)
  opt.voice = 'off'; await why('My voice didn\'t come through', 4)
  opt.voice = 'down'; await why('My voice didn\'t come through', 5)
})

test('an invite code: read however it was pasted, checked at once, and a story still waiting gets his voice', async ($, on) => {
  const plain = CODE.replaceAll('-', '')
  for (const t of [CODE, `code ${CODE}`, `Code: ${CODE.toUpperCase()} `, `code ${plain}`, CODE.replaceAll('-', ' ')]) expect(codeIn(t)).toBe(CODE)
  for (const t of ['', 'code', 'catch me up', 'code in the login file', 'catch the error in the login code', 'catch me up on everything that changed', `catch ${'bags '.repeat(6)}bag`, CODE.slice(0, -1), `${CODE}x`, `what is ${CODE}`]) expect(codeIn(t)).toBeUndefined()
  const log = stand(on, { code: '' }), ui = await mod($), type = async (args: string) => (await $.command.run({ command: 'catch', args } as any) as any).text
  await callAndSay($, ui)
  expect(await words(ui)).toContain('type /catch code')
  expect(await type(`code ${CODE.slice(0, -3)}`)).toContain('isn\'t a whole invite code')
  expect(await type('code')).toContain('isn\'t a whole invite code')
  expect(await type('code catch-zzzzzzzzz-zzzzzzzzz-zzzzzzzz2')).toContain('doesn\'t work')
  expect(log.stored.code).toBeUndefined()
  expect(await type(`code ${CODE}`)).toContain('real voice now')
  expect(log.stored.code).toBe(CODE)
  expect(log.paid).toHaveLength(0)
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.by).toEqual(['his', 'his'])
  expect(log.asked).toHaveLength(1)
})

test('a code given to Claude or typed in his box is saved, never explained; with no internet it is kept to try later', async ($, on) => {
  const opt: any = { code: '' }, log = stand(on, opt), ui = await mod($)
  expect((await ($ as any).tool.run({ tool: 'mcp__catch__open', about: CODE })).result).toContain('real voice now')
  delete log.stored.code; opt.voice = 'down'
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  await ui.input({ key: 'ask', text: CODE, kind: 'submit' }); await settle(60)
  expect(log.toasts.join()).toContain('try it on his next story')
  expect(log.stored.code).toBe(CODE)
  expect(log.asked).toHaveLength(0)
})

test('checking a new code with no internet never loses the one that works', async ($, on) => {
  const opt: any = { voice: 'down' }, log = stand(on, opt); await start($)
  const other = CODE.replace('abc', 'xyz')
  expect((await $.command.run({ command: 'catch', args: `code ${other}` } as any) as any).text).toContain('keeping the one you had')
  expect(log.stored.code).toBe(CODE)
})

test('files that could hold a key are never opened', () => {
  for (const f of ['.env', 'app/.env.local', 'apiKey.ts', 'src/api-keys.ts', 'service-account.json', 'firebase-adminsdk.json', 'id_rsa', 'certs/dev.pem', 'my-secrets.md', 'token.txt', 'API keys.txt', 'my keys.md', 'private key.txt', 'service account.json', 'stripeKey.ts', 'openaiKey.ts', 'creds.json', 'passwd', 'htpasswd', 'google-services.json', 'GoogleService-Info.plist', 'terraform.tfstate', 'server.pem.bak']) expect([f, isSecret(f)]).toEqual([f, true])
  for (const f of ['login.ts', 'monkey.ts', 'keyboard.tsx', 'hockey.ts', 'Keyboard.swift', 'server/charge.ts', 'README.md']) expect([f, isSecret(f)]).toEqual([f, false])
})

test('a Mac without the voice he borrows uses the one it has', async ($, on) => {
  const log = stand(on, { code: '', noDaniel: true }), ui = await mod($)
  await callAndSay($, ui); await ui.press({ key: 'show' }); await settle(60)
  expect(log.by).toEqual(['mac', 'mac'])
})

test('not on a Mac: he says so, and does nothing else', async ($, on) => {
  const log = stand(on, { platform: 'windows' }); await start($)
  expect((await $.command.run({ command: 'catch', args: '' } as any) as any).text).toContain('only works on a Mac')
  await ($ as any).tool.call({ tool: 'Bash', command: `cd ${HOME}/shop && ls` }); await settle()
  const menu = await $.ui.mount({ ...MENU, props: { selection: { text: LAST } } } as any)
  expect(await menu.find({ type: 'Button' })).toBeUndefined()
  expect([log.opened, log.ran.length, log.asked.length]).toEqual([0, 0, 0])
})

test('tired of waiting for his voice, one tap and the Mac reads it', async ($, on) => {
  const log = stand(on, { voice: 'stuck' }), ui = await mod($)
  await callAndSay($, ui)
  expect(await words(ui)).toContain('getting my voice ready')
  console.log(`TREE voicing ${JSON.stringify(await ui.drawn())}`)
  await ui.press({ key: 'mac' }); await settle(60)
  expect(await words(ui)).toContain('The Mac reads this one.')
  console.log(`TREE readymac ${JSON.stringify(await ui.drawn())}`)
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.by).toEqual(['mac', 'mac'])
  expect(log.paid).toHaveLength(1)
})

test('a story too long for the price is read by the Mac', async ($, on) => {
  const long = `The app waits 10 seconds for Google. ${'Then it tries again. '.repeat(50)}`, log = stand(on, { replies: [{ ...GOOD, parts: [{ ...GOOD.parts[0], say: long }, GOOD.parts[1]] }] }), ui = await mod($)
  await callAndSay($, ui)
  expect(log.paid).toHaveLength(0)
  expect(await words(ui)).toContain('Ready')
})

test('figures go to the voice as words', () => {
  const said: [string, string][] = [
    ['A day stops at $60.', 'A day stops at sixty dollars.'],
    ['It\'s 25 to 26 hours ahead.', 'It\'s twenty-five to twenty-six hours ahead.'],
    ['In the version I read, from 30 December, it waits 10 seconds.', 'In the version I read, from the thirtieth of December, it waits ten seconds.'],
    ['From December 9 on.', 'From December the ninth on.'],
    ['It cost $1.20, or $5.00, for 1,400 people.', 'It cost one dollar and twenty cents, or five dollars, for one thousand four hundred people.'],
    ['Up 3.5% in 2026, to 105 of 12,000,050.', 'Up three point five percent in twenty twenty-six, to one hundred and five of twelve million and fifty.'],
    ['₹4,500 a day, $15 thousand, $1.', 'four thousand five hundred rupees a day, fifteen thousand dollars, one dollar.'],
    ['Version 1.1.0 and v4 and lesson3 stay.', 'Version 1.1.0 and v4 and lesson3 stay.'],
    ['AI said no, and OpenAI agreed.', 'A-eye said no, and OpenAI agreed.'],
    ['Twenty minutes, 24/7, 10-second waits.', 'Twenty minutes, twenty-four seven, ten-second waits.'],
    ['$5K a month, $1.5M a year, €20, £1 and ₹2K.', 'five thousand dollars a month, one point five million dollars a year, twenty euros, one pound and two thousand rupees.'],
    ['It runs at 10:30, 5:00 pm and 11:05 from 2026-12-31.', 'It runs at ten thirty, five pm and eleven oh five from the thirty-first of December twenty twenty-six.'],
    ['$1.25M raised, $5k spent, $3m left, ₹2 crore, $1.50.', 'one point two five million dollars raised, five thousand dollars spent, three million dollars left, two crore rupees, one dollar and fifty cents.'],
    ['A $5 B-roll clip and a $10 K-pop ticket.', 'A five dollars B-roll clip and a ten dollars K-pop ticket.'],
    ['At 5:30pm, 3:45PM or 9am, not 10:30:15.', 'At five thirty pm, three forty-five PM or nine am, not ten:thirty:fifteen.'],
    ['From 2028-01-15.', 'From the fifteenth of January twenty twenty-eight.'],
  ]
  for (const [say, voice] of said) expect(aloud(say)).toBe(voice)
})

test('heard to the end, then asked again with nothing new: the same one, and nothing is spent', async ($, on) => {
  const opt = { talk: [...TALK] as any[] }, log = stand(on, opt), ui = await mod($); await changes($, 'a')
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  await ui.press({ key: 'show' }); await settle(60); await ui.press({ key: 'back' }); await settle()
  opt.talk.push({ role: 'user', text: 'open catch', toolUses: [], uuid: 'u3' })
  await ($ as any).tool.run({ tool: 'mcp__catch__open', about: 'Catch me up' }); await settle(60)
  expect(await words(ui)).toContain('Ready')
  expect(log.asked).toHaveLength(1)
  expect(log.paid).toHaveLength(1)
  // Once Claude has said something new, it's a new story.
  await ui.press({ key: 'later' }); await settle()
  opt.talk.push({ role: 'assistant', text: `Done since then. ${LAST}`, toolUses: [], uuid: 'u4' })
  await ($ as any).tool.run({ tool: 'mcp__catch__open', about: 'Catch me up' }); await settle(60)
  expect(log.asked).toHaveLength(2)
})

test('just "open Catch": the story that is waiting stays; with none, he asks', async ($, on) => {
  const log = stand(on), ui = await mod($)
  expect((await ($ as any).tool.run({ tool: 'mcp__catch__open' })).result).toContain('asking what to explain')
  await settle(); expect(await words(ui)).toContain('This one?')
  await ui.press({ key: 'yes' }); await settle(60)
  expect((await ($ as any).tool.run({ tool: 'mcp__catch__open' })).result).toContain('with a story ready to play')
  await $.command.run({ command: 'catch', args: '' } as any); await settle()
  expect(await words(ui)).toContain('Ready')
  expect(log.asked).toHaveLength(1)
})

test('the pile and the story are kept with the chat at every write', async ($, on) => {
  const writes: any[] = []
  on('state.set', (_: unknown, e: any, next: any) => { if (e.key === 'told' || e.key === 'pile') writes.push(e); return next(e) })
  stand(on); const ui = await mod($); await changes($, 'a')
  await ($ as any).tool.call({ tool: 'Edit', file_path: `${HOME}/shop/b.ts`, old_string: 'a', new_string: 'b' }); await settle()
  await ui.press({ key: 'catch-me-up' }); await settle(60); await ui.press({ key: 'show' }); await settle(60)
  expect(writes.length).toBeGreaterThan(5)
  expect(writes.filter(w => w.lasts !== 'transcript')).toHaveLength(0)
})

test('called off while his voice is being made, then asked again: it waits for the same recording', async ($, on) => {
  const log = stand(on, { voice: 'slow' }), ui = await mod($); await changes($, 'a')
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  await ($ as any).tool.run({ tool: 'mcp__catch__open', about: 'Catch me up' }); await settle(60)
  expect(await words(ui)).toContain('getting my voice ready')
  expect(log.paid).toHaveLength(1)
  log.answer(); await settle(60)
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.by).toEqual(['his', 'his'])
  expect(log.paid).toHaveLength(1)
})

// The same file changed again, or Claude said more: the old story isn't the news any more.
const heardOne = async ($: any, ui: any) => { await ui.press({ key: 'catch-me-up' }); await settle(60); await ui.press({ key: 'show' }); await settle(60) }
const said = (uuid: string, text: string, tool?: string) => ({ role: 'assistant', text, toolUses: tool ? [{ tool_use_id: uuid, tool, input: {} }] : [], uuid })

test('a file changed again after he told them is news again', async ($, on) => {
  const log = stand(on), ui = await mod($); await changes($, 'a'); await heardOne($, ui)
  await ui.press({ key: 'back' }); expect(await words(ui)).toContain('all caught up')
  await changes($, 'a')
  expect(await words(ui)).toContain('1 change')
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  expect(log.asked).toHaveLength(2)
})

test('a file changed again before they pressed Show me stays on the pile', async ($, on) => {
  const log = stand(on), ui = await mod($); await changes($, 'a', 'b')
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  await changes($, 'a')
  await ui.press({ key: 'show' }); await settle(60); await ui.press({ key: 'back' })
  expect(await words(ui)).toContain('1 change')
  expect(log.asked).toHaveLength(1)
})

test('put off, he keeps the same story until Claude says or changes something more', async ($, on) => {
  const talk = [...TALK], log = stand(on, { talk }), ui = await mod($); await changes($, 'a')
  const later = async () => { await ui.press({ key: 'later' }); await ui.press({ key: 'catch-me-up' }); await settle(60) }
  await ui.press({ key: 'catch-me-up' }); await settle(60); await later()
  expect(log.asked).toHaveLength(1)
  talk.push(said('u3', '', 'mcp__catch__open'), said('u4', 'Catch is open on your right, and he has started on it.')); await later()
  expect(log.asked).toHaveLength(1)
  talk.push({ role: 'user', text: 'And is it live?', toolUses: [], uuid: 'u5' } as any, said('u6', 'Yes, it went live a minute ago and the first three logins worked.')); await later()
  expect(log.asked).toHaveLength(2)
  expect(log.paid).toHaveLength(1) // the same words again, so the same recording
  await changes($, 'a'); await later()
  expect(log.asked).toHaveLength(3)
})

test('asked in words with nothing on the pile, a new reply means a new story, and no new reply doesn\'t', async ($, on) => {
  const talk = [...TALK], log = stand(on, { talk }); await mod($)
  const ask = async () => { await $.command.run({ command: 'catch', args: 'catch me up' } as any); await settle(60) }
  await ask(); await ask()
  expect(log.asked).toHaveLength(1)
  talk.push({ role: 'user', text: 'Thanks. Fix the refund page too', toolUses: [], uuid: 'u3' } as any, said('u4', 'The refund page now shows the date each refund went out.')); await ask()
  expect(log.asked).toHaveLength(2)
})

test('in a long chat that was shortened, he starts again and doesn\'t replay the old story', async ($, on) => {
  const opt: any = {}, log = stand(on, opt), ui = await mod($); await changes($, 'a')
  await ui.press({ key: 'catch-me-up' }); await settle(60); await ui.press({ key: 'later' })
  opt.gone = true
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  expect(log.asked).toHaveLength(2)
})

test('he counts changes in the copy of a project Claude works in', async ($, on) => {
  stand(on); const ui = await mod($), copy = `${HOME}/shop/.claude/worktrees/new-login`
  await $.tool.call({ tool: 'Write', file_path: `${copy}/login.ts`, content: '' } as any); await settle()
  expect(await words(ui)).toContain('1 change')
  expect(isProject(copy, HOME)).toBe(true)
  expect(worthReading([`${copy}/login.ts`, `${copy}/.env`])).toEqual([`${copy}/login.ts`])
  expect(isCode(`${HOME}/shop/.next/login.ts`)).toBe(false)
})

test('the project the chat is open in counts wherever it is; nothing else there does', async ($, on) => {
  const docs = `${HOME}/Documents/GitHub/shop`, log = stand(on, { cwd: docs, find: `${docs}/login.ts\n` }), ui = await mod($)
  await $.tool.call({ tool: 'Bash', command: 'npm run fix' } as any); await settle()
  expect(await words(ui)).toContain('1 change')
  await $.command.run({ command: 'catch', args: 'how does the login work' } as any); await settle(60)
  expect(JSON.stringify(log.asked[0].prompt)).toContain(docs)
  expect(isProject(`${HOME}/Documents/taxes`, HOME, docs)).toBe(false)
  expect(isProject(`${HOME}/Documents`, HOME, `${HOME}/Documents`)).toBe(false)
  expect(isProject('/Volumes/Work/shop', HOME, '/Volumes/Work/shop')).toBe(true)
  expect(isProject('/Volumes/Work/shop', HOME)).toBe(false)
  expect(isProject('/Volumes/Work', HOME, '/Volumes/Work')).toBe(false)
  for (const own of ['/', '/Users', HOME]) expect([own, isProject(own, HOME, own)]).toEqual([own, false])
})

test('the folders a command names are found, however they are written', () => {
  const at = `${HOME}/My Projects/shop`, shop = `${HOME}/shop`, copy = `${shop}/.claude/worktrees/x`
  for (const c of [`cd "${at}" && ls`, `cd '${at}' && ls`, `cd ${at.replace(' ', '\\ ')} && ls`, `sed -i '' s/a/b/ "${at}/login.ts"`]) expect([c, foldersIn(c, HOME).includes(at)]).toEqual([c, true])
  expect(foldersIn(`bash -c 'cd ${shop} && ls' ; python3 -c "open('${HOME}/api/x.py')"`, HOME).sort()).toEqual([`${HOME}/api`, shop])
  for (const c of [`npx prettier --write "${shop}/src/**/*.ts"`, `npx prettier --write ${shop}/src/**/*.ts`, `rm '${shop}/src/old*.ts'`]) expect([c, foldersIn(c, HOME)]).toEqual([c, [`${shop}/src`]])
  expect(foldersIn(`bash -c "${shop}/build.sh --fast"`, HOME)).toEqual([shop])
  expect(foldersIn(`cp ${shop}/.env ${copy}/.env; cd ${copy} && ./gen`, HOME)).toEqual([shop, copy])
  expect(foldersIn(`cat ${shop}/a.ts ${shop}/src/b.ts`, HOME)).toEqual([shop])
})

test('a folder that isn\'t there is left out, and then the chat\'s own folder is checked', async ($, on) => {
  const gone = `${HOME}/old-shop`, log = stand(on, { cwd: `${HOME}/shop`, missing: [gone], find: `${HOME}/shop/a.ts\n` }), ui = await mod($)
  await $.tool.call({ tool: 'Bash', command: `rm -r ${gone} && npm run gen` } as any); await settle()
  expect(await words(ui)).toContain('1 change')
  const search = log.ran.find(a => a.includes('-mtime'))!
  expect(search).toContain(`${HOME}/shop`)
  expect(search).not.toContain(gone)
})

test('one edit noticed again by a slow command isn\'t news, or paid for, twice', async ($, on) => {
  const log = stand(on, { find: `${HOME}/shop/a.ts\n` }), ui = await mod($); await changes($, 'a'); await heardOne($, ui)
  await $.tool.call({ tool: 'Bash', command: `cd ${HOME}/shop && npm test` } as any); await settle()
  await ui.press({ key: 'back' })
  expect(await words(ui)).toContain('all caught up')
  log.changed[`${HOME}/shop/a.ts`] = 99
  await $.tool.call({ tool: 'Bash', command: `cd ${HOME}/shop && npm run fix` } as any); await settle()
  expect(await words(ui)).toContain('1 change')
})

test('what Claude says after opening Catch still counts, unless it\'s only about opening him', async ($, on) => {
  const talk = [...TALK] as any[], log = stand(on, { talk }); await mod($)
  /** He wrote a new one, rather than showing the one he had. */
  const ask = async () => { const had = log.asked.length; await $.command.run({ command: 'catch', args: 'catch me up' } as any); await settle(60); return log.asked.length > had }
  expect(await ask()).toBe(true)
  // The call can sit in the very message he was last caught up to.
  talk.push(said('u3', `${LAST} The refund page is next, and after that the emails people get when a refund goes out. ${'I checked it on a slow phone too. '.repeat(5)}`, 'mcp__catch__open')); expect(await ask()).toBe(true)
  talk.push(said('u4', 'Catch is open on the right of this chat and has started on it.')); expect(await ask()).toBe(false)
  talk.push(said('u5', 'He\'s on your right, with a story ready.')); expect(await ask()).toBe(false)
  talk.push(said('u6', '', 'mcp__catch__open'), said('u7', `Done. ${LAST} Catch is open too.`)); expect(await ask()).toBe(true)
  talk.push({ role: 'user', text: '<task-notification>done</task-notification>', toolUses: [], uuid: 'u8' }, said('u9', `Live for everyone. ${LAST}`)); expect(await ask()).toBe(true)
  expect(await ask()).toBe(false)
  // However short it is.
  talk.push({ role: 'user', text: 'is it live?', toolUses: [], uuid: 'u10' }, said('u11', 'It\'s live now.')); expect(await ask()).toBe(true)
})

test('a folder of keys stays shut, even when this chat has been in it', async ($, on) => {
  const read = { calls: [{ type: 'tool_use', id: 't1', name: 'read', input: { path: `${HOME}/app/secrets/stripe.json` } }] }
  const log = stand(on, { replies: [read, 'NOT FOUND'], find: '' }); await mod($)
  await $.tool.call({ tool: 'Bash', command: `cat ${HOME}/app/secrets/stripe.json` } as any); await settle()
  await $.command.run({ command: 'catch', args: 'how do payments work' } as any); await settle(60)
  expect(JSON.stringify(log.asked[0].prompt)).not.toContain('app/secrets')
  expect(JSON.stringify(log.asked.at(-1).prompt)).toContain('off limits')
})

test('a folder of keys inside a project he may read stays shut too', async ($, on) => {
  const read = { calls: [{ type: 'tool_use', id: 't1', name: 'read', input: { path: `${HOME}/app/secrets/stripe.json` } }] }
  const log = stand(on, { replies: [read, 'NOT FOUND'], find: '' }); await mod($)
  await $.tool.call({ tool: 'Bash', command: `ls ${HOME}/app` } as any); await settle()
  await $.command.run({ command: 'catch', args: 'how do payments work' } as any); await settle(60)
  expect(JSON.stringify(log.asked[0].prompt)).toContain(`${HOME}/app (`)
  expect(JSON.stringify(log.asked.at(-1).prompt)).toContain('off limits')
})

test('proof is found in any language, and made-up proof isn\'t', () => {
  const kept = (proof: string, material: string) => check({ title: 'x', parts: [part('It works.', proof)] } as any, material).story.parts.length
  expect(kept('вход теперь ждёт десять секунд', 'Готово: вход теперь ждёт десять секунд, потом повторяет.')).toBe(1)
  expect(kept('लॉगिन अब दस सेकंड रुकता है', 'हो गया। लॉगिन अब दस सेकंड रुकता है।')).toBe(1)
  expect(kept('ログインは十秒待ちます', '直しました。ログインは十秒待ちます。')).toBe(1)
  expect(kept('вход теперь работает мгновенно', 'Готово: вход теперь ждёт десять секунд.')).toBe(0)
  expect(kept('ログインは速くなりました', '直しました。ログインは十秒待ちます。')).toBe(0)
  expect(kept('クレジットカード', 'クレジットカードは使えません。')).toBe(0)
})

test('"/catch catch-up" is an ask, not a bad code', async ($, on) => {
  const log = stand(on); await mod($)
  expect((await $.command.run({ command: 'catch', args: 'catch-up' } as any) as any).text).toContain('on your right'); await settle(60)
  expect(log.asked).toHaveLength(1)
  for (const args of ['code', 'code catch-short', 'catch-abcdefghj', 'catch-ab2']) expect([args, (await $.command.run({ command: 'catch', args } as any) as any).text]).toEqual([args, 'That isn\'t a whole invite code. Copy all of it and try again.'])
})

test('picking the Mac\'s voice doesn\'t say his own voice failed', async ($, on) => {
  stand(on, { voice: 'stuck' }); const ui = await mod($); await changes($, 'a')
  await ui.press({ key: 'catch-me-up' }); await settle(60); await ui.press({ key: 'mac' }); await settle(60)
  expect(await words(ui)).toContain('The Mac reads this one.')
  expect(await words(ui)).not.toContain('didn\'t come through')
})

// What the Claude app puts back when it starts again: only what was written with `lasts`. The screen he was on isn't.
function restored(on: any, kept: Record<string, any>) {
  const written = new Set<string>()
  on('state.set', (_: unknown, e: any, next: any) => { written.add(e.key); return next(e) })
  // Version 0, because the test's own engine has never seen a write to it and checks the first one against that.
  on('state.get', (_: unknown, e: any, next: any) => (e.key in kept && !written.has(e.key) ? { value: { value: kept[e.key], version: 0 } } : next(e)))
}
const KEPT = {
  pile: { shape: 'pile-1', value: { files: [`${HOME}/a.ts`], isNew: false, upTo: null } },
  told: { shape: 'told-1', value: { ...GOOD, voice: 'catch', covers: { files: [`${HOME}/a.ts`], upTo: 'u2' } } },
}
const PAID = { at: 1, lines: Object.fromEntries(['The app waits ten seconds for Google.', 'Then it opens a new connection.'].map(l => [l, btoa(l)])) }

test('after a restart, "Catch me up" is the story he had, in his voice, and nothing is paid', async ($, on) => {
  const log = stand(on); restored(on, KEPT); log.stored['clips:me'] = structuredClone(PAID)
  const ui = await mod($)
  expect(await words(ui)).toContain('1 change')
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  expect(await words(ui)).toContain('Ready')
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.by).toEqual(['his', 'his'])
  expect(log.asked).toHaveLength(0)
  expect(log.paid).toHaveLength(0)
  await ui.press({ key: 'back' }); await settle()
  expect(await words(ui)).toContain('all caught up')
})

test('a story whose recording is gone is read by the Mac, not paid for again', async ($, on) => {
  const log = stand(on); restored(on, KEPT); const ui = await mod($)
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  expect(await words(ui)).toContain('the Mac reads this one')
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.by).toEqual(['mac', 'mac'])
  expect(log.paid).toHaveLength(0)
})

test('after a restart, just "open Catch" shows the story he had; once heard, he asks', async ($, on) => {
  const log = stand(on); restored(on, KEPT); log.stored['clips:me'] = structuredClone(PAID)
  const ui = await mod($)
  expect((await ($ as any).tool.run({ tool: 'mcp__catch__open' })).result).toContain('with a story ready to play')
  await settle(); expect(await words(ui)).toContain('Ready')
  await ui.press({ key: 'show' }); await settle(60)
  expect((await ($ as any).tool.run({ tool: 'mcp__catch__open' })).result).toContain('asking what to explain')
  expect(log.asked).toHaveLength(0)
  expect(log.paid).toHaveLength(0)
})

test('made by a tap, then the app closed before another message: still his, and nothing is paid', async ($, on) => {
  // Only what reached the disk comes back. The chat itself saved the pile, but not the story.
  const log = stand(on); restored(on, { pile: KEPT.pile }); log.stored['clips:me'] = structuredClone(PAID)
  log.stored['last:me'] = { shape: 'told-1', story: KEPT.told.value }
  const ui = await mod($)
  await ui.press({ key: 'catch-me-up' }); await settle(60)
  await ui.press({ key: 'show' }); await settle(60)
  expect(log.by).toEqual(['his', 'his'])
  expect(log.asked).toHaveLength(0)
  expect(log.paid).toHaveLength(0)
  expect(log.stored['last:me'].story.isHeard).toBe(true)
})

test('a story is on disk the moment it is made, and never shows in another chat', async ($, on) => {
  const log = stand(on), ui = await mod($)
  log.stored['last:another'] = { shape: 'told-1', story: KEPT.told.value }
  await start($)
  expect((await ($ as any).tool.run({ tool: 'mcp__catch__open' })).result).toContain('asking what to explain')
  await settle(); await ui.press({ key: 'yes' }); await settle(60)
  expect(log.stored['last:me'].story.voice).toBe('catch')
  expect(log.stored['last:another'].story).toEqual(KEPT.told.value)
})

test('two chats: each keeps its own story, recording and open panel', async ($, on) => {
  const opt: any = { id: 'one' }, log = stand(on, opt), ui = await mod($)
  await callAndSay($, ui)
  await ui.press({ key: 'show' }); await settle(60)
  opt.id = 'two'; await callAndSay($, ui)
  expect(Object.keys(log.stored).filter(k => k.includes(':')).sort()).toEqual(['clips:one', 'last:one', 'last:two', 'open:one', 'open:two'])
  expect(log.stored['last:one'].story.isHeard).toBe(true)
  expect(log.stored['last:two'].story.isHeard).toBeUndefined()
})

test('recordings of old chats make room, and this one is always kept', async ($, on) => {
  const log = stand(on), big = 'x'.repeat(600_000)
  for (let k = 0; k < 6; k++) log.stored[`clips:old${k}`] = { at: k, lines: { a: big } }
  const ui = await mod($); await callAndSay($, ui)
  expect(Object.keys(log.stored).filter(k => k.startsWith('clips:')).sort()).toEqual(['clips:me', 'clips:old2', 'clips:old3', 'clips:old4', 'clips:old5'])
  for (let k = 0; k < 100; k++) log.stored[`last:gone${k}`] = { shape: 'told-1', story: null }
  await start($)
  expect(Object.keys(log.stored).filter(k => /^(open|last):gone/.test(k))).toHaveLength(80)
  expect(log.stored['last:me']).toBeDefined()
})

test('starting with nothing kept writes no empty story over one that comes back late', async ($, on) => {
  const writes: any[] = []
  on('state.set', (_: unknown, e: any, next: any) => { if (e.key === 'told') writes.push(e); return next(e) })
  stand(on); await start($)
  expect(writes).toHaveLength(0)
})

// Not a check: saves every screen's real tree, so test/screens.mjs can draw them to look at.
test('screens', async ($, on) => {
  const log = stand(on, { hold: true }), ui = await mod($); await changes($, ...'abcdefg')
  const save = async (name: string) => console.log(`TREE ${name} ${JSON.stringify(await ui.drawn())}`)
  await save('idle')
  await ui.press({ key: 'something' }); await settle(); await save('ask')
  await ui.press({ key: 'yes' }); await settle(); await save('ready')
  await ui.press({ key: 'show' }); await settle(); await save('tell')
  await ui.press({ key: 'stop' }); await settle(); await save('more')
  await ui.press({ key: 'back' }); await settle()
  expect(log.spoken).toHaveLength(1)
})
test('screens, the rest', async ($, on) => {
  stand(on, { replies: [MADE_UP], muted: true }); const ui = await mod($)
  const save = async (name: string) => console.log(`TREE ${name} ${JSON.stringify(await ui.drawn())}`)
  await save('clear')
  await ui.press({ key: 'something' }); await settle(); await ui.press({ key: 'yes' }); await settle(); await save('failed')
})
