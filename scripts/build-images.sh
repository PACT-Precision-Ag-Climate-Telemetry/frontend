#!/bin/sh
# Build the PACT images, tagged with each package.json version.
# POSIX sh; needs only docker + sed (no node).
#
#   sh scripts/build-images.sh          build only
#   sh scripts/build-images.sh --push   build, then push to ghcr.io
#
# Optional env passed through to the frontend build:
#   VITE_GOOGLE_CLIENT_ID, VITE_SATELLITE_TILE_URL, VITE_SATELLITE_LABELS_TILE_URL
set -eu

REGISTRY="ghcr.io/pact-precision-ag-climate-telemetry"
FRONTEND_URL="https://www.pact.in.th"
API_URL="https://mock-server.pact.in.th"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

PUSH=false
case "${1:-}" in
  --push) PUSH=true ;;
  "") ;;
  *) echo "usage: $0 [--push]" >&2; exit 1 ;;
esac

# First "version" key in package.json — the package's own (deps never use that key).
version_of() {
  v="$(sed -n 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$1/package.json" | head -n 1)"
  if [ -z "$v" ]; then
    echo "error: no version found in $1/package.json" >&2
    exit 1
  fi
  printf '%s\n' "$v"
}

FRONTEND_VERSION="$(version_of "$ROOT/frontend")"
MOCK_VERSION="$(version_of "$ROOT/mock-server")"
FRONTEND_IMAGE="$REGISTRY/frontend:$FRONTEND_VERSION"
MOCK_IMAGE="$REGISTRY/mock-server:$MOCK_VERSION"

echo "==> $MOCK_IMAGE  ($API_URL)"
docker build \
  --build-arg BETTER_AUTH_URL="$API_URL" \
  --build-arg CORS_ORIGIN="$FRONTEND_URL" \
  -t "$MOCK_IMAGE" \
  "$ROOT/mock-server"

echo "==> $FRONTEND_IMAGE  ($FRONTEND_URL)"
docker build \
  --build-arg VITE_API_BASE_URL="$API_URL/v1" \
  --build-arg VITE_AUTH_BASE_URL="$API_URL" \
  --build-arg VITE_GOOGLE_CLIENT_ID="${VITE_GOOGLE_CLIENT_ID:-}" \
  --build-arg VITE_SATELLITE_TILE_URL="${VITE_SATELLITE_TILE_URL:-}" \
  --build-arg VITE_SATELLITE_LABELS_TILE_URL="${VITE_SATELLITE_LABELS_TILE_URL:-}" \
  -t "$FRONTEND_IMAGE" \
  "$ROOT/frontend"

if [ "$PUSH" = true ]; then
  docker push "$MOCK_IMAGE"
  docker push "$FRONTEND_IMAGE"
fi

echo
echo "Built:"
echo "  $FRONTEND_IMAGE"
echo "  $MOCK_IMAGE"
