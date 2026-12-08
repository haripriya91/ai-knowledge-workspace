#!/usr/bin/env bash
set -euo pipefail
container="${1:-ai_pg}"
command -v docker >/dev/null || { echo 'Docker is not installed or is not in PATH.' >&2; exit 1; }
docker inspect "$container" >/dev/null
running="$(docker inspect --format '{{.State.Running}}' "$container")"
[ "$running" = true ] || { echo "Start the existing $container container first, then retry." >&2; exit 1; }
database="$(docker exec "$container" printenv POSTGRES_DB)"
username="$(docker exec "$container" printenv POSTGRES_USER)"
[ -n "$database" ] && [ -n "$username" ] || { echo 'Database/user environment missing; inspect the original configuration.' >&2; exit 1; }
mkdir -p backups
chmod 700 backups
backup="backups/ai-knowledge-$(date +%Y%m%d-%H%M%S).dump"
umask 077
docker exec "$container" pg_dump -U "$username" -d "$database" -Fc > "$backup"
[ -s "$backup" ]
docker exec -i "$container" pg_restore --list < "$backup" >/dev/null
printf 'Backup created and archive listing verified: %s\n' "$backup"
printf 'Existing database volume(s):\n'
docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{println .Name .Source}}{{end}}{{end}}' "$container"
