# [依据: BE-02, BE-13]
# 无 token 请求 /api/health → 期望 200（白名单放行），dependencies 含 llm/tts/content
$baseUrl = "http://localhost:8080"
$raw = (& curl.exe -s -o - -w "`nHTTP_STATUS:%{http_code}`n" "$baseUrl/api/health") -join "`n"
$status = if ($raw -match 'HTTP_STATUS:(\d{3})') { [int]$Matches[1] } else { 0 }
$body = $raw -replace '\s*HTTP_STATUS:\d{3}\s*$', ''
$ok = $status -eq 200 -and $body -match '"status"' -and $body -match '"llm"' -and $body -match '"tts"' -and $body -match '"content"'
if ($ok) {
  "PASS"
} else {
  "FAIL: 状态码 $status，响应 $($body.Trim())"
}