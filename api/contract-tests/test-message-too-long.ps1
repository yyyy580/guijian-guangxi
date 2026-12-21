# [依据: BE-07, CT-04]
# 输入校验表 L328：question 500 码点放行（边界正向对照）、501 码点 → 400 INVALID_ARGUMENT（超限负向）
$baseUrl = "http://localhost:8080"
$sessionRaw = (& curl.exe -s -X POST "$baseUrl/api/session") -join "`n"
$token = try { ($sessionRaw | ConvertFrom-Json).sessionToken } catch { $null }
if (-not $token) {
  "FAIL: 无法创建会话，响应 $sessionRaw"
  exit 1
}
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$boundaryFile = [System.IO.Path]::GetTempFileName()
$tooLongFile = [System.IO.Path]::GetTempFileName()
$fail = $null
try {
  [System.IO.File]::WriteAllText($boundaryFile, '{"question":"' + ('a' * 500) + '"}', $utf8NoBom)
  [System.IO.File]::WriteAllText($tooLongFile, '{"question":"' + ('a' * 501) + '"}', $utf8NoBom)

  $boundaryStatus = [int](& curl.exe -s --max-time 3 -o NUL -w "%{http_code}" -X POST "$baseUrl/api/chat" -H "X-Session-Token: $token" -H "Content-Type: application/json" --data-binary "@$boundaryFile")
  if ($boundaryStatus -ne 200) {
    $fail = "FAIL: 500 码点边界正向失败（可能 JSON 传输错误），实际状态码 $boundaryStatus"
  } else {
    $raw = (& curl.exe -s -o - -w "`nHTTP_STATUS:%{http_code}`n" -X POST "$baseUrl/api/chat" -H "X-Session-Token: $token" -H "Content-Type: application/json" --data-binary "@$tooLongFile") -join "`n"
    $status = if ($raw -match 'HTTP_STATUS:(\d{3})') { [int]$Matches[1] } else { 0 }
    $body = $raw -replace '\s*HTTP_STATUS:\d{3}\s*$', ''
    if ($status -ne 400 -or $body -notmatch 'INVALID_ARGUMENT') {
      $fail = "FAIL: 501 码点期望 400 + INVALID_ARGUMENT，实际 $status，响应 $($body.Trim())"
    }
  }
} finally {
  Remove-Item $boundaryFile, $tooLongFile -Force -ErrorAction SilentlyContinue
}
if ($fail) {
  $fail
  exit 1
}
"PASS"
