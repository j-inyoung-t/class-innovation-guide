/**
 * 수업혁신사례연구대회 설명회 질문 게시판 (구글 시트 + 앱스 스크립트)
 * - 시트 "질문"에 질문이 쌓입니다.
 * - "답변" 칸에 답을 쓰면 사이트에 바로 보입니다.
 * - "공개" 칸을 N 으로 바꾸면 사이트에서 숨겨집니다.
 */
var SHEET = '질문';
var HEAD = ['번호', '등록 시각', '이름', '학교급·교과', '질문', '답변', '공개(Y/N)', '답변 시각'];
var NOTIFY = true; // 새 질문이 오면 메일로 알림

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET, 0);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#f1f1ef');
  sh.setFrozenRows(1);
  sh.setColumnWidth(5, 420); sh.setColumnWidth(6, 420);
  sh.getRange('E:F').setWrap(true);
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) { setup(); sh = ss.getSheetByName(SHEET); }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var sh = sheet_();
  var n = sh.getLastRow();
  var items = [];
  if (n > 1) {
    var rows = sh.getRange(2, 1, n - 1, HEAD.length).getValues();
    rows.forEach(function (r) {
      if (!r[4]) return;
      if (String(r[6]).trim().toUpperCase() === 'N') return;
      items.push({ id: r[0], time: r[1] instanceof Date ? r[1].toISOString() : r[1], name: r[2], tag: r[3], question: r[4], answer: r[5] });
    });
  }
  items.reverse();
  return json_({ ok: true, items: items });
}

function doPost(e) {
  try {
    var d = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (d.website) return json_({ ok: true }); // 스팸 방지
    var q = String(d.question || '').trim();
    if (!q) return json_({ ok: false, error: '질문을 적어 주세요.' });
    if (q.length > 1500) q = q.slice(0, 1500);
    var name = String(d.name || '').trim().slice(0, 20);
    var tag = String(d.tag || '').trim().slice(0, 30);
    var cache = CacheService.getScriptCache();
    var key = 'q_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, q));
    if (cache.get(key)) return json_({ ok: true });
    cache.put(key, '1', 600);
    var lock = LockService.getScriptLock(); lock.waitLock(10000);
    var sh = sheet_();
    var id = sh.getLastRow();
    sh.appendRow([id, new Date(), name, tag, q, '', 'Y', '']);
    lock.releaseLock();
    if (NOTIFY) {
      try {
        MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[설명회 질문 게시판] 새 질문 ' + id + '번',
          (name || '익명') + (tag ? ' (' + tag + ')' : '') + '\n\n' + q + '\n\n답변: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
      } catch (err) {}
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: '올리지 못했습니다.' });
  }
}

// 답변 칸을 고치면 답변 시각을 적습니다.
function onEdit(e) {
  var r = e.range;
  if (r.getSheet().getName() !== SHEET || r.getColumn() !== 6 || r.getRow() < 2) return;
  r.getSheet().getRange(r.getRow(), 8).setValue(r.getValue() ? new Date() : '');
}
