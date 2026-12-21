# [依据: BE-14, CT-05]
# 真实会话下请求 /api/chat：上游异常应以 degraded{degraded:true} 或 event:error 终止
$baseUrl = "http://localhost:8080"
$sessionRaw = (& curl.exe -s -X POST "$baseUrl/api/session") -join "`n"
$token = try { ($sessionRaw | ConvertFrom-Json).sessionToken } catch { $null }
if (-not $token) {
  "FAIL: 无法创建会话，响应 $sessionRaw"
  exit 1
}
$jsonFile = [System.IO.Path]::GetTempFileName()
try {
  [System.IO.File]::WriteAllText($jsonFile, '{"question":"ping"}', (New-Object System.Text.UTF8Encoding($false)))
  $raw = (& curl.exe -s -N --max-time 10 -o - -w "`nHTTP_STATUS:%{http_code}`n" -X POST "$baseUrl/api/chat" -H "X-Session-Token: $token" -H "Content-Type: application/json" --data-binary "@$jsonFile") -join "`n"
} finally {
  Remove-Item $jsonFile -Force -ErrorAction SilentlyContinue
}
$status = if ($raw -match 'HTTP_STATUS:(\d{3})') { [int]$Matches[1] } else { 0 }
$body = $raw -replace '\s*HTTP_STATUS:\d{3}\s*$', ''
if ($body -match 'event:\s*degraded' -and $body -match '"degraded"\s*:\s*true') {
  "PASS"
} elseif ($body -match 'event:\s*error') {
  "PASS"
} elseif ($body -match 'event:\s*delta' -and $body -match '"degraded"\s*:\s*false') {
  "EXPECTED_FAIL: 上游未触发异常，未进入降级/错误分支"
} else {
  "FAIL: 非 SSE 或连接超时（状态码 $status），响应 $($body.Trim())"
}
