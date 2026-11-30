#!/usr/bin/env bash
# Run once as root on the existing Zulip VPS. No Nginx changes.
set -euo pipefail
[[ $(id -u) == 0 ]]
STATIC=/home/zulip/prod-static
SNIPPET=/etc/nginx/asdpolicy-compose-injection.conf
test -d "$STATIC"
for asset in asdpolicy-auto-compose-v2.js asdpolicy-navigation-v1.js; do
  test -f "$STATIC/$asset"
  grep -Fq "/static/$asset" "$SNIPPET"
done
command -v node >/dev/null || { echo "Node required for JS validation"; exit 1; }
cat > /usr/local/sbin/asdpolicy-sync-js <<'SYNC'
#!/usr/bin/env bash
set -euo pipefail
exec 9>/run/lock/asdpolicy-sync-js.lock
flock -n 9 || exit 0
STATIC=/home/zulip/prod-static
REF=${1:-asdpolicy-ui}
ROOT="https://raw.githubusercontent.com/malixhub/zulip/$REF/asdpolicy-theme"
TMP=$(mktemp -d "$STATIC/.asdpolicy-js.XXXXXXXX")
trap 'rm -rf "$TMP"' EXIT
for source in auto_open_composer_v2.js navigation_v1.js; do
  curl -fsSL --max-time 20 "$ROOT/$source?bust=$(date +%s)" -o "$TMP/$source"
  test -s "$TMP/$source"
  [[ $(wc -c < "$TMP/$source") -lt 100000 ]]
  node --check "$TMP/$source"
  chmod 644 "$TMP/$source"
done
mkdir -p /var/backups/asdpolicy-js
for pair in 'auto_open_composer_v2.js:asdpolicy-auto-compose-v2.js' 'navigation_v1.js:asdpolicy-navigation-v1.js'; do
  source=${pair%%:*}
  dest=${pair#*:}
  if ! cmp -s "$TMP/$source" "$STATIC/$dest"; then
    cp -p "$STATIC/$dest" "/var/backups/asdpolicy-js/$dest.previous"
    mv -f "$TMP/$source" "$STATIC/$dest"
    echo "$(date -Is) updated $dest from $REF"
  fi
done
SYNC
chmod 755 /usr/local/sbin/asdpolicy-sync-js
/usr/local/sbin/asdpolicy-sync-js a3480b2516ac466aa865c452a7165526356eed74
cat > /etc/cron.d/asdpolicy-js <<'CRON'
* * * * * root /usr/local/sbin/asdpolicy-sync-js >> /var/log/asdpolicy-ui-sync.log 2>&1
CRON
chmod 644 /etc/cron.d/asdpolicy-js
systemctl is-active --quiet cron || systemctl enable --now cron
echo "JS synchronization installed; verify served assets and browser behavior."
