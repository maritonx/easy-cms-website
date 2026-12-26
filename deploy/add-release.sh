#!/usr/bin/env bash
# Puts the newest release in scripts/releases.json on easycms.dev's changelog and home page badge.
# Shows what would change, asks, writes it, and looks for it on the site. Safe to run twice.
#
# Every deploy copies it to /srv/easycms. Run it once the deploy is done:
#
#   ssh -t deploy@<host> /srv/easycms/add-release.sh
#
#   --yes                don't ask
#   --version=1.71.0     a release other than the newest
#   --no-announcement    leave the home page badge as it is
set -euo pipefail

site=${SITE_URL:-https://easycms.dev}
yes=false
args=()
for arg in "$@"; do
  case $arg in
    --yes) yes=true ;;
    --version=?* | --no-announcement) args+=("$arg") ;;
    -h | --help) sed -n '2,/^set /p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (see --help)" >&2; exit 2 ;;
  esac
done

cd "$(dirname "$0")"

# No stdin: docker would swallow the answer to the question below.
release() {
  docker compose exec -T web node --import tsx scripts/add-release.mts ${args[@]+"${args[@]}"} "$@" </dev/null
}

plan=$(release --dry-run)
echo "$plan"

if ! grep -qE 'would be added|^ +to: ' <<<"$plan"; then
  echo
  echo "Nothing to add. If you expected a newer release, wait for its deploy to finish."
  exit 0
fi

if [ "$yes" = false ]; then
  echo
  read -r -p "Write this to the site? [y/N] " answer || answer=
  case $answer in
    y | Y | yes) ;;
    *) echo "Nothing was written."; exit 1 ;;
  esac
fi

echo
release

version=$(sed -nE 's/.*: release ([^ ]+) ".*/\1/p' <<<"$plan" | head -1)
echo
for _ in 1 2 3 4 5 6; do
  if curl -fsS --max-time 10 "$site/changelog" 2>/dev/null | grep -F "v$version" >/dev/null; then
    echo "$site/changelog#v$version is up."
    exit 0
  fi
  sleep 5
done
echo "Written, but $site/changelog doesn't show $version yet: check it in a few minutes." >&2
exit 1
