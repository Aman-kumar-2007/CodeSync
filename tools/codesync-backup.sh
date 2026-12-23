#!/bin/bash
# Run locally from an intentionally linked CodeSync Supabase project. No production restore.
set -euo pipefail
umask 077
for bin in supabase age tar shasum; do command -v "$bin" >/dev/null || { echo "Install $bin before continuing."; exit 1; }; done
if [ "$#" -ne 0 ]; then echo "No arguments accepted. Uses linked Supabase project."; exit 1; fi
if [ ! -t 0 ]; then echo "Interactive confirmation and age passphrase required."; exit 1; fi
if [ ! -f supabase/config.toml ]; then echo "Initialize and link Supabase CLI in the intended local project first."; exit 1; fi
echo "Verify the currently linked Supabase project. Dumps may include personal data and secrets."
read -r -p 'Type BACKUP LINKED PROJECT to continue: ' confirm
[ "$confirm" = "BACKUP LINKED PROJECT" ] || exit 1
dest="$HOME/CodeSync-backups"
mkdir -p "$dest"; chmod 700 "$dest"
tmp="$(mktemp -d "$dest/.dump.XXXXXXXX")"
final="$dest/codesync-$(date -u +%Y%m%dT%H%M%SZ)-$(basename "$tmp" | tail -c 9).tar.gz.age"
cleanup(){ rm -rf -- "$tmp"; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
help="$(supabase db dump --help)"
if [[ "$help" == *"--remote"* ]]; then remote=(--remote); else remote=(--linked); fi
supabase db dump "${remote[@]}" --role-only -f "$tmp/roles.sql"
supabase db dump "${remote[@]}" -f "$tmp/schema.sql"
supabase db dump "${remote[@]}" --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes -f "$tmp/data.sql"
for f in roles.sql schema.sql data.sql; do [ -s "$tmp/$f" ] || { echo "Missing/empty dump: $f"; exit 1; }; done
(cd "$tmp" && shasum -a 256 roles.sql schema.sql data.sql > SHA256SUMS)
tar -C "$tmp" -czf - roles.sql schema.sql data.sql SHA256SUMS | age -p -o "$tmp/encrypted.age"
# Only the encrypted file leaves the private temporary directory.
mv "$tmp/encrypted.age" "$final"
shasum -a 256 "$final"
echo "Encrypted backup: $final"
echo "Record its checksum in Admin > Backup & recovery after verifying it. Storage objects and custom managed-schema changes need separate backup. Do not upload or commit dumps."
