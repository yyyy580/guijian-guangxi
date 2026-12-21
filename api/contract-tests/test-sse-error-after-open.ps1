# [依据: BE-14, CT-05]
# 真实会话 + stub 故障注入：SSE 流打开并收到 delta 后上游异常 → 后端必须终止流并给出降级/错误终态
# 前置：后端以 LLM_PROVIDER=stub 运行（故障注入标记 __STUB_FAIL_AFTER_DELTA__ 仅在 StubLlmAdapter 生效）
# 契约口径：ChatController 按 SC-04 对上游异常返回 event: degraded + done{degraded:true}；
#            event: error 仅用于流打开后的内部错误（如超时）。本脚本要求「先收到 delta，再以 degraded{true} 或 error 终止」
$baseUrl = "http://localhost:8080"
$sessionRaw = (& curl.exe -s -X POST "$baseUrl/api/session") -join "`n"
$token = try { ($sessionRaw | ConvertFrom-Json).sessionToken } catch { $null }
if (-not $token) {
  "FAIL: 无法创建会话，响应 $sessionRaw"
  exit 1
}
$jsonFile = [System.IO.Path]::GetTempFileName()
try {
  $payload = '{"question":"ping __STUB_FAIL_AFTER_DELTA__"}'
  [System.IO.File]::WriteAllText($jsonFile, $payload, (New-Object System.Text.UTF8Encoding($false)))
  $raw = (& curl.exe -s -N --max-time 10 -o - -w "`nHTTP_STATUS:%{http_code}`n" -X POST "$baseUrl/api/chat" -H "X-Session-Token: $token" -H "Content-Type: application/json" --data-binary "@$jsonFile") -join "`n"
} finally {
  Remove-Item $jsonFile -Force -ErrorAction SilentlyContinue
}
$status = if ($raw -match 'HTTP_STATUS:(\d{3})') { [int]$Matches[1] } else { 0 }
$body = $raw -replace '\s*HTTP_STATUS:\d{3}\s*$', ''
if ($status -ne 200 -or $body -notmatch 'event:') {
  "FAIL: 非 SSE 或状态码异常（状态码 $status），响应 $($body.Trim())"
  exit 1
}
if ($body -notmatch 'event:\s*delta') {
  "FAIL: 未收到故障注入前的 delta 事件，无法证明『已产生 delta 后异常』链路，响应 $($body.Trim())"
  exit 1
}
$hasDegradedTerminal = ($body -match 'event:\s*degraded') -and ($body -match '"degraded"\s*:\s*true')
$hasErrorTerminal = $body -match 'event:\s*error'
if ($hasDegradedTerminal -or $hasErrorTerminal) {
  "PASS"
} else {
  "FAIL: delta 后未收到 degraded{degraded:true} 或 error 终止事件，响应 $($body.Trim())"
  exit 1
}
