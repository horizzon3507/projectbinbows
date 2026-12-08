#!/usr/bin/env bash
set -euo pipefail

echo "== checagem da maquina =="
nproc
free -h | head -2
df -h / | tail -1
if [ -e /dev/kvm ]; then
  echo "KVM: OK"
else
  echo "KVM: AUSENTE - emulacao pura, vai ser MUITO lento"
fi
grep -cE 'vmx|svm' /proc/cpuinfo || true

command -v docker >/dev/null || { echo "instalando docker"; curl -fsSL https://get.docker.com | sh; }

cd "$(dirname "$0")/stacks/win81"
mkdir -p storage
docker compose up -d
sleep 25

echo "== status =="
docker compose ps
echo
echo "== acompanhe a instalacao =="
echo "  docker logs -f win81"
echo
echo "== URL do console (pode levar ~30s para aparecer) =="
for i in $(seq 1 20); do
  url=$(docker logs win81-cloudflared-1 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | head -1 || true)
  [ -n "$url" ] && { echo "  $url"; exit 0; }
  sleep 3
done
echo "  nao apareceu ainda - rode: docker logs win81-cloudflared-1 | grep trycloudflare"
