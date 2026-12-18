(function(){
  var C = window.SITE_CONFIG || {};
  // PDF 정보
  var v = document.getElementById('pdf-ver');
  if (v && C.PDF_UPDATED) v.textContent = '· ' + C.PDF_UPDATED + ' 수정';
  var info = document.getElementById('pdf-info');
  // (PDF 정보 줄은 표시하지 않음)
  document.querySelectorAll('a[href="files/lecture.pdf"]').forEach(function(a){
    a.href = 'files/lecture.pdf?v=' + encodeURIComponent(C.PDF_UPDATED || '1');
  });

  // 체크 목록 (이 브라우저에만 저장)
  function load(k){ try { return JSON.parse(localStorage.getItem('todo-' + k) || '[]'); } catch(e){ return []; } }
  function save(k, arr){ try { localStorage.setItem('todo-' + k, JSON.stringify(arr)); } catch(e){} }
  document.querySelectorAll('ul.todo-list').forEach(function(ul){
    var k = ul.dataset.key, st = load(k);
    Array.prototype.forEach.call(ul.children, function(li, i){
      if (st[i]) li.classList.add('done');
      li.addEventListener('click', function(){
        li.classList.toggle('done');
        var cur = Array.prototype.map.call(ul.children, function(x){ return x.classList.contains('done'); });
        save(k, cur);
      });
    });
  });

  // 위쪽 탭: 본문 바로가기 + 질문 게시판 따로 보기
  var doc = document.getElementById('doc'), qna = document.getElementById('qna');
  var links = Array.prototype.slice.call(document.querySelectorAll('#tabrow a'));
  var secLinks = links.filter(function(a){ return a.hasAttribute('data-sec'); });
  var qTab = document.querySelector('#tabrow .tab-q');
  var secs = secLinks.map(function(a){ return document.querySelector(a.getAttribute('href')); });
  function setOn(el){ links.forEach(function(a){ a.classList.toggle('on', a === el); }); if (el && el.scrollIntoView) el.scrollIntoView({block:'nearest', inline:'center'}); }
  function onScroll(){
    if (doc.hidden) return;
    var y = window.scrollY + 110, idx = -1;
    secs.forEach(function(s, i){ if (s && s.offsetTop <= y) idx = i; });
    setOn(idx >= 0 ? secLinks[idx] : null);
  }
  function route(scroll){
    var id = location.hash.slice(1);
    if (id === 'qna'){ doc.hidden = true; qna.hidden = false; setOn(qTab); window.scrollTo(0, 0); loadQ(); return; }
    var wasQ = doc.hidden; doc.hidden = false; qna.hidden = true;
    var t = id && document.getElementById(id);
    if (t && scroll !== false) t.scrollIntoView(); else if (wasQ) window.scrollTo(0, 0);
    onScroll();
  }
  window.addEventListener('scroll', onScroll, {passive:true});
  window.addEventListener('hashchange', function(){ route(); });

  // 질문 게시판
  var list = document.getElementById('qlist'), cnt = document.getElementById('qcount');
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function fmt(t){ if(!t) return ''; var d = new Date(t); if (isNaN(d)) return esc(t); return d.getFullYear() + '. ' + (d.getMonth()+1) + '. ' + d.getDate() + '.'; }
  var cache = {};
  function render(items){
    cnt.textContent = items.length ? items.length + '개' : '';
    cache = {}; items.forEach(function(q){ cache[q.id] = q; });
    if (!items.length){ list.innerHTML = '<div class="muted pad">아직 질문이 없습니다. 첫 질문을 남겨 주세요.</div>'; return; }
    list.innerHTML = items.map(function(q){
      return '<div class="qitem" data-id="' + esc(q.id) + '"><div class="qtop"><b style="color:#37352f">' + esc(q.name || '익명') + '</b>' +
        (q.tag ? '<span class="tag tag-gray">' + esc(q.tag) + '</span>' : '') + '<span>' + fmt(q.time) + (q.edited ? ' · 수정됨' : '') + '</span>' +
        (q.editable ? '<span class="qact"><button type="button" data-act="edit">수정</button><button type="button" data-act="delete">삭제</button></span>' : '') + '</div>' +
        '<div class="qtext">' + esc(q.question) + '</div>' +
        (q.answer ? '<div class="answer"><span class="who">강사 답변</span>' + esc(q.answer) + '</div>' : '<span class="pending">강사 답변 준비 중</span>') +
        '<div class="replies">' + (q.replies || []).map(function(r){
          return '<div class="reply" data-rid="' + esc(r.id) + '"><div class="rtop"><b>' + esc(r.name || '익명') + '</b><span>' + fmt(r.time) + '</span>' +
            '<span class="qact"><button type="button" data-act="r-del">삭제</button></span></div><div class="rtext">' + esc(r.text) + '</div></div>';
        }).join('') + '</div>' +
        '<div class="rbar"><button type="button" class="reply-btn" data-act="r-open">답글 달기</button></div>' +
        '<div class="qpanel" hidden></div></div>';
    }).join('');
  }
  function post(body){
    return fetch(C.API_URL, { method:'POST', body: JSON.stringify(body) }).then(function(r){ return r.json(); });
  }
  function pinBox(){ return '<input class="pin" type="password" inputmode="numeric" maxlength="4" placeholder="비밀번호 4자리">'; }
  list.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    var item = b.closest('.qitem'); if (!item) return;
    var id = item.getAttribute('data-id'), panel = item.querySelector('.qpanel'), act = b.getAttribute('data-act');
    function say(t){ var m = panel.querySelector('.pmsg'); if (m) m.textContent = t; }
    if (act === 'edit' || act === 'delete'){
      if (!panel.hidden && panel.getAttribute('data-mode') === act){ panel.hidden = true; return; }
      panel.setAttribute('data-mode', act); panel.hidden = false;
      panel.innerHTML = '<div class="prow">' + pinBox() + (act === 'edit'
        ? '<button type="button" class="btn small" data-act="check">확인</button>'
        : '<button type="button" class="btn small btn-red" data-act="del-go">지우기</button>') +
        '<button type="button" class="btn btn-ghost small" data-act="cancel">취소</button><span class="pmsg muted"></span></div>';
      panel.querySelector('.pin').focus();
      return;
    }
    if (act === 'r-open'){
      if (!panel.hidden && panel.getAttribute('data-mode') === act){ panel.hidden = true; return; }
      panel.setAttribute('data-mode', act); panel.hidden = false;
      panel.innerHTML = '<div class="qform edit"><textarea class="r-text" maxlength="1000" placeholder="경험이나 의견을 답글로 남겨 주세요"></textarea>' +
        '<div class="row end"><input class="r-name" maxlength="20" placeholder="이름 또는 닉네임 (선택)">' + pinBox() + '<span class="pmsg muted"></span>' +
        '<button type="button" class="btn btn-ghost small" data-act="cancel">취소</button><button type="button" class="btn small" data-act="r-send">답글 올리기</button></div></div>';
      panel.querySelector('.r-text').focus();
      return;
    }
    if (act === 'r-del'){
      var rid0 = b.closest('.reply').getAttribute('data-rid');
      if (!panel.hidden && panel.getAttribute('data-mode') === act && panel.getAttribute('data-rid') === rid0){ panel.hidden = true; return; }
      panel.setAttribute('data-mode', act); panel.setAttribute('data-rid', rid0); panel.hidden = false;
      panel.innerHTML = '<div class="prow"><span class="muted" style="font-size:13px">답글 지우기</span>' + pinBox() +
        '<button type="button" class="btn small btn-red" data-act="r-del-go">지우기</button>' +
        '<button type="button" class="btn btn-ghost small" data-act="cancel">취소</button><span class="pmsg muted"></span></div>';
      panel.querySelector('.pin').focus();
      return;
    }
    if (act === 'cancel'){ panel.hidden = true; return; }
    if (act === 'r-send' && !panel.querySelector('.r-text').value.trim()){ say('답글을 적어 주세요.'); return; }
    var pinEl = panel.querySelector('.pin'), pin = pinEl ? pinEl.value.trim() : panel.getAttribute('data-pin');
    if (!/^[0-9]{4}$/.test(pin || '')){ say('비밀번호 숫자 4자리를 적어 주세요.'); return; }
    b.disabled = true; say('확인하는 중…');
    if (act === 'r-send'){
      post({ action:'reply', id:id, pin:pin, name:panel.querySelector('.r-name').value, text:panel.querySelector('.r-text').value.trim() }).then(function(d){
        if (d && d.ok){ say('답글이 올라갔습니다.'); loadQ(); } else { say((d && d.error) || '올리지 못했습니다.'); b.disabled = false; }
      }).catch(function(){ say('올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); b.disabled = false; });
    } else if (act === 'r-del-go'){
      post({ action:'reply_delete', rid:panel.getAttribute('data-rid'), pin:pin }).then(function(d){
        if (d && d.ok){ say('지웠습니다.'); loadQ(); } else { say((d && d.error) || '지우지 못했습니다.'); b.disabled = false; }
      }).catch(function(){ say('지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); b.disabled = false; });
    } else if (act === 'del-go'){
      post({ action:'delete', id:id, pin:pin }).then(function(d){
        if (d && d.ok){ say('지웠습니다.'); loadQ(); } else { say((d && d.error) || '지우지 못했습니다.'); b.disabled = false; }
      }).catch(function(){ say('지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); b.disabled = false; });
    } else if (act === 'check'){
      post({ action:'check', id:id, pin:pin }).then(function(d){
        if (!(d && d.ok)){ say((d && d.error) || '확인하지 못했습니다.'); b.disabled = false; return; }
        panel.setAttribute('data-pin', pin);
        panel.innerHTML = '<div class="qform edit"><div class="row"><input class="e-name" maxlength="20" placeholder="이름 또는 닉네임 (선택)"><input class="e-tag" maxlength="30" placeholder="학교급·교과 (선택)"></div>' +
          '<textarea class="e-q" maxlength="1500"></textarea><div class="row end"><span class="pmsg muted"></span>' +
          '<button type="button" class="btn btn-ghost small" data-act="cancel">취소</button><button type="button" class="btn small" data-act="save">고친 내용 저장</button></div></div>';
        panel.querySelector('.e-name').value = d.name || ''; panel.querySelector('.e-tag').value = d.tag || ''; panel.querySelector('.e-q').value = d.question || '';
        panel.querySelector('.e-q').focus();
      }).catch(function(){ say('확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); b.disabled = false; });
    } else if (act === 'save'){
      var q = panel.querySelector('.e-q').value.trim();
      if (!q){ say('질문을 적어 주세요.'); b.disabled = false; return; }
      post({ action:'edit', id:id, pin:pin, name:panel.querySelector('.e-name').value, tag:panel.querySelector('.e-tag').value, question:q }).then(function(d){
        if (d && d.ok){ say('저장했습니다.'); loadQ(); } else { say((d && d.error) || '저장하지 못했습니다.'); b.disabled = false; }
      }).catch(function(){ say('저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); b.disabled = false; });
    }
  });
  list.addEventListener('keydown', function(e){
    if (e.key === 'Enter' && e.target.classList.contains('pin')){ e.preventDefault(); var b = e.target.parentNode.querySelector('.btn:not(.btn-ghost)'); if (b) b.click(); }
  });
  function loadQ(){
    if (!C.API_URL){ list.innerHTML = '<div class="muted pad">질문 게시판을 준비하고 있습니다.</div>'; return; }
    list.innerHTML = '<div class="muted pad">불러오는 중…</div>';
    fetch(C.API_URL + '?action=list&t=' + Date.now()).then(function(r){ return r.json(); })
      .then(function(d){ render((d && d.items) || []); })
      .catch(function(){ list.innerHTML = '<div class="muted pad">질문 목록을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</div>'; });
  }
  document.getElementById('qreload').addEventListener('click', loadQ);
  var form = document.getElementById('qform'), msg = document.getElementById('qmsg');
  form.addEventListener('submit', function(e){
    e.preventDefault();
    if (!C.API_URL){ msg.textContent = '게시판 준비 중입니다.'; return; }
    var fd = new FormData(form), body = {};
    fd.forEach(function(val, key){ body[key] = String(val).trim(); });
    if (!body.question){ msg.textContent = '질문을 적어 주세요.'; return; }
    if (!/^[0-9]{4}$/.test(body.pin || '')){ msg.textContent = '비밀번호는 숫자 4자리로 적어 주세요.'; return; }
    var btn = form.querySelector('button[type=submit]'); btn.disabled = true; msg.textContent = '올리는 중…';
    fetch(C.API_URL, { method:'POST', body: JSON.stringify(body) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if (d && d.ok){ form.reset(); msg.textContent = '질문이 올라갔습니다. 답변이 달리면 여기에 보입니다.'; loadQ(); }
        else msg.textContent = (d && d.error) || '올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
      })
      .catch(function(){ msg.textContent = '올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; })
      .finally(function(){ btn.disabled = false; });
  });
  route(false);
  if (location.hash.slice(1) && location.hash !== '#qna') setTimeout(function(){ var t=document.getElementById(location.hash.slice(1)); if(t) t.scrollIntoView(); }, 50);
})();
(function(){
  var lb = document.getElementById('lightbox'); if (!lb) return;
  var im = lb.querySelector('img'), cap = lb.querySelector('p');
  document.addEventListener('click', function(e){
    var t = e.target;
    if (t.matches && t.matches('.gallery img, .thumbs img')){
      im.src = t.src; var fc = t.parentNode.querySelector('figcaption'); cap.textContent = fc ? fc.textContent : '';
      lb.hidden = false;
    } else if (!lb.hidden && lb.contains(t)) { lb.hidden = true; }
  });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') lb.hidden = true; });
})();
(function(){
  function editable(t){ return t && t.closest && t.closest('input,textarea,[contenteditable="true"],.qr-url'); }
  ['copy','cut','contextmenu','selectstart','dragstart'].forEach(function(ev){
    document.addEventListener(ev, function(e){ if (!editable(e.target)) e.preventDefault(); });
  });
  document.addEventListener('keydown', function(e){
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'c' || k === 'x' || k === 'a' || k === 's' || k === 'p' || k === 'u') && !editable(e.target)) e.preventDefault();
  });
})();
