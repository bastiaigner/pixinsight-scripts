#!/usr/bin/env bash
# Builds the PixInsight update repository into dist/:
# one zip per src/scripts/<Name>/ folder, plus updates.xri listing them all.
set -euo pipefail
cd "$(dirname "$0")"
export TZ=UTC

# Scripts use #engine v8 / ensureMinimumVersion(1,9,4); upper bound is open-ended.
PI_VERSIONS="1.9.4:9.9.9"

xml_escape() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g'; }

rm -rf dist
mkdir -p dist
packages=""

for dir in src/scripts/*/; do
   dir=${dir%/}
   name=$(basename "$dir")
   # Archive the folder as of the last commit that touched it: same content + same
   # mtimes on every build, so the sha1 only changes when this script changes and
   # users aren't re-offered untouched scripts.
   commit=$(git log -1 --format=%H -- "$dir")
   [ -n "$commit" ] || { echo "$dir is not committed yet" >&2; exit 1; }
   zip_name="$name-${commit:0:10}.zip"
   git archive --format=zip -o "dist/$zip_name" "$commit" "$dir"

   sha1=$(shasum -a 1 "dist/$zip_name" | cut -d' ' -f1)
   date=$(git log -1 --format=%cd --date=format-local:%Y%m%d%H%M%S "$commit")
   title=$(grep -m1 '^#define TITLE' "$dir/$name.js" | sed 's/.*"\(.*\)".*/\1/' | xml_escape)
   info=$(grep -m1 '^#feature-info' "$dir/$name.js" | sed 's/^#feature-info *//' | xml_escape)

   packages+="
      <package fileName=\"$zip_name\" sha1=\"$sha1\" type=\"script\" releaseDate=\"$date\">
         <title>${title:-$name}</title>
         <description><p>$info</p></description>
      </package>"
done

cat > dist/updates.xri <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<xri version="1.0">
   <description><p>pixinsight-scripts update repository</p></description>
   <platform os="all" arch="noarch" version="$PI_VERSIONS">$packages
   </platform>
</xri>
EOF

echo "Built:"; ls -1 dist
