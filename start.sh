#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p target/local
javac -encoding UTF-8 -parameters --release 17 -cp "runtime/*" -d target/local src/main/java/folio/*.java
echo "After startup, open http://localhost:${PORT:-8080}"
exec java -cp "target/local:src/main/resources:runtime/*" folio.Folio
