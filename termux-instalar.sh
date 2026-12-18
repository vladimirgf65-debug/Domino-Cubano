#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
pkg update -y
pkg install -y python git
if [ ! -d "$HOME/Domino-Cubano" ]; then
  git clone https://github.com/vladimirgf65-debug/Domino-Cubano.git "$HOME/Domino-Cubano"
else
  git -C "$HOME/Domino-Cubano" pull --ff-only
fi
cd "$HOME/Domino-Cubano"
python -m unittest discover -s tests -v
printf '\nInstalación y pruebas terminadas. Carpeta: %s\n' "$PWD"
