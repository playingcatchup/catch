import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Pile, Screen, Story, Told } from '../types'
import { ART, face, idle, peek, work } from './catch'
import type { Art, Pose } from './catch'
import { CATCH_UP, isAboutCatch, isSaid, lately, changedSince, foldersIn, isCode, isProject, newWork, readChanged, WHEN, worthReading } from './changes'
import type { Changed } from './changes'
import { dig, DUG, why } from './dig'
import { tidy, tidyCommand } from './paths'
import { speaker, trySound } from './speaker'
import type { Speaker } from './speaker'
import { ask, check, draw, RULES, SCHEMA } from './story'
import { clip, codeIn, join, own, voiced } from './voice'
import { changedOn, place } from './windows'

// Catch in the right panel. He sits there with no assignment while changes pile up, and he can be called: right-click
// anything, or open him and he asks "This one?".
// He never shows a page of text or a list, never makes a sound before a tap, and closing the panel stops him.

const PANE = 'catch'
const NIGHT = '#171b36'
// The Mac's own voice: the backup for when Catch's real one (voice.ts) can't be made. Not every Mac has this one.
const VOICE = 'Daniel'
/** Why the computer reads a story, on the "Ready" screen. */
const WHY_MAC: Record<string, (it: string) => string> = {
  asked: it => `${it[0]!.toUpperCase()}${it.slice(1)} reads this one.`,
  no_code: it => `${it[0]!.toUpperCase()}${it.slice(1)} reads this one. For my real voice, type /catch code and your invite.`,
  bad_code: it => `Your invite code doesn't work any more, so ${it} reads this one.`,
  day_limit: it => `That's all my voice for today, so ${it} reads this one.`,
  month_limit: it => `My voice is used up for this month, so ${it} reads this one.`,
  no_sound: it => `I can't play my own voice here, so ${it} reads this one.`,
}

const screen = atom({ plugin: 'catch', key: 'now' } as const, { v: 'idle' } as Screen, { shape: 'now-1' })
const pile = atom({ plugin: 'catch', key: 'pile' } as const, { files: [], isNew: false, upTo: null } as Pile, { shape: 'pile-1' })
// The pile and the last story are kept with the chat (`lasts`), so a restart of the Claude app loses neither. Every write to them says so.
const told = atom({ plugin: 'catch', key: 'told' } as const, null as Told | null, { shape: 'told-1' })
const isMuted = atom({ plugin: 'catch', key: 'isMuted' } as const, false)

/** What he's doing right now, so a tap or a close can stop it: talking, or making the next one. */
let speaking: AbortController | undefined
let making: AbortController | undefined
let home = ''
/** Where he's running. He finds files and speaks in each one's own way (windows.ts, speaker.ts); anywhere else he can't. */
let system: 'mac' | 'windows' | undefined = 'mac'
const NOT_HERE = 'Catch only works on Mac and Windows for now. In WSL, start a normal Windows chat instead.'
/** On Windows: whether his voice plays here. Tried while he works on a story, so nobody waits for it; once it has worked, not again. */
let isHeard = false, hearing: Promise<string> | undefined
const tryHearing = ($: EngineInterface) => (hearing = trySound($).then(trouble => { isHeard = !trouble; return trouble }))
const computer = () => (system === 'windows' ? 'your PC' : 'the Mac')
/** The folder this chat is open in, spelled as every check here reads it. */
async function here($: EngineInterface): Promise<string> {
  const cwd = await $.session.cwd()
  return system === 'windows' ? ((await place($, cwd, home))?.path ?? tidy(cwd, home)) : cwd
}
/** This chat's project folders, newest first. */
let folders: string[] = []

function stop() {
  speaking?.abort()
  making?.abort()
  speaking = making = undefined
}
/** Lets something run on after the tap that started it. If the panel is unloaded under it, that's no error. */
const alone = (work: Promise<unknown>) => void work.catch(() => {})
/** Every change to the last story. The chat only saves itself once a message, so the story goes to disk too, at once: made by a tap between messages, it's still there after a restart. */
async function keep($: EngineInterface, change: (now: Told | null) => Told | null) {
  await update($, told, change, { lasts: 'transcript' })
  await $.store.set(await own($, 'last'), { shape: 'told-1', story: await read($, told) })
}
const go = ($: EngineInterface, to: Screen) => update($, screen, () => to)

/** Puts him on the right and notes how it went, so a missing panel can be traced. */
async function bring($: EngineInterface, by: string) {
  let isPlaced = false
  let why = ''
  try {
    const opened = await $.ui.open({ id: PANE, title: 'Catch' })
    isPlaced = opened.isPlaced
    if (!opened.isPlaced) why = opened.reason
  } catch (error) {
    why = String(error)
  }
  const surfaces = [...(await $.session.surfaces())]
  await $.store.set('lastOpen', { at: new Date().toISOString(), by, isPlaced, why, surfaces })
  // With the chat off screen he's owed, and shows when it comes back. Open, he survives a restart; only being closed by hand ends that.
  await $.store.set(await own($, 'open'), { isOwed: !isPlaced })
  return { isPlaced, why, surfaces }
}

/* ---------- what's been said ---------- */

type Said = { who: 'Person' | 'Claude'; text: string; uuid: string }

/** The conversation, oldest first, without tool chatter, or Claude's word or two about opening Catch. */
async function talk($: EngineInterface, range: { last: number } | { after: string }): Promise<Said[]> {
  const rows = await $.session.messages(range)
  if ('deny' in rows) return []
  // Reading on from a message, the call to him can be in that message itself, so it counts as called until someone speaks.
  let isCalling = 'after' in range
  return rows
    .filter(m => {
      if (m.role === 'user' && m.text.trim() && !m.toolResults?.length) isCalling = false
      if (m.toolUses.some(t => t.tool === 'mcp__catch__open')) isCalling = true
      return isSaid(m.text) && !(isCalling && m.role === 'assistant' && isAboutCatch(m.text))
    })
    .map(m => ({ who: m.role === 'user' ? 'Person' : 'Claude', text: m.text.trim(), uuid: m.uuid ?? '' }))
}
/** Claude has said something since that message. If the message is gone (a long chat gets shortened), anything still there is news. */
async function hasNews($: EngineInterface, upTo: string) {
  const rows = await $.session.messages({ after: upTo })
  return (await talk($, 'deny' in rows ? { last: 160 } : { after: upTo })).some(m => m.who === 'Claude')
}
const lastByClaude = (said: Said[]) => said.findLast(m => m.who === 'Claude' && m.text.length > 40)
const asText = (said: Said[], room = 12000) => said.map(m => `${m.who}: ${m.text.slice(0, 1800)}`).join('\n\n').slice(-room)
const plain = (text: string) => text.replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim()
const opening = (text: string) => { const words = plain(text).split(' '); return words.length > 11 ? `${words.slice(0, 11).join(' ')}…` : words.join(' ') }

/* ---------- making one ---------- */

/** Writes it, throws out anything the material doesn't back up, and tries once more if that left a hole. */
async function write($: EngineInterface, what: string, around: string, signal: AbortSignal, aim?: string): Promise<Story | undefined> {
  const material = `${what}\n${around}`
  let missed: string[] = []
  for (let round = 0; round < 2; round++) {
    const again = missed.length ? `\n\nYour last try had parts that failed the check. Fix or leave out: ${missed.join(' / ')}` : ''
    const reply = await $.model.complete({ model: 'sonnet', system: RULES, prompt: ask(what, around, aim) + again, schema: SCHEMA, effort: 'medium', maxTokens: 8000, timeoutMs: 120000 }, { signal })
    if (!reply.isAnswered) throw new Error(`writing: ${why(reply)}`)
    const { story, dropped } = check(JSON.parse(reply.text.slice(reply.text.indexOf('{'), reply.text.lastIndexOf('}') + 1)) as Story, material)
    if (story.parts.length >= 2 && (!dropped.length || round)) return story
    missed = dropped
  }
  return undefined
}

type Ask =
  | { by: 'catch-up' }
  | { by: 'last' }
  | { by: 'text'; text: string; row?: string }
  | { by: 'words'; text: string }

/** He told them about this file, and it hasn't changed since. */
const isTold = (made: NonNullable<Told['covers']>, now: Pile, file: string) => made.files.includes(file) && (made.at?.[file] ?? 0) === (now.at?.[file] ?? 0)

/** One ask, from the tap to "Ready". A new ask, or closing the panel, stops the one before it. */
async function explain($: EngineInterface, a: Ask) {
  stop()
  const mine = new AbortController()
  making = mine
  const isMine = () => making === mine && !mine.signal.aborted
  // Made already, and nothing new since, in the code or in what Claude said: it's still ready, put off or heard. Nothing is paid for twice.
  if (a.by === 'catch-up') {
    const made = (await read($, told))?.covers, waiting = await read($, pile)
    const isSame = !!made && waiting.files.every(f => isTold(made, waiting, f)) && (made.upTo ? !(await hasNews($, made.upTo)) : waiting.files.length > 0)
    if (!isMine()) return
    if (isSame) {
      const how = await giveVoice($, mine.signal)
      if (!isMine()) return
      await go($, { v: 'ready' })
      return void (await $.store.set('lastMade', { by: a.by, how: `made before, ${how}`, seconds: 0 }))
    }
  }
  await go($, { v: 'work', said: a.by === 'words' ? a.text : '', isDigging: a.by === 'words' })
  if (system === 'windows' && !isHeard && (await $.store.get('code')) && !(await read($, isMuted))) void tryHearing($)
  const began = Date.now(), note = (how: string) => $.store.set('lastMade', { by: a.by, how, seconds: Math.round((Date.now() - began) / 1000) })
  try {
    const now = await read($, pile), recent = await talk($, { last: 160 })
    let what = '', around = asText(recent.slice(-16))
    if (a.by === 'catch-up') {
      const since = now.upTo ? await talk($, { after: now.upTo }) : [], code: { path: string; text: string }[] = []
      for (const path of worthReading(now.files, home)) {
        const text = await $.fs.read(path).then(String, () => '')
        if (text) code.push({ path, text })
      }
      what = newWork(since.length ? since : lately(await talk($, { last: 600 })), code)
      around = ''
    } else if (a.by === 'last') {
      what = lastByClaude(recent)?.text ?? ''
    } else if (a.by === 'text') {
      // A right-click often lands on one word; then the message around it is what they mean.
      const row = a.text.length < 40 ? recent.find(m => m.uuid === a.row || (a.text && m.uuid && a.row?.includes(m.uuid)))?.text : undefined
      what = row ? (a.text ? `${row}\n\n(They right-clicked on: ${a.text})` : row) : a.text || (lastByClaude(recent)?.text ?? '')
    } else {
      const cwd = await here($), found = await dig($, a.text, asText(recent, 9000), home, isProject(cwd, home, cwd) ? [cwd, ...folders] : folders, mine.signal)
      if (!isMine()) return
      if (!found) return void (await go($, { v: 'failed', why: 'lost' }))
      what = `The person asked: "${a.text}"\n\nWhat was found:\n${found.slice(0, 16000)}`
    }
    if (what.length < 12) return void (await go($, { v: 'failed', why: 'nothing' }))
    const story = await write($, what.slice(0, 18000), around, mine.signal, a.by === 'catch-up' ? CATCH_UP : a.by === 'words' ? DUG : undefined)
    if (!isMine()) return
    if (!story) return void (await go($, { v: 'failed', why: 'unsure' }))
    await keep($, () => (a.by === 'catch-up' ? { ...story, covers: { files: now.files, at: now.at, upTo: recent.at(-1)?.uuid || now.upTo } } : story))
    const how = await giveVoice($, mine.signal)
    if (!isMine()) return
    await go($, { v: 'ready' })
    await note(`${story.parts.length} parts, ${how}`)
  } catch (error) {
    if (!isMine()) return
    await note(String(error).slice(0, 300))
    await go($, { v: 'failed', why: 'broke' })
  } finally {
    if (making === mine) making = undefined
  }
}

/** "Catch me up" means the same said, typed or pressed. */
const fromWords = (text: string): Ask => (/^(please )?(catch( me)?[ -]up|what('s| has|s)? changed|what did (claude|you) (do|change))\b/i.test(text) ? { by: 'catch-up' } : { by: 'words', text })

/* ---------- telling it ---------- */

const seconds = (text: string) => 0.9 + text.split(/\s+/).length * 0.36
const POSES: Pose[] = ['curious', 'happy', 'proud', 'curious']

/** Records the latest story in his own voice, once, and says how that went. Not with the sound off: then nothing is spent. */
async function giveVoice($: EngineInterface, signal: AbortSignal): Promise<string> {
  const story = await read($, told), says = story?.parts.map(p => p.say) ?? []
  if (!story || (await read($, isMuted))) return 'sound off'
  // Recorded and still in hand, or already settled that the Mac reads it.
  if (story.voice === 'mac' || (story.voice && says.every(clip))) return `${story.voice} voice`
  await go($, { v: 'work', said: '', isDigging: false, isVoicing: true })
  // On Windows his voice may not play at all. That's found out first, so a story nobody would hear is never paid for.
  const deaf = system === 'windows' && !isHeard && (await $.store.get('code')) ? await (hearing ?? tryHearing($)) : ''
  if (signal.aborted) return 'stopped'
  const trouble = deaf ? 'no_sound' : await voiced($, says, !story.voice)
  if (signal.aborted) return 'stopped'
  if (trouble || !story.voice) await keep($, now => (now ? { ...now, voice: trouble ? 'mac' : 'catch', whyMac: trouble || undefined } : now))
  return trouble ? `the computer's voice, because: ${trouble}${deaf && ` (${deaf})`}` : 'his voice'
}
/** The Mac reads a line, in whatever voice it has. */
async function macSays($: EngineInterface, say: string, signal: AbortSignal) {
  try {
    await $.audio.speak(say, { voice: VOICE, signal })
  } catch (error) {
    if (signal.aborted) throw error
    await $.audio.speak(say, { signal })
  }
}
/** What he speaks through. On Windows it's held open for the length of a story, and closing it is what stops him. */
async function mouth($: EngineInterface, signal: AbortSignal): Promise<Speaker> {
  if (system === 'windows') return speaker($, signal)
  return { play: mp3 => $.audio.play({ base64: mp3, mime: 'audio/mpeg' }, { signal }), say: words => macSays($, words, signal), close: () => {} }
}

/** An invite code, wherever it was typed: saves it and says how that went. Anything else is something to explain. */
async function takeCode($: EngineInterface, text: string): Promise<string | undefined> {
  const code = codeIn(text)
  if (!code) return /^code\b[\s:]*(catch-\S*)?$|^catch-(\S*\d|\S{9})\S*$/i.test(text.trim()) ? 'That isn\'t a whole invite code. Copy all of it and try again.' : undefined
  const how = await join($, code)
  if (how === 'wrong') return 'That invite code doesn\'t work. Ask whoever sent it for a new one.'
  if (how === 'kept') return 'Catch couldn\'t check that code just now, so he\'s keeping the one you had. Try again in a minute.'
  // A story still waiting to be heard can have his voice now.
  await keep($, t => (t?.voice === 'mac' && !t.isHeard ? { ...t, voice: undefined, whyMac: undefined } : t))
  return how === 'works' ? 'That works. Catch has his real voice now.' : 'Saved. Catch couldn\'t check it just now, so he\'ll try it on his next story.'
}

/** One line and its picture at a time. With the sound off, each stays up long enough to read. */
async function tell($: EngineInterface, from = 0) {
  stop()
  const mine = new AbortController()
  speaking = mine
  const { signal } = mine
  await giveVoice($, signal)
  if (signal.aborted) return
  const story = await read($, told), voice = (await read($, isMuted)) ? undefined : await mouth($, signal).catch(() => undefined)
  let isHis = story?.voice === 'catch' && story.parts.every(p => clip(p.say))
  // A tap on Stop closes it at once, mid-word.
  signal.addEventListener('abort', () => voice?.close(), { once: true })
  try {
    for (const [part, { say }] of (story?.parts ?? []).entries()) {
      if (part < from) continue
      if (signal.aborted) return
      await update($, screen, (now): Screen => ({ v: 'tell', part, take: now.v === 'tell' ? now.take + 1 : 1 }))
      try {
        if (await read($, isMuted)) await $.clock.sleep(seconds(say) * 1000, { signal })
        else {
          if (!voice) throw new Error('no sound')
          if (isHis) await voice.play(clip(say)!).catch(() => { isHis = false })
          if (!isHis && !signal.aborted) await voice.say(say)
        }
        await $.clock.sleep(350, { signal })
      } catch {
        if (signal.aborted) return
        // Nothing was heard, so the words go on the screen.
        await update($, screen, (now): Screen => (now.v === 'tell' ? { ...now, isSilent: true } : now))
        await $.clock.sleep(seconds(say) * 1000).catch(() => {})
      }
    }
  } finally {
    voice?.close()
  }
  if (signal.aborted) return
  // Heard to the end: only now does it come off the pile. A file that changed again meanwhile stays on it.
  const heard = story?.covers
  await keep($, t => (t ? { ...t, isHeard: true } : t))
  if (heard) await update($, pile, (p): Pile => {
    const files = p.files.filter(f => !isTold(heard, p, f)), seen = Object.fromEntries(Object.entries({ ...p.seen, ...heard.at }).slice(-200))
    return { files, at: Object.fromEntries(files.map(f => [f, p.at?.[f] ?? 0])), seen, isNew: false, upTo: heard.upTo ?? p.upTo }
  }, { lasts: 'transcript' })
  await go($, { v: 'more' })
}

/** Called with nothing to explain. If a story is waiting, being made or being told, that's what he shows, after a restart too; else he asks. */
async function greet($: EngineInterface) {
  if (['ready', 'work', 'tell'].includes((await read($, screen)).v)) return
  stop()
  const story = await read($, told)
  await go($, { v: story && !story.isHeard ? 'ready' : 'ask' })
}

/** What Catch can tell whoever is helping from far away: nothing about the person's work, and no folder names. */
async function checkup($: EngineInterface): Promise<string> {
  // From where a path starts to the end of the line: a name with a space in it can't be told from the words after it.
  const hide = (text: string) => text.replace(/(?:\b[A-Za-z]:[\\/]|\\\\|(?<!\w)~?[\\/](?=[^\s\\/]+[\\/])).*/g, 'a folder')
  const { version } = JSON.parse(String(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))) as { version: string }
  const opened = (await $.store.get('lastOpen')) as { isPlaced: boolean; why: string; surfaces: string[] } | undefined, made = (await $.store.get('lastMade')) as { how: string; seconds: number } | undefined
  const sound = system === 'windows' ? (await tryHearing($)) || 'plays' : 'the Mac\'s own', hasCode = !!(await $.store.get('code'))
  return [
    `Catch ${version}, Claude Code ${(await $.session.version()).version}, ${system}`,
    `Sound: ${hide(sound)}`,
    `Invite: ${hasCode ? 'saved' : 'none'}`,
    `Panel: ${opened ? (opened.isPlaced ? 'opened' : `didn't open, ${hide(opened.why)}`) + ` (${opened.surfaces.join(', ') || 'nothing on screen'})` : 'not opened yet'}`,
    `Last story: ${made ? `${made.seconds} seconds, ${hide(made.how)}` : 'none yet'}`,
  ].join('\n')
}

/* ---------- counting ---------- */

const EDITS = new Set(['Edit', 'Write', 'NotebookEdit'])

/** Puts them on the pile. The same edit noticed again, by the next command or a slow one, is no news. */
async function add($: EngineInterface, changed: Changed[]) {
  const code = changed.filter(([f]) => isCode(f))
  if (code.length) await update($, pile, (p): Pile => {
    const fresh = code.filter(([f, at]) => p.seen?.[f] !== at && !(p.files.includes(f) && p.at?.[f] === at))
    if (!fresh.length) return p
    const files = [...new Set([...p.files, ...fresh.map(([f]) => f)])]
    return { ...p, files, at: { ...p.at, ...Object.fromEntries(fresh) }, isNew: p.isNew || files.length > p.files.length }
  }, { lasts: 'transcript' })
}
async function edited($: EngineInterface, file: string) {
  if (system === 'windows') {
    const now = await place($, file, home)
    return add($, [[now?.path ?? tidy(file, home), now?.at ?? Date.now() / 1000]])
  }
  const ran = await $.process.run([...WHEN, file], { timeoutMs: 3000 }).catch(() => ({ stdout: '' })), changed = readChanged(ran.stdout)
  await add($, changed.length ? changed : [[file, Date.now() / 1000]])
}
/** The folders that are really there: a command can name one it deletes, or only prints. A file stands for its folder. */
async function standing($: EngineInterface, paths: string[], cwd: string) {
  if (!paths.length) return []
  if (system === 'windows') {
    const real = (await Promise.all(paths.map(p => place($, p, home)))).flatMap(p => (p ? [p.isFolder ? p.path : p.path.slice(0, p.path.lastIndexOf('/'))] : []))
    return [...new Set(real)].filter(p => isProject(p, home, cwd)).slice(0, 6)
  }
  const ran = await $.process.run(['/usr/bin/stat', '-L', '-f', '%HT|%N', ...paths], { timeoutMs: 3000 })
  const real = ran.stdout.split('\n').filter(Boolean).map(l => { const path = l.slice(l.indexOf('|') + 1); return l.startsWith('Directory|') ? path : path.slice(0, path.lastIndexOf('/')) })
  return [...new Set(real)].filter(p => isProject(p, home, cwd)).slice(0, 6)
}
async function look($: EngineInterface, command: string, since: number) {
  if (!home) return
  const cwd = await here($), named = await standing($, foldersIn(system === 'windows' ? tidyCommand(command, home) : command, home, cwd), cwd), at = named.length ? named : isProject(cwd, home, cwd) ? [cwd] : []
  if (!at.length) return
  folders = [...new Set([...at, ...folders])].slice(0, 12)
  if (system === 'windows') return add($, await changedOn($, at, since))
  const ran = await $.process.run(changedSince(at, Math.ceil((Date.now() - since) / 1000) + 1), { timeoutMs: 6000 })
  await add($, readChanged(ran.stdout))
}

export const register: Register = on => {
  const art: Art = {}

  on('session.start', async ($, e, next) => {
    const { platform } = await $.session.info()
    system = platform === undefined || platform === 'macos' ? 'mac' : platform === 'windows' ? 'windows' : undefined
    if (system === 'windows') {
      const at = tidy((await $.env.get('USERPROFILE')) ?? '')
      home = (await place($, at, ''))?.path ?? at
      if (!/^[A-Z]:\/./.test(home)) system = undefined
    }
    await $.command.register({ name: 'catch', description: 'Call Catch, to explain something' })
    if (!system) return next(e)
    if (system === 'mac') home = [$.plugin.root, await $.session.cwd()].map(p => p.match(/^\/Users\/[^/]+/)?.[0]).find(Boolean) ?? ''
    for (const name of ART) {
      try {
        art[name] = (await $.fs.read(`${$.plugin.root}/assets/catch/${name}.webp`, { as: 'bytes' })).base64
      } catch {
        // The panel still works without a picture.
      }
    }
    const kept = ((await $.store.get('kept')) ?? {}) as { isMuted?: boolean }
    await update($, isMuted, () => kept.isMuted === true)
    // A reload stops whatever he was in the middle of.
    await update($, screen, (now): Screen => (now.v === 'work' || now.v === 'tell' || now.v === 'failed' ? { v: 'idle' } : now))
    // Nothing on disk: nothing written, so a story that comes back late with the chat is never wiped.
    const last = (await $.store.get(await own($, 'last'))) as { shape: string; story: Told | null } | undefined
    if (last?.shape === 'told-1' && last.story) await keep($, t => last.story ?? t)
    await $.tool.register({
      name: 'open',
      description: 'Opens Catch, the user\'s rabbit guide, in the panel on the right of this chat. Use it when the user asks for Catch. If they said what they want explained, pass their words as `about` and he starts on it. If they only asked for Catch, leave `about` out: he shows the story he has waiting, or asks them. Each new story uses up one of the few he can tell in his own voice that day, so never fill in `about` yourself. If they give you an invite code for him, pass it as `about`.',
      inputSchema: { type: 'object', properties: { about: { type: 'string', description: 'What the user wants explained, in their own words. Leave out if they didn\'t say.' } } },
    })
    // He never opens by himself, except where he was left open or was asked for while the chat was off screen.
    if (await $.store.get(await own($, 'open'))) alone(bring($, 'was open'))
    // What's saved for chats long gone. The newest 80 stay.
    const mine = await $.session.id(), old = (await $.store.keys()).filter(k => /^(open|last):/.test(k) && !k.endsWith(`:${mine}`))
    for (const key of old.slice(0, Math.max(0, old.length - 80))) await $.store.delete(key)

    return next(e)
  })

  on('session.attach', async ($, e, next) => {
    const joined = await next(e)
    if (((await $.store.get(await own($, 'open'))) as { isOwed: boolean } | undefined)?.isOwed) alone(bring($, `attach ${e.surface}`))

    return joined
  })

  // Watches, and only watches: the call goes through untouched, and nothing here can stop it or slow it down.
  on('tool.call', async ($, e, next) => {
    const call = e as { tool: string; file_path?: string; notebook_path?: string; command?: string }, since = Date.now(), ran = await next(e)
    const file = EDITS.has(call.tool) ? (call.file_path ?? call.notebook_path) : undefined
    if (file && ran.deny === undefined && !('isError' in ran && ran.isError)) alone(edited($, file))
    else if ((call.tool === 'Bash' || call.tool === 'PowerShell') && call.command) alone(look($, call.command, since))

    return ran
  }).catch((_, e, next) => next(e))

  on('command.run', { command: 'catch' }, async ($, e) => {
    if (!system) return { text: NOT_HERE, isTextDisplayOnly: true }
    const about = String((e as { args?: string }).args ?? '').trim()
    if (/^check$/i.test(about)) return { text: await checkup($), isTextDisplayOnly: true }
    const invite = await takeCode($, about)
    if (invite) return { text: invite, isTextDisplayOnly: true }
    if (!about) await greet($)
    const { isPlaced } = await bring($, 'command')
    if (about) alone(explain($, fromWords(about)))

    return { text: isPlaced ? 'Catch is on your right.' : 'Catch couldn\'t open here. Open this chat in the Claude app and type /catch again.', isTextDisplayOnly: true }
  })

  on('tool.run', { tool: 'mcp__catch__open' }, async ($, e) => {
    const about = String((e as { about?: string }).about ?? '').trim(), invite = await takeCode($, about)
    if (invite) return { result: invite }
    if (!about) await greet($)
    const { isPlaced, why, surfaces } = await bring($, 'claude')
    if (about) alone(explain($, fromWords(about)))

    const doing = about ? ' and has started on it' : { ready: ', with a story ready to play', work: ', still making one', tell: ', in the middle of telling one' }[(await read($, screen)).v as string] ?? ', asking what to explain'

    return { result: isPlaced ? `Catch is open on the right of this chat${doing}.` : `Catch is open${about ? ' and has started on it' : ''} but not drawn yet: ${why} (drawn on: ${surfaces.join(', ') || 'nothing'}). He shows when this chat is on screen in the Claude app.` }
  })

  // Right-click anything Claude wrote. It answers at once: a slow answer would leave the row out of the menu.
  on('ui.render', { component: 'ContextMenu' }, ($, e, next) => {
    const { selection, code, row } = e.props, text = (selection?.text ?? code?.text ?? '').trim()
    if (!system || (!text && row?.component !== 'AssistantMessage')) return next(e)
    const { Button } = $.ui.resolve(e)

    return (
      <Button key="explain" onPress={async () => {
        await bring($, 'menu')
        alone(explain($, { by: 'text', text: text.slice(0, 12000), row: row?.requestId }))
      }}>Catch, explain this</Button>
    )
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    stop()
    if (e.origin.kind === 'person') {
      await $.store.delete(await own($, 'open'))
    }
    await update($, screen, (now): Screen => (now.v === 'ready' ? now : { v: 'idle' }))
    await update($, pile, (p): Pile => (p.isNew ? { ...p, isNew: false } : p), { lasts: 'transcript' })

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e), { Box, Text, Button, Input } = ui
    // A terminal can't draw him; there the words and buttons still work.
    if (!('Svg' in ui)) return <Text>Catch needs the Claude app to draw. Open this chat there and type /catch.</Text>
    const { Svg } = ui
    const now = await read($, screen), { files, isNew } = await read($, pile), story = await read($, told), muted = await read($, isMuted)
    if (e.props.placement === 'widget') return <Box><Svg source={face(art, 'welcome', false)} alt="Catch" /></Box>

    const n = files.length
    const frame = (picture: any, alt: string, head: string, line: string, ...more: any[]) => (
      <Box flexDirection="column" alignItems="center" justifyContent="center" gap="lg" padding="lg" minHeight="100%" backgroundColor={NIGHT}>
        <Box width="100%" justifyContent="center"><Svg key="catch" source={picture} alt={alt} /></Box>
        <Box flexDirection="column" alignItems="center" gap="xs">
          <Text size="title" weight="bold" color="#ffffff">{head}</Text>
          {line !== '' && <Text color="#cdd4f2">{line}</Text>}
        </Box>
        {more}
      </Box>
    )
    const quiet = (key: string, label: string, onPress: () => void) => <Button key={key} plain dimColor onPress={onPress}>{label}</Button>
    const question = (placeholder: string) => (
      <Box key="ask-row" width="100%">
        <Input key="ask" label="Tell Catch what to explain" placeholder={placeholder} submitLabel="Ask" onSubmit={value => { if (value.trim()) alone(asked(value.trim().slice(0, 600))) }} />
      </Box>
    )
    const asked = async (text: string) => {
      const invite = await takeCode($, text)
      if (invite) await $.ui.toast(invite)
      else await explain($, fromWords(text))
    }
    const back = quiet('back', 'Back', () => { stop(); alone(go($, { v: 'idle' })) })

    if (now.v === 'ask') {
      const last = lastByClaude(await talk($, { last: 60 }))
      return last
        ? frame(peek(art, 'curious'), 'Catch, peeking over a page', 'This one?', `It's the last thing Claude wrote: “${opening(last.text)}”`,
          <Button key="yes" variant="primary" onPress={() => { alone(explain($, { by: 'last' })) }}>Explain this</Button>, question('Something else? Just tell me'), back)
        : frame(face(art, 'curious', false), 'Catch', 'What should I explain?', 'Tell me, or right-click it in the chat.', question('What do you want explained?'), back)
    }
    if (now.v === 'work' && now.isVoicing) {
      return frame(work(art, false), 'Catch, clearing his throat', 'One moment', 'I\'m getting my voice ready.',
        quiet('mac', `Use ${computer()}'s voice`, async () => { stop(); await keep($, t => (t ? { ...t, voice: 'mac', whyMac: 'asked' } : t)); await go($, { v: 'ready' }) }))
    }
    if (now.v === 'work') {
      return frame(work(art, now.isDigging), 'Catch, working at his laptop', 'On it', now.isDigging ? `“${now.said.slice(0, 160)}”. I'll read the old code first, so give me a minute or two.` : 'This takes me about a minute. Keep working.',
        quiet('stop', 'Never mind', () => { stop(); alone(go($, { v: 'idle' })) }))
    }
    if (now.v === 'ready' && story) {
      const long = Math.round(story.parts.reduce((all, p) => all + seconds(p.say), 0))
      return frame(peek(art, 'wink'), 'Catch, winking over a finished page', 'Ready', `${long} seconds, with pictures.${story.voice === 'mac' && !muted ? ` ${WHY_MAC[story.whyMac ?? '']?.(computer()) ?? `My voice didn't come through, so ${computer()} reads this one.`}` : ''}`,
        <Button key="show" variant="primary" onPress={() => { alone(tell($)) }}>Show me</Button>, quiet('later', 'Later', () => { alone(go($, { v: 'idle' })) }))
    }
    if (now.v === 'tell' && story) {
      const part = story.parts[now.part]!
      return (
        <Box flexDirection="column" alignItems="center" justifyContent="center" gap="lg" padding="lg" minHeight="100%" backgroundColor={NIGHT}>
          <Box flexDirection="row" gap="xs" width="60%">
            {story.parts.map((_, i) => <Box key={`bar-${i}`} flexGrow={1} height={0.3} backgroundColor={i <= now.part ? '#86ace4' : '#39416f'} />)}
          </Box>
          <Box width="100%" justifyContent="center"><Svg key="picture" source={draw(part, now.take)} alt={part.say} /></Box>
          <Svg key="face" source={face(art, POSES[now.part] ?? 'curious', true)} alt="Catch, talking" width={170} height={170} />
          {(muted || now.isSilent) && <Text key="caption" color="#dfe4fa">{part.say}</Text>}
          <Box flexDirection="row" gap="md">
            {quiet('sound', muted ? 'Sound on' : 'Sound off', async () => {
              await update($, isMuted, () => !muted)
              await $.store.set('kept', { isMuted: !muted })
              alone(tell($, now.part))
            })}
            {quiet('stop', 'Stop', () => { stop(); alone(go($, { v: 'more' })) })}
          </Box>
        </Box>
      )
    }
    if (now.v === 'more') {
      return frame(face(art, 'welcome', false), 'Catch, listening', 'Anything else?', 'Tell me, or right-click it in the chat.', question('What do you want explained?'),
        <Box key="after" flexDirection="row" gap="md">{quiet('again', 'Play it again', () => { alone(tell($)) })}{quiet('back', 'That\'s all', () => { alone(go($, { v: 'idle' })) })}</Box>)
    }
    if (now.v === 'failed') {
      const [head, line] = { lost: ['I couldn\'t find that one', 'Try the name of a screen or a feature, or right-click it in the chat.'], unsure: ['I\'m not sure about that one', 'I couldn\'t back up what I\'d say, so I\'d rather not say it. Try pointing at a smaller piece.'], broke: ['That one didn\'t go through', 'Something went wrong while I was making it. Ask me again.'], nothing: ['Nothing to explain yet', 'Once Claude has written something, call me again.'] }[now.why] as [string, string]
      return frame(face(art, 'curious', false), 'Catch, puzzled', head, line, question('What do you want explained?'), back)
    }

    return n > 0
      ? frame(idle(art, n, isNew), `Catch at his desk beside a pile of ${n} pages`, n === 1 ? '1 change' : `${n} changes`, 'in this chat since you last looked',
        <Button key="catch-me-up" variant="primary" onPress={() => { alone(explain($, { by: 'catch-up' })) }}>Catch me up</Button>, quiet('something', 'Explain something else', () => { alone(go($, { v: 'ask' })) }))
      : frame(idle(art, 0, false), 'Catch at a clear desk', 'You\'re all caught up', 'Catch is watching for the next change.', quiet('something', 'Explain something', () => { alone(go($, { v: 'ask' })) }))
  })
}
