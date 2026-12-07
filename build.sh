#!/bin/sh
# Bygger Cloudflare Pages-versionen: bara de publika filerna hamnar i public/.
# Ingen 404.html kopieras, så Cloudflare visar appen (index.html) för adresser som /kund/schema och /admin.
set -e
rm -rf public
mkdir -p public
cp index.html app.js boot.js app.css config.js supabase-shim.js swish-test.html _headers favicon.ico site.webmanifest public/
cp -r icons public/
echo "Klart: $(ls public | wc -l) filer i public/"
