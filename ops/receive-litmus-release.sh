set -euo pipefail

if [[ ! ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ (sha256:[0-9a-f]{64})$ ]]; then
    printf '%s\n' 'Expected a deploy command with a Docker image ID.' >&2
    exit 2
fi
image_id=${BASH_REMATCH[1]}

cd /etc/litmus
exec 9>/var/lib/litmus-release/deploy.lock
flock -n 9

export LITMUS_RELEASE_IMAGE="poisontrace:release-${image_id#sha256:}"
compose=(docker compose --project-name litmus --env-file runtime.env
    -f compose.yaml -f compose.hosted.yaml -f compose.release.yaml --profile hosted)

"${compose[@]}" config --quiet
running=$("${compose[@]}" ps --status running --status restarting --status paused -q hosted)
if [[ -n $running ]]; then
    printf '%s\n' 'Drain and stop the hosted service and complete the coordinated backup before deployment.' >&2
    exit 1
fi

docker load --quiet
actual=$(docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}}' "$image_id")
if [[ $actual != "$image_id linux/amd64" ]]; then
    printf '%s\n' 'The loaded image failed identity or platform validation.' >&2
    exit 1
fi
docker tag "$image_id" "$LITMUS_RELEASE_IMAGE"

if ! "${compose[@]}" up -d --no-build --pull never --no-deps --wait --wait-timeout 90 hosted; then
    "${compose[@]}" stop hosted
    printf '%s\n' 'Readiness failed. Keep admission closed and follow the matching-image recovery runbook.' >&2
    exit 1
fi
printf 'Hosted service ready with %s\n' "$image_id"
