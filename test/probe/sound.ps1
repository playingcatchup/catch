$ErrorActionPreference = 'Continue'
Get-CimInstance Win32_SoundDevice | Select-Object Name, Status | Format-Table | Out-String
Add-Type -AssemblyName PresentationCore, System.Speech
$file = Join-Path $PWD 'test\probe\tone.mp3'
$t = [Diagnostics.Stopwatch]::StartNew(); $p = New-Object Windows.Media.MediaPlayer; $script:bad = ''
$p.add_MediaFailed({ param($s, $e) $script:bad = $e.ErrorException.Message }); $p.add_MediaEnded({ $script:ended = $true })
$p.Open([Uri]$file); $p.Play()
while ($t.Elapsed.TotalSeconds -lt 9 -and -not $script:bad -and -not $script:ended) { [Windows.Threading.Dispatcher]::CurrentDispatcher.Invoke([Action] {}, [Windows.Threading.DispatcherPriority]::Background); Start-Sleep -Milliseconds 40 }
"mp3: length $($p.NaturalDuration) at $($p.Position) ended '$($script:ended)' bad '$($script:bad)' after $($t.Elapsed.TotalSeconds)"
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.GetInstalledVoices() | ForEach-Object { "$($_.VoiceInfo.Name) $($_.VoiceInfo.Culture) $($_.Enabled)" }
try { $t.Restart(); $s.Speak('The app now waits ten seconds.'); "spoke in $($t.Elapsed.TotalSeconds)" } catch { "speak: $($_.Exception.GetBaseException().Message)" }
