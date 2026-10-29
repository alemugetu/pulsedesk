#!/usr/bin/env bash
# PulseDesk Backend Linting & Quality Verification Script
# Usage:
#   ./lint.sh        # Run read-only verification (ruff, black --check, isort --check, mypy)
#   ./lint.sh --fix  # Automatically format code and fix lint issues (isort, black, ruff --fix)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Resolve python/bin environment
if [ -d "venv/bin" ]; then
    BIN_DIR="venv/bin"
elif [ -n "$VIRTUAL_ENV" ]; then
    BIN_DIR="$VIRTUAL_ENV/bin"
else
    BIN_DIR=""
fi

RUFF="${BIN_DIR:+$BIN_DIR/}ruff"
BLACK="${BIN_DIR:+$BIN_DIR/}black"
ISORT="${BIN_DIR:+$BIN_DIR/}isort"
MYPY="${BIN_DIR:+$BIN_DIR/}mypy"

if [ "$1" == "--fix" ]; then
    echo "🔧 [1/3] Sorting imports with isort..."
    $ISORT .

    echo "🎨 [2/3] Formatting python code with black..."
    $BLACK .

    echo "⚡ [3/3] Fixing lint issues with ruff..."
    $RUFF check --fix .

    echo "✅ Formatting and auto-fixes completed!"
else
    echo "🔍 [1/4] Checking code with ruff..."
    $RUFF check .

    echo "🎨 [2/4] Verifying code format with black..."
    $BLACK --check .

    echo "📦 [3/4] Checking import ordering with isort..."
    $ISORT --check-only .

    echo "🔬 [4/4] Verifying type integrity with mypy..."
    $MYPY .

    echo "🎉 All backend quality checks passed cleanly!"
fi
