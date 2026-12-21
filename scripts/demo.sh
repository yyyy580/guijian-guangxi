#!/usr/bin/env bash
# 阶段 9：一键生产模式演示（前端 build + 后端 jar + 静态托管 dist）
# 用法：bash scripts/demo.sh
# 约定：
# - 缺少 .env 直接退出；先 cp .env.example .env 并填写 LLM_API_KEY / DEMO_TOKEN
# - 端口 5173 / 8080 被占用时提示并退出（不自动 kill 旧进程，避免误杀其他服务）
# - 前端：cd frontend && npm ci（如缺依赖）→ 注入 VITE_DEMO_TOKEN → npm run build
# - 后端：cd backend && mvn -B -ntp -DskipTests package → java -jar target/guijian-guangxi-backend-*.jar
# - 静态托管：cd frontend && npm run preview -- --port 5173 --strictPort（Vite 预览静态服务器，SPA 回退）
# - Ctrl+C / SIGTERM 时通过 trap 优雅停止两个进程树并释放端口
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

log() { printf '[demo] %s\n' "$*"; }
fail() { printf '[demo] 错误：%s\n' "$*" >&2; exit 1; }

if [ ! -f .env ]; then
  fail ".env 不存在：请先执行 cp .env.example .env 并填入 LLM_API_KEY / DEMO_TOKEN"
fi

for cmd in node npm mvn java; do
  command -v "$cmd" >/dev/null 2>&1 || fail "未找到命令 $cmd，请先安装（前置：JDK 21+、Maven 3.9+、Node.js 20+）"
done

read_env() {
  local key="$1" line val
  line="$(grep -E "^[[:space:]]*${key}=" .env | tail -n 1 || true)"
  [ -n "$line" ] || { printf ''; return 0; }
  val="${line#*=}"
  val="${val%$'\r'}"
  val="${val#\"}"; val="${val%\"}"
  val="${val#\'}"; val="${val%\'}"
  printf '%s' "$val"
}

mask_token() {
  local t="${1:-}"
  if [ -z "$t" ]; then
    printf '（未设置，X-Demo-Token 通道禁用）'
  elif [ "${#t}" -le 4 ]; then
    printf '****（已设置）'
  else
    printf '%s****（共 %d 位，仅显示前 4 位）' "${t:0:4}" "${#t}"
  fi
}

# 返回 0 表示端口已被监听（同时探测 IPv4 127.0.0.1 与 IPv6 ::1，兼容仅监听 ::1 的 Vite）
port_in_use() {
  node -e 'const net=require("net");const port=Number(process.argv[1]);const hosts=["127.0.0.1","::1"];const tryHost=(i)=>{if(i>=hosts.length)process.exit(1);const s=net.connect({port,host:hosts[i]});let settled=false;s.setTimeout(600);const fail=()=>{if(settled)return;settled=true;s.destroy();tryHost(i+1)};s.on("connect",()=>{if(settled)return;settled=true;s.destroy();process.exit(0)});s.on("error",fail);s.on("timeout",fail)};tryHost(0)' "$1"
}

http_ready() {
  node -e 'fetch(process.argv[1],{method:"GET"}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))' "$1"
}

wait_ready() {
  local url="$1" name="$2" tries="${3:-120}" i
  for ((i = 1; i <= tries; i++)); do
    if http_ready "$url"; then
      return 0
    fi
    sleep 1
  done
  printf '[demo] 错误：等待 %s 就绪超时（%s）\n' "$name" "$url" >&2
  return 1
}

BACKEND_PID=""
FRONTEND_PID=""

kill_tree() {
  local pid="${1:-}"
  [ -n "$pid" ] || return 0
  if command -v pgrep >/dev/null 2>&1; then
    local child
    for child in $(pgrep -P "$pid" 2>/dev/null || true); do
      kill_tree "$child"
    done
  fi
  if [ -r "/proc/$pid/winpid" ] && command -v taskkill >/dev/null 2>&1; then
    local winpid
    winpid="$(cat "/proc/$pid/winpid" 2>/dev/null || true)"
    if [ -n "$winpid" ]; then
      taskkill //F //T //PID "$winpid" >/dev/null 2>&1 || true
    fi
  fi
  kill -TERM "$pid" 2>/dev/null || true
}

cleanup() {
  local code=$?
  trap - EXIT INT TERM
  if [ -n "$FRONTEND_PID" ] || [ -n "$BACKEND_PID" ]; then
    log "正在停止前端与后端进程..."
    kill_tree "$FRONTEND_PID"
    kill_tree "$BACKEND_PID"
    [ -n "$FRONTEND_PID" ] && wait "$FRONTEND_PID" 2>/dev/null || true
    [ -n "$BACKEND_PID" ] && wait "$BACKEND_PID" 2>/dev/null || true
    log "已停止，端口 5173 / 8080 已释放"
  fi
  exit "$code"
}
trap cleanup EXIT INT TERM

DEMO_TOKEN_VALUE="$(read_env DEMO_TOKEN)"
if [ -z "$DEMO_TOKEN_VALUE" ]; then
  log "警告：.env 中 DEMO_TOKEN 为空，后端将禁用 X-Demo-Token 通道（仅会话鉴权）"
fi

if port_in_use 8080; then
  fail "端口 8080 已被占用；请先停止占用进程（本脚本不自动 kill 旧进程）"
fi
if port_in_use 5173; then
  fail "端口 5173 已被占用；请先停止占用进程（本脚本不自动 kill 旧进程）"
fi

if [ ! -d frontend/node_modules ]; then
  log "未找到 frontend/node_modules，执行 npm ci（首次安装依赖）..."
  ( cd frontend && npm ci )
fi

log "构建前端生产包（VITE_DEMO_TOKEN 从 .env 的 DEMO_TOKEN 注入）..."
VITE_API_BASE_VALUE="$(read_env VITE_API_BASE_URL)"
if [ -n "$VITE_API_BASE_VALUE" ]; then
  ( cd frontend && VITE_API_BASE_URL="$VITE_API_BASE_VALUE" VITE_DEMO_TOKEN="$DEMO_TOKEN_VALUE" npm run build )
else
  ( cd frontend && VITE_DEMO_TOKEN="$DEMO_TOKEN_VALUE" npm run build )
fi

log "打包后端 jar（mvn -B -ntp -DskipTests package）..."
( cd backend && mvn -B -ntp -DskipTests package )

JAR_REL="$(cd backend && ls target/guijian-guangxi-backend-*.jar 2>/dev/null | grep -v '\.original$' | head -n 1 || true)"
if [ -z "$JAR_REL" ]; then
  fail "未找到 backend/target/guijian-guangxi-backend-*.jar，打包结果异常"
fi

log "启动后端（生产模式）：cd backend && java -jar $JAR_REL"
( cd backend && exec java -jar "$JAR_REL" ) &
BACKEND_PID=$!

if ! wait_ready "http://localhost:8080/api/health" "后端 :8080" 120; then
  fail "后端启动失败，请检查上方日志"
fi
log "后端已就绪：http://localhost:8080"

log "启动静态托管：cd frontend && npm run preview -- --port 5173 --strictPort"
( cd frontend && exec npm run preview -- --port 5173 --strictPort ) &
FRONTEND_PID=$!

if ! wait_ready "http://localhost:5173/" "前端 :5173" 90; then
  fail "静态托管启动失败，请检查上方日志"
fi

cat <<EOF

==============================================
 桂见广西 · 生产模式演示已启动
 前端（dist 静态托管）：http://localhost:5173
 后端（jar 生产模式）：http://localhost:8080/api/health
 演示 Token（X-Demo-Token）：$(mask_token "$DEMO_TOKEN_VALUE")
 提示：演示 Token 非机密（已打包进前端 bundle），仅用于防止误调用；生产部署请替换为后端会话鉴权
 按 Ctrl+C 优雅停止前后端两个进程
==============================================
EOF

while kill -0 "$BACKEND_PID" 2>/dev/null && kill -0 "$FRONTEND_PID" 2>/dev/null; do
  sleep 1
done
printf '[demo] 错误：后端或前端进程意外退出，正在清理另一进程...\n' >&2
exit 1
