/**
 * 수업혁신사례연구대회 설명회 질문 게시판 (구글 시트 + 앱스 스크립트)
 * - 시트 "질문"에 질문이 쌓입니다.
 * - "답변" 칸에 답을 쓰면 사이트에 바로 보입니다.
 * - "공개" 칸을 N 으로 바꾸면 사이트에서 숨겨집니다. 글쓴이가 지운 글은 "삭제"로 바뀝니다.
 * - 글쓴이는 숫자 4자리 비밀번호로 자기 질문을 고치거나 지울 수 있습니다.
 *   비밀번호는 그대로 저장하지 않고 암호화(해시)한 값만 I열에 둡니다.
 * - 답글은 누구나 달 수 있고 시트 "답글"에 쌓입니다. "공개" 칸을 N 으로 바꾸면 숨겨집니다.
 *   강사 답변은 시트 "질문"의 "답변" 칸에 쓴 것만 '강사 답변'으로 표시됩니다.
 */
var SHEET = '질문';
var HEAD = ['번호', '등록 시각', '이름', '학교급·교과', '질문', '답변', '공개(Y/N)', '답변 시각', '비밀번호(암호화)', '수정 시각'];
var RSHEET = '답글';
var RHEAD = ['번호', '질문 번호', '등록 시각', '이름', '내용', '공개(Y/N)', '비밀번호(암호화)'];
var BLOCKED_NAME = /강사|박진영|관리자|운영자/;   // 답글에서 강사인 척하는 이름 막기
var NOTIFY = true;        // 새 질문이 오면 메일로 알림
var MAX_TRY = 5;          // 비밀번호를 10분 동안 이 횟수 넘게 틀리면 잠시 막음

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET, 0);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#f1f1ef');
  sh.setFrozenRows(1);
  sh.setColumnWidth(5, 420); sh.setColumnWidth(6, 420);
  sh.getRange('E:F').setWrap(true);
  try { sh.hideColumns(9); } catch (e) {}
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) { setup(); sh = ss.getSheetByName(SHEET); }
  if (sh.getRange(1, 9).getValue() !== HEAD[8]) setup(); // 예전 시트에 새 열 제목 추가
  return sh;
}

function rsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(RSHEET);
  if (!sh) {
    sh = ss.insertSheet(RSHEET, ss.getNumSheets());
    sh.getRange(1, 1, 1, RHEAD.length).setValues([RHEAD]).setFontWeight('bold').setBackground('#f1f1ef');
    sh.setFrozenRows(1);
    sh.setColumnWidth(5, 520);
    sh.getRange('E:E').setWrap(true);
    try { sh.hideColumns(7); } catch (e) {}
  }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function salt_() {
  var p = PropertiesService.getScriptProperties();
  var s = p.getProperty('SALT');
  if (!s) { s = Utilities.getUuid(); p.setProperty('SALT', s); }
  return s;
}

function hash_(id, pin) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt_() + ':' + id + ':' + pin, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}

// 시트가 '+', '=' 로 시작하는 값을 수식으로 바꾸지 않도록 앞에 'h:' 를 붙여 저장합니다.
function hstore_(h) { return 'h:' + h; }
function hmatch_(stored, h) { stored = String(stored); return stored === h || stored === 'h:' + h; }

function hidden_(v) {
  var s = String(v).trim().toUpperCase();
  return s === 'N' || s === '삭제';
}

function doGet(e) {
  var sh = sheet_();
  var n = sh.getLastRow();
  var items = [];
  var rmap = {};
  var rs = rsheet_(), rn = rs.getLastRow();
  if (rn > 1) {
    rs.getRange(2, 1, rn - 1, RHEAD.length).getValues().forEach(function (r) {
      if (!r[4] || hidden_(r[5])) return;
      var k = String(r[1]);
      (rmap[k] = rmap[k] || []).push({ id: r[0], time: r[2] instanceof Date ? r[2].toISOString() : r[2], name: r[3], text: r[4] });
    });
  }
  if (n > 1) {
    var rows = sh.getRange(2, 1, n - 1, HEAD.length).getValues();
    rows.forEach(function (r) {
      if (!r[4]) return;
      if (hidden_(r[6])) return;
      items.push({
        id: r[0],
        time: r[1] instanceof Date ? r[1].toISOString() : r[1],
        name: r[2], tag: r[3], question: r[4], answer: r[5],
        editable: !!r[8],
        replies: rmap[String(r[0])] || [],
        edited: r[9] instanceof Date ? r[9].toISOString() : (r[9] || '')
      });
    });
  }
  items.reverse();
  return json_({ ok: true, items: items });
}

function findRow_(sh, id) {
  var n = sh.getLastRow();
  if (n < 2) return 0;
  var ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}

// 비밀번호 확인. 맞으면 행 번호, 틀리면 오류 메시지
function auth_(sh, id, pin) {
  if (!/^\d{4}$/.test(pin)) return { error: '비밀번호는 숫자 4자리입니다.' };
  var cache = CacheService.getScriptCache();
  var key = 'try_' + id;
  var tries = Number(cache.get(key) || 0);
  if (tries >= MAX_TRY) return { error: '비밀번호를 여러 번 틀렸습니다. 10분 뒤에 다시 시도해 주세요.' };
  var row = findRow_(sh, id);
  if (!row) return { error: '글을 찾지 못했습니다.' };
  var r = sh.getRange(row, 1, 1, HEAD.length).getValues()[0];
  if (hidden_(r[6])) return { error: '이미 지워진 글입니다.' };
  if (!r[8]) return { error: '비밀번호 없이 올린 글은 고칠 수 없습니다.' };
  if (!hmatch_(r[8], hash_(r[0], pin))) {
    cache.put(key, String(tries + 1), 600);
    return { error: '비밀번호가 맞지 않습니다.' };
  }
  cache.remove(key);
  return { row: row, data: r };
}

function doPost(e) {
  try {
    var d = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (d.website) return json_({ ok: true }); // 스팸 방지
    var action = d.action || 'create';
    var pin = String(d.pin || '').trim();
    var sh = sheet_();
    var lock = LockService.getScriptLock();

    if (action === 'check' || action === 'edit' || action === 'delete') {
      lock.waitLock(10000);
      try {
        var a = auth_(sh, d.id, pin);
        if (a.error) return json_({ ok: false, error: a.error });
        if (action === 'check') return json_({ ok: true, name: a.data[2], tag: a.data[3], question: a.data[4] });
        if (action === 'delete') {
          sh.getRange(a.row, 7).setValue('삭제');
          sh.getRange(a.row, 10).setValue(new Date());
          return json_({ ok: true });
        }
        var q2 = String(d.question || '').trim();
        if (!q2) return json_({ ok: false, error: '질문을 적어 주세요.' });
        sh.getRange(a.row, 3, 1, 3).setValues([[String(d.name || '').trim().slice(0, 20), String(d.tag || '').trim().slice(0, 30), q2.slice(0, 1500)]]);
        sh.getRange(a.row, 10).setValue(new Date());
        return json_({ ok: true });
      } finally { lock.releaseLock(); }
    }

    if (action === 'reply') {
      var text = String(d.text || '').trim();
      if (!text) return json_({ ok: false, error: '답글을 적어 주세요.' });
      if (!/^\d{4}$/.test(pin)) return json_({ ok: false, error: '비밀번호는 숫자 4자리로 적어 주세요.' });
      var rname = String(d.name || '').trim().slice(0, 20);
      if (BLOCKED_NAME.test(rname.replace(/\s/g, ''))) return json_({ ok: false, error: '이 이름은 쓸 수 없습니다. 다른 이름을 적어 주세요.' });
      text = text.slice(0, 1000);
      var qrow = findRow_(sh, d.id);
      if (!qrow || hidden_(sh.getRange(qrow, 7).getValue())) return json_({ ok: false, error: '질문을 찾지 못했습니다.' });
      var c2 = CacheService.getScriptCache();
      var k2 = 'r_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, d.id + ':' + text, Utilities.Charset.UTF_8));
      if (c2.get(k2)) return json_({ ok: true });
      c2.put(k2, '1', 600);
      var rsh = rsheet_(), rid;
      lock.waitLock(10000);
      try {
        var m = rsh.getLastRow();
        rid = m > 1 ? Math.max.apply(null, rsh.getRange(2, 1, m - 1, 1).getValues().map(function (x) { return Number(x[0]) || 0; })) + 1 : 1;
        rsh.appendRow([rid, d.id, new Date(), rname, text, 'Y', hstore_(hash_('r' + rid, pin))]);
      } finally { lock.releaseLock(); }
      if (NOTIFY) {
        try {
          MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[설명회 질문 게시판] ' + d.id + '번 질문에 새 답글',
            (rname || '익명') + '\n\n' + text + '\n\n시트: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
        } catch (err) {}
      }
      return json_({ ok: true });
    }

    if (action === 'reply_delete') {
      if (!/^\d{4}$/.test(pin)) return json_({ ok: false, error: '비밀번호는 숫자 4자리입니다.' });
      var c3 = CacheService.getScriptCache(), k3 = 'rtry_' + d.rid;
      var t3 = Number(c3.get(k3) || 0);
      if (t3 >= MAX_TRY) return json_({ ok: false, error: '비밀번호를 여러 번 틀렸습니다. 10분 뒤에 다시 시도해 주세요.' });
      var rsh2 = rsheet_();
      lock.waitLock(10000);
      try {
        var rr = findRow_(rsh2, d.rid);
        if (!rr) return json_({ ok: false, error: '답글을 찾지 못했습니다.' });
        var rv = rsh2.getRange(rr, 1, 1, RHEAD.length).getValues()[0];
        if (hidden_(rv[5])) return json_({ ok: false, error: '이미 지워진 답글입니다.' });
        if (!hmatch_(rv[6], hash_('r' + rv[0], pin))) { c3.put(k3, String(t3 + 1), 600); return json_({ ok: false, error: '비밀번호가 맞지 않습니다.' }); }
        c3.remove(k3);
        rsh2.getRange(rr, 6).setValue('삭제');
        return json_({ ok: true });
      } finally { lock.releaseLock(); }
    }

    var q = String(d.question || '').trim();
    if (!q) return json_({ ok: false, error: '질문을 적어 주세요.' });
    if (!/^\d{4}$/.test(pin)) return json_({ ok: false, error: '비밀번호는 숫자 4자리로 적어 주세요.' });
    if (q.length > 1500) q = q.slice(0, 1500);
    var name = String(d.name || '').trim().slice(0, 20);
    var tag = String(d.tag || '').trim().slice(0, 30);
    var cache = CacheService.getScriptCache();
    var key = 'q_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, q));
    if (cache.get(key)) return json_({ ok: true });
    cache.put(key, '1', 600);
    lock.waitLock(10000);
    var id;
    try {
      var n = sh.getLastRow();
      id = n > 1 ? Math.max.apply(null, sh.getRange(2, 1, n - 1, 1).getValues().map(function (x) { return Number(x[0]) || 0; })) + 1 : 1;
      sh.appendRow([id, new Date(), name, tag, q, '', 'Y', '', hstore_(hash_(id, pin)), '']);
    } finally { lock.releaseLock(); }
    if (NOTIFY) {
      try {
        MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[설명회 질문 게시판] 새 질문 ' + id + '번',
          (name || '익명') + (tag ? ' (' + tag + ')' : '') + '\n\n' + q + '\n\n답변: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
      } catch (err) {}
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
  }
}

// 답변 칸을 고치면 답변 시각을 적습니다.
function onEdit(e) {
  var r = e.range;
  if (r.getSheet().getName() !== SHEET || r.getColumn() !== 6 || r.getRow() < 2) return;
  r.getSheet().getRange(r.getRow(), 8).setValue(r.getValue() ? new Date() : '');
}
