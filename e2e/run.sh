#!/bin/bash
# รันชุดทดสอบ end-to-end: bash e2e/run.sh [ไฟล์ทดสอบ...]  (ไม่ระบุ = ทุกไฟล์ e2e/*.test.cjs)
# ใช้ฐานข้อมูลในเครื่อง (local D1) เท่านั้น ไม่แตะฐานข้อมูลจริง
cd "$(dirname "$0")/.."
export LANG=C.UTF-8
MADE_VARS=0
if [ ! -f .dev.vars ]; then printf 'ADMIN_PASSWORD=Teacher-Pass-2569\n' > .dev.vars; MADE_VARS=1; fi
npx wrangler d1 migrations apply DB --local >/dev/null 2>&1 || { echo "migrate failed"; exit 1; }
STARTED=0
if ! curl -s localhost:5173/api/health >/dev/null; then
  npx vite --port 5173 --strictPort > /tmp/physicshead-e2e-vite.log 2>&1 & VITE=$!; STARTED=1
  for i in $(seq 1 60); do curl -s localhost:5173/api/health >/dev/null && break; sleep 1; done
fi
FILES=("$@"); [ ${#FILES[@]} -eq 0 ] && FILES=(e2e/*.test.cjs)
PASS=0; FAIL=0; BAD=()
for f in "${FILES[@]}"; do
  echo "== $f"; bash e2e/seed.sh || exit 1
  OUTP=$(node "$f" 2>&1); echo "$OUTP" | grep -v '^PASS'
  p=$(echo "$OUTP" | grep -c '^PASS'); n=$(echo "$OUTP" | grep -c '^FAIL'); PASS=$((PASS+p)); FAIL=$((FAIL+n))
  echo "   PASS $p FAIL $n"; { [ "$n" -gt 0 ] || ! echo "$OUTP" | grep -q '^PASS'; } && BAD+=("$f")
done
[ $STARTED -eq 1 ] && kill $VITE 2>/dev/null
[ $MADE_VARS -eq 1 ] && rm -f .dev.vars
echo "TOTAL PASS $PASS FAIL $FAIL"; [ ${#BAD[@]} -eq 0 ] || { echo "FAILED: ${BAD[*]}"; exit 1; }
