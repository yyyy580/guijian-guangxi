# 阶段 9：一键生产模式演示（Windows PowerShell 5+ / PowerShell 7）
# 用法：powershell -ExecutionPolicy Bypass -File scripts\demo.ps1
# 约定：
# - 缺少 .env 直接退出；先 Copy-Item .env.example .env 并填写 LLM_API_KEY / DEMO_TOKEN
# - 端口 5173 / 8080 被占用时提示并退出（不自动 kill 旧进程，避免误杀其他服务）
# - 前端：cd frontend && npm ci（如缺依赖）→ 注入 VITE_DEMO_TOKEN → npm run build
# - 后端：cd backend && mvn -B -ntp -DskipTests package → java -jar target/guijian-guangxi-backend-*.jar
# - 静态托管：cd frontend && npm run preview -- --port 5173 --strictPort（Vite 预览静态服务器，SPA 回退）
# - Ctrl+C / 退出时在 finally 中通过 taskkill /T 停止两个进程树并释放端口
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Fail([string]$Message) {
  Write-Host "[demo] 错误：$Message" -ForegroundColor Red
  exit 1
}

function Log([string]$Message) {
  Write-Host "[demo] $Message"
}

$EnvFile = Join-Path $Root '.env'
if (-not (Test-Path -LiteralPath $EnvFile)) {
  Fail '.env 不存在：请先执行 Copy-Item .env.example .env 并填入 LLM_API_KEY / DEMO_TOKEN'
}

function Get-DotEnvValue([string]$Key) {
  $pattern = '^\s*' + [regex]::Escape($Key) + '='
  $line = Get-Content -LiteralPath $EnvFile -Encoding UTF8 | Where-Object { $_ -match $pattern } | Select-Object -Last 1
  if (-not $line) { return '' }
  $value = $line.Substring($line.IndexOf('=') + 1).Trim()
  if ($value.Length -ge 2) {
    $first = $value.Substring(0, 1)
    $last = $value.Substring($value.Length - 1, 1)
    if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
      $value = $value.Substring(1, $value.Length - 2)
    }
  }
  return $value
}

function Get-MaskedToken([string]$Token) {
  if ([string]::IsNullOrEmpty($Token)) { return '（未设置，X-Demo-Token 通道禁用）' }
  if ($Token.Length -le 4) { return '****（已设置）' }
  return $Token.Substring(0, 4) + '****（共 ' + $Token.Length + ' 位，仅显示前 4 位）'
}

foreach ($cmd in @('node', 'npm.cmd', 'mvn.cmd', 'java')) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Fail "未找到命令 $cmd，请先安装（前置：JDK 21+、Maven 3.9+、Node.js 20+）"
  }
}

function Invoke-NodeCheck([string]$Js) {
  try {
    & node -e $Js 2>$null | Out-Null
    return ($LASTEXITCODE -eq 0)
  } catch {
    return $false
  }
}

function Test-PortInUse([int]$Port) {
  # 同时探测 IPv4 127.0.0.1 与 IPv6 ::1，兼容仅监听 ::1 的 Vite
  $js = "const net=require('net');const port=$Port;const hosts=['127.0.0.1','::1'];const tryHost=(i)=>{if(i>=hosts.length)process.exit(1);const s=net.connect({port,host:hosts[i]});let settled=false;s.setTimeout(600);const fail=()=>{if(settled)return;settled=true;s.destroy();tryHost(i+1)};s.on('connect',()=>{if(settled)return;settled=true;s.destroy();process.exit(0)});s.on('error',fail);s.on('timeout',fail)};tryHost(0)"
  return (Invoke-NodeCheck $js)
}

function Wait-HttpReady([string]$Url, [string]$Name, [int]$TimeoutSeconds) {
  $js = "fetch('$Url').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Invoke-NodeCheck $js) { return $true }
    Start-Sleep -Milliseconds 800
  }
  Write-Host "[demo] 错误：等待 $Name 就绪超时（$Url）" -ForegroundColor Red
  return $false
}

function Stop-ProcessTree($Process) {
  if ($null -eq $Process) { return }
  try {
    if (-not $Process.HasExited) {
      & taskkill.exe /PID $Process.Id /T /F 2>$null | Out-Null
    }
  } catch {
    # 已退出则忽略
  }
}

function Invoke-Native([string]$FilePath, [string[]]$Arguments, [string]$WorkingDirectory) {
  Push-Location $WorkingDirectory
  try {
    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$FilePath $($Arguments -join ' ') 失败（exit=$LASTEXITCODE）" }
  } finally {
    Pop-Location
  }
}

$demoToken = Get-DotEnvValue 'DEMO_TOKEN'
if ([string]::IsNullOrEmpty($demoToken)) {
  Log '警告：.env 中 DEMO_TOKEN 为空，后端将禁用 X-Demo-Token 通道（仅会话鉴权）'
}

if (Test-PortInUse 8080) {
  Fail '端口 8080 已被占用；请先停止占用进程（本脚本不自动 kill 旧进程）'
}
if (Test-PortInUse 5173) {
  Fail '端口 5173 已被占用；请先停止占用进程（本脚本不自动 kill 旧进程）'
}

$backendDir = Join-Path $Root 'backend'
$frontendDir = Join-Path $Root 'frontend'
if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
  Log '未找到 frontend\node_modules，执行 npm ci（首次安装依赖）...'
  Invoke-Native 'npm.cmd' @('ci') $frontendDir
}

Log '构建前端生产包（VITE_DEMO_TOKEN 从 .env 的 DEMO_TOKEN 注入）...'
$env:VITE_DEMO_TOKEN = $demoToken
$viteBase = Get-DotEnvValue 'VITE_API_BASE_URL'
if (-not [string]::IsNullOrEmpty($viteBase)) {
  $env:VITE_API_BASE_URL = $viteBase
}
Invoke-Native 'npm.cmd' @('run', 'build') $frontendDir

Log '打包后端 jar（mvn -B -ntp -DskipTests package）...'
Invoke-Native 'mvn.cmd' @('-B', '-ntp', '-DskipTests', 'package') $backendDir

$jarFile = Get-ChildItem -LiteralPath (Join-Path $backendDir 'target') -Filter 'guijian-guangxi-backend-*.jar' |
  Where-Object { $_.Name -notlike '*.original' } | Select-Object -First 1
if ($null -eq $jarFile) {
  Fail '未找到 backend\target\guijian-guangxi-backend-*.jar，打包结果异常'
}

$backendProc = $null
$frontendProc = $null
$script:ExitCode = 0
# Ctrl+C：接管控制台取消事件，置位后跳出等待循环，在 finally 中回收两个进程树（交互式与脚本方式均生效）
$state = @{ Stop = $false }
$cancelHandler = [ConsoleCancelEventHandler]{
  param($sender, $eventArgs)
  $eventArgs.Cancel = $true
  $state.Stop = $true
}
try { [Console]::add_CancelKeyPress($cancelHandler) } catch { }
try {
  Log "启动后端（生产模式）：cd backend && java -jar target\$($jarFile.Name)"
  $backendProc = Start-Process -FilePath 'java' -ArgumentList @('-jar', (Join-Path 'target' $jarFile.Name)) -WorkingDirectory $backendDir -NoNewWindow -PassThru
  if (-not (Wait-HttpReady 'http://localhost:8080/api/health' '后端 :8080' 120)) {
    Fail '后端启动失败，请检查上方日志'
  }
  Log '后端已就绪：http://localhost:8080'

  Log '启动静态托管：cd frontend && npm run preview -- --port 5173 --strictPort'
  $frontendProc = Start-Process -FilePath 'npm.cmd' -ArgumentList @('run', 'preview', '--', '--port', '5173', '--strictPort') -WorkingDirectory $frontendDir -NoNewWindow -PassThru
  if (-not (Wait-HttpReady 'http://localhost:5173/' '前端 :5173' 90)) {
    Fail '静态托管启动失败，请检查上方日志'
  }

  Write-Host ''
  Write-Host '=============================================='
  Write-Host ' 桂见广西 · 生产模式演示已启动'
  Write-Host ' 前端（dist 静态托管）：http://localhost:5173'
  Write-Host ' 后端（jar 生产模式）：http://localhost:8080/api/health'
  Write-Host (' 演示 Token（X-Demo-Token）：' + (Get-MaskedToken $demoToken))
  Write-Host ' 提示：演示 Token 非机密（已打包进前端 bundle），仅用于防止误调用；生产部署请替换为后端会话鉴权'
  Write-Host ' 按 Ctrl+C 优雅停止前后端两个进程'
  Write-Host '=============================================='

  while (-not $state.Stop -and -not $backendProc.HasExited -and -not $frontendProc.HasExited) {
    Start-Sleep -Milliseconds 250
  }
  if ($state.Stop) {
    Log '收到 Ctrl+C，正在优雅停止前后端两个进程...'
  } else {
    Write-Host '[demo] 错误：后端或前端进程意外退出，正在清理另一进程...' -ForegroundColor Yellow
    $script:ExitCode = 1
  }
} catch {
  Write-Host "[demo] 错误：$($_.Exception.Message)" -ForegroundColor Red
  $script:ExitCode = 1
} finally {
  try { [Console]::remove_CancelKeyPress($cancelHandler) } catch { }
  Log '正在停止前端与后端进程...'
  Stop-ProcessTree $frontendProc
  Stop-ProcessTree $backendProc
  Log '已停止，端口 5173 / 8080 已释放'
}
exit $script:ExitCode
