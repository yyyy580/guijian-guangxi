# [依据: BE-10, BE-14, CT-04]
# 未认证请求 /api/chat：期望 401 + AUTH_REQUIRED，不应返回 SSE 流
$baseUrl = "http://localhost:8080"
$raw = (& curl.exe -s -o - -w "`nHTTP_STATUS:%{http_code}`n" -X POST "$baseUrl/api/chat") -join "`n"
$status = if ($raw -match 'HTTP_STATUS:(\d{3})') { [int]$Matches[1] } else { 0 }
$body = $raw -replace '\s*HTTP_STATUS:\d{3}\s*$', ''
if ($status -eq 401 -and $body -match 'AUTH_REQUIRED') {
  "PASS"
} elseif ($status -eq 401) {
  "FAIL: 401 但响应缺少 AUTH_REQUIRED"
} elseif ($status -eq 200 -and $raw -match 'event:') {
  "FAIL: 未认证请求走了 SSE（status 200 + event:）"
} else {
  "FAIL: 状态码 $status，响应 $($body.Trim())"
}