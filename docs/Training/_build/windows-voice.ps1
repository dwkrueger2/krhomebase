# file: docs/Training/_build/windows-voice.ps1
# Reads each text of a JSON list aloud with a voice installed in Windows, into WAV files. Called by speech.mjs only.
# Nothing leaves the computer. The list: [{ "text": "...", "file": "C:\\...\\name.wav" }]
param([Parameter(Mandatory)] [string] $List, [string] $Voice = 'Microsoft Zira Desktop', [int] $Rate = 0)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$Speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  try { $Speaker.SelectVoice($Voice) }
  catch {
    Write-Host "The voice '$Voice' is not installed on this computer." -ForegroundColor Red
    Write-Host "Install the English (United States) speech pack in Windows Settings, Time & language, Speech. Then run the build again." -ForegroundColor Cyan
    throw "The voice '$Voice' is not installed on this computer."
  }
  $Speaker.Rate = $Rate
  $Format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(24000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
  $Items = [System.IO.File]::ReadAllText($List, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
  foreach ($Item in $Items) {
    $Speaker.SetOutputToWaveFile($Item.file, $Format)
    $Speaker.Speak($Item.text)
    $Speaker.SetOutputToNull()
  }
}
finally { $Speaker.Dispose() }
