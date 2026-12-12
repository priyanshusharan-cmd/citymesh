$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SelectVoice('Microsoft Zira Desktop')
$voice.Rate = 0
$lines = Get-Content -LiteralPath src/chapters.json -Raw -Encoding UTF8 | ConvertFrom-Json
New-Item -ItemType Directory -Path src/narration -Force | Out-Null
$wav = Join-Path (Get-Location) 'src/narration/line.wav'
try {
 for ($i=0; $i -lt $lines.Count; $i++) {
  $voice.SetOutputToWaveFile($wav)
  $voice.Speak($lines[$i].line)
  $voice.SetOutputToNull()
  ffmpeg -nostdin -loglevel error -y -i $wav -codec:a libmp3lame -b:a 64k "src/narration/$i.mp3"
  if ($LASTEXITCODE -ne 0) { throw "Unable to encode chapter $i" }
 }
} finally { $voice.Dispose() }
Remove-Item -LiteralPath $wav
