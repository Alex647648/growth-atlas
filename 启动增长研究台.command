#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  set +u
  source "$HOME/.nvm/nvm.sh"
  set -u
fi
if ! command -v node >/dev/null; then
  echo "请安装 Node.js 22.12 或更高版本。"
  exit 1
fi
url=http://127.0.0.1:46197
if curl -fsS --max-time 2 "$url/health" 2>/dev/null | grep -q 'growth-atlas-v2'; then
  open "$url/"
  exit 0
fi
if [[ ! -d node_modules ]]; then npm ci; fi
(
  for attempt in {1..20}; do
    if curl -fsS --max-time 1 "$url/health" 2>/dev/null | grep -q 'growth-atlas-v2'; then
      open "$url/"
      exit 0
    fi
    sleep 1
  done
) &
echo "请保留此窗口。按 Control C 停止本机服务。"
exec node server/start.js
