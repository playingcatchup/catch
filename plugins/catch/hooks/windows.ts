import type { EngineInterface } from 'claude-code'

import { fromHome, isSecret } from './changes'
import type { Changed } from './changes'
import { isKept, tidy } from './paths'

// Finding files on Windows. The Mac's own commands do this there; here he asks Claude's own file reader, so nothing extra
// runs or has to be installed. It only reads, never follows a link, and out of time it stops with what it has.

const DROSS = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'Pods', 'DerivedData', '__pycache__', 'vendor', 'obj', 'venv', 'site-packages'])
const AT_ONCE = 32

type Found = { path: string; size: number; at: number; isFolder: boolean }

/** Everything in these folders, `levels` deep, nearest first. `isOff` names the folders that aren't gone into. */
async function walk($: EngineInterface, folders: string[], levels: number, until: number, isOff: (name: string, inside: string) => boolean): Promise<Found[]> {
  const found: Found[] = []
  for (let wave = folders, level = 0; wave.length && level < levels; level++) {
    const next: string[] = []
    for (let i = 0; i < wave.length; i += AT_ONCE) {
      if (Date.now() > until) return found
      const some = wave.slice(i, i + AT_ONCE), lists = await Promise.all(some.map(f => $.fs.list(f).catch(() => [])))
      for (const [n, list] of lists.entries()) for (const x of list) {
        if (x.isLink || x.kind === 'other') continue
        const path = `${some[n]}/${x.name}`, isFolder = x.kind === 'dir'
        found.push({ path, size: x.size, at: x.mtimeMs / 1000, isFolder })
        if (isFolder && !x.name.startsWith('.') && !isOff(x.name, some[n]!)) next.push(path)
      }
    }
    wave = next
  }
  return found
}

/**
 * Where a path really leads: short names, odd spellings and links all followed. Undefined when it isn't there, or isn't on a
 * drive of this computer. That's checked before looking: just asking after \\someone\files makes Windows sign in to them.
 */
export async function place($: EngineInterface, path: string, home: string): Promise<{ path: string; at: number; isFolder: boolean } | undefined> {
  const at = tidy(path, home), s = /^[A-Z]:\//.test(at) ? await $.fs.stat(at, { resolve: true }).catch(() => undefined) : undefined
  return s?.realPath ? { path: tidy(s.realPath, home), at: s.mtimeMs / 1000, isFolder: s.kind === 'dir' } : undefined
}

/** Files written since then, and when. */
export async function changedOn($: EngineInterface, folders: string[], since: number): Promise<Changed[]> {
  const all = await walk($, folders, 7, Date.now() + 6000, name => DROSS.has(name))
  return all.filter(f => !f.isFolder && f.at * 1000 >= since - 1000).map(f => [f.path, f.at])
}

/** The folders that could be projects, in the words the Mac's own command uses: "Directory|when|path". */
// Links, Contacts and the like are Windows' own only right under home. Deeper down they're somebody's project.
export async function shelves($: EngineInterface, home: string): Promise<string> {
  const near = await walk($, [home], 4, Date.now() + 12000, (name, inside) => name === 'node_modules' || (inside === home && isKept(name)))
  const some = near.filter(f => f.path.endsWith('/.git') || (f.isFolder && !f.path.slice(home.length + 1).includes('/'))).slice(0, 1500), out: string[] = []
  for (let i = 0; i < some.length; i += AT_ONCE) {
    out.push(...(await Promise.all(some.slice(i, i + AT_ONCE).map(async f => `${f.isFolder ? 'Directory' : 'Regular File'}|${f.isFolder ? ((await place($, f.path, home))?.at ?? 0) : f.at}|${f.path}`))))
  }
  return out.join('\n')
}

/** Lines with any of these words in them, as "path:line:text", newest project first. A file that could hold a key isn't even opened. `left`: the folders there was no time to finish. */
export async function linesWith($: EngineInterface, folders: string[], words: string[], kinds: string, home: string, until: number): Promise<{ lines: string; left: string[] }> {
  const isKind = new RegExp(`\\.(${kinds})$`), low = words.map(w => w.toLowerCase()), out: string[] = [], left: string[] = []
  for (const folder of folders) {
    if (Date.now() >= until) { left.push(folder); continue }
    const files = (await walk($, [folder], 30, until, name => DROSS.has(name) || name === 'runs')).filter(f => !f.isFolder && f.size < 400_000 && isKind.test(f.path) && !isSecret(fromHome(f.path, home)))
    for (let i = 0; i < files.length && Date.now() < until; i += AT_ONCE) {
      const some = files.slice(i, i + AT_ONCE), texts = await Promise.all(some.map(f => $.fs.read(f.path).then(String, () => '')))
      for (const [n, text] of texts.entries()) {
        const all = text.toLowerCase()
        if (text.includes('\0') || !low.some(w => all.includes(w))) continue
        let hits = 0
        for (const [at, line] of text.split(/\r?\n/).entries()) if (hits < 30 && low.some(w => line.toLowerCase().includes(w))) { hits++; out.push(`${some[n]!.path}:${at + 1}:${line.slice(0, 400)}`) }
      }
    }
    if (Date.now() >= until) left.push(folder)
  }
  return { lines: out.join('\n'), left }
}
