#!/bin/sh
set -e
cd "$(dirname "$0")/.."

mkdir -p dist
gnome-extensions pack extension \
    --force \
    --out-dir=dist \
    --extra-source=backends \
    --extra-source=history.js \
    --extra-source=imageSize.js \
    --extra-source=prompts.js \
    --extra-source=promptsPage.js \
    --extra-source=secret.js \
    --extra-source=storage.js
