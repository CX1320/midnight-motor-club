#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sandbox=$(mktemp -d)
trap 'rm -rf -- "$sandbox"' EXIT
export HOME="$sandbox/home" XDG_DATA_HOME="$sandbox/data with spaces" 
export TEST_LOG="$sandbox/browser.log"
mkdir -p "$HOME" "$sandbox/bin"
export PATH="$sandbox/bin:$PATH"
# Exercise the launch contract without starting a real browser.
cat > "$sandbox/bin/flatpak" <<'FAKE'
#!/usr/bin/env bash
case "$1" in
 info) [[ "${TEST_FLATPAK:-chrome}" == chrome && "$2" == com.google.Chrome ]] ;;
 run) printf '%s\n' "$@" > "$TEST_LOG" ;;
 *) exit 99 ;;
esac
FAKE
cat > "$sandbox/bin/google-chrome-stable" <<'FAKE'
#!/usr/bin/env bash
printf '%s\n' "$@" > "$TEST_LOG"
FAKE
chmod +x "$sandbox/bin/"*
bash linux/install-mmc-linux.sh
desktop="$XDG_DATA_HOME/applications/midnight-motor-club.desktop"
launcher="$XDG_DATA_HOME/midnight-motor-club/mmc-launcher"
icon="$XDG_DATA_HOME/icons/hicolor/512x512/apps/midnight-motor-club.png"
test -x "$launcher"
test -f "$desktop"
cmp "$icon" pwa/icon-512.png
grep -Fx "Exec=\"$launcher\"" "$desktop"
if command -v desktop-file-validate >/dev/null 2>&1; then desktop-file-validate "$desktop"; fi
"$launcher"
printf '%s\n' run com.google.Chrome '--app=https://cx1320.github.io/midnight-motor-club/' > "$sandbox/expected"
cmp "$sandbox/expected" "$TEST_LOG"
TEST_FLATPAK=absent "$launcher"
printf '%s\n' '--app=https://cx1320.github.io/midnight-motor-club/' > "$sandbox/expected"
cmp "$sandbox/expected" "$TEST_LOG"
# Reinstall safely and only remove our own files on uninstall.
bash linux/install-mmc-linux.sh
touch "$XDG_DATA_HOME/applications/other.desktop"
touch "$HOME/keep-browser-data"
bash linux/install-mmc-linux.sh --uninstall
test ! -e "$desktop"
test ! -e "$launcher"
test ! -e "$icon"
test -f "$XDG_DATA_HOME/applications/other.desktop"
test -f "$HOME/keep-browser-data"
echo 'User-local install, icon integrity, desktop entry, Flatpak/native Chrome launch, reinstall and non-destructive uninstall passed.'
