import type { EngineInterface } from 'claude-code'

// Sound on Windows. Claude can't play a clip there unless the person finds a speaker button first, and never says so. So he
// uses the player and the voice Windows itself has, through one PowerShell held open for the length of a story.
// It's told what to do a line at a time, "play <the sound>" or "say <the words>", and answers "done" or what went wrong. What
// it's sent is only ever data: none of it can become part of the program.

/** No double quotes in here: Windows would eat them on the way in. */
const PROGRAM = String.raw`
$ErrorActionPreference = 'Stop'
$lines = New-Object IO.StreamReader([Console]::OpenStandardInput(), (New-Object Text.UTF8Encoding $false))
$folder = Join-Path ([IO.Path]::GetTempPath()) 'catch-voice'
function Answer($words) { [Console]::Out.WriteLine($words); [Console]::Out.Flush() }
function Clear-Clips($hours) { Get-ChildItem $folder -Filter *.mp3 -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddHours(-$hours) } | Remove-Item -Force -ErrorAction SilentlyContinue }
function Play-Clip($sound, $volume) {
  Add-Type -AssemblyName PresentationCore
  [void][IO.Directory]::CreateDirectory($folder)
  $file = Join-Path $folder ([Guid]::NewGuid().ToString('N') + '.mp3')
  [IO.File]::WriteAllBytes($file, [Convert]::FromBase64String($sound))
  $global:trouble = ''; $global:isOver = $false
  $player = New-Object Windows.Media.MediaPlayer
  try {
    $player.add_MediaFailed({ param($from, $what) $global:trouble = 'the player said ' + $what.ErrorException.Message })
    $player.add_MediaEnded({ $global:isOver = $true })
    $player.Volume = $volume
    $player.Open([Uri]$file)
    $player.Play()
    $clock = [Diagnostics.Stopwatch]::StartNew(); $limit = 10
    while (-not $global:isOver) {
      [Windows.Threading.Dispatcher]::CurrentDispatcher.Invoke([Action]{}, [Windows.Threading.DispatcherPriority]::Background)
      if ($global:trouble) { throw $global:trouble }
      if ($player.NaturalDuration.HasTimeSpan) { $limit = $player.NaturalDuration.TimeSpan.TotalSeconds + 8 }
      if ($clock.Elapsed.TotalSeconds -gt $limit) { throw 'the player took too long' }
      Start-Sleep -Milliseconds 25
    }
  } finally {
    $player.Close()
    Remove-Item $file -Force -ErrorAction SilentlyContinue
  }
}
function Say-Words($words) {
  Add-Type -AssemblyName System.Speech
  $voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $english = $voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'en*' } | Select-Object -First 1
  if ($english) { $voice.SelectVoice($english.VoiceInfo.Name) }
  $voice.Speak($words)
}
Clear-Clips 1
while ($null -ne ($line = $lines.ReadLine())) {
  $what, $rest = $line.Split([char[]]' ', 2)
  try {
    if ($what -eq 'say') { Say-Words $rest } elseif ($what -eq 'try') { Play-Clip $rest 0 } else { Play-Clip $rest 1 }
    Answer 'done'
  } catch { Answer ('failed: ' + ($_.Exception.GetBaseException().Message -replace '\s+', ' ')) }
}
`

export type Speaker = { play: (mp3: string) => Promise<void>; say: (words: string) => Promise<void>; close: () => void }

/** Opens Windows' player and voice. `signal` cuts him off at once, mid-word; each call rejects when nothing was heard. */
export async function speaker($: EngineInterface, signal?: AbortSignal): Promise<Speaker & { try: (mp3: string) => Promise<void> }> {
  const windows = (await $.env.get('SystemRoot')) ?? 'C:\\Windows'
  const { token } = await $.process.open({ argv: [`${windows}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`, '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', PROGRAM] })
  let isOpen = true, heard = ''
  const close = () => {
    if (isOpen) void $.process.close({ token }).catch(() => {})
    isOpen = false
  }
  signal?.addEventListener('abort', close, { once: true })
  if (signal?.aborted) close()
  const answer = async () => {
    while (!heard.includes('\n')) {
      const piece = await $.process.read({ token })
      if ('exit' in piece) throw new Error(`Windows' player closed (${piece.exit.code})`)
      if (piece.stream === 'stdout' && 'text' in piece) heard += piece.text
    }
    const [line = '', ...rest] = heard.split('\n')
    heard = rest.join('\n')
    if (line.trim() !== 'done') throw new Error(line.trim())
  }
  const ask = async (what: 'play' | 'say' | 'try', data: string) => {
    if (!isOpen) throw new Error('closed')
    await $.process.send({ token, text: `${what} ${data.replace(/\s+/g, ' ')}\n` })
    // It gives up by itself on a clip that won't play. This is for when it doesn't answer at all.
    const done = new AbortController(), slow = $.clock.sleep(90000, { signal: done.signal }).then(() => { throw new Error('Windows\' player didn\'t answer') })
    try {
      await Promise.race([answer(), slow])
    } catch (error) {
      if (!String(error).includes('failed: ')) close()
      throw error
    } finally {
      done.abort()
    }
  }
  return { play: mp3 => ask('play', mp3), try: mp3 => ask('try', mp3), say: words => ask('say', words), close }
}

/** Whether his voice would be heard here, found out with a moment of silence before any story is paid for: '' or what's wrong. */
export async function trySound($: EngineInterface): Promise<string> {
  try {
    const { base64 } = await $.fs.read(`${$.plugin.root}/assets/quiet.mp3`, { as: 'bytes' }), box = await speaker($)
    try { await box.try(base64) } finally { box.close() }
    return ''
  } catch (error) {
    return String(error).replace(/^\w*Error: /, '').slice(0, 200)
  }
}
