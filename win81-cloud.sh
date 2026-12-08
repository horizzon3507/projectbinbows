#!/usr/bin/env bash
set -euo pipefail

echo "== checagem da máquina =="
nproc
free -h | head -2
df -h / | tail -1
if [ -e /dev/kvm ]; then
  echo "KVM: OK"
else
  echo "KVM: AUSENTE — emulação pura, vai ser MUITO lento"
fi
grep -cE 'vmx|svm' /proc/cpuinfo || true

command -v docker >/dev/null || { echo "instalando docker"; curl -fsSL https://get.docker.com | sh; }

mkdir -p ~/win81/storage && cd ~/win81

cat > compose.yaml <<'YAML'
name: win81
services:
  windows:
    image: dockurr/windows
    container_name: win81
    environment:
      VERSION: "8.1"
      RAM_SIZE: "8G"
      CPU_CORES: "6"
      DISK_SIZE: "64G"
    devices:
      - /dev/kvm
    cap_add:
      - NET_ADMIN
    ports:
      - "127.0.0.1:8006:8006"
    volumes:
      - ./storage:/storage
    restart: unless-stopped
YAML

docker compose up -d
sleep 25
docker logs --tail 25 win81
