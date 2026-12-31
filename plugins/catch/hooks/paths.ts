// A Windows path is turned into C:/Users/ann/shop the moment it comes in, and stays that way: every rule about what he may
// open reads it so. Spelled any other way, a file of keys could slip past them.

/** True for a home folder on Windows. On a Mac it starts with a slash. */
export const isWindows = (home: string) => /^[A-Z]:/.test(home)

/** Folders Windows keeps for the person or for itself. Like the Mac's, he stays out of them unless this chat is open in one. */
const KEPT = new Set(['appdata', 'documents', 'desktop', 'downloads', 'pictures', 'music', 'videos', 'public', 'favorites', 'contacts', 'links', 'searches', 'saved games', '3d objects', 'node_modules'])
export const isKept = (name: string) => KEPT.has(name.toLowerCase()) || /^onedrive/i.test(name)

/** One spelling for one place: forward slashes, a capital drive letter, and home written the way Windows has it. */
export function tidy(path: string, home = ''): string {
  const p = path.replace(/^\\\\\?\\(?=[A-Za-z]:)/, '').replace(/\\/g, '/').replace(/(?<!^)\/{2,}/g, '/').replace(/^\/([A-Za-z])(?=\/|$)/, '$1:').replace(/^[a-z]:/, drive => drive.toUpperCase())
  return home && `${p}/`.toLowerCase().startsWith(`${home}/`.toLowerCase()) ? home + p.slice(home.length) : p
}

/** The same for a whole command, from PowerShell or Git Bash, so the folders in it can be found. Home becomes ~, whatever is in its name. */
export function tidyCommand(command: string, home: string): string {
  const own = home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\\\? ')
  return command.slice(0, 20000)
    .replace(/\\(?! )/g, '/').replace(/\/{2,}/g, '/')
    .replace(/(^|[\s"'=(>])\/([A-Za-z])(?=\/)/g, '$1$2:').replace(/(^|[\s"'=(>])([a-z]):(?=\/)/g, (_, before: string, drive: string) => `${before}${drive.toUpperCase()}:`)
    .replace(new RegExp(`${own}(?=[/"'\\s;)]|$)`, 'gi'), '~').replace(/(?:\$\{?(?:env:)?(?:HOME|USERPROFILE)\}?|%USERPROFILE%)(?=[/"'\s;)]|$)/gi, '~')
}
