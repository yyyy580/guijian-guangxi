# [依据: BE-04, CT-04]
# 格式正确的 43 位伪 token → 期望 401 + SESSION_EXPIRED
$baseUrl = "http://localhost:8080"
$token = 'a' * 43
$raw = (& curl.exe -s -o - -w "`nHTTP_STATUS:%{http_code}`n" -X POST "$baseUrl/api/chat" -H "X-Session-Token: $token") -join "`n"
$status = if ($raw -match 'HTTP_STATUS:(\d{3})') { [int]$Matches[1] } else { 0 }
$body = $raw -replace '\s*HTTP_STATUS:\d{3}\s*$', ''
if ($status -eq 401 -and $body -match 'SESSION_EXPIRED') {
  "PASS"
} else {
  "FAIL: 状态码 $status，响应 $($body.Trim())"
}