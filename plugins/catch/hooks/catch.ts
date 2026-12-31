// Catch himself, drawn for the panel: at his desk, peeking over a page, and working. The approved sketches, moved over (31 Dec 2026).
// Each is one SVG with his art inside it. It can't run code, so every movement is CSS that starts when the drawing changes.

/** His pictures, by file name, as base64 webp. */
export type Art = Partial<Record<string, string>>
export const ART = ['rest-base', 'rest-eye-a', 'rest-eye-b', 'base', 'curious-rest', 'curious-eyes', 'wink-rest', 'wink-eyes', 'welcome-rest', 'welcome-eyes', 'proud-rest', 'happy-rest', 'focus-0', 'focus-2', 'focus-4'] as const
export type Pose = 'curious' | 'wink' | 'welcome' | 'proud' | 'happy'

const pic = (art: Art, name: string, x: number, y: number, w: number, more = '', h = w) =>
  art[name] ? `<image href="data:image/webp;base64,${art[name]}" x="${x}" y="${y}" width="${w}" height="${h}" ${more}/>` : ''
const STILL = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'
const CODE: [string, number][] = [['#86ace4', 46], ['#5fae8a', 30], ['#a9a79f', 58], ['#d8706a', 24], ['#a9a79f', 50], ['#86ace4', 36]]
const lines = (x: number, y: number, k = 1, step = 18) => CODE.map(([c, w], i) => `<rect x="${x + (i % 3) * 8 * k}" y="${y + i * step * k}" width="${w * k}" height="${8 * k}" rx="${4 * k}" fill="${c}"/>`).join('')

const SHOWN = 22
const slab = (i: number): [number, number, number] => [205 + ((i * 53) % 13) - 6, 584 - i * 12.5, (((i * 37) % 11) - 5) * 0.22]

/** No assignment: each change is a page on the pile. With `isNew` the last one glides in from the chat, he reads it, and dozes once it's quiet. */
export function idle(art: Art, changes: number, isNew: boolean): string {
  const n = Math.min(changes, SHOWN), last = n - 1, [x, y, a] = slab(Math.max(0, last)), quiet = isNew ? 15 : 11
  const css = `.eye{transform-box:fill-box;animation:blink 4.2s infinite}.a{transform-origin:44.7% 54.4%}.b{transform-origin:63.7% 51.7%}@keyframes blink{0%,4.6%,100%{transform:none}2.4%{transform:scaleY(.08)}}` +
    `.awake{animation:gone .2s ${quiet}s forwards}@keyframes gone{to{opacity:0}}.lids{opacity:0;animation:come .2s ${quiet}s forwards}@keyframes come{to{opacity:1}}` +
    `.body{transform-box:fill-box;transform-origin:50% 100%;animation:breathe 3s ease-in-out infinite alternate}@keyframes breathe{from{transform:scaleY(.996)}to{transform:scaleY(1.008)}}` +
    (isNew
      ? `.look{animation:look 4.4s ease-in-out}@keyframes look{0%,95%,100%{transform:none}4%,22%{transform:translate(-8px,2px)}40%,70%{transform:translate(-8px,4px)}55%,88%{transform:translate(-4.500px,4px)}}` +
        `.x{animation:x .95s cubic-bezier(.65,0,.35,1) both}@keyframes x{from{transform:translateX(${-40 - x}px)}}.y{animation:y .95s cubic-bezier(.5,0,.9,.5) both}@keyframes y{from{transform:translateY(${300 - y}px)}}` +
        `.fly{animation:fly .95s both}@keyframes fly{0%{transform:rotate(-14deg)}62%{transform:rotate(-4deg)}99%{transform:rotate(${a}deg) scale(1.42,.08);opacity:1}100%{transform:scale(1.42,.08);opacity:0}}.land{animation:come2 .01s .93s both}@keyframes come2{from{opacity:0}}`
      : '') + STILL
  const pile = Array.from({ length: n }, (_, i) => { const [px, py, pa] = slab(i); return `<g transform="translate(${px} ${py}) rotate(${pa})"><g${isNew && i === last ? ' class="land"' : ''}><rect x="-80" y="-5.500" width="160" height="11" rx="3" fill="#f4efe4"/><rect x="-80" y="2.500" width="160" height="3" rx="1.500" fill="#cdc6b6"/></g></g>` }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="520" viewBox="52 200 760 520"><!-- ${changes} --><style>${css}</style>` +
    `<ellipse cx="435" cy="690" rx="352" ry="28" fill="#0f1229"/><rect x="96" y="590" width="672" height="24" rx="9" fill="#b98358"/><path d="M96 606h672v4a4 4 0 0 1-4 4H100a4 4 0 0 1-4-4zM122 612h18v78h-18zM724 612h18v78h-18z" fill="#8d5f3d"/>` +
    `<g class="body">${pic(art, 'rest-base', 310, 222, 380)}<g class="look"><g class="awake">${pic(art, 'rest-eye-a', 310, 222, 380, 'class="eye a"')}${pic(art, 'rest-eye-b', 310, 222, 380, 'class="eye b"')}</g></g><g class="lids" fill="none" stroke="#23252f" stroke-width="6" stroke-linecap="round"><path d="M466 428q14 10 28 1M539 419q13 9 26 0"/></g></g>` +
    pile + (isNew && n > 0 ? `<g class="x"><g class="y"><g transform="translate(${x} ${y})"><g class="fly"><rect x="-56" y="-70" width="112" height="140" rx="9" fill="#f4efe4"/>${lines(-40, -50)}</g></g></g></g>` : '') + '</svg>'
}

// His head is 467 by 520, and he blinks around the middle of his eyes.
const TALL = 520 / 467
const head = (art: Art, pose: Pose, x: number, y: number, w: number) => {
  const part = (name: string) => pic(art, name, x, y, w, '', w * TALL)
  return part('base') + part(`${pose}-rest`) + (art[`${pose}-eyes`] ? `<g class="blink">${part(`${pose}-eyes`)}</g>` : '')
}
const eyesAt = (x: number, y: number, w: number) => `${(x + w * 0.63).toFixed(1)}px ${(y + w * TALL * 0.717).toFixed(1)}px`
const HEAD = (deg: number, s: number, eyes: string) => `.head{animation:sway ${s}s ease-in-out infinite alternate}@keyframes sway{from{transform:rotate(${-deg}deg)}to{transform:rotate(${deg}deg)}}.blink{transform-origin:${eyes};animation:blink 4.1s infinite}@keyframes blink{0%,4.6%,100%{transform:none}2.4%{transform:scaleY(.08)}}${STILL}`

/** He holds up a page: the thing he's asking about, or the one that's ready. */
export const peek = (art: Art, pose: Pose) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="400" viewBox="0 0 460 400"><style>.head{transform-origin:230px 270px}${HEAD(1.1, 2.4, eyesAt(100, 4, 252))}.up{animation:up .5s cubic-bezier(.2,.8,.2,1) both}@keyframes up{from{transform:translateY(46px);opacity:0}}</style>` +
  `<g class="up"><g class="head">${head(art, pose, 100, 4, 252)}</g><g><rect x="112" y="252" width="236" height="150" rx="14" fill="#f4efe4"/>${lines(140, 284, 1.7, 14)}</g>` +
  `${[[122, -14], [338, 14]].map(([x, r]) => `<g transform="translate(${x} 256) rotate(${r})"><rect x="-23" y="-17" width="46" height="35" rx="17.500" fill="#dba312"/><rect x="-23" y="-17" width="46" height="31" rx="15.500" fill="#fac420"/></g>`).join('')}</g></svg>`

/** Just him, talking or waiting for the next question. */
export const face = (art: Art, pose: Pose, isTalking: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><style>.head{transform-origin:150px 280px}${HEAD(isTalking ? 2.2 : 1.1, isTalking ? 1.2 : 2.4, eyesAt(25, 8, 250))}</style><g class="head">${head(art, pose, 25, 8, 250)}</g></svg>`

/** At his laptop, with what he was given beside him. */
export const work = (art: Art, isDigging: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="420" viewBox="0 0 560 420"><style>${['focus-0', 'focus-2', 'focus-4'].map((_, i) => `.f${i}{animation:f .54s ${-0.18 * (3 - i)}s steps(1) infinite}`).join('')}@keyframes f{0%{opacity:1}33.4%,100%{opacity:0}}@media (prefers-reduced-motion:reduce){*{animation:none!important}.f1,.f2{display:none}}</style>` +
  `<ellipse cx="280" cy="404" rx="250" ry="14" fill="#0f1229"/><rect x="24" y="338" width="512" height="20" rx="8" fill="#b98358"/><path d="M24 351h512a7 7 0 0 1-7 7H31a7 7 0 0 1-7-7zM48 356h15v48H48zM497 356h15v48h-15z" fill="#8d5f3d"/>` +
  ['focus-0', 'focus-2', 'focus-4'].map((f, i) => `<g class="f${i}">${pic(art, f, 118, 10, 340)}</g>`).join('') +
  (isDigging ? Array.from({ length: 7 }, (_, i) => `<rect x="${430 + ((i * 5) % 7)}" y="${326 - i * 11}" width="92" height="9" rx="3" fill="${i % 2 ? '#e8e0cd' : '#f4efe4'}"/>`).join('') : `<g transform="translate(476 296) rotate(5)"><rect x="-34" y="-42" width="68" height="84" rx="7" fill="#f4efe4"/>${lines(-24, -30, 0.62)}</g>`) + '</svg>'
