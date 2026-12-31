export type Kind = 'path' | 'swap' | 'number' | 'gate' | 'sort'
export type Link = 'ok' | 'broken' | 'waiting'
export type Thing = { icon: string; label: string }
/** One line he says, the words in the material it rests on, and the picture that goes with it. */
export type Part = { say: string; proof: string; kind: Kind; things: Thing[]; links: Link[]; from: string; to: string; note: string }
export type Story = { title: string; parts: Part[] }
/** The last one he made. `covers` is what comes off the pile, but only once it's been heard to the end. */
export type Told = Story & {
  covers?: { files: string[]; at?: Record<string, number>; upTo: string | null }
  /** Who reads it: his own voice, or the computer ('mac', on Windows too) when that couldn't be made. Missing: not asked for yet, so nothing's been spent. */
  voice?: 'catch' | 'mac'
  /** Why the computer reads it, in the voice service's own word. */
  whyMac?: string
  /** Heard to the end. Until then it's the one that shows when Catch is opened. */
  isHeard?: boolean
}

export type Screen =
  /** No assignment: the pile, and one button. */
  | { v: 'idle' }
  /** Called with nothing to go on: he holds up the last thing Claude wrote and asks. */
  | { v: 'ask' }
  /** Making it. `said` is what they typed, if they typed it. */
  | { v: 'work'; said: string; isDigging: boolean; isVoicing?: boolean }
  | { v: 'ready' }
  /** `isSilent`: no sound came out, so the words are shown. */
  | { v: 'tell'; part: number; take: number; isSilent?: boolean }
  | { v: 'more' }
  | { v: 'failed'; why: 'lost' | 'unsure' | 'broke' | 'nothing' }

/**
 * Changed code files he hasn't told them about yet, and the last message they were caught up to.
 * `at` is when each last changed, by the computer's own record; `seen` is the same for files already told, so one edit noticed twice isn't news twice.
 */
export type Pile = { files: string[]; at?: Record<string, number>; seen?: Record<string, number>; isNew: boolean; upTo: string | null }

declare module 'claude-code' {
  interface PluginState {
    catch: { now: Shaped<Screen>; pile: Shaped<Pile>; told: Shaped<Told | null>; isMuted: boolean }
  }
}
