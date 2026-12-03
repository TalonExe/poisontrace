# Publish and pull a Litmus release

GitHub Actions builds on Ubuntu and the operator pulls the chosen image from GitHub Container Registry (GHCR). The Droplet uses its existing operator SSH ingress. The registry publish job uses the built-in `GITHUB_TOKEN`. This flow uses neither an Actions SSH key nor a deployment runner.

## Publish from GitHub

1. Land the workflow and the intended image inputs on the default branch. Review who can access the repository, build artifact and package. The packaged image includes the application and its curated content.
2. In **Actions → Build and publish Litmus → Run workflow**, select the default branch and check **publish**. Leaving it unchecked runs the Linux container check and produces the one-day image artifact without publishing. Publication is manual and allowed only on the default branch.
3. Confirm both jobs succeeded. In the run summary, copy the full **Release image** value and record its source commit. The release tag identifies the source commit and run attempt. Use the digest reference from the summary for deployments. Under **Packages**, confirm `poisontrace` has **Private** visibility and is linked to this repo. New GHCR packages start private. If an existing package uses this name, confirm its visibility and grant the repository Actions access before publishing. [GHCR authentication and linking](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

## Pull on the Droplet

After approving host access, use the regular operator SSH session. Create a short-lived GitHub personal access token **(classic)** with only `read:packages`. The token's GitHub account needs read access to the private package. The token does not go in GitHub Actions or the app's runtime settings. [GitHub Packages permissions](https://docs.github.com/en/packages/learn-github-packages/about-permissions-for-github-packages)

Replace the image reference and GitHub username. Paste the token at the hidden prompt. Docker logs out at the end of this subshell.

```bash
export LITMUS_RELEASE_IMAGE='ghcr.io/talonexe/poisontrace@sha256:REPLACE_WITH_RUN_SUMMARY_DIGEST'
(
  set -euo pipefail
  sudo -v
  read -r -s -p 'GHCR read token: ' ghcr_token
  printf '\n'
  printf '%s\n' "$ghcr_token" | sudo docker login ghcr.io --username YOUR_GITHUB_USERNAME --password-stdin
  unset ghcr_token
  trap 'sudo docker logout ghcr.io >/dev/null' EXIT
  sudo docker pull --platform linux/amd64 "$LITMUS_RELEASE_IMAGE"
  sudo docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}} {{json .RepoDigests}}' "$LITMUS_RELEASE_IMAGE"
)
```

Check for `linux/amd64` and the exact digest from the run summary. Pulling places the image in Docker's local store. The running service and its data stay in place during the pull.

## Start or update the private hosted service

Under `/etc/litmus`, install the root Compose file as `compose.yaml` and [the release image override](compose.release.yaml) as `compose.release.yaml`. Prepare the host-owned `compose.hosted.yaml` and protected `runtime.env` per the [container instructions](../CONTAINER.md) and [private deployment rehearsal](../DEPLOYMENT_REHEARSAL.md). Keep a stable `/data` mount, a separate recovery ledger mount, and one app instance. Keep the TLS proxy private and provider egress blocked during acceptance. Keep the application and archive Fernet keys in operator custody. The archive key is only used during recovery.

With the digest exported in the same operator shell, define a helper that consistently selects the stable Compose project and host files:

```bash
cd /etc/litmus
litmus() {
  sudo env "LITMUS_RELEASE_IMAGE=$LITMUS_RELEASE_IMAGE" docker compose \
    --project-name litmus --env-file runtime.env \
    -f compose.yaml -f compose.hosted.yaml -f compose.release.yaml --profile hosted "$@"
}
litmus config --quiet
```

- **First installation:** With the service stopped and fresh state mounted, run `litmus run --rm --no-deps --pull never hosted init-admin` and supply the passcode interactively.
- **Update:** Record the previous digest and keep its image available independently. Close admission, drain work, run `litmus stop hosted`, and confirm all writers have exited. Use the previous image and approved storage to create and verify a coordinated archive before starting the candidate. Retain the latest independent ledger and the required keys. [Data recovery](../DATA_RECOVERY.md)

Start the selected image under closed admission:

```bash
litmus up -d --no-build --pull never --no-deps --wait --wait-timeout 90 hosted
```

If readiness fails, stop the candidate and keep admission closed. Back up or preserve candidate state for diagnosis as appropriate. Use the [recovery procedure](../DATA_RECOVERY.md) to restore the matching pre-upgrade archive and reconcile the current ledger before starting the previous digest. Before reopening, check login, hosted read-only behavior, exact saved Results after restart, and proxy rules through private HTTPS. Complete the intended-storage recovery and capacity checks before requesting pilot access.

If the former SSH-based workflow was partly configured, remove its dedicated Actions secrets and revoke its dedicated authorized key through the normal operator account when approved. Keep that account and its login key available for deployments.
