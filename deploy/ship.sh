#!/usr/bin/env bash
# Upload dist/app.tar.gz (scripts/bundle.sh) and run deploy/release.sh on the VPS.
#
# • CI: VPS_HOST, VPS_USER, VPS_SSH_KEY, VPS_KNOWN_HOSTS (production environment).
#   SSH files go in a throwaway directory, never ~/.ssh.
# • Mac: bash deploy/ship.sh [ssh-host]   (default: portal-prod from ~/.ssh/config)
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARBALL="${TARBALL:-dist/app.tar.gz}"
[[ -f "$TARBALL" ]] || { echo "Missing $TARBALL: run scripts/bundle.sh first" >&2; exit 1; }

SSH=(ssh)
if [[ -n "${VPS_SSH_KEY:-}" ]]; then
  : "${VPS_HOST:?Missing VPS_HOST}" "${VPS_USER:?Missing VPS_USER}" "${VPS_KNOWN_HOSTS:?Missing VPS_KNOWN_HOSTS}"
  ssh_dir="$(mktemp -d)"
  trap 'rm -rf "$ssh_dir"' EXIT

  # Secrets pasted from Windows or stored on one line carry CRLF or literal "\n".
  secret_lines() { printf '%b\n' "$1" | tr -d '\r' | sed '/^[[:space:]]*$/d'; }

  secret_lines "$VPS_SSH_KEY" > "$ssh_dir/key"
  chmod 600 "$ssh_dir/key"
  if ! ssh-keygen -y -P '' -f "$ssh_dir/key" > /dev/null 2>&1; then
    echo "VPS_SSH_KEY is not a usable private key (BEGIN/END lines, no passphrase)." >&2
    exit 1
  fi
  # Bare "ssh-ed25519 AAAA…" lines (from /etc/ssh/ssh_host_*_key.pub) get the host prefixed.
  secret_lines "$VPS_KNOWN_HOSTS" |
    awk -v host="$VPS_HOST" '$1 ~ /^(ssh-|ecdsa-|sk-)/ { $0 = host " " $1 " " $2 } { print }' \
      > "$ssh_dir/known_hosts"
  ssh-keygen -F "$VPS_HOST" -f "$ssh_dir/known_hosts" > /dev/null ||
    { echo "VPS_KNOWN_HOSTS has no host key for $VPS_HOST." >&2; exit 1; }

  cat > "$ssh_dir/config" <<EOF
Host vps
  HostName $VPS_HOST
  User $VPS_USER
  IdentityFile $ssh_dir/key
  IdentitiesOnly yes
  UserKnownHostsFile $ssh_dir/known_hosts
  StrictHostKeyChecking yes
  ServerAliveInterval 30
EOF
  SSH=(ssh -F "$ssh_dir/config")
  HOST=vps
else
  HOST="${1:-portal-prod}"
fi

echo "Uploading $TARBALL to $HOST:~/team-portal/"
rsync -P -e "${SSH[*]}" "$TARBALL" "$HOST:team-portal/app.tar.gz"

# Stream release.sh from this checkout so the VPS always runs the matching version.
echo "Releasing on $HOST"
"${SSH[@]}" "$HOST" 'bash -s' < "$DIR/release.sh"
