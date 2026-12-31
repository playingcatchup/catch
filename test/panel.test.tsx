import { expect, test } from 'claude-code/testing'

import { isSecret } from '../hooks/changes'
import { aloud, codeIn } from '../hooks/voice'
import { HOME, MENU, LAST, GOOD, MADE_UP, CODE, stand, settle, start, words, mod, changes, callAndSay, said } from './stand'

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

test('on neither Mac nor Windows: he says so, and does nothing else', async ($, on) => {
  const log = stand(on, { platform: 'wsl' }); await start($)
  expect((await $.command.run({ command: 'catch', args: '' } as any) as any).text).toContain('only works on Mac and Windows')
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
