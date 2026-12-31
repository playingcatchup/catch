import { expect, test } from 'claude-code/testing'

import { foldersIn, isProject, worthReading } from '../hooks/changes'
import { search } from '../hooks/dig'
import { tidy, tidyCommand } from '../hooks/paths'
import { callAndSay, CODE, GOOD, LAST, mod, settle, stand, words } from './stand'

const WIN = 'C:/Users/Someone'
/** A Windows computer: files, one held PowerShell, and Windows' own spelling of everything. `sound` is what its player answers. */
function windows(on: any, opt: Parameters<typeof stand>[1] & { files?: Record<string, string>; sound?: 'broken' | 'silent' | 'held' } = {}) {
  const files: Record<string, string> = { [`${WIN}/shop/.git/HEAD`]: '', [`${WIN}/shop/login.ts`]: `const a = 1\n// ${LAST}\n`, [`${WIN}/shop/.env`]: 'login KEY=abc', [`${WIN}/shop/api-keys.ts`]: 'login KEY=abc', [`${WIN}/notes/a.md`]: 'login notes', [`${WIN}/Documents/taxes/login.ts`]: 'login private', [`${WIN}/AppData/x/login.ts`]: 'login private', ...opt.files }
  const at: Record<string, number> = {}, touched: string[] = [], told: string[] = [], real = (p: string) => p.replace(/^.*(?=[A-Za-z]:[\\/])/, '').replace(/\\/g, '/').replace(/\/$/, '')
  const kindOf = (p: string) => { const low = p.toLowerCase(), file = Object.keys(files).find(f => f.toLowerCase() === low), under = Object.keys(files).find(f => f.toLowerCase().startsWith(`${low}/`)); return file ? { path: file, kind: 'file' } : under ? { path: under.slice(0, p.length), kind: 'dir' } : undefined }
  let holds = 0, closed = 0, answers: any[] = [], waiting: ((v: any) => void) | undefined
  const answer = (piece: any) => { if (waiting) { waiting({ value: piece }); waiting = undefined } else answers.push(piece) }
  on('env.get', (_: unknown, e: any) => ({ value: ({ USERPROFILE: 'c:\\Users\\Someone', SystemRoot: 'C:\\Windows' } as any)[e.name] }))
  on('fs.list', (_: unknown, e: any) => {
    const dir = real(e.path), names = new Map<string, any>()
    for (const f of Object.keys(files)) if (f.startsWith(`${dir}/`)) { const [name, ...rest] = f.slice(dir.length + 1).split('/'); names.set(name!, { name, kind: rest.length ? 'dir' : 'file', size: rest.length ? 0 : files[f]!.length, mtimeMs: rest.length ? 0 : (at[f] ?? 1) * 1000, isLink: false }) }
    return { value: [...names.values()] }
  })
  on('fs.stat', (_: unknown, e: any) => {
    touched.push(e.path); const it = kindOf(real(e.path))
    if (!it) throw new Error('ENOENT')
    return { value: { kind: it.kind, size: 1, mtimeMs: (at[it.path] ?? 1) * 1000, isLink: false, realPath: it.path.replace(/\//g, '\\'), version: 1 } }
  })
  const log = stand(on, { cwd: 'C:\\Users\\Someone', ...opt, platform: 'windows', files } as any)
  on('process.open', (_: unknown, e: any) => { log.ran.push(e.argv); holds++; answers = []; waiting = undefined; return { value: { token: `t${holds}` } } })
  on('process.send', (_: unknown, e: any) => {
    const [what, rest] = e.text.trimEnd().split(/ (.*)/s); told.push(what)
    if (what === 'try') return answer(opt.sound ? (opt.sound === 'held' ? { stream: 'stdout', text: 'done\r\n' } : { stream: 'stdout', text: 'failed: no speakers in C:\\Users\\Someone Else\\My Projects\\shop\\a.ts\r\n' }) : { stream: 'stdout', text: 'done\r\n' }), { value: undefined }
    if (what === 'play') { log.spoken.push(atob(rest)); log.by.push('his') } else if (opt.sound !== 'silent') { log.spoken.push(rest); log.by.push('pc') }
    if (opt.sound === 'silent') answer({ stream: 'stdout', text: 'failed: no speakers\r\n' })
    // In two pieces, as a pipe may well hand it over.
    else if (opt.sound !== 'held') { answer({ stream: 'stdout', text: 'do' }); answer({ stream: 'stdout', text: 'ne\r\n' }) }
    return { value: undefined }
  })
  on('process.read', () => (answers.length ? { value: answers.shift() } : new Promise(ok => { waiting = ok })))
  on('process.close', () => { closed++; answer({ exit: { code: null } }); return { value: undefined } })
  return Object.assign(log, { at, files, touched, told, open: () => holds - closed })
}

test('Windows: one place is spelled one way, and nowhere else is let in', () => {
  for (const p of ['C:\\Users\\Someone\\shop', 'c:\\users\\someone\\shop', '\\\\?\\C:\\Users\\Someone\\shop', '/c/Users/Someone/shop', 'C:/Users//Someone\\\\shop']) expect([p, tidy(p, WIN)]).toEqual([p, `${WIN}/shop`])
  expect(tidy('d:\\', WIN)).toBe('D:/')
  expect(tidy('C:\\Users\\Someone-Else\\x', WIN)).toBe('C:/Users/Someone-Else/x')
  expect(isProject(tidy('\\\\server\\share\\shop'), WIN, tidy('\\\\server\\share\\shop'))).toBe(false)
  for (const p of ['Documents/taxes', 'documents/taxes', 'AppData/Roaming/x', 'OneDrive/x', 'OneDrive - Work/Desktop/x', 'Saved Games/x', '.ssh/x']) expect([p, isProject(`${WIN}/${p}`, WIN)]).toEqual([p, false])
  for (const p of ['shop', 'source/repos/shop']) expect([p, isProject(`${WIN}/${p}`, WIN)]).toEqual([p, true])
  for (const p of [`${WIN}/Documents/GitHub/shop`, `${WIN}/OneDrive/Documents/shop`, `${WIN}/OneDrive/shop`, `${WIN}/OneDrive - Work/shop/src`, 'D:/shop']) expect([p, isProject(p, WIN, p)]).toEqual([p, true])
  for (const p of ['D:/', 'C:/', 'C:/Users', WIN, `${WIN}/Documents`, `${WIN}/OneDrive`, `${WIN}/OneDrive/Documents`]) expect([p, isProject(p.replace(/\/$/, ''), WIN, p.replace(/\/$/, ''))]).toEqual([p, false])
  expect(worthReading([`${WIN}/shop/a.ts`, 'D:/shop/secrets/x.ts', 'D:/shop/b.cs', `${WIN}/shop/.env.ts`], WIN)).toEqual([`${WIN}/shop/a.ts`, 'D:/shop/b.cs'])
})

test('Windows: the folders a command names are found, from PowerShell and from Git Bash', () => {
  const shop = `${WIN}/shop`, spaced = `${WIN}/My Projects/shop`, at = (c: string, own = '') => foldersIn(tidyCommand(c, WIN), WIN, own)
  for (const c of ['cd C:\\Users\\Someone\\shop; npm test', 'cd "c:\\users\\someone\\shop"', 'cd /c/Users/Someone/shop && npm test', 'cd ~/shop && ls', 'cd ~\\shop', 'cd $HOME/shop', 'cd "$HOME/shop"', 'cd $env:USERPROFILE\\shop', 'cd "${env:USERPROFILE}\\shop"', 'cd %USERPROFILE%\\shop', 'python -c "open(\'C:\\\\Users\\\\Someone\\\\shop\\\\a.py\')"', 'Set-Content -Path C:\\Users\\Someone\\shop\\a.ts -Value 1', 'npx prettier --write "C:\\Users\\Someone\\shop\\**\\*.ts"']) expect([c, at(c)]).toEqual([c, [shop]])
  for (const c of ['cd "C:\\Users\\Someone\\My Projects\\shop"', "cd 'C:\\Users\\Someone\\My Projects\\shop'", 'cd ~/My\\ Projects/shop']) expect([c, at(c).includes(spaced)]).toEqual([c, true])
  expect(at('cd D:\\work\\shop; ls', 'D:/work/shop')).toEqual(['D:/work/shop'])
  for (const c of ['type \\\\server\\share\\x.ts', 'cd D:\\other', 'curl https://x.test/a.ts', 'dir C:\\Windows\\System32', 'cd C:\\Users\\Someone\\Documents\\taxes']) expect([c, at(c)]).toEqual([c, []])
  const named = 'C:/Users/Ann O. (Work)'
  expect(foldersIn(tidyCommand('cd "C:\\Users\\Ann O. (Work)\\shop"; ls', named), named)).toEqual([`${named}/shop`])
})

test('Windows: he counts what Claude writes, by hand or from either shell, once each', async ($, on) => {
  const log = windows(on), ui = await mod($), write = (path: string) => { log.files[path] = 'x'; log.at[path] = Date.now() / 1000 + 5 }
  write(`${WIN}/shop/new.ts`)
  await $.tool.call({ tool: 'Write', file_path: 'c:\\users\\someone\\shop\\new.ts', content: '' } as any); await settle()
  expect(await words(ui)).toContain('1 change')
  write(`${WIN}/shop/Program.cs`)
  await $.tool.call({ tool: 'PowerShell', command: 'cd C:\\Users\\Someone\\shop; dotnet format' } as any); await settle(60)
  expect(await words(ui)).toContain('2 changes')
  write(`${WIN}/shop/src/deep.py`); write(`${WIN}/shop/node_modules/x.js`); write(`${WIN}/shop/.next/y.js`)
  for (const no of ['.env', 'README.md', 'obj/Debug/made.cs', 'bin/Debug/net9/shop.deps.json', 'bin/Debug/shop.dll', 'venv/Lib/site-packages/pip/x.py']) write(`${WIN}/shop/${no}`)
  await $.tool.call({ tool: 'Bash', command: 'cd /c/Users/Someone/shop && ./gen' } as any); await settle(60)
  expect(await words(ui)).toContain('3 changes')
  expect(log.ran).toEqual([])
})

test('Windows: asked about old code, he finds it himself, and no spelling opens a file of keys', async ($, on) => {
  const read = (path: string) => ({ type: 'tool_use', id: path, name: 'read', input: { path } })
  const bad = ['C:\\Users\\Someone\\shop\\.env', 'c:/users/someone/SHOP/.ENV', '/c/Users/Someone/shop/api-keys.ts', `${WIN}/Documents/taxes/login.ts`, `${WIN}/shop/../Documents/taxes/login.ts`, '\\\\server\\share\\login.ts', '//server/share/login.ts', '\\\\?\\UNC\\server\\share\\login.ts', '\\\\.\\pipe\\x']
  const log = windows(on, { replies: [{ calls: [{ type: 'tool_use', id: 'f', name: 'find', input: { folder: 'everywhere', words: ['login', 'google'] } }] }, { calls: [read('C:\\Users\\Someone\\shop\\login.ts'), ...bad.map(read)] }, 'FOUND', GOOD] }), ui = await mod($)
  await $.command.run({ command: 'catch', args: 'how does login work' } as any); await settle(120)
  const said = JSON.stringify(log.asked)
  expect(said).toContain(`${WIN}/shop (`)
  expect(said).toContain('login.ts\\n  2: ')
  expect(said).not.toContain('KEY=abc')
  expect(said).not.toContain('private')
  expect(said.split('off limits').length - 1).toBeGreaterThanOrEqual(bad.length)
  expect(log.touched.filter(p => /server|pipe/.test(p))).toEqual([])
  expect(log.asked.at(-1).prompt).toContain('From shop, a version last changed on 9 December:')
  expect(log.ran.find(a => a[0] === 'git')).toBeDefined()
  expect(await words(ui)).toContain('Ready')
})

test('Windows: his own voice, through one player that is closed at the end', async ($, on) => {
  const log = windows(on), ui = await mod($)
  await callAndSay($, ui)
  expect(await words(ui)).toContain('Ready')
  expect([log.told, log.paid.length, log.open()]).toEqual([['try'], 1, 0])
  await ui.press({ key: 'show' }); await settle(80)
  expect(log.by).toEqual(['his', 'his'])
  expect(log.ran.filter(a => a[0]!.endsWith('powershell.exe'))).toHaveLength(2)
  expect(log.open()).toBe(0)
  expect(await words(ui)).toContain('Anything else?')
  for (const a of log.ran.filter(a => a[0]!.endsWith('powershell.exe'))) expect(a.join(' ')).not.toContain('"')
})

test('Windows: if his voice can\'t play there, nothing is paid for and the PC reads it', async ($, on) => {
  const log = windows(on, { sound: 'broken' }), ui = await mod($)
  await callAndSay($, ui)
  expect(log.paid).toEqual([])
  expect(await words(ui)).toContain('I can\'t play my own voice here, so your PC reads this one.')
  expect(await words(ui)).not.toContain('Mac')
  await ui.press({ key: 'show' }); await settle(80)
  expect([log.by, log.open()]).toEqual([['pc', 'pc'], 0])
})

test('Windows: with no sound at all, the words are on the screen and he finishes', async ($, on) => {
  const log = windows(on, { sound: 'silent' }), ui = await mod($)
  await callAndSay($, ui); await ui.press({ key: 'show' }); await settle(80)
  expect([log.spoken, log.paid.length, log.open()]).toEqual([[], 0, 0])
  expect(log.slept.filter(ms => ms > 1000).length).toBeGreaterThanOrEqual(2)
  expect(await words(ui)).toContain('Anything else?')
})

test('Windows: Stop cuts him off mid-word, and nothing is left running', async ($, on) => {
  const log = windows(on, { sound: 'held' }), ui = await mod($)
  await callAndSay($, ui); await ui.press({ key: 'show' }); await settle(60)
  expect([log.spoken.length, log.open()]).toEqual([1, 1])
  await ui.press({ key: 'stop' }); await settle(60)
  expect([log.spoken.length, log.open()]).toEqual([1, 0])
  expect(await words(ui)).toContain('Anything else?')
})

test('Windows: "/catch check" says how he is, and never where or what they work on', async ($, on) => {
  windows(on, { sound: 'broken' }); await mod($)
  const { text } = await $.command.run({ command: 'catch', args: 'check' } as any) as any
  expect(text).toContain('windows')
  expect(text).toContain('Sound: failed: no speakers in a folder')
  expect(text).toContain('Invite: saved')
  for (const no of ['Someone', 'Else', 'Projects', 'shop']) expect(text).not.toContain(no)
  expect(text).not.toContain(CODE)
})

test('Windows: a project named like one of Windows\' own folders is still found', async ($, on) => {
  const log = windows(on, { files: { [`${WIN}/source/repos/contacts/.git/HEAD`]: '', [`${WIN}/source/repos/contacts/sync.ts`]: 'zebra', [`${WIN}/Contacts/x/.git/HEAD`]: '' }, replies: ['NOT FOUND'] }); await mod($)
  await $.command.run({ command: 'catch', args: 'how does contacts sync work' } as any); await settle(120)
  const said = JSON.stringify(log.asked)
  expect(said).toContain(`${WIN}/source/repos/contacts (`)
  expect(said).not.toContain(`${WIN}/Contacts/x`)
})

test('Windows: git never runs from the project, where a program with its name could sit', async ($, on) => {
  const log = windows(on, { replies: [{ calls: [{ type: 'tool_use', id: 'r', name: 'read', input: { path: `${WIN}/shop/login.ts` } }] }, 'FOUND', GOOD] }); await mod($)
  await $.command.run({ command: 'catch', args: 'how does login work' } as any); await settle(120)
  expect(log.gitFrom).toEqual(['C:\\Windows'])
})

test('Windows: a search that runs out of time says where it hasn\'t looked', async () => {
  expect(await search({} as any, [`${WIN}/a`, `${WIN}/b`], ['zebra'], WIN, 0)).toMatch(/so far[^]*Time ran out[^]*\/a\n[^]*\/b$/)
})
