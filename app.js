(function(){
  var C = window.SITE_CONFIG || {};
  // PDF 정보
  var v = document.getElementById('pdf-ver');
  if (v && C.PDF_UPDATED) v.textContent = '· ' + C.PDF_UPDATED + ' 수정';
  var info = document.getElementById('pdf-info');
  if (info && C.PDF_PAGES) info.textContent = '강의 슬라이드 ' + C.PDF_PAGES + '쪽 · ' + (C.PDF_UPDATED || '') + ' 수정 · 학생 얼굴은 흐리게 처리';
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

  // 탭
  var pages = Array.prototype.slice.call(document.querySelectorAll('.tabpage'));
  var ids = pages.map(function(p){ return p.id; });
  var tabs = Array.prototype.slice.call(document.querySelectorAll('#tabs a'));
  function title(id){ var t = tabs.filter(function(a){ return a.dataset.t === id; })[0]; return t ? t.textContent.replace(/^(\d\d)/, '$1 ') : ''; }
  pages.forEach(function(p, i){
    if (p.id === 'home') return;
    var nav = document.createElement('div'); nav.className = 'pager';
    var prev = ids[i-1], next = ids[i+1];
    nav.innerHTML = (prev ? '<a class="prev" href="#' + prev + '"><small>← 이전</small><b>' + title(prev) + '</b></a>' : '<span></span>') +
                    (next ? '<a class="next" href="#' + next + '"><small>다음 →</small><b>' + title(next) + '</b></a>' : '');
    p.appendChild(nav);
  });
  var home = document.getElementById('home');
  var hnav = document.createElement('div'); hnav.className = 'pager';
  hnav.innerHTML = '<span></span><a class="next" href="#about"><small>다음 →</small><b>' + title('about') + '</b></a>';
  home.appendChild(hnav);
  function show(id, scroll){
    if (ids.indexOf(id) < 0) id = 'home';
    pages.forEach(function(p){ p.hidden = p.id !== id; });
    tabs.forEach(function(a){ a.classList.toggle('on', a.dataset.t === id); });
    var on = tabs.filter(function(a){ return a.dataset.t === id; })[0];
    if (on && on.scrollIntoView) on.scrollIntoView({block:'nearest', inline:'center'});
    if (scroll !== false) window.scrollTo(0, 0);
  }
  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    if (ids.indexOf(id) < 0) return;
    e.preventDefault();
    if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    show(id);
  });
  window.addEventListener('popstate', function(){ show(location.hash.slice(1)); });
  show(location.hash.slice(1), false);

  // 질문 게시판
  var list = document.getElementById('qlist'), cnt = document.getElementById('qcount');
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function fmt(t){ if(!t) return ''; var d = new Date(t); if (isNaN(d)) return esc(t); return d.getFullYear() + '. ' + (d.getMonth()+1) + '. ' + d.getDate() + '.'; }
  function render(items){
    cnt.textContent = items.length ? items.length + '개' : '';
    if (!items.length){ list.innerHTML = '<div class="muted pad">아직 질문이 없습니다. 첫 질문을 남겨 주세요.</div>'; return; }
    list.innerHTML = items.map(function(q){
      return '<div class="qitem"><div class="qtop"><b style="color:#37352f">' + esc(q.name || '익명') + '</b>' +
        (q.tag ? '<span class="tag tag-gray">' + esc(q.tag) + '</span>' : '') + '<span>' + fmt(q.time) + '</span></div>' +
        '<div class="qtext">' + esc(q.question) + '</div>' +
        (q.answer ? '<div class="answer"><span class="who">강사 답변</span>' + esc(q.answer) + '</div>' : '<span class="pending">답변 준비 중</span>') +
        '</div>';
    }).join('');
  }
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
    var btn = form.querySelector('button'); btn.disabled = true; msg.textContent = '올리는 중…';
    fetch(C.API_URL, { method:'POST', body: JSON.stringify(body) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if (d && d.ok){ form.reset(); msg.textContent = '질문이 올라갔습니다. 답변이 달리면 여기에 보입니다.'; loadQ(); }
        else msg.textContent = (d && d.error) || '올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
      })
      .catch(function(){ msg.textContent = '올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; })
      .finally(function(){ btn.disabled = false; });
  });
  loadQ();
})();
