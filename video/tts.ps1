# ============================================================================
#  TTS 配音：调用 Windows 中文语音（Microsoft Huihui zh-CN）
#  —— 两遍：
#     1) 标定：用固定一段样本测出这台机器上"每个 SAPI Rate 对应多少字/秒"
#     2) 渲染：按标定曲线给每段挑语速，逐段合成到自己的 wav
#  输出：build\vo\*.wav + build\vo-report.json（目标/实际/偏差）
#
#  注意：本文件必须存成 UTF-8 with BOM，否则 Windows PowerShell 5.1 会把中文读乱。
# ============================================================================
chcp 65001 > $null
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Speech

$Root     = Split-Path -Parent $MyInvocation.MyCommand.Path
$OutDir   = Join-Path $Root 'build\vo'
$PlanFile = Join-Path $Root 'build\tts-plan.json'
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$plan  = Get-Content $PlanFile -Raw -Encoding UTF8 | ConvertFrom-Json
$fmt   = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice('Microsoft Huihui Desktop')
$synth.SetOutputToNull()

# 一句话一次念完：只用逗号，不换行（换行会被当成句末，停很久）
function Join-OneLine([string[]]$lines) {
    $t = ($lines -join '')
    $t = $t -replace '——', '，'
    $t = $t -replace '[！？]', '，'
    $t = $t -replace '。$', ''
    $t = $t -replace '""', ''
    $t = $t -replace '""', ''
    return $t
}

function Measure-Wav([string]$file) {
    $fs = [System.IO.File]::OpenRead($file)
    $br = New-Object System.IO.BinaryReader($fs)
    $null = $br.ReadBytes(12)
    $byteRate = 0; $dataLen = 0
    while ($fs.Position -lt $fs.Length - 8) {
        $id = [System.Text.Encoding]::ASCII.GetString($br.ReadBytes(4))
        $size = $br.ReadInt32()
        if ($id -eq 'fmt ') {
            $null = $br.ReadInt16(); $null = $br.ReadInt16(); $null = $br.ReadInt32()
            $byteRate = $br.ReadInt32()
            $null = $br.ReadBytes([math]::Max(0, $size - 12))
        } elseif ($id -eq 'data') {
            $dataLen = $size; $fs.Seek($size, 'Current') | Out-Null
        } else {
            $fs.Seek($size, 'Current') | Out-Null
        }
    }
    $br.Close(); $fs.Close()
    if ($byteRate -le 0) { return 0 }
    return [math]::Round($dataLen / $byteRate, 3)
}

# ---- 第一遍：标定每个 Rate 的速度（字/秒），含句内标点的停顿 ----
$calibText = '今天有点累，想先歇会儿，回来就好啦，一起吃饭吧'
$calibChars = 24
$calib = @{}
foreach ($r in -4..4) {
    $tmp = Join-Path $Root 'build\_calib.wav'
    $synth.Rate = $r
    $synth.SetOutputToWaveFile($tmp, $fmt)
    $synth.Speak($calibText)
    $synth.SetOutputToNull()
    $sec = Measure-Wav $tmp
    $calib[$r] = [math]::Round($calibChars / [math]::Max($sec, 0.01), 3)
    Write-Host ("  标定 Rate {0,3} → {1,5} 字/秒 (样本 {2}s)" -f $r, $calib[$r], $sec)
}
$rateList = ($calib.Keys | Sort-Object)

# 给定目标字/秒，挑最接近的 Rate
function Pick-Rate([double]$cps) {
    $best = $rateList[0]; $bestD = [double]::MaxValue
    foreach ($r in $rateList) {
        $d = [math]::Abs($calib[$r] - $cps)
        if ($d -lt $bestD) { $bestD = $d; $best = $r }
    }
    return $best
}

# ---- 第二遍：逐段渲染，并做"实测反馈"的一轮微调 ----
# 只按标定曲线挑速率会有系统偏差（每句标点多少不同），所以念完立刻量一次：
# 超时的段补 +1 档重念；念太快的段不追（追会把语速拉慢、听起来假）。最多补两轮。
$results = @()
foreach ($seg in $plan.segments) {
    $text = (Join-OneLine $seg.lines)
    $chars = ($text -replace '[，、：]', '').Length
    $cps = $chars / [math]::Max($seg.dur, 0.01)
    $rate = Pick-Rate $cps
    $file = Join-Path $OutDir ('{0:d2}-{1}.wav' -f $seg.idx, $seg.id)
    $sec = 0
    for ($attempt = 0; $attempt -lt 3; $attempt++) {
        $synth.Rate = $rate
        $synth.SetOutputToWaveFile($file, $fmt)
        $synth.Speak($text)
        $synth.SetOutputToNull()
        $sec = Measure-Wav $file
        $over = $sec - $seg.dur
        if ($over -le 0.15 -or $rate -ge 8) { break }
        $rate = [math]::Min(8, $rate + 1)
    }
    $results += [pscustomobject]@{
        idx = $seg.idx; id = $seg.id; rate = $rate
        target = [math]::Round($seg.dur, 3); actual = $sec
        diff = [math]::Round($sec - $seg.dur, 3)
        chars = $chars; cps = [math]::Round($chars / [math]::Max($sec, 0.01), 2)
        text = $text; file = $file
    }
}
$synth.Dispose()

# 注意：必须写成不带 BOM 的 UTF-8，否则 Node 读 JSON 会因为 BOM 报错
$jsonPath = Join-Path $Root 'build\vo-report.json'
[System.IO.File]::WriteAllText($jsonPath, ($results | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false)))
$results | Format-Table idx, id, rate, target, actual, diff, cps -AutoSize
$totT = ($results | Measure-Object target -Sum).Sum
$totA = ($results | Measure-Object actual -Sum).Sum
Write-Host ("目标 {0}s / 实际 {1}s / 偏差 {2}s" -f [math]::Round($totT,1), [math]::Round($totA,1), [math]::Round($totA-$totT,1))
