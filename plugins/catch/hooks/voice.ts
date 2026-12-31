import type { EngineInterface } from 'claude-code'

// Catch's real voice. He's recorded by CatchUp's own service, for people with an invite code: so many stories a day each.
// It's sent the lines he's about to say and nothing else. Without a code, or past the limit, the computer's own voice reads instead.
// Always the same way: plain text, numbers in words, one take. A story is asked for once and played again from this computer.

const SERVICE = 'https://pqvkokbqzjmltqfkfepe.supabase.co/functions/v1/catch-voice'
/** The longest story the service takes, in letters. A normal one is 400 to 500. */
const STORY = 900
/** Room for recordings, in letters. All a plugin saves has to fit in 4 MiB; a story is about 0.4 MB. */
const ROOM = 2_800_000

type Shelf = { at: number; lines: Record<string, string> }

/** The name a value is saved under for this chat alone. What a plugin saves is shared by every chat on the computer. */
export async function own($: EngineInterface, what: string): Promise<string> {
  return `${what}:${await $.session.id()}`
}

/* ---------- the words as he says them ---------- */

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const ORDINAL: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }
const MONTHS = 'January February March April May June July August September October November December'.split(' '), MONTH = `(${MONTHS.join('|')})`

function count(n: number): string {
  if (n < 20) return ONES[n]!
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : '')
  if (n < 1000) return `${count(Math.floor(n / 100))} hundred${n % 100 ? ` and ${count(n % 100)}` : ''}`
  const [size, name] = n < 1e6 ? [1000, 'thousand'] as const : [1e6, 'million'] as const, rest = n % size
  return `${count(Math.floor(n / size))} ${name}${rest ? `${rest < 100 ? ' and' : ''} ${count(rest)}` : ''}`
}
const number = (text: string) => { const [whole, part] = text.replace(/,/g, '').split('.'); return count(Number(whole)) + (part ? ` point ${[...part].map(d => ONES[Number(d)]).join(' ')}` : '') }
const nth = (n: number) => count(n).replace(/[a-z]+$/, last => ORDINAL[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`))
const NUMBER = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d{1,9}(?:\\.\\d+)?)'

/** What the voice is sent. The screen keeps the figures. "AI said" comes out as "A, I said", so it goes in as "A-eye said". */
export function aloud(say: string): string {
  return say
    .replace(/\bAI (?=sa(id|ys?)\b)/g, 'A-eye ')
    .replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ${MONTH}\\b`, 'g'), (_, d: string, m: string) => `the ${nth(Number(d))} of ${m}`)
    .replace(new RegExp(`\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b(?![\\d,.]*\\d)`, 'g'), (_, m: string, d: string) => `${m} the ${nth(Number(d))}`)
    .replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (all, y: string, m: string, d: string) => (MONTHS[Number(m) - 1] && Number(d) ? `the ${nth(Number(d))} of ${MONTHS[Number(m) - 1]} ${y}` : all))
    .replace(/(?<!\/)\b24\/7\b(?!\/)/g, 'twenty-four seven')
    .replace(/(\d)([ap]m)\b/gi, '$1 $2')
    .replace(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)\b(?!:)/g, (_, h: string, m: string) => `${count(Number(h))}${m === '00' ? '' : Number(m) < 10 ? ` oh ${count(Number(m))}` : ` ${count(Number(m))}`}`)
    .replace(/([$₹€£]\d[\d,.]*\d|[$₹€£]\d)(?: ?([KMB])|([kmb]|bn))\b(?!-)/g, (_, n: string, big?: string, small?: string) => `${n} ${{ k: 'thousand', m: 'million', b: 'billion' }[(big ?? small)![0]!.toLowerCase()]}`)
    .replace(/\$(\d[\d,]*)\.(\d\d)\b(?! (?:thousand|million|billion|lakh|crore))/g, (_, whole: string, cents: string) => `${number(whole)} ${whole === '1' ? 'dollar' : 'dollars'}${Number(cents) ? ` and ${count(Number(cents))} cent${cents === '01' ? '' : 's'}` : ''}`)
    .replace(new RegExp(`([$₹€£])${NUMBER}( (?:thousand|million|billion|lakh|crore))?`, 'g'), (_, sign: string, n: string, big = '') => `${number(n)}${big} ${{ $: 'dollar', '₹': 'rupee', '€': 'euro', '£': 'pound' }[sign]}${n === '1' && !big ? '' : 's'}`)
    .replace(/\b20([2-9]\d)\b(?!,\d)/g, (_, y: string) => `twenty ${count(Number(y))}`)
    .replace(new RegExp(`(?<![\\w.])${NUMBER}%`, 'g'), (_, n: string) => `${number(n)} percent`)
    // Not inside a name or a version: "v4", "1.1.0" and "lesson3" stay as they are.
    .replace(new RegExp(`(?<![\\w.])${NUMBER}(?![\\w%]|\\.\\d)`, 'g'), (_, n: string) => number(n))
    .replace(/\s+/g, ' ').trim()
}

/* ---------- the invite ---------- */

/** An invite code, however it was pasted; undefined when the text isn't one. */
export function codeIn(text: string): string | undefined {
  const [, code] = text.trim().match(/^(?:code\b[\s:]*)?(catch[\sa-z0-9-]*)$/i) ?? [], plain = code?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? ''
  // Codes never have an i, l, o, u, 0 or 1, and always have a figure, so "catch me up on everything" isn't one.
  return /^catch(?=.*\d)[a-hjkmnp-tv-z2-9]{27}$/.test(plain) ? `catch-${plain.slice(5).match(/.{9}/g)!.join('-')}` : undefined
}
async function call($: EngineInterface, code: string, body: object, timeoutMs: number): Promise<{ status: number; clips?: string[]; error?: string }> {
  const { status, text } = await $.http.fetch(SERVICE, { method: 'POST', headers: { 'content-type': 'application/json', 'x-catch-code': code }, body: JSON.stringify({ v: 1, ...body }), timeoutMs })
  return { ...JSON.parse(text), status }
}
/** Asks the service whether a code works, which uses nothing up. Saved if it does; if there's no telling, only when there's no other. */
export async function join($: EngineInterface, code: string): Promise<'works' | 'wrong' | 'unknown' | 'kept'> {
  const status = await call($, code, { check: true }, 15000).then(r => r.status, () => 0)
  if (status === 401) return 'wrong'
  if (status !== 200 && (await $.store.get('code'))) return 'kept'
  await $.store.set('code', code)
  return status === 200 ? 'works' : 'unknown'
}

/* ---------- recording ---------- */

/** The sound itself, ready to play, by the words. */
const clips = new Map<string, string>()
/** Stories being recorded now. Asking for the same one again waits for the first, so it's never recorded twice. */
const asking = new Map<string, Promise<string>>()

/** Keeps this chat's latest story for after a restart, and lets the oldest chats' go when room runs out. */
async function put($: EngineInterface, lines: string[]) {
  const mine = await own($, 'clips'), now: Shelf = { at: Date.now(), lines: Object.fromEntries(lines.map(l => [l, clips.get(l)!])) }, others: { key: string; at: number; size: number }[] = []
  for (const key of await $.store.keys()) {
    if (!key.startsWith('clips:') || key === mine) continue
    const shelf = (await $.store.get(key)) as Shelf | undefined
    others.push({ key, at: shelf?.at ?? 0, size: JSON.stringify(shelf ?? '').length })
  }
  let room = ROOM - JSON.stringify(now).length
  for (const { key, size } of others.sort((a, b) => b.at - a.at)) if ((room -= size) < 0) await $.store.delete(key)
  await $.store.set(mine, now)
}

async function record($: EngineInterface, lines: string[], code: string): Promise<string> {
  try {
    const got = await call($, code, { lines }, 100000)
    if (got.status !== 200 || got.clips?.length !== lines.length) return got.error ?? `answer ${got.status}`
    if (clips.size > 24) clips.clear()
    lines.forEach((l, i) => clips.set(l, got.clips![i]!))
  } catch (error) {
    return String(error).slice(0, 200)
  }
  // It still plays if it can't be saved; it just won't be there after a restart.
  await put($, lines).catch(() => {})
  return ''
}

/**
 * Has every line ready to play in his voice, or says why not; then the computer reads the whole story, so there are never two
 * voices in one. `canAsk` is false when the story was recorded before: then it's only looked for on this computer.
 */
export async function voiced($: EngineInterface, says: string[], canAsk: boolean): Promise<string> {
  const lines = says.map(aloud), isReady = () => lines.every(l => clips.has(l))
  if (isReady()) return ''
  const kept = ((await $.store.get(await own($, 'clips')).catch(() => undefined)) as Shelf | undefined)?.lines ?? {}
  for (const l of lines) if (kept[l]) clips.set(l, kept[l])
  if (isReady()) return ''
  if (!canAsk) return 'gone'
  if (lines.reduce((n, l) => n + l.length, 0) > STORY) return 'too_long'
  const code = (await $.store.get('code')) as string | undefined, story = lines.join('\n')
  if (!code) return 'no_code'
  if (!asking.has(story)) asking.set(story, record($, lines, code).finally(() => asking.delete(story)))
  return asking.get(story)!
}
export const clip = (say: string) => clips.get(aloud(say))
