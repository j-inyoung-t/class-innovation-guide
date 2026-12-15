#!/bin/bash
# 사용: update_pdf.sh <pptx경로> <수정일 예: 2026. 12. 20.>
set -e
cd /home/claude/site
cp "$1" deck.pptx
S=/root/.claude/skills/synced/db1070e9-f674-45b5-80b4-dee3e669551a_d9f5077a-847d-441c-9b98-6697f7e98786/pptx
rm -f deck.pdf; timeout 280 /usr/bin/python3 unopdf.py deck.pptx deck.pdf
python3 faces.py >/dev/null 2>&1 || true
python3 blur.py 0.45
python3 shrink.py web.pdf web4.pdf
python3 - <<'PY' 2>/dev/null
import pymupdf
d=pymupdf.open('web4.pdf'); m=d.metadata; m['title']='수업혁신사례연구대회의 준비와 실제(대전버드내중_박진영)'; m['author']='박진영 (대전버드내중학교)'
d.set_metadata(m); d.save('/home/claude/class-innovation-guide/files/lecture.pdf',garbage=1,deflate=True)
PY
N=$(python3 -c "import pymupdf;print(len(pymupdf.open('web4.pdf')))" 2>/dev/null)
sed -i "s/PDF_UPDATED: \".*\"/PDF_UPDATED: \"$2\"/; s/PDF_PAGES: [0-9]*/PDF_PAGES: $N/" /home/claude/class-innovation-guide/config.js
echo "pages $N"; ls -la web4.pdf
