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
docker logs --tail 25 win81
