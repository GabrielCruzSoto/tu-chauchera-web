#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SONAR_CHECK="/home/gabrielcruzsoto/tools/sonarqube/sonar-check.sh"

resolve_pnpm() {
  if command -v pnpm >/dev/null 2>&1; then
    return 0
  fi

  local nvm_dir="${NVM_DIR:-$HOME/.nvm}"
  if [[ -d "${nvm_dir}/versions/node" ]]; then
    local candidate
    while IFS= read -r candidate; do
      if [[ -x "${candidate}/pnpm" ]]; then
        export PATH="${candidate}:${PATH}"
        return 0
      fi
    done < <(find "${nvm_dir}/versions/node" -mindepth 2 -maxdepth 2 -type d -name bin 2>/dev/null | sort -Vr)
  fi

  local fallback_dir
  for fallback_dir in "${HOME}/.local/share/pnpm" "${HOME}/.volta/bin"; do
    if [[ -x "${fallback_dir}/pnpm" ]]; then
      export PATH="${fallback_dir}:${PATH}"
      return 0
    fi
  done

  echo "ERROR: pnpm not found in PATH, NVM (${nvm_dir}), ~/.local/share/pnpm, or ~/.volta/bin." >&2
  exit 1
}

resolve_pnpm

if [[ ! -x "${SONAR_CHECK}" ]]; then
  echo "ERROR: SonarQube runner not found or not executable: ${SONAR_CHECK}" >&2
  exit 1
fi

cd "${REPO_ROOT}"

echo "==> [tu-chauchera-web] Running unit tests with coverage..."
pnpm test:coverage

if [[ ! -s "coverage/lcov.info" ]]; then
  echo "ERROR: Coverage report coverage/lcov.info was not generated or is empty." >&2
  exit 1
fi

echo "==> [tu-chauchera-web] Running SonarQube quality gate (Strict-Zero-Issues-95)..."
exec "${SONAR_CHECK}" "$@"
