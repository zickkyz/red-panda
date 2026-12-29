#!/bin/sh
# รันชุดทดสอบทั้งหมดพร้อมกัน  (LUNE=ที่อยู่ของ lune ถ้าไม่ได้อยู่ใน PATH)
cd "$(dirname "$0")/.." || exit 1
L="${LUNE:-lune}"; T=$(mktemp -d); code=0; pids=""
start() { n=$1; shift; "$L" run "$@" >"$T/$n" 2>&1 & pids="$pids $!"; }
start 1 tests/rules.luau
start 2 tests/rules.luau sim 1 1 40
start 3 tests/rules.luau sim 2 1 30
start 4 tests/rules.luau sim 4 1 25
start 5 tests/play.luau
start 6 tests/play.luau "$T/touch.json" touch
for p in $pids; do wait "$p" || code=1; done
cat "$T"/[0-9]; rm -r "$T"; exit $code
