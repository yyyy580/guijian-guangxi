param(
  [string]$ContentJson = '',
  [switch]$Resume
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root

if ([string]::IsNullOrWhiteSpace($ContentJson)) {
  $ContentJson = Join-Path $PSScriptRoot 'clip-demo-content.json'
}
if (-not (Test-Path -LiteralPath $ContentJson)) {
  throw "Content JSON not found: $ContentJson"
}

$Content = [IO.File]::ReadAllText($ContentJson, [Text.Encoding]::UTF8) | ConvertFrom-Json
$EditDir = Join-Path $Root 'demo-recordings\edit'
$TextDir = Join-Path $EditDir 'texts'
$AudioDir = Join-Path $EditDir 'audio'
$CardDir = Join-Path $EditDir 'cards'
$ClipDir = Join-Path $EditDir 'clips'

function Log([string]$Message) {
  Write-Host ("[clip-demo] " + $Message)
}

function Fmt([double]$Value) {
  return $Value.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture)
}

function Find-Executable([string]$EnvName, [string[]]$Candidates, [string]$CommandName) {
  $list = New-Object System.Collections.ArrayList
  $envValue = [Environment]::GetEnvironmentVariable($EnvName)
  if (-not [string]::IsNullOrWhiteSpace($envValue)) { [void]$list.Add($envValue) }
  foreach ($c in $Candidates) { if ($c) { [void]$list.Add($c) } }
  $cmd = Get-Command $CommandName -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source) { [void]$list.Add($cmd.Source) }
  foreach ($p in $list) {
    if (-not [string]::IsNullOrWhiteSpace($p) -and (Test-Path -LiteralPath $p)) {
      return (Resolve-Path -LiteralPath $p).Path
    }
  }
  return $null
}

$ffmpegCandidates = @(
  (Join-Path $Root 'tools\ffmpeg.exe'),
  'C:\Users\MR\AppData\Local\Temp\p9-tools\node_modules\ffmpeg-static\ffmpeg.exe',
  'C:\Program Files\ffmpeg\bin\ffmpeg.exe',
  'C:\ffmpeg\bin\ffmpeg.exe',
  'C:\ProgramData\chocolatey\bin\ffmpeg.exe'
)
$script:FFmpeg = Find-Executable 'DEMO_FFMPEG' $ffmpegCandidates 'ffmpeg'
if (-not $script:FFmpeg) {
  throw 'FFmpeg not found. Set DEMO_FFMPEG to a full build with libx264 + libass + freetype.'
}
$ffmpegFilterText = (& $script:FFmpeg -hide_banner -filters 2>$null | Out-String)
foreach ($required in @('subtitles', 'drawtext', 'amix', 'overlay')) {
  if ($ffmpegFilterText -notmatch ('\s' + [regex]::Escape($required) + '\s')) {
    throw "Selected FFmpeg ($($script:FFmpeg)) does not include the '$required' filter. Set DEMO_FFMPEG to a full build."
  }
}

$ffprobeCandidates = @(
  'F:\trae\Trae CN\resources\app\bin\ffprobe.exe',
  'F:\剪影\JianyingPro\12.1.0.15067\ffprobe.exe',
  (Join-Path $Root 'tools\ffprobe.exe')
)
$script:FFprobe = Find-Executable 'DEMO_FFPROBE' $ffprobeCandidates 'ffprobe'
if (-not $script:FFprobe) { throw 'ffprobe not found. Set DEMO_FFPROBE.' }

Log "FFmpeg  = $($script:FFmpeg)"
Log "FFprobe = $($script:FFprobe)"

if (-not $Resume -and (Test-Path -LiteralPath $EditDir)) {
  Remove-Item -LiteralPath $EditDir -Recurse -Force
}
foreach ($dir in @($EditDir, $TextDir, $AudioDir, $CardDir, $ClipDir)) {
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
}

function Invoke-FFmpeg([string[]]$FfArgs) {
  $logPath = Join-Path $EditDir 'ffmpeg-last.log'
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $script:FFmpeg @FfArgs 2> $logPath
  $code = $LASTEXITCODE
  $ErrorActionPreference = $old
  if ($code -ne 0) {
    $tail = ''
    if (Test-Path -LiteralPath $logPath) {
      $tail = (Get-Content -LiteralPath $logPath -Encoding UTF8 -ErrorAction SilentlyContinue | Select-Object -Last 18) -join "`n"
    }
    throw ("FFmpeg failed (exit $code): " + ($FfArgs -join ' ') + "`n" + $tail)
  }
}

function Get-MediaDuration([string]$Path) {
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $out = & $script:FFprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 $Path 2>$null
  $code = $LASTEXITCODE
  $ErrorActionPreference = $old
  if ($code -ne 0 -or -not $out) { throw "ffprobe failed for $Path" }
  $line = @($out) | Where-Object { ([string]$_).Trim() -match '^\d+(\.\d+)?$' } | Select-Object -Last 1
  if (-not $line) { throw "ffprobe returned no duration for $Path" }
  return [double]::Parse(([string]$line).Trim(), [Globalization.CultureInfo]::InvariantCulture)
}

# ---------- WAV helpers (22050 Hz mono 16-bit PCM) ----------
$WavRate = 22050

function Get-WavPcm([string]$Path) {
  $bytes = [IO.File]::ReadAllBytes($Path)
  if ($bytes.Length -lt 44) { throw "WAV too small: $Path" }
  if ([Text.Encoding]::ASCII.GetString($bytes, 0, 4) -ne 'RIFF') { throw "Not a RIFF/WAV file: $Path" }
  $pos = 12
  $sampleRate = 0
  $channels = 0
  $bits = 0
  $dataOffset = -1
  $dataLen = 0
  while ($pos + 8 -le $bytes.Length) {
    $id = [Text.Encoding]::ASCII.GetString($bytes, $pos, 4)
    $size = [BitConverter]::ToUInt32($bytes, $pos + 4)
    if ($id -eq 'fmt ') {
      $channels = [int][BitConverter]::ToUInt16($bytes, $pos + 10)
      $sampleRate = [int][BitConverter]::ToUInt32($bytes, $pos + 12)
      $bits = [int][BitConverter]::ToUInt16($bytes, $pos + 22)
    } elseif ($id -eq 'data') {
      $dataOffset = $pos + 8
      $dataLen = [int]$size
      if ($dataOffset + $dataLen -gt $bytes.Length) { $dataLen = $bytes.Length - $dataOffset }
      break
    }
    $pos += 8 + [int]$size + ([int]$size % 2)
  }
  if ($dataOffset -lt 0) { throw "WAV data chunk not found: $Path" }
  if ($sampleRate -ne $WavRate -or $channels -ne 1 -or $bits -ne 16) {
    throw "Unexpected WAV format ($sampleRate Hz, $channels ch, $bits bit): $Path"
  }
  $pcm = New-Object byte[] $dataLen
  [Array]::Copy($bytes, $dataOffset, $pcm, 0, $dataLen)
  return [pscustomobject]@{
    SampleRate = $sampleRate
    Channels = $channels
    Bits = $bits
    Pcm = $pcm
    Duration = $dataLen / ([double]$WavRate * 2.0)
  }
}

function Write-MasterWav([string]$OutPath, [double]$TotalSeconds, $Placements) {
  $totalSamples = [long][Math]::Ceiling($TotalSeconds * $WavRate)
  $master = New-Object byte[] ($totalSamples * 2)
  foreach ($p in $Placements) {
    if (-not $p.Path -or -not (Test-Path -LiteralPath $p.Path)) { continue }
    $wav = Get-WavPcm $p.Path
    $startByte = [long]([Math]::Round($p.StartSec * $WavRate)) * 2
    if ($startByte -lt 0) { $startByte = 0 }
    if ($startByte -ge $master.Length) { continue }
    $copyLen = [int][Math]::Min([long]$wav.Pcm.Length, [long]($master.Length - $startByte))
    if ($copyLen -gt 0) {
      [Array]::Copy($wav.Pcm, 0, $master, $startByte, $copyLen)
    }
  }
  $fs = [IO.File]::Open($OutPath, [IO.FileMode]::Create, [IO.FileAccess]::Write)
  $bw = New-Object IO.BinaryWriter($fs)
  try {
    $dataLen = $master.Length
    $bw.Write([Text.Encoding]::ASCII.GetBytes('RIFF'))
    $bw.Write([uint32](36 + $dataLen))
    $bw.Write([Text.Encoding]::ASCII.GetBytes('WAVE'))
    $bw.Write([Text.Encoding]::ASCII.GetBytes('fmt '))
    $bw.Write([uint32]16)
    $bw.Write([uint16]1)
    $bw.Write([uint16]1)
    $bw.Write([uint32]$WavRate)
    $bw.Write([uint32]($WavRate * 2))
    $bw.Write([uint16]2)
    $bw.Write([uint16]16)
    $bw.Write([Text.Encoding]::ASCII.GetBytes('data'))
    $bw.Write([uint32]$dataLen)
    $bw.Write($master)
  } finally {
    $bw.Close()
    $fs.Close()
  }
}

# ---------- Fonts ----------
function Find-FontFile([string[]]$Names) {
  foreach ($n in $Names) {
    $p = Join-Path 'C:\Windows\Fonts' $n
    if (Test-Path -LiteralPath $p) {
      return (($p -replace '\\', '/') -replace ':', '\:')
    }
  }
  throw ("Required Chinese font not found: " + ($Names -join ', '))
}
$FontTitle = Find-FontFile @('msyhbd.ttc', 'simhei.ttf')
$FontBody = Find-FontFile @('msyh.ttc', 'simhei.ttf')
$FontKai = Find-FontFile @('simkai.ttf', 'msyhbd.ttc')
Log "Fonts: title=$FontTitle body=$FontBody kai=$FontKai"

# ---------- TTS ----------
$VoiceName = [string]$Content.ttsVoice
$TtsAvailable = $false
try {
  Add-Type -AssemblyName System.Speech
  $probeSynth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $voice = $probeSynth.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Name -eq $VoiceName } | Select-Object -First 1
  if (-not $voice) {
    $voice = $probeSynth.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'zh-CN*' } | Select-Object -First 1
  }
  if ($voice) {
    $VoiceName = $voice.VoiceInfo.Name
    $TtsAvailable = $true
  }
  $probeSynth.Dispose()
} catch {
  Log ("TTS init failed: " + $_.Exception.Message)
}
if ($TtsAvailable) { Log "TTS voice: $VoiceName" } else { Log 'WARN: Chinese TTS voice not available; narration will be silent.' }

function New-TtsWav([string]$Text, [string]$OutPath, [int]$Rate) {
  $formatter = New-Object System.Speech.Synthesis.SpeechSynthesizer
  try {
    $formatter.SelectVoice($VoiceName)
    $formatter.Rate = $Rate
    $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
      $WavRate,
      [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
      [System.Speech.AudioFormat.AudioChannel]::Mono
    )
    $formatter.SetOutputToWaveFile($OutPath, $fmt)
    $formatter.Speak($Text)
    $formatter.SetOutputToNull()
  } finally {
    $formatter.Dispose()
  }
}

# ---------- Timeline ----------
$rawVideoPath = Join-Path $Root ([string]$Content.rawVideo)
$timelinePath = Join-Path $Root ([string]$Content.rawTimeline)
if (-not (Test-Path -LiteralPath $rawVideoPath)) { throw "Raw video missing: $rawVideoPath" }
if (-not (Test-Path -LiteralPath $timelinePath)) { throw "Timeline missing: $timelinePath" }
$timeline = [IO.File]::ReadAllText($timelinePath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$Events = @{}
foreach ($ev in $timeline.events) { $Events[[string]$ev.label] = [double]$ev.atSec }
function Get-EventSec([string]$Label) {
  if (-not $Events.ContainsKey($Label)) { throw "Timeline event missing: $Label" }
  return [double]$Events[$Label]
}
$rawDuration = Get-MediaDuration $rawVideoPath
Log ("Raw video duration: " + (Fmt $rawDuration) + " s")

$cutEnds = @(
  ((Get-EventSec 'baise-narrator-click') - 0.20),
  ((Get-EventSec 'baise-plan-send') - 0.20),
  ((Get-EventSec 'baise-webgl-lost-trigger') - 0.20),
  ((Get-EventSec 'inktheme-false-switch') - 0.20),
  ((Get-EventSec 'ai-qa-send') - 0.20),
  ((Get-EventSec 'screen-entry-click') - 0.20),
  ((Get-EventSec 'feature9-guilin-city') - 0.15),
  ($rawDuration - 0.05)
)
$cuts = New-Object System.Collections.ArrayList
$cursor = 0.0
for ($i = 0; $i -lt $cutEnds.Count; $i++) {
  $end = [Math]::Round([double]$cutEnds[$i], 3)
  if ($end -le $cursor + 1.0) { throw "Invalid raw cut at index $i ($cursor -> $end)" }
  [void]$cuts.Add([pscustomobject]@{
    Index = $i + 1
    Start = [Math]::Round($cursor, 3)
    End = $end
  })
  $cursor = $end
}

# ---------- Cards ----------
function Build-CardRecord($Obj, [string]$Kind) {
  $id = [string]$Obj.id
  $narration = ''
  if ($Obj.PSObject.Properties['narration']) { $narration = [string]$Obj.narration }
  $ttsPath = Join-Path $AudioDir ($id + '.wav')
  $ttsDur = 0.0
  if ($TtsAvailable -and -not [string]::IsNullOrWhiteSpace($narration)) {
    New-TtsWav $narration $ttsPath ([int]$Content.ttsRate)
    $ttsDur = (Get-WavPcm $ttsPath).Duration
  } else {
    $ttsPath = $null
  }
  $minDur = 6.0
  if ($Obj.PSObject.Properties['minDuration']) { $minDur = [double]$Obj.minDuration }
  $pad = 2.4
  if ($Obj.PSObject.Properties['pad']) { $pad = [double]$Obj.pad }
  $duration = [Math]::Max($minDur, $ttsDur + $pad)
  $duration = [Math]::Round($duration, 2)
  return [pscustomobject]@{
    Kind = $Kind
    Data = $Obj
    Id = $id
    TtsPath = $ttsPath
    TtsDur = [Math]::Round($ttsDur, 3)
    MinDuration = $minDur
    BaseDuration = $duration
    Duration = $duration
  }
}

$introRecords = New-Object System.Collections.ArrayList
foreach ($obj in $Content.intro) {
  $kind = 'content'
  if ($obj.PSObject.Properties['kind'] -and $obj.kind) { $kind = [string]$obj.kind }
  [void]$introRecords.Add((Build-CardRecord $obj $kind))
}
$chapterRecords = New-Object System.Collections.ArrayList
foreach ($obj in $Content.chapters) {
  [void]$chapterRecords.Add((Build-CardRecord $obj 'chapter'))
}
$outroRecords = New-Object System.Collections.ArrayList
foreach ($obj in $Content.outro) {
  $kind = 'content'
  if ($obj.PSObject.Properties['kind'] -and $obj.kind) { $kind = [string]$obj.kind }
  [void]$outroRecords.Add((Build-CardRecord $obj $kind))
}
if ($chapterRecords.Count -ne $cuts.Count) {
  throw "Chapter count ($($chapterRecords.Count)) must match raw clip count ($($cuts.Count))."
}
foreach ($rec in @($introRecords) + @($chapterRecords) + @($outroRecords)) {
  Log ("Card {0,-20} tts={1,6}s duration={2,6}s" -f $rec.Id, (Fmt $rec.TtsDur), (Fmt $rec.Duration))
}

# ---------- Raw narration & subtitles ----------
$rawLines = New-Object System.Collections.ArrayList
$srcLines = @($Content.rawNarration | Sort-Object { [double]$_.at })
$lineIndex = 0
foreach ($ln in $srcLines) {
  $lineIndex++
  $at = [double]$ln.at
  $clip = $cuts | Where-Object { $at -ge $_.Start -and $at -lt $_.End } | Select-Object -First 1
  if (-not $clip) { throw "Raw narration at $at s is outside raw clips." }
  $text = [string]$ln.text
  if ($text.Length -gt 20) { throw "Subtitle exceeds 20 chars ($($text.Length)): $text" }
  $say = $text
  if ($ln.PSObject.Properties['say'] -and $ln.say) { $say = [string]$ln.say }
  [void]$rawLines.Add([pscustomobject]@{
    Index = $lineIndex
    At = $at
    Text = $text
    Say = $say
    ClipIndex = $clip.Index
    Slot = 0.0
    DisplayDur = 0.0
    FittedPath = $null
    FittedDur = 0.0
  })
}

foreach ($clip in $cuts) {
  $clipLines = @($rawLines | Where-Object { $_.ClipIndex -eq $clip.Index } | Sort-Object At)
  for ($j = 0; $j -lt $clipLines.Count; $j++) {
    $line = $clipLines[$j]
    $nextAt = if ($j + 1 -lt $clipLines.Count) { [double]$clipLines[$j + 1].At } else { [double]$clip.End }
    $slot = $nextAt - $line.At - 0.15
    if ($slot -lt 1.0) { throw "Narration slot too short at $($line.At)s -> $($nextAt)s" }
    $line.Slot = [Math]::Round($slot, 3)
    $fittedDur = 0.0
    if ($TtsAvailable) {
      $srcWav = Join-Path $AudioDir ("raw-{0:00}-src.wav" -f $line.Index)
      $outWav = Join-Path $AudioDir ("raw-{0:00}.wav" -f $line.Index)
      New-TtsWav $line.Say $srcWav ([int]$Content.rawTtsRate)
      $srcDur = (Get-WavPcm $srcWav).Duration
      $targetMax = [Math]::Max(0.8, $slot - 0.05)
      if ($srcDur -le $targetMax) {
        Copy-Item -LiteralPath $srcWav -Destination $outWav -Force
        $fittedDur = $srcDur
      } else {
        $tempo = $srcDur / $targetMax
        if ($tempo -gt 2.0) { $tempo = 2.0 }
        $tempoStr = $tempo.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture)
        Invoke-FFmpeg @('-y', '-hide_banner', '-loglevel', 'error', '-i', $srcWav, '-filter:a', ("atempo=" + $tempoStr), '-ar', [string]$WavRate, '-ac', '1', '-c:a', 'pcm_s16le', $outWav)
        $fittedDur = (Get-WavPcm $outWav).Duration
        if ($fittedDur -gt ($targetMax + 0.25)) {
          Log ("WARN: raw TTS still over slot at {0}s ({1}s > {2}s); skipping audio for this line." -f $line.At, (Fmt $fittedDur), (Fmt $targetMax))
          $outWav = $null
          $fittedDur = 0.0
        }
      }
      if ($outWav -and (Test-Path -LiteralPath $outWav)) {
        $line.FittedPath = $outWav
        $line.FittedDur = [Math]::Round($fittedDur, 3)
      }
    }
    $line.DisplayDur = [Math]::Round([Math]::Min($line.Slot, [Math]::Max($line.FittedDur + 0.5, 2.2)), 3)
  }
}
Log ("Raw narration lines: " + $rawLines.Count)

# ---------- Item sequence ----------
$items = New-Object System.Collections.ArrayList
foreach ($rec in $introRecords) {
  [void]$items.Add([pscustomobject]@{ Type = 'card'; Card = $rec; Clip = $null; PlannedDuration = [double]$rec.Duration; OutRel = $null; ActualDuration = 0.0; FinalStart = 0.0; Lines = @() })
}
for ($i = 0; $i -lt $cuts.Count; $i++) {
  $rec = $chapterRecords[$i]
  [void]$items.Add([pscustomobject]@{ Type = 'card'; Card = $rec; Clip = $null; PlannedDuration = [double]$rec.Duration; OutRel = $null; ActualDuration = 0.0; FinalStart = 0.0; Lines = @() })
  $clip = $cuts[$i]
  $clipLines = @($rawLines | Where-Object { $_.ClipIndex -eq $clip.Index } | Sort-Object At)
  [void]$items.Add([pscustomobject]@{ Type = 'raw'; Card = $null; Clip = $clip; PlannedDuration = [double]($clip.End - $clip.Start); OutRel = $null; ActualDuration = 0.0; FinalStart = 0.0; Lines = $clipLines })
}
foreach ($rec in $outroRecords) {
  [void]$items.Add([pscustomobject]@{ Type = 'card'; Card = $rec; Clip = $null; PlannedDuration = [double]$rec.Duration; OutRel = $null; ActualDuration = 0.0; FinalStart = 0.0; Lines = @() })
}

$plannedTotal = ($items | Measure-Object PlannedDuration -Sum).Sum
Log ("Planned total before padding: " + (Fmt $plannedTotal) + " s")
$target = [double]$Content.targetDurationSec
if ($plannedTotal -lt $target) {
  $cardItems = @($items | Where-Object { $_.Type -eq 'card' })
  $extraCap = 6.0
  $guard = 0
  while ($plannedTotal -lt ($target - 0.05) -and $guard -lt 200) {
    $changed = $false
    foreach ($it in $cardItems) {
      if ($plannedTotal -ge ($target - 0.05)) { break }
      if (($it.Card.Duration - $it.Card.BaseDuration) -lt ($extraCap - 0.001)) {
        $it.Card.Duration = [Math]::Round($it.Card.Duration + 0.25, 2)
        $it.PlannedDuration = [double]$it.Card.Duration
        $plannedTotal += 0.25
        $changed = $true
      }
    }
    if (-not $changed) { break }
    $guard++
  }
}
$plannedTotal = ($items | Measure-Object PlannedDuration -Sum).Sum
Log ("Planned total after padding: " + (Fmt $plannedTotal) + " s")

# ---------- Raw normalization & clips ----------
$rawNorm = Join-Path $EditDir 'raw-norm.mp4'
if (-not (Test-Path -LiteralPath $rawNorm)) {
  Log 'Normalizing raw recording to 1920x1080@30 H.264 ...'
  Invoke-FFmpeg @('-y', '-hide_banner', '-loglevel', 'error', '-i', $rawVideoPath, '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-g', '30', '-an', $rawNorm)
}
Log ("Normalized raw duration: " + (Fmt (Get-MediaDuration $rawNorm)) + " s")

$seq = 0
foreach ($it in $items) {
  $seq++
  $it | Add-Member -NotePropertyName Seq -NotePropertyValue $seq -Force
  if ($it.Type -eq 'card') {
    $it.OutRel = ("demo-recordings/edit/clips/{0:000}-card-{1}.mp4" -f $seq, $it.Card.Id)
  } else {
    $it.OutRel = ("demo-recordings/edit/clips/{0:000}-raw-clip{1}.mp4" -f $seq, $it.Clip.Index)
  }
}

foreach ($it in $items) {
  $outPath = Join-Path $Root $it.OutRel
  if ($it.Type -eq 'raw') {
    $clip = $it.Clip
    $dur = [double]$clip.End - [double]$clip.Start
    if (-not ($Resume -and (Test-Path -LiteralPath $outPath))) {
      Invoke-FFmpeg @('-y', '-hide_banner', '-loglevel', 'error', '-ss', (Fmt $clip.Start), '-i', $rawNorm, '-t', (Fmt $dur), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-g', '60', '-r', '30', '-an', $outPath)
    }
    $actual = Get-MediaDuration $outPath
    $it.ActualDuration = $actual
    Log ("Raw clip {0}: {1} -> {2} s (planned {3} s, actual {4} s)" -f $clip.Index, (Fmt $clip.Start), (Fmt $clip.End), (Fmt $dur), (Fmt $actual))
  }
}

function Write-TextAsset([string]$Name, [string]$Text) {
  $fileName = $Name + '.txt'
  $full = Join-Path $TextDir $fileName
  [IO.File]::WriteAllText($full, $Text, [Text.UTF8Encoding]::new($false))
  return ("demo-recordings/edit/texts/" + $fileName)
}

function Render-Card($It) {
  $card = $It.Card
  $obj = $card.Data
  $id = $card.Id
  $duration = [double]$card.Duration
  $df = Fmt $duration
  $outPath = Join-Path $Root $It.OutRel

  $labelRel = Write-TextAsset ($id + '-label') ([string]$Content.labelLeft)
  $rightRel = Write-TextAsset ($id + '-right') ([string]$Content.labelRight)

  $filters = New-Object System.Collections.ArrayList
  [void]$filters.Add("[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,eq=brightness=0.04:saturation=0.72,drawbox=x=0:y=0:w=1920:h=1080:color=0xf4f0e6@0.58:t=fill")
  [void]$filters.Add("drawbox=x=120:y=112:w=10:h=52:color=0xb03a2e@0.9:t=fill")
  [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${labelRel}:fontsize=26:fontcolor=0x6b6255:x=150:y=124")
  [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${rightRel}:fontsize=24:fontcolor=0x6b6255:x=w-text_w-120:y=126")

  if ($card.Kind -eq 'title') {
    $titleRel = Write-TextAsset ($id + '-title') ([string]$obj.title)
    $subRel = Write-TextAsset ($id + '-sub') ([string]$obj.subtitle)
    $sealRel = Write-TextAsset ($id + '-seal') (([string]$Content.project).Substring(0, 1))
    [void]$filters.Add("drawtext=fontfile='$FontKai':textfile=${titleRel}:fontsize=168:fontcolor=0x1f2a24:x=120:y=318")
    [void]$filters.Add("drawbox=x=880:y=346:w=132:h=132:color=0xb03a2e@0.92:t=fill")
    [void]$filters.Add("drawtext=fontfile='$FontTitle':textfile=${sealRel}:fontsize=88:fontcolor=0xfffaf0:x=880+(132-text_w)/2:y=346+(132-text_h)/2")
    [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${subRel}:fontsize=46:fontcolor=0x2f3a34:x=126:y=566")
    if ($obj.PSObject.Properties['tagline'] -and $obj.tagline) {
      $tagRel = Write-TextAsset ($id + '-tag') ([string]$obj.tagline)
      [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${tagRel}:fontsize=30:fontcolor=0x6b6255:x=128:y=652")
    }
  } elseif ($card.Kind -eq 'content') {
    $headRel = Write-TextAsset ($id + '-head') ([string]$obj.heading)
    [void]$filters.Add("drawbox=x=120:y=212:w=10:h=84:color=0xb03a2e@0.9:t=fill")
    [void]$filters.Add("drawtext=fontfile='$FontTitle':textfile=${headRel}:fontsize=72:fontcolor=0x1f2a24:x=154:y=204")
    $hasSub = ($obj.PSObject.Properties['subtitle'] -and -not [string]::IsNullOrWhiteSpace([string]$obj.subtitle))
    if ($hasSub) {
      $subRel = Write-TextAsset ($id + '-sub') ([string]$obj.subtitle)
      [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${subRel}:fontsize=34:fontcolor=0x5e6a61:x=158:y=300")
    }
    $bulletY = if ($hasSub) { 402 } else { 356 }
    $bi = 0
    foreach ($bullet in $obj.bullets) {
      $bi++
      $bRel = Write-TextAsset ($id + ("-b{0}" -f $bi)) ([string]$bullet)
      [void]$filters.Add("drawbox=x=142:y=$($bulletY + 20):w=12:h=12:color=0xb03a2e@0.82:t=fill")
      [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${bRel}:fontsize=38:fontcolor=0x2a3530:x=176:y=$bulletY")
      $bulletY += 104
    }
  } elseif ($card.Kind -eq 'chapter') {
    $kickRel = Write-TextAsset ($id + '-kicker') ("CHAPTER " + [string]$obj.index)
    $titleRel = Write-TextAsset ($id + '-title') ([string]$obj.title)
    $subRel = Write-TextAsset ($id + '-sub') ([string]$obj.subtitle)
    [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${kickRel}:fontsize=28:fontcolor=0xb03a2e:x=120:y=320")
    [void]$filters.Add("drawtext=fontfile='$FontTitle':textfile=${titleRel}:fontsize=96:fontcolor=0x1f2a24:x=120:y=368")
    [void]$filters.Add("drawbox=x=120:y=498:w=180:h=4:color=0xb03a2e@0.85:t=fill")
    [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${subRel}:fontsize=38:fontcolor=0x3d4a42:x=124:y=542")
  } elseif ($card.Kind -eq 'thanks') {
    $titleRel = Write-TextAsset ($id + '-title') ([string]$obj.title)
    $subRel = Write-TextAsset ($id + '-sub') ([string]$obj.subtitle)
    [void]$filters.Add("drawtext=fontfile='$FontKai':textfile=${titleRel}:fontsize=156:fontcolor=0x1f2a24:x=(w-text_w)/2:y=350")
    [void]$filters.Add("drawbox=x=860:y=566:w=200:h=4:color=0xb03a2e@0.85:t=fill")
    [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${subRel}:fontsize=48:fontcolor=0x2f3a34:x=(w-text_w)/2:y=604")
    $footerRel = Write-TextAsset ($id + '-footer') ([string]$obj.footer)
    [void]$filters.Add("drawbox=x=360:y=930:w=1200:h=2:color=0x2b2b2b@0.25:t=fill")
    [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${footerRel}:fontsize=26:fontcolor=0x6b6255:x=(w-text_w)/2:y=962")
  } else {
    throw "Unknown card kind: $($card.Kind)"
  }

  if ($card.Kind -ne 'thanks') {
    $footerRel = Write-TextAsset ($id + '-footer') ([string]$Content.footer)
    [void]$filters.Add("drawbox=x=120:y=944:w=1680:h=2:color=0x2b2b2b@0.22:t=fill")
    [void]$filters.Add("drawtext=fontfile='$FontBody':textfile=${footerRel}:fontsize=24:fontcolor=0x6b6255:x=120:y=968")
  }

  $fadeOutStart = [Math]::Max(0.0, $duration - 0.45)
  [void]$filters.Add("fade=t=in:st=0:d=0.45:color=0xf4f0e6")
  [void]$filters.Add("fade=t=out:st=" + (Fmt $fadeOutStart) + ":d=0.45:color=0xf4f0e6")
  [void]$filters.Add("format=yuv420p[v]")
  $graph = ($filters -join ',')

  $bgPath = Join-Path $Root ([string]$Content.background)
  Invoke-FFmpeg @('-y', '-hide_banner', '-loglevel', 'error', '-loop', '1', '-framerate', '30', '-t', $df, '-i', $bgPath, '-filter_complex', $graph, '-map', '[v]', '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-g', '60', '-an', $outPath)
}

foreach ($it in $items) {
  if ($it.Type -ne 'card') { continue }
  $cardOutPath = Join-Path $Root $it.OutRel
  if (-not ($Resume -and (Test-Path -LiteralPath $cardOutPath))) {
    Render-Card $it
  }
  $actual = Get-MediaDuration $cardOutPath
  $it.ActualDuration = $actual
  Log ("Card clip {0,-20} planned={1,6}s actual={2,6}s" -f $it.Card.Id, (Fmt $it.Card.Duration), (Fmt $actual))
}

# ---------- Concatenate video track ----------
$concatList = Join-Path $EditDir 'concat-list.txt'
$concatLines = New-Object System.Collections.ArrayList
$offset = 0.0
foreach ($it in $items) {
  $it.FinalStart = [Math]::Round($offset, 3)
  $offset += [double]$it.ActualDuration
  $rel = (($it.OutRel -replace '\\', '/') -replace '^demo-recordings/edit/', '')
  [void]$concatLines.Add("file '$rel'")
}
[IO.File]::WriteAllText($concatList, (($concatLines -join "`n") + "`n"), [Text.UTF8Encoding]::new($false))
$videoTrack = Join-Path $EditDir 'video-noaudio.mp4'
Invoke-FFmpeg @('-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', $concatList, '-c', 'copy', '-an', $videoTrack)
$videoTrackDuration = Get-MediaDuration $videoTrack
Log ("Video track duration: " + (Fmt $videoTrackDuration) + " s (sum of items " + (Fmt $offset) + " s)")

# ---------- SRT ----------
function Format-SrtTime([double]$Seconds) {
  if ($Seconds -lt 0) { $Seconds = 0 }
  $ms = [long][Math]::Round($Seconds * 1000.0)
  $h = [int][Math]::Floor($ms / 3600000)
  $m = [int][Math]::Floor(($ms % 3600000) / 60000)
  $s = [int][Math]::Floor(($ms % 60000) / 1000)
  $r = [int]($ms % 1000)
  return ('{0:00}:{1:00}:{2:00},{3:000}' -f $h, $m, $s, $r)
}

$srtEntries = New-Object System.Collections.ArrayList
$srtIndex = 0
foreach ($it in $items) {
  if ($it.Type -ne 'raw') { continue }
  foreach ($line in $it.Lines) {
    $srtIndex++
    $startSec = $it.FinalStart + ($line.At - $it.Clip.Start) + 0.10
    $endSec = $startSec + $line.DisplayDur
    $clipEnd = $it.FinalStart + $it.ActualDuration - 0.08
    if ($endSec -gt $clipEnd) { $endSec = $clipEnd }
    if ($endSec -le $startSec + 0.3) { $endSec = $startSec + 0.8 }
    $block = ("{0}`r`n{1} --> {2}`r`n{3}`r`n" -f $srtIndex, (Format-SrtTime $startSec), (Format-SrtTime $endSec), $line.Text)
    [void]$srtEntries.Add($block)
  }
}
$srtText = ($srtEntries -join "`r`n")
$srtPath = Join-Path $EditDir 'final.srt'
[IO.File]::WriteAllText($srtPath, $srtText, [Text.UTF8Encoding]::new($false))
$srtPublic = Join-Path $Root 'demo-recordings\final-demo.srt'
[IO.File]::WriteAllText($srtPublic, $srtText, [Text.UTF8Encoding]::new($false))
Log ("SRT entries: " + $srtIndex)

# ---------- Narration track ----------
$placements = New-Object System.Collections.ArrayList
foreach ($it in $items) {
  if ($it.Type -eq 'card') {
    $card = $it.Card
    if ($card.TtsPath -and (Test-Path -LiteralPath $card.TtsPath)) {
      $startSec = $it.FinalStart + 0.80
      $latestStart = $it.FinalStart + $it.ActualDuration - $card.TtsDur - 0.35
      if ($startSec -gt $latestStart) { $startSec = [Math]::Max($it.FinalStart + 0.15, $latestStart) }
      [void]$placements.Add([pscustomobject]@{ Path = $card.TtsPath; StartSec = $startSec; Duration = $card.TtsDur; Label = $card.Id })
    }
  } else {
    foreach ($line in $it.Lines) {
      if (-not $line.FittedPath) { continue }
      $startSec = $it.FinalStart + ($line.At - $it.Clip.Start) + 0.10
      [void]$placements.Add([pscustomobject]@{ Path = $line.FittedPath; StartSec = $startSec; Duration = $line.FittedDur; Label = ("raw-{0:00}" -f $line.Index) })
    }
  }
}
$narrationWav = Join-Path $EditDir 'narration-track.wav'
Write-MasterWav $narrationWav ($videoTrackDuration + 0.20) $placements
Log ("Narration placements: " + $placements.Count)

# ---------- Final encode with burned subtitles + narration ----------
$finalOut = Join-Path $Root ([string]$Content.output)
if (Test-Path -LiteralPath $finalOut) { Remove-Item -LiteralPath $finalOut -Force }
$style = "FontName=Microsoft YaHei,FontSize=20,PrimaryColour=&H00242A1F,OutlineColour=&H30E6F0F4,BorderStyle=3,Outline=8,Shadow=0,MarginV=44,Alignment=2"
$fc = "[0:v]subtitles=demo-recordings/edit/final.srt:force_style='$style':original_size=1920x1080[v]"
Log 'Encoding final video (H.264 + AAC + burned subtitles)...'
Invoke-FFmpeg @(
  '-y', '-hide_banner', '-loglevel', 'error',
  '-i', $videoTrack,
  '-i', $narrationWav,
  '-filter_complex', $fc,
  '-map', '[v]', '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30',
  '-profile:v', 'high', '-level', '4.1',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
  '-t', (Fmt $videoTrackDuration),
  '-movflags', '+faststart',
  $finalOut
)

# ---------- Manifest & final verification ----------
$finalDuration = Get-MediaDuration $finalOut
$manifest = [ordered]@{
  generatedAt = (Get-Date).ToString('s')
  output = $finalOut
  outputDurationSec = [Math]::Round($finalDuration, 3)
  rawDurationSec = [Math]::Round($rawDuration, 3)
  plannedTotalSec = [Math]::Round($plannedTotal, 3)
  targetDurationSec = $target
  subtitleCount = $srtIndex
  narrationPlacements = $placements.Count
  cards = @($items | Where-Object { $_.Type -eq 'card' } | ForEach-Object {
    [ordered]@{ id = $_.Card.Id; kind = $_.Card.Kind; startSec = $_.FinalStart; durationSec = [Math]::Round($_.ActualDuration, 3); ttsSec = $_.Card.TtsDur }
  })
  rawClips = @($items | Where-Object { $_.Type -eq 'raw' } | ForEach-Object {
    [ordered]@{ index = $_.Clip.Index; startSec = $_.FinalStart; durationSec = [Math]::Round($_.ActualDuration, 3); rawStartSec = $_.Clip.Start; rawEndSec = $_.Clip.End }
  })
  srt = $srtPublic
  ttsVoice = $(if ($TtsAvailable) { $VoiceName } else { $null })
  browser = $timeline.browser
}
$manifestPath = Join-Path $EditDir 'manifest.json'
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 6), [Text.UTF8Encoding]::new($false))

$old = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$probeOut = & $script:FFprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,codec_type,width,height,r_frame_rate,channels -of default=noprint_wrappers=1 $finalOut 2>$null
$ErrorActionPreference = $old

Log ("FINAL: " + $finalOut)
$probeOut | ForEach-Object { Log ("  " + $_) }
Log ("Duration: " + (Fmt $finalDuration) + " s")
Log ("Manifest: " + $manifestPath)
Log ("SRT: " + $srtPublic)

if ($finalDuration -lt [double]$Content.minAcceptDurationSec -or $finalDuration -gt [double]$Content.maxAcceptDurationSec) {
  Log ("WARN: final duration " + (Fmt $finalDuration) + " s is outside accepted range " + $Content.minAcceptDurationSec + ".." + $Content.maxAcceptDurationSec + " s")
}
