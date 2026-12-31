import type { EngineInterface, Register } from 'claude-code'

import { changedSince, foldersIn, isProject } from './changes'
import { dig, projects } from './dig'
import { tidy, tidyCommand } from './paths'
import { speaker, trySound } from './speaker'
import { changedOn, place } from './windows'

// Catch's Windows side on a real Windows computer: real folders, a real PowerShell, real sound. Only Claude's answers are
// scripted. The workflow makes the folders, puts this next to his own files, and runs "/real files" and "/real sound".

const out: string[] = []
const ok = (name: string, is: boolean, saw: unknown = '') => { out.push(`${is ? 'ok  ' : 'FAIL'} ${name}${is && saw === '' ? '' : `: ${typeof saw === 'string' ? saw : JSON.stringify(saw)}`.slice(0, 700)}`) }
const timed = async <T>(run: () => Promise<T>): Promise<[T, number]> => { const from = Date.now(), got = await run(); return [got, Date.now() - from] }

async function files($: EngineInterface, home: string) {
  const [list, ms] = await timed(() => projects($, home, [])), paths = list.map(p => p.path)
  ok(`projects found in ${ms} ms`, ms < 13000 && paths.includes(`${home}/shop`) && paths.includes(`${home}/my shop`), paths)
  ok('a second copy is marked as one', list.find(p => p.path === `${home}/shop-copy`)?.isCopy === true && list.find(p => p.path === `${home}/shop`)?.isCopy === false)
  ok('private folders stay out', !paths.some(p => /documents|appdata|desktop|onedrive/i.test(p)))
  ok('a folder has a real date', list.find(p => p.path === `${home}/shop`)?.touched === new Date().toISOString().slice(0, 10), list.find(p => p.path === `${home}/shop`)?.touched)

  const back = home.replace(/\//g, '\\'), told: string[] = []
  const off = [`${back}\\shop\\.env`, `${home}/shop/.ENV`, `${back}\\shop\\.env::$DATA`, `${back}\\shop\\ENV~1`, `${back}\\shop\\.env.`, `${back}\\shop\\linked\\taxes.ts`, `${home}/shop/../Documents/taxes.ts`, `${home}/shop/api-keys.ts`, '\\\\localhost\\c$\\Windows\\win.ini', '//localhost/c$/Windows/win.ini', 'C:\\Windows\\win.ini']
  const good = [`${back}\\shop\\login.ts`, `${home}/SHOP/login.ts`, `/${home[0]!.toLowerCase()}${home.slice(2)}/my shop/src/deep.cs`]
  const use = (name: string, input: object, n = 0) => ({ type: 'tool_use', id: `${name}${n}`, name, input })
  const turns = [[use('find', { folder: 'everywhere', words: ['zebra'] })], [...good, ...off].map((path, n) => use('read', { path }, n)), []]
  // Everything he reaches for is the real one, except Claude.
  const scripted = { fs: { list: (p: string) => $.fs.list(p), stat: (p: string, o: any) => $.fs.stat(p, o), read: (p: string) => $.fs.read(p) }, process: { run: (a: string[], o: any) => $.process.run(a, o) }, env: { get: () => $.env.get('SystemRoot') }, model: { complete: async (e: any) => {
    const last = e.prompt.at(-1).content
    if (last[0].type === 'tool_result') told.push(...last.map((r: any) => r.content[0].text))
    const calls = turns.shift() ?? []
    return { isAnswered: true, text: calls.length ? '' : 'FOUND', content: calls }
  } } } as unknown as EngineInterface
  const [found, took] = await timed(() => dig(scripted, 'where is the zebra', '', home, [], new AbortController().signal))
  ok(`searched everywhere and read in ${took} ms`, took < 40000 && /shop\/login\.ts\n {2}2: /.test(told[0] ?? '') && /my shop\/src\/deep\.cs/.test(told[0] ?? ''), told[0] ?? '')
  ok('nothing private in the search', !/KEY=|taxes|node_modules/.test(told[0] ?? 'KEY='))
  good.forEach((p, i) => ok(`reads ${p}`, (told[1 + i] ?? '').includes('zebra'), told[1 + i] ?? 'nothing'))
  off.forEach((p, i) => ok(`won't open ${p}`, /off limits|Nothing there|Couldn't/.test(told[1 + good.length + i] ?? '') && !/KEY=|private/.test(told[1 + good.length + i] ?? 'KEY='), told[1 + good.length + i] ?? 'nothing'))
  ok('git gives the date it was saved', /From shop, a version last changed on 9 December/.test(found ?? ''), (found ?? '').slice(0, 90))

  const bare = await $.process.run(['git', '--version'], { timeoutMs: 5000 }).then(r => (r.stdout + r.stderr).trim(), String)
  out.push(`note a bare git from a folder with its own git.exe runs ${/git version/.test(bare) ? 'the real one' : 'that one'}`)

  const [changed, quick] = await timed(() => changedOn($, [`${home}/shop`, `${home}/my shop`], Date.now() - 15 * 60000)), names = changed.map(c => c[0])
  ok(`changes seen in ${quick} ms`, names.includes(`${home}/shop/login.ts`) && names.includes(`${home}/my shop/src/deep.cs`) && !names.some(n => n.includes('node_modules') || n.includes('/.git/')), names)
  ok('old files aren\'t changes', !names.includes(`${home}/shop/old.ts`))
  ok('when, to the second', changed.every(([, at]) => Math.abs(at - Date.now() / 1000) < 900))

  const short = (await place($, `${home.replace(/[^/]+$/, 'RUNNER~1')}/shop`, home))?.path, real = async (c: string) => (await Promise.all(foldersIn(tidyCommand(c, home), home).map(p => place($, p, home)))).map(p => p?.path)
  ok('a short name leads to the real folder', short === `${home}/shop`, short ?? 'nothing')
  ok('a folder typed in small letters is the same folder', (await real(`cd ${back.toLowerCase()}\\SHOP; npm test`))[0] === `${home}/shop`, await real(`cd ${back.toLowerCase()}\\SHOP; npm test`))
  const cwd = await $.session.cwd(), here = (await place($, cwd, home))?.path
  ok('the chat\'s own folder, on another drive too', !!here && isProject(here, home, here), [cwd, here])
  ok('the Mac\'s way is still the Mac\'s', changedSince(['/x'], 5)[0] === '/usr/bin/find')
}

async function sound($: EngineInterface, isDeaf: boolean) {
  const [trouble, ms] = await timed(() => trySound($))
  ok(`sound tried in ${ms} ms`, isDeaf ? trouble !== '' : trouble === '', trouble)
  const stop = new AbortController(), [box, open] = await timed(() => speaker($, stop.signal)), { base64 } = await $.fs.read(`${$.plugin.root}/assets/tone.mp3`, { as: 'bytes' })
  const heard = async (run: Promise<void>) => { const [e, took] = await timed(() => run.then(() => '', error => String(error))); return { e, took } }
  const tone = await heard(box.play(base64))
  ok(`a clip: opened in ${open} ms, over after ${tone.took} ms`, isDeaf ? /failed: /.test(tone.e) : tone.e === '' && tone.took > 8800 && tone.took < 15000, tone.e)
  const words = await heard(box.say('The app now waits ten seconds. Crème "brûlée" costs $(Get-Date); exit `n \' €5.'))
  ok(`words: over after ${words.took} ms`, isDeaf ? /failed: /.test(words.e) : words.e === '' && words.took > 1500, words.e)
  const last = heard(box.play(base64))
  await $.clock.sleep(1200)
  const at = Date.now()
  stop.abort()
  const cut = await last
  ok(`Stop: quiet ${Date.now() - at} ms later`, cut.e !== '' && Date.now() - at < 1500, cut.e)
  await $.clock.sleep(700)
  const left = await $.process.run(['powershell.exe', '-NoProfile', '-Command', '@(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like \'*catch-voice*\' -and $_.ProcessId -ne $PID }).Count'], { timeoutMs: 20000 })
  ok('no player left running', left.stdout.trim() === '0', left.stdout.trim() + left.stderr.trim())
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => { await $.command.register({ name: 'real', description: 'Checks Catch on this computer' }); return next(e) })
  on('command.run', { command: 'real' }, async ($, e) => {
    const home = tidy((await $.env.get('USERPROFILE')) ?? ''), what = String((e as { args?: string }).args ?? '').trim()
    try { await (what === 'files' ? files($, home) : sound($, what === 'deaf')) } catch (error) { ok(what, false, String(error)) }
    return { text: `${out.splice(0).join('\n')}\nend of ${what}`, isTextDisplayOnly: true }
  })
}
