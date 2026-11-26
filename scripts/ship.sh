#!/usr/bin/env bash
# Build the Docker images here and copy them to a server over SSH (no registry needed).
#
#   bun run ship user@server [dir]
#
# - builds backend, frontend and site for the server's CPU (x86_64 or arm64);
# - streams them, compressed, into the server's Docker (`docker load`);
# - with [dir] (the folder holding .env on the server) also copies the compose files there (never
#   .env) and restarts the containers with the new images: `docker compose up -d` (COMPOSE_FILE in that
#   .env decides whether docker-compose.pangolin.yml is included).
set -euo pipefail

# Everything runs inside main, so bash reads the whole file before starting: editing this script
# while a ship is running can't break the run.
main() {
	host="${1:-}"
	dir="${2:-}"
	if [[ -z "$host" ]]; then
		echo "usage: bun run ship user@server [dir-on-server]" >&2
		exit 1
	fi
	cd "$(dirname "$0")/.."

	images=(vibertron-backend:latest vibertron-frontend:latest vibertron-site:latest)

	# One SSH connection for every step: a key passphrase is asked for once (or not at all with ssh-agent).
	control="$(mktemp -d)/ssh-%C"
	ssh_() { ssh -o ControlMaster=auto -o ControlPath="$control" -o ControlPersist=10m "$@"; }
	trap 'ssh -o ControlPath="$control" -O exit "$host" 2>/dev/null || true' EXIT

	echo "→ checking $host"
	arch="$(ssh_ "$host" uname -m)"
	case "$arch" in
		x86_64 | amd64) platform=linux/amd64 ;;
		aarch64 | arm64) platform=linux/arm64 ;;
		*) echo "unsupported server CPU: $arch" >&2; exit 1 ;;
	esac
	ssh_ "$host" 'docker version --format "{{.Server.Version}}"' >/dev/null

	echo "→ building for $platform"
	DOCKER_DEFAULT_PLATFORM="$platform" docker compose -f docker-compose.yml build backend frontend site

	# Only images the server doesn't have in exactly this version (often just one changed).
	send=()
	for img in "${images[@]}"; do
		local_id="$(docker image inspect --format '{{.Id}}' "$img")"
		remote_id="$(ssh_ "$host" "docker image inspect --format '{{.Id}}' $img 2>/dev/null" || true)"
		if [[ "$local_id" == "$remote_id" ]]; then
			echo "  $img: already there"
		else
			send+=("$img")
		fi
	done

	if ((${#send[@]})); then
		echo "→ sending ${send[*]} (shared layers go once)"
		start=$(date +%s)
		# dd shows how much has gone over the wire; `docker load` on the server then unpacks it,
		# which can take a few minutes on a small server (no progress shown for that part).
		docker save "${send[@]}" | gzip -1 | dd bs=1M status=progress | ssh_ "$host" 'gunzip | docker load'
		echo "  sent and loaded in $(( $(date +%s) - start ))s"
	else
		echo "→ nothing to send"
	fi

	if [[ -n "$dir" ]]; then
		qdir="$(printf '%q' "$dir")"
		ssh_ "$host" "test -f $qdir/.env" || {
			echo "no .env in $host:$dir; create it first (see .env.example)" >&2
			exit 1
		}
		echo "→ updating compose files in $host:$dir"
		for f in docker-compose.yml docker-compose.pangolin.yml .env.example; do
			ssh_ "$host" "cat > $qdir/$f" <"$f"
		done
		echo "→ restarting in $host:$dir"
		# --no-build: never rebuild on the server; the images just arrived.
		ssh_ "$host" "cd $(printf '%q' "$dir") && docker compose up -d --no-build && docker image prune -f >/dev/null"
		ssh_ "$host" "cd $(printf '%q' "$dir") && docker compose ps"
	else
		echo "→ done. On the server: docker compose up -d --no-build"
	fi
}

main "$@"
