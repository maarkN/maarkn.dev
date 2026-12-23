#!/usr/bin/env bash
#
# Renders the manifests of deploy/k8s into what `kubectl apply` receives. The one
# place that does it: deploy.yml calls it, and so does a person by hand
# (DEPLOY.md, "Kubernetes on GKE"; `make k8s-render FILE=...`).
#
#   APP_IMAGE=... CLOUDSQL_INSTANCE=... APP_GSA=... \
#     deploy/k8s/render.sh deploy/k8s/app.yaml | kubectl apply -f -
#
# Prints every file given, in order, as one multi-document YAML on stdout. Only
# the variables of ALLOWED are replaced, and only where a file names them:
#
#   APP_IMAGE          the app image (Dockerfile `runner` stage), by commit
#   MIGRATE_IMAGE      the migrations image (Dockerfile `builder` stage)
#   MIGRATE_JOB        the name of this deploy's migrations Job
#   CLOUDSQL_INSTANCE  <project>:<region>:<instance>
#   APP_GSA            the app's Google service account (Workload Identity)
#   DEPLOYER_GSA       the deployer's Google service account (rbac.yaml)
#
# It fails, printing nothing on stdout, when a file names one of them and it is
# unset or empty, when a value holds a blank (a newline would be YAML of its
# own), and when a "${" is left after rendering (a name outside the list). Any
# other "$" passes through untouched.
#
# Needs bash (3.2, the macOS one, is enough) and `envsubst`, from gettext:
# `apt-get install gettext-base` on Debian or Ubuntu (GitHub's ubuntu runners
# have it), `brew install gettext` on macOS.
set -euo pipefail

ALLOWED="APP_IMAGE MIGRATE_IMAGE MIGRATE_JOB CLOUDSQL_INSTANCE APP_GSA DEPLOYER_GSA"

die() {
  printf 'render.sh: %s\n' "$1" >&2
  exit 1
}

if [ $# -eq 0 ]; then
  printf 'usage: %s <manifest>...\n' "$0" >&2
  exit 2
fi
command -v envsubst >/dev/null 2>&1 ||
  die "envsubst not found (apt-get install gettext-base, or brew install gettext)"

# Rendered documents, printed only once every file has passed.
out=()

for file in "$@"; do
  [ -f "$file" ] || die "$file: no such file"

  # The allowed names this file uses, as $NAME or ${NAME}: those must have a
  # value, and only those are handed to envsubst.
  format=""
  for name in $ALLOWED; do
    if grep -Eq "\\\$\\{?${name}([^A-Za-z0-9_]|\$)" "$file"; then
      value="${!name:-}"
      [ -n "$value" ] || die "$file uses \${$name}, which is unset or empty"
      case "$value" in
        *[[:space:]]*) die "\${$name} holds a blank, which would break $file" ;;
      esac
      format="$format \${$name}"
    fi
  done

  if [ -n "$format" ]; then
    rendered="$(envsubst "$format" <"$file")"
  else
    rendered="$(cat "$file")"
  fi

  if left="$(printf '%s\n' "$rendered" | grep -oE '\$\{[^}]*\}?' | sort -u | tr '\n' ' ')" && [ -n "$left" ]; then
    die "$file: ${left% } left after rendering (only $ALLOWED are replaced)"
  fi

  out+=("$rendered")
done

# `$(...)` dropped each file's trailing newlines; a "---" goes between files, and
# each file's own separators stay as they are.
first=1
for doc in "${out[@]}"; do
  [ "$first" -eq 1 ] || printf -- '---\n'
  printf '%s\n' "$doc"
  first=0
done
