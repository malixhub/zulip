#!/usr/bin/env bash
# One-time installer for content-hash cache busting of existing ASDPolicy assets.
set -euo pipefail
[[ $(id -u) == 0 ]] || { echo "Run as root"; exit 1; }
SNIPPET=/etc/nginx/asdpolicy-compose-injection.conf
test -f "$SNIPPET"
cat > /usr/local/sbin/asdpolicy-version-assets <<'SYNC'
#!/usr/bin/env bash
set -euo pipefail
exec 9>/run/lock/asdpolicy-version-assets.lock
flock -n 9 || exit 0
SNIPPET=/etc/nginx/asdpolicy-compose-injection.conf
TMP=$(mktemp /etc/nginx/.asdpolicy-version.XXXXXXXX)
trap 'rm -f "$TMP"' EXIT
python3 - "$SNIPPET" "$TMP" <<'PY'
from pathlib import Path
import hashlib, re, sys
source, target = map(Path, sys.argv[1:])
text = source.read_text()
assets = {
    "/static/asdpolicy-auto-compose-v2.js": "/home/zulip/prod-static/asdpolicy-auto-compose-v2.js",
    "/static/asdpolicy-navigation-v1.js": "/home/zulip/prod-static/asdpolicy-navigation-v1.js",
    "/static/asdpolicy-navigation-v1.css": "/home/zulip/prod-static/asdpolicy-navigation-v1.css",
    "/asdpolicy-dev.css": "/var/lib/asdpolicy-ui/theme.css",
}
for url, filename in assets.items():
    pattern = r'(?P<prefix>["\x27])' + re.escape(url) + r'(?:\?v=[0-9a-f]+)?(?P<suffix>["\x27])'
    if not re.search(pattern, text):
        continue
    data = Path(filename).read_bytes()
    if not data:
        raise SystemExit(f"Empty asset: {filename}")
    version = hashlib.sha256(data).hexdigest()[:16]
    text = re.sub(pattern, lambda m: m["prefix"] + url + "?v=" + version + m["suffix"], text)
target.write_text(text)
PY
if cmp -s "$TMP" "$SNIPPET"; then exit 0; fi
mkdir -p /var/backups/asdpolicy-nginx
BACKUP="/var/backups/asdpolicy-nginx/compose-injection.previous"
cp -p "$SNIPPET" "$BACKUP"
chmod --reference="$SNIPPET" "$TMP"
chown --reference="$SNIPPET" "$TMP"
mv -f "$TMP" "$SNIPPET"
if ! nginx -t || ! systemctl reload nginx; then
    cp -p "$BACKUP" "$SNIPPET"
    nginx -t && systemctl reload nginx || true
    exit 1
fi
echo "$(date -Is) ASDPolicy asset URLs versioned"
SYNC
chmod 755 /usr/local/sbin/asdpolicy-version-assets
/usr/local/sbin/asdpolicy-version-assets
cat > /etc/cron.d/asdpolicy-asset-versions <<'CRON'
* * * * * root /usr/local/sbin/asdpolicy-version-assets >> /var/log/asdpolicy-ui-sync.log 2>&1
CRON
chmod 644 /etc/cron.d/asdpolicy-asset-versions
echo "Content-hash versioning installed. Refresh the workspace."
