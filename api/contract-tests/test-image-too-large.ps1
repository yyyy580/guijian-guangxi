# [依据: BE-08, CT-04]
# /api/vision 超 8 MiB：期望 413 + PAYLOAD_TOO_LARGE（真实会话）
$baseUrl = "http://localhost:8080"
$sessionRaw = (& curl.exe -s -X POST "$baseUrl/api/session") -join "`n"
$token = try { ($sessionRaw | ConvertFrom-Json).sessionToken } catch { $null }
if (-not $token) {
  "FAIL: 无法创建会话，响应 $sessionRaw"
  exit 1
}
$tmpFile = [System.IO.Path]::GetTempFileName()
try {
  $bytes = New-Object byte[] 8388609
  [System.IO.File]::WriteAllBytes($tmpFile, $bytes)
  $raw = (& curl.exe -s -o - -w "`nHTTP_STATUS:%{http_code}`n" -X POST "$baseUrl/api/vision" -H "X-Session-Token: $token" -H "Content-Type: application/json" --data-binary "@$tmpFile") -join "`n"
  $status = if ($raw -match 'HTTP_STATUS:(\d{3})') { [int]$Matches[1] } else { 0 }
  $body = $raw -replace '\s*HTTP_STATUS:\d{3}\s*$', ''
  if ($status -eq 413 -and $body -match 'PAYLOAD_TOO_LARGE') {
    "PASS"
  } else {
    "FAIL: 期望 413 + PAYLOAD_TOO_LARGE，实际状态码 $status，响应 $($body.Trim())"
  }
} finally {
  Remove-Item $tmpFile -Force -ErrorAction SilentlyContinue
}
