import { isKept, isWindows } from './paths'

// What counts as a change: a code file on this computer that Claude created or edited in this chat, counted once until they look.
// Claude mostly edits through the shell, so after each command the folders it named are checked for files that really changed.

const KINDS = 'ts|tsx|js|jsx|mjs|cjs|py|sh|sql|swift|kt|java|rb|go|rs|html|css|scss|vue|svelte|yml|yaml|toml|json|cs|cpp|c|h|php|dart|ps1'
const SKIP = ['node_modules', 'dist', 'build', 'out', 'coverage', 'Pods', 'DerivedData', '__pycache__', 'vendor', 'obj', 'venv', 'site-packages', '.*']
const PRIVATE = new Set(['Library', 'Documents', 'Desktop', 'Downloads', 'Movies', 'Music', 'Pictures', 'Applications', 'Public'])

/** Claude often works in a second copy of a project, kept in a hidden folder inside it. For every check here, that copy is the project. */
const flat = (path: string) => path.replace(/(^|\/)\.claude\/worktrees\/[^/]+(?=\/|$)/g, '')
const isInside = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`)
/** A path as its owner would say it: from home, or whole when it's somewhere else. */
export const fromHome = (path: string, home: string) => (home && path.startsWith(`${home}/`) ? path.slice(home.length + 1) : path)

/**
 * A folder worth looking in: inside a project under home, never home itself, a hidden folder, or one macOS guards.
 * `own` is the folder this chat is open in. They chose it, so it counts in Documents, or on another disk, too.
 * On Windows, OneDrive can hold Documents and the rest. Then it's not counted as a step of its own.
 */
export const isProject = (path: string, home: string, own = '') => {
  const real = flat(path), isOwn = own !== '' && isInside(path, own) && !isInside(home, own), isHome = real.startsWith(`${home}/`)
  const steps = (isHome ? real.slice(home.length + 1) : isOwn && !real.startsWith('//') ? real : '').split('/').filter(Boolean)
  const isOpen = isHome && !(isWindows(home) ? isKept(steps[0] ?? '') : PRIVATE.has(steps[0] ?? '')), parts = isHome && isWindows(home) && /^onedrive/i.test(steps[0] ?? '') && isKept(steps[1] ?? '') ? steps.slice(1) : steps
  return parts.length >= (isOpen ? 1 : parts[0] === 'Volumes' ? 3 : 2) && (isOpen || isOwn) && !parts.some(p => p.startsWith('.'))
}
export const isCode = (path: string) => new RegExp(`\\.(${KINDS})$`).test(path) && !flat(path).split('/').some(p => p.startsWith('.') || SKIP.includes(p)) && !/\/bin\/(Debug|Release)\//.test(path)

/** A file or folder that could hold a key or a password. He never opens one. */
export const isSecret = (path: string) =>
  /(^|\/)\.|secret|credential|creds|passwd|tfstate|google-?service|api[ _-]?key|private[ _-]?key|service[ _-]?account|adminsdk|(^|\/)id_(rsa|dsa|ecdsa|ed25519)|\.(pem|key|p8|p12|pfx|jks|keystore|mobileprovision)(\.|$)|(^|\/)[^/]*(env|token|password)[^/]*$|(^|[/ _-])keys?([/ ._-]|$)/i.test(flat(path)) || /[a-z0-9]Keys?(?![a-z])/.test(flat(path))

/** The project folders a command names. One in quotes can have spaces in it, or be a whole command, so it's read both ways; `look` keeps the ones that are really there. */
export function foldersIn(command: string, home: string, own = ''): string[] {
  const found = new Set<string>(), text = command.slice(0, 20000), root = isWindows(home) ? '(?:~|[A-Z]:(?=\\/)|\\/)' : '(?:~|\\/)'
  const quoted = [...text.matchAll(new RegExp(`"(${root}[^"\\n]*)"|'(${root}[^'\\n]*)'`, 'g'))].map(m => m[1] ?? m[2]!), bare = [...text.matchAll(new RegExp(`(?:^|[\\s"'=:(>])(${root}(?:[\\w.@+~/-]|\\\\ )*[*?[{]?)`, 'g'))].map(m => m[1]!.replace(/\\ /g, ' '))
  for (const raw of [...quoted, ...bare]) {
    // "src/**/*.ts" is everything in src.
    const star = raw.search(/[*?[{]/), path = (star < 0 ? raw : raw.slice(0, raw.lastIndexOf('/', star))).replace(/^~(?=\/|$)/, home).replace(/\/+$/, ''), folder = /\/[^/]*\.[A-Za-z]\w{0,5}$/.test(path) ? path.slice(0, path.lastIndexOf('/')) : path
    if (isProject(folder, home, own)) found.add(folder)
  }
  const all = [...found].sort((a, b) => a.length - b.length)
  // One inside another is searched with it, but not Claude's own copy: that's in a hidden folder, and those are skipped.
  return all.filter((f, i) => !all.slice(0, i).some(up => f.startsWith(`${up}/`) && !f.slice(up.length).includes('/.claude/worktrees/'))).slice(0, 12)
}

/** Reads "when|path" lines: which files, and when each last changed. */
export type Changed = [file: string, at: number]
export const readChanged = (lines: string): Changed[] => lines.split('\n').flatMap(l => { const cut = l.indexOf('|'); return cut > 0 ? [[l.slice(cut + 1), Number(l.slice(0, cut))] as Changed] : [] })
export const WHEN = ['/usr/bin/stat', '-f', '%Fm|%N']

/** `find`, for code files written in the last `seconds`, and when. */
export const changedSince = (folders: string[], seconds: number) =>
  ['/usr/bin/find', '-E', ...folders, '-maxdepth', '7', '(', ...SKIP.flatMap((n, i) => (i ? ['-o', '-name', n] : ['-name', n])), ')', '-prune', '-o', '-type', 'f', '-mtime', `-${seconds}s`, '-regex', `.*\\.(${KINDS})`, '-exec', ...WHEN, '{}', '+']

/** Something a person or Claude really said. Helpers' reports, pictures, notices and summaries arrive in the same place and aren't. */
export const isSaid = (text: string) => text.trim() !== '' && !/^\s*(<|\[|Tool loaded\.|Another Claude session sent a message|This session is being continued|Caveat:|Stop hook feedback)/.test(text)

/** Claude's word or two about opening Catch ("He's on your right, with a story ready"), and nothing else. That's not work to explain. */
export const isAboutCatch = (text: string) =>
  text.length < 240 && text.split(/[.!?\n]+/).filter(s => s.trim()).every(s => /\b(catch|he|him|his)\b/i.test(s) && /\b(open\w*|right|panel|start\w*|ready|waiting|working on|making|asking|play\w*)\b/i.test(s))

/** The changed files worth reading aloud from: real code first, tests and settings left out, six at most. */
export const worthReading = (files: string[], home: string) =>
  files.filter(f => !isSecret(fromHome(f, home)) && !/(^|\/)(tests?|__tests__)\/|\.(test|spec)\.|\.(json|ya?ml|toml|css|scss)$/i.test(f)).slice(-6)

/** The top of a file, then the notes written further down it: what it's for, in the words of whoever wrote it. */
const gist = (code: string, room: number) => {
  const top = code.slice(0, Math.round(room * 0.45)), notes = code.slice(top.length).split('\n').map(l => l.trim()).filter(l => /^(\/\/|\/\*\*?|\*|#|--)\s*\w/.test(l)).join('\n')
  return `${top}\n${notes}`.slice(0, room)
}

/** The first time in a chat there's no "last looked", so he starts three of the person's messages back. */
export function lately<T extends { who: string }>(said: T[]): T[] {
  const theirs = said.flatMap((m, i) => (m.who === 'Person' ? [i] : []))
  return said.slice(theirs.at(-3) ?? 0)
}

/**
 * What "Catch me up" explains: what was asked for, how each reply ended, and the changed code itself.
 * The lines Claude writes while working ("rerunning the tests") are left out; they say how it was made, not what's new.
 */
export function newWork(said: { who: string; text: string }[], code: { path: string; text: string }[]): string {
  const told = said.filter((m, i) => (m.who === 'Person' || i === said.length - 1 || said[i + 1]!.who === 'Person'))
  const talk = told.map(m => `${m.who}: ${m.text.slice(0, 1800)}`).join('\n\n').slice(-7000), room = Math.floor(10500 / Math.max(1, code.length))
  return [`What was said since the person last looked, oldest first:\n${talk || 'Nothing yet.'}`, ...code.map(c => `The changed code, ${c.path.split('/').slice(-2).join('/')}:\n${gist(c.text, room)}`)].join('\n\n')
}
export const CATCH_UP = 'Explain what is different now that this work is done: what they can do that they couldn\'t, how it works, and what is still open or untried. Not how Claude built or tested it.'
