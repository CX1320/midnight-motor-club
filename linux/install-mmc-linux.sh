#!/usr/bin/env bash
# Midnight Motor Club — user-local Linux desktop launcher installer.
# No sudo, package installs, browser profile changes or Flatpak overrides.
set -euo pipefail
if [[ "$(uname -s)" != Linux || $EUID -eq 0 ]]; then
  printf '%s\n' 'Run this installer as your normal Linux desktop user, not with sudo.' >&2
  exit 1
fi
data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}
# The XDG standard requires an absolute path.
[[ "$data_home" == /* && "$data_home" != *$'\n'* && "$data_home" != *$'\r'* ]] || { echo 'Invalid XDG_DATA_HOME.' >&2; exit 1; }
app_dir="$data_home/midnight-motor-club"
desktop_dir="$data_home/applications"
icon_dir="$data_home/icons/hicolor/512x512/apps"
launcher="$app_dir/mmc-launcher"
desktop="$desktop_dir/midnight-motor-club.desktop"
icon="$icon_dir/midnight-motor-club.png"
case "${1:-}" in
 --uninstall)
  rm -f -- "$desktop" "$launcher" "$icon"
  rmdir -- "$app_dir" 2>/dev/null || true
  printf '%s\n' 'MMC launcher removed. Your browser profile, account and cloud saves were left untouched.'
  exit 0
  ;;
 '') ;;
 *) printf 'Usage: bash %s [--uninstall]\n' "${0##*/}" >&2; exit 2 ;;
esac
umask 022
mkdir -p -- "$app_dir" "$desktop_dir" "$icon_dir"
tmp_launcher=$(mktemp "$app_dir/.launcher.XXXXXX")
tmp_desktop=$(mktemp "$desktop_dir/.mmc.XXXXXX")
tmp_icon=$(mktemp "$icon_dir/.mmc.XXXXXX")
trap 'rm -f -- "$tmp_launcher" "$tmp_desktop" "$tmp_icon"' EXIT
cat > "$tmp_launcher" <<'LAUNCH'
#!/usr/bin/env bash
set -euo pipefail
url='https://cx1320.github.io/midnight-motor-club/'
# Open the live game in a normal Chromium app window, using the existing browser profile.
if command -v flatpak >/dev/null 2>&1 && flatpak info com.google.Chrome >/dev/null 2>&1; then
  exec flatpak run com.google.Chrome "--app=$url"
fi
for browser in google-chrome-stable google-chrome chromium chromium-browser; do
  if command -v "$browser" >/dev/null 2>&1; then
    exec "$browser" "--app=$url"
  fi
done
if command -v flatpak >/dev/null 2>&1 && flatpak info org.chromium.Chromium >/dev/null 2>&1; then
  exec flatpak run org.chromium.Chromium "--app=$url"
fi
message='Midnight Motor Club needs Google Chrome or Chromium. Install one using your Linux software centre, then launch MMC again.'
if command -v kdialog >/dev/null 2>&1; then
  kdialog --error "$message" || true
elif command -v zenity >/dev/null 2>&1; then
  zenity --error --text="$message" || true
fi
printf '%s\n' "$message" >&2
exit 1
LAUNCH
# Encode Exec's double-quoted desktop-entry argument. A literal backslash
# requires two levels of escaping in the desktop-entry file.
exec_arg=${launcher//\\/\\\\\\\\}
exec_arg=${exec_arg//\"/\\\\\"}
exec_arg=${exec_arg//\$/\\\\\$}
exec_arg=${exec_arg//\`/\\\\\`}
exec_arg=${exec_arg//%/%%}
cat > "$tmp_desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Midnight Motor Club
Comment=Launch Midnight Motor Club in a standalone game window
Exec="$exec_arg"
Icon=midnight-motor-club
Terminal=false
Categories=Game;SportsGame;
StartupNotify=true
DESKTOP
# The existing approved MMC 512px app icon, embedded so installation is self-contained.
base64 -d > "$tmp_icon" <<'ICON'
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
ICON
chmod 0755 "$tmp_launcher"
chmod 0644 "$tmp_desktop" "$tmp_icon"
mv -fT -- "$tmp_launcher" "$launcher"
mv -fT -- "$tmp_desktop" "$desktop"
mv -fT -- "$tmp_icon" "$icon"
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$desktop_dir" >/dev/null 2>&1 || true
fi
printf '%s\n' 'Midnight Motor Club installed in your Applications menu.' 'Steam Deck: open Steam in Desktop Mode, add a Non-Steam Game, then select Midnight Motor Club.' 'No Flatpak permissions were changed. Internet access is needed to play.'
