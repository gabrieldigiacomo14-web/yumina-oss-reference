#!/bin/sh
# One-time setup for local builds and tests.
# Copies Yumina's card bundler (AGPL-3.0, from this checkout, unchanged) into an
# ignored folder so it can find its dependency here. The copy is a build tool only:
# it is never committed and never shipped with the game.
set -e
cd "$(dirname "$0")"
npm install --no-audit --no-fund
rm -rf .yc && mkdir .yc
cp ../../packages/shared/src/card-code/*.ts .yc/
rm -f .yc/*.test.ts
echo "tools ready"
