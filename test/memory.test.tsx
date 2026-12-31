import { expect, test } from 'claude-code/testing'

import { foldersIn, isCode, isProject, worthReading } from '../hooks/changes'
import { check } from '../hooks/story'
import { HOME, LAST, TALK, part, MADE_UP, stand, settle, start, words, mod, changes, callAndSay, heardOne, said, restored, KEPT, PAID } from './stand'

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
  expect(worthReading([`${copy}/login.ts`, `${copy}/.env`], HOME)).toEqual([`${copy}/login.ts`])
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
