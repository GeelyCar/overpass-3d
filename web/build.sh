#!/bin/sh
# Bundles the game into dist/ (index.html + game.js). Run from the web folder.
set -e
mkdir -p dist
npx esbuild src/main.js --bundle --format=iife --minify --target=es2019 --outfile=dist/game.js --log-level=warning
cp index.html dist/index.html
