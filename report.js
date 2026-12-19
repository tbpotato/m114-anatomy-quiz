/* 題庫問題回報：上方「回報問題」按鈕＋彈窗；每張小卡顯示同學對該題的回報。
   資料存在 Google 試算表（Apps Script 網頁應用程式），送出後所有人重新整理就看得到。 */
/* 關掉瀏覽器本身的頁面縮放（沉浸模式自己的圖片縮放不受影響）：
   頁面被瀏覽器放大後點進沉浸模式，✕ 會被切到畫面外，而且沉浸模式擋掉雙指手勢、縮不回來。 */
(() => {
  const css = document.createElement('style');
  css.textContent = 'html{touch-action:pan-x pan-y}';   // 擋雙指縮放與點兩下放大；沉浸模式自己是 touch-action:none
  document.head.appendChild(css);
  const stop = e => e.preventDefault();
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, stop, { passive: false }));   // iOS Safari
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });   // 觸控板捏合也是 ctrl+滾輪
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault();
  });
})();

const API = 'https://script.google.com/macros/s/AKfycby2gtRnaQXhoA5PJOvIoo-povb7IHdkw18YEnSbbVfQl3BhFRexF7c5d6ns8eJYNtGWSw/exec';
(() => {
  const BANK = (location.pathname.match(/\/(e_[a-z0-9]+)\//) || [])[1];
  // 每日瀏覽統計（只記在試算表，網頁上不顯示）：同一個瀏覽器每天第一次開這頁算 1 人
  try {
    const page = BANK || 'home', day = new Date().toLocaleDateString('sv', { timeZone: 'Asia/Taipei' });
    let isNew = true;
    try { isNew = localStorage.getItem('rpSeen:' + page) !== day; localStorage.setItem('rpSeen:' + page, day); } catch (e) {}
    fetch(API, { method: 'POST', body: JSON.stringify({ action: 'hit', page, isNew }), keepalive: true }).catch(() => {});
  } catch (e) {}
  if (!BANK) return;                       // 首頁只記瀏覽
  const TYPES = ['答案有誤', '網頁異常', '其他建議'];
  const STATUS = { '': ['待確認', 'pend'], '已修正': ['已修正', 'done'], '不是錯誤': ['不是錯誤', 'no'] };
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
               set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  // 支持（upvote）：每個瀏覽器一個隨機 ID，後端用它記誰按過，才能正確收回
  let uid = ls.get('rpUid');
  if (!uid) { uid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); ls.set('rpUid', uid); }
  let voteOn = ls.get('rpVoteOn') === '1';  // 後端支援投票（GET 回傳 vote: true）才顯示按鈕
  const UP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3 4.6 13A4.6 4.6 0 0 1 11.1 6.5l.9.9.9-.9A4.6 4.6 0 0 1 19.4 13z"/></svg>';

  const css = `
  .rp-open{position:absolute;top:14px;right:28px;padding:0!important;border:0!important;background:none!important;font-size:14px!important;color:#526b64;text-decoration:underline;cursor:pointer}
  @media(max-width:600px){header{position:relative!important}.rp-open{top:8px;right:16px}}
  .rp-only.on{background:#8a4b0f!important;color:#fff!important;border-color:#8a4b0f!important}
  .rp-chip{margin-left:6px;color:inherit;font:inherit}
  .rp-card{margin-top:10px;font-size:13px;color:#526b64;background:none;border:0;padding:4px 0;cursor:pointer;text-decoration:underline}
  .rp-box{margin-top:12px;font-size:14px;line-height:1.6;color:#526b64}
  .rp-box b{color:#8a4b0f}.rp-item{margin-top:6px}.rp-item+.rp-item{border-top:1px dashed #ecd3b0;padding-top:6px}
  .rp-meta{color:#7a8a85;font-size:12px}.rp-del{margin:0;line-height:20px;padding:0;border:0;background:none;color:#b3261e;font-size:12px;cursor:pointer;text-decoration:underline}.rp-del:disabled{color:#999;cursor:wait}.rp-sug{font-weight:600;color:#152a26}
  .rp-st{display:inline-block;padding:0 6px;border-radius:4px;font-size:12px;margin-right:4px}
  .rp-st.pend{background:#fdecc8;color:#8a4b0f}.rp-st.done{background:#d7f0e0;color:#1d6b3c}.rp-st.no{background:#e6e9e8;color:#526b64}
  .rp-flash{animation:rpf 1.6s ease}@keyframes rpf{0%,40%{box-shadow:0 0 0 4px #d9822b}100%{box-shadow:none}}
  .rp-dlg{border:0;border-radius:14px;padding:0;width:min(460px,calc(100vw - 32px));box-shadow:0 10px 40px rgba(0,0,0,.25);color:#183b35}
  .rp-dlg::backdrop{background:rgba(0,0,0,.35)}
  .rp-dlg form{padding:20px 22px;display:grid;gap:12px}
  .rp-dlg h3{margin:0;font-size:20px}.rp-dlg .sub{margin:-6px 0 0;font-size:13px;color:#526b64}
  .rp-dlg label{display:grid;gap:4px;font-size:14px;font-weight:600}
  .rp-dlg label small{font-weight:400;color:#7a8a85}
  .rp-dlg input,.rp-dlg select,.rp-dlg textarea{font:inherit;font-size:16px;padding:8px 10px;border:1px solid #aaa;border-radius:6px;background:#fff;color:inherit;width:100%;box-sizing:border-box}
  .rp-dlg textarea{min-height:90px;resize:vertical}
  .rp-dlg .prev{font-size:13px;font-weight:400;color:#526b64;background:#f3f6f5;border-radius:6px;padding:6px 8px}
  .rp-dlg .prev.bad{color:#b3261e;background:#fdeceb}
  .rp-dlg .row{display:flex;gap:8px;justify-content:flex-end;align-items:center}
  .rp-dlg .msg{flex:1;font-size:13px}.rp-dlg .msg.err{color:#b3261e}.rp-dlg .msg.ok{color:#1d6b3c}
  .rp-dlg button{font:inherit;padding:8px 16px;border-radius:6px;border:1px solid #aaa;background:#fff;cursor:pointer}
  .rp-dlg button[type=submit]{background:#183b35;color:#fff;border-color:#183b35}
  .rp-dlg button:disabled{opacity:.5;cursor:wait}
  .rp-dlg .hp{position:absolute;left:-9999px}
  .rp-row{display:flex;flex-wrap:wrap;align-items:center;column-gap:8px}
  .rp-up{box-sizing:border-box;height:20px;margin:0;padding:0 7px;border:1px solid #222;border-radius:999px;background:#fff;color:#111;font:600 12px/1 system-ui;display:inline-flex;align-items:center;gap:3px;cursor:pointer}
  .rp-up svg{display:block;width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linejoin:round}
  .rp-up.on{background:#111;color:#fff;border-color:#111}.rp-up.on svg{fill:currentColor}.rp-up:disabled{cursor:wait}`;
  document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
  // 錯題回報只開在骨學題庫；第一次線跑、Final 範圍1/2 改成「漏題回報」（2026-12-05 起）
  if (BANK !== 'e_bone') { missing_(); return; }

  const cards = [...document.querySelectorAll('article')];
  const byNo = new Map(cards.map(c => [parseInt(c.dataset.order, 10), c]));
  const byKey = new Map(cards.map(c => [String(c.dataset.original), c]));

  // ---- 上方按鈕 ----
  const nav = $('header nav');
  nav.insertAdjacentHTML('beforeend',
    '<button type="button" class="rp-only" hidden>可能有錯的題目</button>');
  $('header').insertAdjacentHTML('beforeend', '<button type="button" class="rp-open">回報問題</button>');
  const onlyBtn = $('.rp-only', nav);
  let onlyOn = false;
  const recount = () => {
    if (!onlyOn) return;
    cards.forEach(c => { if (!c.dataset.rp) c.hidden = true; });
    $('#count').textContent = '顯示 ' + cards.filter(c => !c.hidden).length + ' 題（可能有錯的題目）';
  };
  onlyBtn.onclick = () => {
    onlyOn = !onlyOn;
    onlyBtn.classList.toggle('on', onlyOn);
    $('#search').dispatchEvent(new Event('input'));
    recount();
  };
  nav.addEventListener('click', e => { if (e.target.dataset.filter) setTimeout(recount); });
  $('#search').addEventListener('input', () => setTimeout(recount));

  // ---- 每張卡片的「回報此題」 ----
  cards.forEach(c => {
    c.insertAdjacentHTML('beforeend', '<button type="button" class="rp-card">我覺得這題答案有誤</button>');
    $('.rp-card', c).onclick = () => openDlg('答案有誤', parseInt(c.dataset.order, 10));
  });

  // ---- 彈窗 ----
  document.body.insertAdjacentHTML('beforeend', `
  <dialog id="rpDlg" class="rp-dlg"><form method="dialog" novalidate>
    <h3>回報問題</h3>
    <label>暱稱<input name="name" maxlength="20" autocomplete="nickname"></label>
    <label class="f-type">問題類型<select name="type"><option value="" disabled>請選擇</option>${TYPES.map(t => `<option>${t}</option>`).join('')}</select></label>
    <label class="f-q">題號<input name="q" type="number" inputmode="numeric" min="1" max="${cards.length}"><span class="prev" hidden></span></label>
    <label class="f-sug">建議的正確答案<input name="suggest" maxlength="120" placeholder="送出後會公開顯示在該題的答案下方(可自行刪除)" autocapitalize="off" spellcheck="false"></label>
    <label class="f-desc">問題說明<textarea name="desc" maxlength="600" required></textarea></label>
    <input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="row"><span class="msg"></span><button type="button" value="cancel">取消</button><button type="submit">送出</button></div>
  </form></dialog>`);
  const dlg = $('#rpDlg'), form = $('form', dlg), f = form.elements, msg = $('.msg', dlg), prev = $('.prev', dlg);
  const setMsg = (t, cls = '') => { msg.textContent = t; msg.className = 'msg ' + cls; };
  const sync = () => {
    const isAns = f.type.value === '答案有誤';
    $('.f-q', dlg).hidden = !isAns;
    $('.f-sug', dlg).hidden = !isAns;
    $('.f-desc', dlg).hidden = isAns;
    showPrev();
  };
  const showPrev = () => {
    const n = parseInt(f.q.value, 10), c = byNo.get(n);
    if (!f.q.value) { prev.hidden = true; return; }
    prev.hidden = false;
    if (!c) { prev.textContent = `沒有第 ${f.q.value} 題（這個題庫是 1–${cards.length}）`; prev.classList.add('bad'); return; }
    prev.classList.remove('bad');
    const ans = [...c.querySelectorAll('details pre')].map(p => p.textContent).join(' / ');
    prev.textContent = `第 ${n} 題 · ${c.dataset.category} · ${c.dataset.region}｜目前答案：${ans}`;
  };
  f.type.onchange = sync;
  f.q.oninput = showPrev;
  $('button[value=cancel]', dlg).onclick = () => dlg.close();
  // 從卡片開：固定「答案有誤」、帶入題號、不顯示類型選單；從上方開：類型不預設
  function openDlg(type = '', q = '') {
    form.reset();
    f.name.value = ls.get('rpName') || '';
    f.type.value = type;
    f.q.value = q || '';
    $('.f-type', dlg).hidden = !!q;
    $('h3', dlg).textContent = q ? `回報第 ${q} 題答案有誤` : '回報問題';
    setMsg('');
    sync();
    dlg.showModal();
    (q ? f.suggest : (f.name.value ? f.type : f.name)).focus();
  }
  $('.rp-open').onclick = () => openDlg();

  form.onsubmit = async e => {
    e.preventDefault();
    const type = f.type.value, n = parseInt(f.q.value, 10), c = byNo.get(n);
    if (!type) { setMsg('請選擇問題類型', 'err'); f.type.focus(); return; }
    if (type === '答案有誤' && !c) { setMsg('請填正確的題號', 'err'); f.q.focus(); return; }
    if (type === '答案有誤' && !f.suggest.value.trim()) { setMsg('請填建議的正確答案', 'err'); f.suggest.focus(); return; }
    if (type !== '答案有誤' && f.desc.value.trim().length < 2) { setMsg('請寫問題說明', 'err'); f.desc.focus(); return; }
    const p = { bank: BANK, type, name: f.name.value.trim(), desc: type === '答案有誤' ? '' : f.desc.value.trim(), hp: f.hp.value,
                q: type === '答案有誤' ? String(n) : '', key: type === '答案有誤' ? c.dataset.original : '',
                suggest: type === '答案有誤' ? f.suggest.value.trim() : '', page: location.href.slice(0, 200) };
    ls.set('rpName', p.name);
    const btn = $('button[type=submit]', dlg);
    btn.disabled = true; setMsg('送出中…');
    try {
      const r = await (await fetch(API, { method: 'POST', body: JSON.stringify(p) })).json();
      if (!r.ok) throw new Error(r.error || '送出失敗');
      setMsg('已送出，謝謝！', 'ok');
      if (type === '答案有誤') {
        reports.push({ id: r.id, t: new Date().toISOString(), key: p.key, q: p.q, name: p.name || '匿名', suggest: p.suggest, desc: p.desc, status: '' });
        render();
        setTimeout(() => { dlg.close(); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('rp-flash');
                           setTimeout(() => c.classList.remove('rp-flash'), 1700); }, 700);
      } else setTimeout(() => dlg.close(), 900);
    } catch (err) {
      setMsg('送出失敗：' + err.message + '，請稍後再試', 'err');
    } finally { btn.disabled = false; }
  };

  // ---- 顯示回報 ----
  let reports = [];
  const fmt = t => { const d = new Date(t); return isNaN(d) ? '' : `${d.getMonth() + 1}/${d.getDate()}`; };
  function render() {
    const group = new Map();
    for (const r of reports) {
      const c = byKey.get(String(r.key)) || byNo.get(parseInt(r.q, 10));
      if (!c) continue;
      if (!group.has(c)) group.set(c, []);
      group.get(c).push(r);
    }
    cards.forEach(c => {
      const list = group.get(c) || [];
      c.querySelector('.rp-box')?.remove();
      c.querySelector('.rp-chip')?.remove();
      if (!list.length) { delete c.dataset.rp; return; }
      c.dataset.rp = list.length;
      const open = list.filter(r => r.status !== '已修正' && r.status !== '不是錯誤').length;
      if (open) c.querySelector('h2').insertAdjacentHTML('beforeend', `<span class="rp-chip" title="${open} 則回報">⚠</span>`);
      const items = list.map(r =>
        `<div class="rp-row"><span>${esc(r.name || '匿名')} 覺得答案是 <b>${esc(r.suggest || r.desc)}</b> (${fmt(r.t)})</span>` +
        (r.id ? `<button type="button" class="rp-del" data-id="${esc(r.id)}">刪除</button>` : '') + '</div>').join('');
      const box = `<div class="rp-box">錯誤回報：${items}</div>`;
      (c.querySelector('details') || c).insertAdjacentHTML('beforeend', box);
      c.querySelectorAll('.rp-del').forEach(b => b.onclick = () => delReport(b));
      c.querySelectorAll('.rp-up').forEach(b => b.onclick = () => vote(b));
    });
    const n = cards.filter(c => c.dataset.rp).length;
    onlyBtn.hidden = !n;
    onlyBtn.textContent = '可能有錯的題目';
    recount();
  }
  const paintVote = (b, r) => {
    b.classList.toggle('on', !!r.mine);
    b.setAttribute('aria-pressed', !!r.mine);
    b.title = r.mine ? '收回支持' : '支持這個回報';
    $('span', b).textContent = r.votes || 0;
  };
  // 先在畫面上切換，後端回來再用它的數字；失敗就改回去。送出中按鈕停用，避免連點把數字弄亂
  async function vote(b) {
    const r = reports.find(x => x.id === b.dataset.id);
    if (!r || b.disabled) return;
    const up = !r.mine;
    r.mine = up; r.votes = Math.max(0, (r.votes || 0) + (up ? 1 : -1));
    paintVote(b, r); b.disabled = true;
    try {
      const res = await (await fetch(API, { method: 'POST', body: JSON.stringify({ action: 'vote', id: r.id, uid, up }) })).json();
      if (!res.ok) throw new Error(res.error || '失敗');
      r.votes = res.votes; r.mine = res.voted;
    } catch (err) {
      r.mine = !up; r.votes = Math.max(0, r.votes + (up ? -1 : 1));
      alert((up ? '支持' : '收回') + '失敗：' + err.message + '，請稍後再試');
    } finally {
      b.disabled = false; paintVote(b, r);
      ls.set(cacheKey, JSON.stringify(reports));
    }
  }
  async function delReport(b) {
    if (!confirm('確定要刪除這則回報嗎？刪除後所有人都看不到。')) return;
    b.disabled = true; b.textContent = '刪除中…';
    try {
      const r = await (await fetch(API, { method: 'POST', body: JSON.stringify({ action: 'delete', id: b.dataset.id }) })).json();
      if (!r.ok) throw new Error(r.error || '刪除失敗');
      reports = reports.filter(x => x.id !== b.dataset.id);
      ls.set(cacheKey, JSON.stringify(reports));
      render();
    } catch (err) {
      alert('刪除失敗：' + err.message + '，請稍後再試');
      b.disabled = false; b.textContent = '刪除';
    }
  }
  const cacheKey = 'rpCache:' + BANK;
  try { reports = JSON.parse(ls.get(cacheKey) || '[]'); render(); } catch (e) {}
  fetch(API + '?bank=' + BANK + '&uid=' + encodeURIComponent(uid)).then(r => r.json()).then(d => {
    if (!d.ok) return;
    reports = d.reports.filter(r => r.type !== '漏題');
    voteOn = d.vote === true;
    ls.set('rpVoteOn', voteOn ? '1' : '');
    ls.set(cacheKey, JSON.stringify(reports));
    render();
  }).catch(() => {});

  // ===== 漏題回報（第一次線跑、Final 範圍1/2）=====
  // 右上角「漏題回報」：填考試出現、題庫沒有的構造；有人回報後下方多一個「回報清單」，點開看列表
  function missing_() {
    const ST = { '': ['待確認', 'pend'], '已修正': ['已補進題庫', 'done'], '不是錯誤': ['不是漏題', 'no'] };
    document.head.insertAdjacentHTML('beforeend', `<style>
    .ms-corner{position:absolute;top:14px;right:28px;display:flex;flex-direction:column;align-items:flex-end;gap:2px}
    .ms-corner .rp-open{position:static}
    .rp-dlg .list{display:grid;gap:10px;max-height:60vh;overflow:auto}
    .rp-dlg .it{border-top:1px solid #e3e7e6;padding-top:10px;font-size:14px;line-height:1.6}
    .rp-dlg .it:first-child{border-top:0;padding-top:0}
    .rp-dlg .it b{color:#152a26;font-size:16px}
    .rp-dlg .it .d{color:#526b64;white-space:pre-wrap}
    .rp-dlg textarea.short{min-height:64px}
    .rp-dlg .rp-del{padding:0;border:0;background:none;border-radius:0}
    @media(max-width:600px){header{position:relative!important}.ms-corner{top:8px;right:16px;flex-direction:row;gap:12px}}
    </style>`);
    $('header').insertAdjacentHTML('beforeend', '<div class="ms-corner"><button type="button" class="rp-open ms-add">漏題回報</button><button type="button" class="rp-open ms-show" hidden>回報清單</button></div>');
    document.body.insertAdjacentHTML('beforeend', `
    <dialog id="msDlg" class="rp-dlg"><form method="dialog" novalidate>
      <h3>漏題回報</h3>
      <p class="sub">線跑出現、但這份題庫裡沒有的構造</p>
      <label>漏掉的構造<input name="suggest" maxlength="120" placeholder="例如 obturator n." autocapitalize="off" spellcheck="false"></label>
      <label>補充說明 <small>選填</small><textarea class="short" name="desc" maxlength="600"></textarea></label>
      <label>暱稱 <small>選填</small><input name="name" maxlength="20" autocomplete="nickname"></label>
      <input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div class="row"><span class="msg"></span><button type="button" value="cancel">取消</button><button type="submit">送出</button></div>
    </form></dialog>
    <dialog id="msList" class="rp-dlg"><form method="dialog">
      <h3></h3><div class="list"></div>
      <div class="row"><button type="submit">關閉</button></div>
    </form></dialog>`);
    const dlg = $('#msDlg'), form = $('form', dlg), f = form.elements, msg = $('.msg', dlg);
    const listDlg = $('#msList'), showBtn = $('.ms-show');
    const setMsg = (t, cls = '') => { msg.textContent = t; msg.className = 'msg ' + cls; };
    const cacheKey = 'msCache:' + BANK;
    let items = [];
    const fmt = t => { const d = new Date(t); return isNaN(d) ? '' : `${d.getMonth() + 1}/${d.getDate()}`; };
    const render = () => {
      showBtn.hidden = !items.length;
      $('h3', listDlg).textContent = `漏題回報清單（${items.length}）`;
      $('.list', listDlg).innerHTML = items.slice().reverse().map(r => {
        const [lab, cls] = ST[r.status] || ST[''];
        return `<div class="it"><div><span class="rp-st ${cls}">${lab}</span><b>${esc(r.suggest)}</b></div>` +
          (r.desc ? `<div class="d">${esc(r.desc)}</div>` : '') +
          `<div class="rp-row"><span class="rp-meta">${esc(r.name || '匿名')} · ${fmt(r.t)}</span>` +
          (r.id ? `<button type="button" class="rp-del" data-id="${esc(r.id)}">刪除</button>` : '') + '</div></div>';
      }).join('');
      listDlg.querySelectorAll('.rp-del').forEach(b => b.onclick = () => del(b));
    };
    const save = () => ls.set(cacheKey, JSON.stringify(items));
    async function del(b) {
      if (!confirm('確定要刪除這則回報嗎？刪除後所有人都看不到。')) return;
      b.disabled = true; b.textContent = '刪除中…';
      try {
        const r = await (await fetch(API, { method: 'POST', body: JSON.stringify({ action: 'delete', id: b.dataset.id }) })).json();
        if (!r.ok) throw new Error(r.error || '刪除失敗');
        items = items.filter(x => x.id !== b.dataset.id); save(); render();
        if (!items.length) listDlg.close();
      } catch (err) { alert('刪除失敗：' + err.message + '，請稍後再試'); b.disabled = false; b.textContent = '刪除'; }
    }
    $('.ms-add').onclick = () => {
      form.reset(); f.name.value = ls.get('rpName') || ''; setMsg('');
      dlg.showModal(); f.suggest.focus();
    };
    showBtn.onclick = () => listDlg.showModal();
    $('button[value=cancel]', dlg).onclick = () => dlg.close();
    form.onsubmit = async e => {
      e.preventDefault();
      const sug = f.suggest.value.trim();
      if (!sug) { setMsg('請填漏掉的構造', 'err'); f.suggest.focus(); return; }
      const p = { bank: BANK, type: '漏題', name: f.name.value.trim(), suggest: sug, desc: f.desc.value.trim(),
                  hp: f.hp.value, q: '', key: '', page: location.href.slice(0, 200) };
      ls.set('rpName', p.name);
      const btn = $('button[type=submit]', dlg);
      btn.disabled = true; setMsg('送出中…');
      try {
        const r = await (await fetch(API, { method: 'POST', body: JSON.stringify(p) })).json();
        if (!r.ok) throw new Error(r.error || '送出失敗');
        items.push({ id: r.id, t: new Date().toISOString(), name: p.name || '匿名', suggest: p.suggest, desc: p.desc, status: '' });
        save(); render(); setMsg('已送出，謝謝！', 'ok');
        setTimeout(() => dlg.close(), 900);
      } catch (err) { setMsg('送出失敗：' + err.message + '，請稍後再試', 'err'); }
      finally { btn.disabled = false; }
    };
    try { items = JSON.parse(ls.get(cacheKey) || '[]'); render(); } catch (e) {}
    fetch(API + '?bank=' + BANK).then(r => r.json()).then(d => {
      if (!d.ok) return;
      items = d.reports.filter(r => r.type === '漏題'); save(); render();
    }).catch(() => {});
  }
})();

/* 沉浸模式：上方「沉浸模式」按鈕（從目前篩選的第一題開始）或點題目圖片（從該題開始）→ 圖片全螢幕，底下是答案和上一題／下一題。
   答案：進入時預設展開；點答案上方的箭頭或空白鍵展開／收起，換題時沿用。
   記住位置：重新按「沉浸模式」回到上次看的那一張（每個題庫各自記）；換題時背後的列表跟著捲到那一題（卡片已在畫面內就不動）。
   關閉：右上角 ✕、Esc、手機往下滑、手機「返回」。
   換題：← → 鍵／左右滑／底部按鈕／電腦兩側箭頭（只在目前篩選看得到的題目間切換）。
   縮放：手機雙指縮放、點兩下放大／還原，放大後單指拖曳；電腦點圖片放大／還原、滾輪縮放、拖曳移動。放大時底部面板先收起。 */
(() => {
  if (!document.querySelector('article img')) return;
  document.head.insertAdjacentHTML('beforeend', `<style>
  article img{cursor:zoom-in}
  #lb{position:fixed;inset:0;z-index:9999;background:#0a0e0d;display:none;touch-action:none;user-select:none;-webkit-user-select:none;overscroll-behavior:contain}
  #lb.on{display:block}
  #lb .lb-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:56px 64px 160px;box-sizing:border-box;overflow:hidden}
  #lb .lb-stage img{max-width:100%;max-height:100%;object-fit:contain;cursor:zoom-in;border-radius:4px;background:#fff;transform-origin:50% 50%;will-change:transform;-webkit-user-drag:none}
  #lb.zoom .lb-stage img{cursor:grab;border-radius:0}
  #lb button{position:absolute;border:0;background:rgba(255,255,255,.12);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;font:400 26px/1 system-ui;border-radius:999px;z-index:2}
  #lb button:hover{background:rgba(255,255,255,.25)}
  #lb .lb-x{top:10px;right:12px;width:44px;height:44px}
  #lb .lb-p,#lb .lb-n{top:50%;width:44px;height:64px;margin-top:-32px;border-radius:10px;font-size:30px}
  #lb .lb-p{left:10px}#lb .lb-n{right:10px}
  #lb .lb-bar{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:10px 16px calc(12px + env(safe-area-inset-bottom));background:rgba(10,14,13,.94);border-top:1px solid rgba(255,255,255,.08);color:#e8efed;font:15px/1.4 system-ui;text-align:center}
  #lb .lb-hint{color:#d9e4e1;font-size:15px}
  #lb .lb-ans{max-width:900px;margin:8px auto 10px;min-height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;user-select:text;-webkit-user-select:text}
  #lb .lb-ans div{font:600 22px/1.35 system-ui;color:#fff;white-space:pre-wrap}
  #lb .lb-warn{color:#f0b46b;font-size:13px}
  #lb .lb-bar button{position:static;height:44px;padding:0 18px;border-radius:10px;font:600 16px system-ui}
  #lb .lb-bar .lb-fold{height:32px;min-width:56px;padding:0 16px;border-radius:999px;font:600 14px system-ui;color:#d9e4e1;background:rgba(255,255,255,.1)}
  #lb .lb-fold .ar{display:block;transition:transform .2s}
  #lb .lb-ans.shut .lb-fold .ar{transform:rotate(-90deg)}
  #lb .lb-body{display:flex;flex-direction:column;align-items:center;gap:2px;margin-top:4px}
  #lb .lb-ans.shut .lb-body{display:none}
  #lb .lb-imgs{display:flex;gap:6px;justify-content:center;margin-top:6px}
  #lb .lb-imgs button{height:30px;padding:0 12px;font-size:13px}
  #lb .lb-imgs button.on{background:#e8efed;color:#183b35}
  #lb .lb-nav{display:flex;align-items:center;justify-content:center;gap:12px}
  #lb .lb-cnt{color:#b9c7c3;font-size:14px;min-width:72px}
  #lb.zoom .lb-p,#lb.zoom .lb-n,#lb.zoom .lb-bar{display:none}
  @media(max-width:600px){#lb .lb-stage{padding:56px 8px 160px}#lb .lb-p,#lb .lb-n{display:none}#lb .lb-nav{gap:8px}#lb .lb-nav button{flex:1;max-width:160px;padding:0 8px}#lb .lb-ans div{font-size:20px}}
  .lb-go{background:#183b35!important;color:#fff!important;border-color:#183b35!important}
  #lb .qz-key{font:15px/1.4 system-ui;color:#b9c7c3;margin-bottom:6px}#lb .qz-key b{font:600 22px/1.35 system-ui;color:#fff;margin-left:6px}
  #lb .qz-row{display:flex;gap:8px;justify-content:center;width:100%}
  #lb .qz-in{flex:1;max-width:520px;min-width:0;box-sizing:border-box;height:46px;padding:0 12px;border-radius:10px;border:2px solid rgba(255,255,255,.35);background:#fff;color:#152a26;font:600 19px system-ui;outline:none}
  #lb .qz-in:focus{border-color:#8fd3b6}
  #lb .qz-in.ok{background:#1d6b3c;border-color:#1d6b3c;color:#fff}#lb .qz-in.bad{background:#b3261e;border-color:#b3261e;color:#fff}
  #lb .lb-bar .qz-go{height:46px;background:#e8efed;color:#183b35;flex:none}#lb .lb-bar .qz-go:hover{background:#fff}
  #lb .qz-res{position:absolute;inset:0;z-index:5;background:rgba(10,14,13,.96);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;touch-action:pan-y}
  #lb .qz-res[hidden]{display:none}
  #lb .qz-card{background:#fff;color:#183b35;border-radius:16px;padding:22px;width:min(440px,100%);max-height:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;text-align:center;font:15px/1.5 system-ui}
  #lb .qz-card h3{margin:0;font-size:18px;color:#526b64;font-weight:600}
  #lb .qz-big{font:700 44px/1.1 system-ui}#lb .qz-big small{font-size:18px;color:#526b64;font-weight:600}
  #lb .qz-sub{color:#526b64;font-size:14px}
  #lb .qz-wrong{text-align:left;overflow:auto;border-top:1px solid #e3e7e6;padding-top:8px;display:grid;gap:4px;font-size:14px;min-height:0}
  #lb .qz-wrong div{cursor:pointer;padding:3px 6px;border-radius:6px}#lb .qz-wrong div:hover{background:#f3f6f5}
  #lb .qz-wrong s{color:#b3261e}#lb .qz-wrong b{color:#1d6b3c}#lb .qz-wrong .n{color:#7a8a85;margin-right:6px}
  #lb .qz-btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
  #lb .lb-bar .lb-back{background:#e8efed;color:#183b35}#lb .lb-back[hidden],#lb .lb-cnt[hidden]{display:none}
  #lb .qz-card button{position:static;height:42px;padding:0 18px;border-radius:10px;font:600 15px system-ui;background:#e8efed;color:#183b35}
  #lb .qz-card button.pri{background:#183b35;color:#fff}
  #lb.quiz .lb-p,#lb.quiz .lb-n{display:none}
  .qz-range{display:flex;gap:12px}.qz-range label{flex:1}
  .qz-cats{border:0;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px 8px}.qz-cats legend{padding:0;margin-bottom:4px;font-size:14px;font-weight:600}
  .rp-dlg .qz-cats label{display:inline-flex;align-items:center;gap:5px;font-weight:400;padding:5px 10px;border:1px solid #aaa;border-radius:999px;cursor:pointer;user-select:none}
  .rp-dlg .qz-cats label:has(input:checked){background:#183b35;border-color:#183b35;color:#fff}
  .rp-dlg .qz-cats input{width:auto;margin:0;accent-color:#8fd3b6}
  .rp-dlg .qz-cats .qz-n{font-size:12px;opacity:.75}.rp-dlg .qz-cats label.zero{opacity:.45}
  .qz-opt{display:flex;gap:12px;align-items:end}.qz-opt label{flex:1}
  .rp-dlg .qz-opt .qz-chk{display:flex;align-items:center;gap:8px;height:41px;padding:0 10px;border:1px solid #aaa;border-radius:6px;cursor:pointer;user-select:none;box-sizing:border-box}
  .rp-dlg .qz-opt .qz-chk:has(input:checked){background:#183b35;border-color:#183b35;color:#fff}
  .rp-dlg .qz-opt .qz-chk input{width:auto;margin:0;accent-color:#8fd3b6}
  /* 答錯時逐字對照：對的字母綠、錯的（打錯、多打）紅，漏打的位置用紅色底線 */
  #lb .qz-diff{display:flex;align-items:center;background:#fff;border-color:#b3261e;overflow-x:auto;white-space:pre;user-select:text;-webkit-user-select:text}
  .qz-g{color:#1d6b3c}.qz-r{color:#b3261e;background:#fde0dd;border-radius:2px}.qz-m{color:#b3261e}.qz-e{color:#7a8a85;font-weight:400}
  #lb .qz-wrong .qz-g{color:#1d6b3c;font-weight:400}
  #lb .lb-cnt .qz-ok{display:block;font-size:13px;color:#8fd3b6}
  #lb .lb-cnt .qz-ok b{display:inline-block;font-size:15px}
  #lb .lb-cnt .qz-ok b.bump{animation:qzBump .6s ease}
  @keyframes qzBump{0%{transform:scale(1)}30%{transform:scale(1.7);color:#b9f5d6}100%{transform:scale(1)}}
  #lb .qz-end{top:10px;left:12px;height:44px;padding:0 16px;border-radius:999px;font:600 15px system-ui}
  #lb .qz-end[hidden]{display:none}
  </style>`);
  document.body.insertAdjacentHTML('beforeend', `<div id="lb" role="dialog" aria-modal="true" aria-label="沉浸模式">
    <div class="lb-stage"><img alt="" draggable="false"></div>
    <button type="button" class="lb-p" aria-label="上一題">‹</button>
    <button type="button" class="lb-n" aria-label="下一題">›</button>
    <button type="button" class="lb-x" aria-label="關閉">✕</button>
    <button type="button" class="qz-end" hidden>提早結束</button>
    <div class="lb-bar">
      <div class="lb-hint"></div>
      <div class="lb-imgs"></div>
      <div class="lb-ans" aria-live="polite"></div>
      <div class="lb-nav"><button type="button" class="lb-bp">‹ 上一題</button><span class="lb-cnt"></span><button type="button" class="lb-back" hidden>回到結果</button><button type="button" class="lb-bn">下一題 ›</button></div>
    </div>
    <div class="qz-res" hidden></div></div>`);
  const lb = document.getElementById('lb'), stage = lb.querySelector('.lb-stage'), big = stage.querySelector('img'), bar = lb.querySelector('.lb-bar');
  const resBox = lb.querySelector('.qz-res');
  let list = [], i = 0, open = false, revealed = false, prevRestore = 'auto';
  // 自訂測驗：quiz = { list, res: [{val, ok}], t0 }；null＝一般沉浸模式
  let quiz = null, resShown = false;
  const fine = matchMedia('(pointer:fine)').matches;   // 電腦才自動聚焦輸入框（手機不自動跳鍵盤蓋住圖片）

  // ---- 縮放狀態：translate(x,y) scale(s)，以圖片中心為原點 ----
  let s = 1, x = 0, y = 0;
  const MAX = 6;
  const center = () => [big.offsetLeft + big.offsetWidth / 2, big.offsetTop + big.offsetHeight / 2];
  const clamp = () => {
    if (s <= 1) { x = 0; y = 0; return; }
    const [cx, cy] = center(), W = stage.clientWidth, H = stage.clientHeight;
    const bx = Math.max(0, (big.offsetWidth * s - W) / 2), by = Math.max(0, (big.offsetHeight * s - H) / 2);
    const ox = W / 2 - cx, oy = H / 2 - cy;   // 放大後以畫面中心為準
    x = Math.min(ox + bx, Math.max(ox - bx, x));
    y = Math.min(oy + by, Math.max(oy - by, y));
  };
  const apply = anim => {
    big.style.transition = anim ? 'transform .22s ease' : 'none';
    big.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    lb.classList.toggle('zoom', s > 1.01);
  };
  // 以畫面上的點 (px,py) 為中心縮放到 ns
  const zoomAt = (ns, px, py, anim) => {
    ns = Math.min(MAX, Math.max(1, ns));
    const [cx, cy] = center();
    x = px - cx - (px - cx - x) * ns / s;
    y = py - cy - (py - cy - y) * ns / s;
    s = ns; clamp(); apply(anim);
  };
  const reset = anim => { s = 1; x = 0; y = 0; apply(anim); };
  const zoomStep = () => Math.min(MAX, Math.max(2.5, big.naturalWidth / big.offsetWidth));
  const toggleAt = (px, py) => s > 1.01 ? reset(true) : zoomAt(zoomStep(), px, py, true);

  const visible = () => [...document.querySelectorAll('article')].filter(a => !a.hidden && a.offsetParent !== null && a.querySelector('img'));
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 底部面板高度會隨答案行數變，圖片區下緣跟著讓開
  const fit = () => { if (open) stage.style.paddingBottom = bar.offsetHeight + 8 + 'px'; };
  const setImg = (im, k) => {
    reset(false);
    big.src = im.currentSrc || im.src;
    big.alt = im.alt;
    lb.querySelectorAll('.lb-imgs button').forEach((b, j) => b.classList.toggle('on', j === k));
  };
  const foldAns = () => { revealed = !revealed; renderAns(); };
  const answers = a => [...a.querySelectorAll('details pre')].map(p => p.textContent.trim()).filter(Boolean);
  // 拼字對照（大小寫也算不同，和判分一樣嚴格）：用編輯距離對齊作答和答案，
  // 對的字母綠色；打錯、多打的字母紅色；漏打的字母在該位置放紅色底線「_」
  const diffHtml = (val, ans) => {
    if (!val) return '<span class="qz-e">（空白）</span>';
    let best = null;
    (ans.length ? ans : ['']).forEach(t => {
      const n = val.length, m = t.length, d = [];
      for (let p = 0; p <= n; p++) { d[p] = [p]; for (let q = 1; q <= m; q++) d[p][q] = p ? 0 : q; }
      for (let p = 1; p <= n; p++) for (let q = 1; q <= m; q++)
        d[p][q] = Math.min(d[p - 1][q] + 1, d[p][q - 1] + 1, d[p - 1][q - 1] + (val[p - 1] === t[q - 1] ? 0 : 1));
      if (!best || d[n][m] < best.d[n][m]) best = { d, t };
    });
    const { d, t } = best, out = [];
    let p = val.length, q = t.length;
    while (p || q) {
      if (p && q && d[p][q] === d[p - 1][q - 1] + (val[p - 1] === t[q - 1] ? 0 : 1)) {
        out.push([val[p - 1] === t[q - 1] ? 'g' : 'r', val[p - 1]]); p--; q--;
      } else if (p && d[p][q] === d[p - 1][q] + 1) { out.push(['r', val[p - 1]]); p--; }
      else { out.push(['m', '_']); q--; }
    }
    // 相鄰同色的字母併成一段
    return out.reverse().reduce((s, [c, ch], k, arr) =>
      s + (k && arr[k - 1][0] === c ? '' : (k ? '</span>' : '') + `<span class="qz-${c}">`) + esc(ch), '') + '</span>';
  };
  const shuffle = a => { a = a.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const renderAns = () => {
    const a = list[i], box = lb.querySelector('.lb-ans');
    const ans = answers(a);
    // 從結果頁的答錯清單點進來看題目時，底部題數換成「回到結果」
    const rv = !!(quiz && quiz.review);
    lb.querySelector('.lb-back').hidden = !rv; lb.querySelector('.lb-cnt').hidden = rv;
    if (quiz) {                              // 測驗：答案欄換成輸入框，送出後在上方顯示答案，答對綠底、答錯紅底
      const r = quiz.res[i], last = i === list.length - 1;
      box.classList.remove('shut');
      // 答錯：輸入框換成逐字對照（對的字母綠、錯的紅）
      const field = r && !r.ok
        ? `<div class="qz-in qz-diff" role="status" aria-label="你的答案：${esc(r.val || '空白')}">${diffHtml(r.val, ans)}</div>`
        : `<input class="qz-in${r ? ' ok' : ''}" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="${r ? 'next' : 'done'}" aria-label="你的答案"${r ? ' readonly' : ''}>`;
      box.innerHTML = (r ? `<div class="qz-key">答案<b>${esc(ans.join(' / ') || '（這題沒有答案）')}</b></div>` : '') +
        `<div class="qz-row">${field}<button type="button" class="qz-go">${r ? (last ? '看結果' : '下一題 ›') : '送出'}</button></div>`;
      const inp = box.querySelector('input.qz-in');
      if (inp && r) inp.value = r.val;
      box.querySelector('.qz-go').onclick = quizEnter;
      if (fine && inp) inp.focus({ preventScroll: true });
      fit();
      return;
    }
    // 答案欄可展開／收起（點「答案」或空白鍵），狀態在換題時沿用
    box.classList.toggle('shut', !revealed);
    box.innerHTML = `<button type="button" class="lb-fold" aria-expanded="${revealed}" aria-label="答案（展開／收起）" title="展開／收起答案（空白鍵）"><svg class="ar" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="lb-body">` +
      (ans.length ? ans.map(t => `<div>${esc(t)}</div>`).join('') : '<span class="lb-warn">這題沒有答案</span>') +
      (a.querySelector('.rp-chip') ? '<span class="lb-warn">⚠ 有同學回報這題答案可能有誤，回到卡片看回報內容</span>' : '') + '</div>';
    box.querySelector('.lb-fold').onclick = foldAns;
    fit();
  };
  // 記住上次看到第幾張（每個題庫各自存在 localStorage）
  const MKEY = 'lbPos:' + (location.pathname.match(/\/(e_[a-z0-9]+)\//) || [, location.pathname])[1];
  const memo = k => { try { localStorage.setItem(MKEY, String(k)); } catch (e) {} };
  const recall = () => { try { return parseInt(localStorage.getItem(MKEY), 10); } catch (e) { return NaN; } };
  // 背後的列表跟著捲到目前這一題；卡片已經在畫面內（扣掉 sticky header）就完全不動
  const listSync = a => {
    if (!a) return;
    const h = document.querySelector('header'), top = h && getComputedStyle(h).position === 'sticky' ? h.getBoundingClientRect().bottom : 0;
    const r = a.getBoundingClientRect(), vh = innerHeight, mid = (r.top + r.bottom) / 2;
    if ((mid >= top && mid <= vh) || (r.top <= top && r.bottom >= vh)) return;   // 卡片中心已在畫面內（或大卡片已蓋滿畫面）就算看得到，不要求整張入鏡
    scrollTo({ top: scrollY + r.top - top - 8, behavior: 'instant' });
  };
  const show = n => {
    i = (n + list.length) % list.length;
    const a = list[i], imgs = [...a.querySelectorAll('img')];
    // 只留題卡提示（例如 Name of the bone. Which side?）；去掉 [Head] 這類標籤和「2015 Lab3 VB」這類來源
    const tt = a.querySelector('.title');
    const hint = (tt ? tt.textContent : '').replace(/^(\s*\[[^\]]*\])+/, '').replace(/(\d{4}\s*)?Lab\s*\d+\s*VB/gi, '')
      .replace(/\b(19|20)\d{2}\b/g, '').replace(/\s+/g, ' ').trim();
    const hb = lb.querySelector('.lb-hint');
    hb.textContent = hint; hb.hidden = !hint;
    lb.querySelector('.lb-cnt').textContent = `${i + 1} / ${list.length}`;
    if (quiz) score(false); else { memo(i); if (open) listSync(a); }
    const ib = lb.querySelector('.lb-imgs');
    ib.innerHTML = imgs.length > 1 ? imgs.map((_, k) => `<button type="button">圖 ${k + 1}</button>`).join('') : '';
    ib.querySelectorAll('button').forEach((b, k) => b.onclick = () => setImg(imgs[k], k));
    setImg(imgs[0], 0);
    renderAns();
    [i - 1, i + 1].forEach(k => { const z = list[(k + list.length) % list.length]; if (z) new Image().src = z.querySelector('img').src; });
  };
  const enter = () => {
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    lb.classList.add('on'); document.documentElement.style.overflow = 'hidden'; open = true;
    prevRestore = history.scrollRestoration; history.scrollRestoration = 'manual';   // 返回鍵關閉時，瀏覽器才不會把列表捲回點進來之前的位置
    history.pushState({ lb: 1 }, '');
  };
  const openAt = (art, im) => {
    list = visible(); if (!list.includes(art)) list = [art];
    enter();
    revealed = true;                         // 進入時答案預設展開
    show(list.indexOf(art));
    const imgs = [...art.querySelectorAll('img')], k = imgs.indexOf(im);
    if (k > 0) setImg(im, k);
  };

  // ---- 自訂測驗 ----
  const startQuiz = (arts, rnd) => {
    quiz = { list: arts, res: [], t0: Date.now(), rnd };
    list = arts; resShown = false; resBox.hidden = true;
    lb.classList.add('quiz'); lb.setAttribute('aria-label', '自訂測驗');
    lb.querySelector('.qz-end').hidden = false;
    if (!open) enter();
    show(0);
  };
  function quizEnter() {
    if (!quiz || resShown) return;
    const r = quiz.res[i];
    if (!r) {
      const inp = lb.querySelector('.qz-in'), val = inp.value.trim();
      quiz.res[i] = { val, ok: answers(list[i]).some(t => t === val) };   // 要一模一樣（含大小寫、標點）
      renderAns(); score(quiz.res[i].ok);
    } else if (i === list.length - 1) showResult();
    else show(i + 1);
  }
  // 換題：測驗時不循環，第一題停住，最後一題再往下就看結果
  const step = d => {
    if (!quiz) return show(i + d);
    if (resShown) return;
    const k = i + d;
    if (k < 0) return;
    if (k >= list.length) return showResult();
    show(k);
  };
  const answered = () => quiz && quiz.res.some(Boolean);
  // 底部題數下方顯示「答對 N 題」；答對時數字跳一下，換題後看數字有沒有變就知道上一題對不對
  function score(bump) {
    const c = lb.querySelector('.lb-cnt'), ok = quiz.res.filter(r => r && r.ok).length;
    c.querySelector('.qz-ok') || c.insertAdjacentHTML('beforeend', '<span class="qz-ok">答對 <b></b> 題</span>');
    const b = c.querySelector('.qz-ok b');
    b.textContent = ok;
    if (bump) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  }
  function showResult() {
    const n = list.length, res = quiz.res;
    const done = res.filter(Boolean).length, ok = res.filter(r => r && r.ok).length;
    const sec = Math.round((Date.now() - quiz.t0) / 1000);
    const wrong = list.map((a, k) => [a, res[k], k]).filter(([, r]) => r && !r.ok);
    resBox.innerHTML = `<div class="qz-card"><h3>測驗結果</h3>
      <div class="qz-big">${ok}<small> / ${done} 題答對</small></div>
      <div class="qz-sub">正確率 ${done ? Math.round(ok / done * 100) : 0}% · 答錯 ${done - ok} · 未作答 ${n - done} · 用時 ${Math.floor(sec / 60)} 分 ${sec % 60} 秒</div>` +
      (wrong.length ? '<div class="qz-wrong">' + wrong.map(([a, r, k]) =>
        `<div data-k="${k}"><span class="n">第 ${parseInt(a.dataset.order, 10)} 題</span>${diffHtml(r.val, answers(a))} → <b>${esc(answers(a).join(' / '))}</b></div>`).join('') + '</div>' : '') +
      '<div class="qz-btns">' + (n - done ? '<button type="button" class="qz-cont">繼續作答</button>' : '') + (wrong.length ? '<button type="button" class="qz-again">錯題再做一次</button>' : '') + '<button type="button" class="pri qz-close">關閉</button></div></div>';
    const again = wrong.map(([a]) => a);
    resBox.hidden = false; resShown = true;
    if (again.length) resBox.querySelector('.qz-again').onclick = () => { const r = quiz.rnd; startQuiz(r ? shuffle(again) : again, r); }
    resBox.querySelector('.qz-close').onclick = close;
    const back = k => { resBox.hidden = true; resShown = false; show(k); };
    resBox.querySelectorAll('.qz-wrong div').forEach(d => d.onclick = () => { quiz.review = true; back(+d.dataset.k); });
    // 繼續作答：回到第一題還沒作答的
    if (n - done) resBox.querySelector('.qz-cont').onclick = () => { quiz.review = false; back(list.findIndex((_, k) => !res[k])); };
  }
  // 上方「自訂測驗」按鈕 → 選題號範圍
  const all = [...document.querySelectorAll('article')], no = a => parseInt(a.dataset.order, 10);
  const maxNo = Math.max(...all.map(no));
  const cats = [...new Set(all.map(a => a.dataset.category).filter(Boolean))];   // 這一頁有的部位（和上方篩選按鈕一樣）
  const qb = document.createElement('button');
  qb.type = 'button'; qb.className = 'lb-go'; qb.textContent = '自訂測驗';
  document.body.insertAdjacentHTML('beforeend', `<dialog id="qzDlg" class="rp-dlg"><form novalidate>
    <h3>自訂測驗</h3>
    <div class="qz-range"><label>起始題號<input name="a" type="text" inputmode="numeric" autocomplete="off" placeholder="--"></label>
    <label>結束題號<input name="b" type="text" inputmode="numeric" autocomplete="off" placeholder="--"></label></div>
    <fieldset class="qz-cats"><legend>部位</legend>${cats.map(c => `<label><input type="checkbox" name="cat" value="${esc(c)}">${esc(c)}<small class="qz-n"></small></label>`).join('')}</fieldset>
    <div class="qz-opt"><label>隨機抽題數<input name="k" type="text" inputmode="numeric" autocomplete="off" placeholder="全部"></label>
    <label class="qz-chk"><input type="checkbox" name="rnd">隨機順序</label></div>
    <div class="row"><span class="msg"></span><button type="button" value="cancel">取消</button><button type="submit">開始</button></div>
  </form></dialog>`);
  const qd = document.getElementById('qzDlg'), qf = qd.querySelector('form'), qe = qf.elements, qm = qd.querySelector('.msg');
  const BANK_ = (location.pathname.match(/\/(e_[a-z0-9]+)\//) || [])[1] || '';
  const qKey = 'qzRange:' + BANK_;
  const boxes = () => [...qf.querySelectorAll('input[name=cat]')];
  const onCats = () => boxes().filter(x => x.checked).map(x => x.value);
  // 全形數字（注音輸入法）轉半形
  const num = v => v.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).trim();
  // 題號：空白（灰色提示「--」）＝這一端不限制
  const range = () => {
    const va = num(qe.a.value), vb = num(qe.b.value);
    const ok = v => /^\d+$/.test(v) && +v >= 1 && +v <= maxNo;
    if (va && !ok(va)) return `起始題號要在 1–${maxNo} 之間`;
    if (vb && !ok(vb)) return `結束題號要在 1–${maxNo} 之間`;
    const a = va ? +va : 1, b = vb ? +vb : maxNo;
    if (a > b) return '起始題號不能大於結束題號';
    return [a, b];
  };
  const inRange = ([a, b]) => all.filter(x => no(x) >= a && no(x) <= b);
  const pick = () => {
    const r = range();
    if (typeof r === 'string') return r;
    const on = onCats();   // 一個都沒勾＝不限部位
    const arts = inRange(r).filter(x => (!on.length || on.includes(x.dataset.category)) && x.querySelector('img'));
    if (!arts.length) return '這個範圍沒有題目';
    const vk = num(qe.k.value);
    if (vk && !(/^\d+$/.test(vk) && +vk >= 1)) return '隨機抽題數要是 1 以上的整數';
    return arts;
  };
  // 隨機抽題數：留空＝範圍內全部；有填就從範圍內隨機抽，題目順序看「隨機順序」有沒有勾
  const draw = arts => {
    const k = +num(qe.k.value) || arts.length;
    let out = k < arts.length ? shuffle(arts).slice(0, k) : arts.slice();
    out = qe.rnd.checked ? shuffle(out) : out.sort((p, q) => no(p) - no(q));
    return out;
  };
  const qMsg = () => {
    const p = pick(), r = range();
    // 每個部位旁顯示目前題號範圍內有幾題（有圖片的），0 題就變淡
    boxes().forEach(x => {
      // 題號是勾選自動帶的就算整份題庫，自己改過題號才算範圍內，免得沒勾的部位都顯示 0
      const n = typeof r === 'string' ? '' : inRange(manual ? r : [1, maxNo]).filter(y => y.dataset.category === x.value && y.querySelector('img')).length;
      x.parentNode.querySelector('.qz-n').textContent = n;
      x.parentNode.classList.toggle('zero', n === 0);
    });
    if (typeof p === 'string') { qm.textContent = p; qm.className = 'msg err'; return; }
    const k = +num(qe.k.value);
    qm.textContent = k && k < p.length ? `範圍內 ${p.length} 題，隨機抽 ${k} 題` : `共 ${p.length} 題`;
    qm.className = 'msg';
  };
  // 勾選部位時，題號跟著變成這些部位的第一題到最後一題；中間夾著沒勾的題目（不連續）就留空
  // 但使用者自己改過題號（和自動算出的不一樣）就不再覆寫
  const autoNo = () => {
    const on = onCats();
    if (!on.length) return ['1', String(maxNo)];   // 沒勾＝全部
    const ns = all.filter(x => on.includes(x.dataset.category)).map(no).sort((p, q) => p - q);
    const lo = ns[0], hi = ns[ns.length - 1];
    const cont = ns.length && all.filter(x => no(x) >= lo && no(x) <= hi).length === ns.length;
    return cont ? [String(lo), String(hi)] : ['', ''];
  };
  let manual = false;
  const isAuto = () => { const [a, b] = autoNo(); return num(qe.a.value) === a && num(qe.b.value) === b; };
  // 兩格都清空＝交回給勾選自動帶題號
  qe.k.oninput = qMsg;
  qe.a.oninput = qe.b.oninput = () => { manual = !isAuto() && !!(num(qe.a.value) || num(qe.b.value)); qMsg(); };
  boxes().forEach(x => x.onchange = () => {
    if (!manual) { const [a, b] = autoNo(); qe.a.value = a; qe.b.value = b; }
    qMsg();
  });
  qd.querySelector('button[value=cancel]').onclick = () => qd.close();
  qb.onclick = () => {
    let r = []; try { r = JSON.parse(localStorage.getItem(qKey) || '[]'); } catch (e) {}
    const keep = v => v === '--' ? '' : v;   // 上次是空白（不連續）就維持空白
    // 預設不勾（＝不限部位）；記住的部位對不上（例如題庫改版改了分類）就自然變成不勾
    const saved = Array.isArray(r[2]) ? r[2] : [];
    boxes().forEach(x => x.checked = saved.includes(x.value));
    qe.a.value = r.length ? keep(r[0]) : 1; qe.b.value = r.length ? keep(r[1]) : maxNo;
    qe.k.value = r[3] || ''; qe.rnd.checked = !!r[4];
    manual = !isAuto();
    qMsg(); qd.showModal(); qe.a.select();
  };
  qf.onsubmit = e => {
    e.preventDefault();
    const p = pick();
    if (typeof p === 'string') { qMsg(); return; }
    try { localStorage.setItem(qKey, JSON.stringify([num(qe.a.value), num(qe.b.value), boxes().filter(x => x.checked).map(x => x.value), num(qe.k.value), qe.rnd.checked])); } catch (err) {}
    const q = draw(p);
    qd.close(); startQuiz(q, qe.rnd.checked);
    // 使用次數只記在試算表「自訂測驗」工作表（網頁上不顯示）：同一個瀏覽器每天第一次用這個題庫的測驗算 1 人
    try {
      const day = new Date().toLocaleDateString('sv', { timeZone: 'Asia/Taipei' }), k = 'qzSeen:' + BANK_;
      let isNew = true;
      try { isNew = localStorage.getItem(k) !== day; localStorage.setItem(k, day); } catch (err) {}
      fetch(API, { method: 'POST', body: JSON.stringify({ action: 'quiz', bank: BANK_, n: q.length, isNew }), keepalive: true }).catch(() => {});
    } catch (err) {}
  };
  // 上方「沉浸模式」按鈕：從目前篩選看得到的第一題開始
  const go = document.createElement('button');
  go.type = 'button'; go.className = 'lb-go'; go.textContent = '沉浸模式';
  const tog = document.querySelector('#toggle'), nav = document.querySelector('header nav');
  if (tog) tog.after(go); else if (nav) nav.append(go);
  go.after(qb);
  go.onclick = () => { const v = visible(), k = recall(); if (v.length) openAt(v[k >= 0 && k < v.length ? k : 0]); };   // 回到上次看的那一張；超出範圍就從第一張
  const doClose = () => {
    if (!open) return; open = false;
    lb.classList.remove('on', 'zoom', 'quiz'); lb.setAttribute('aria-label', '沉浸模式'); lb.style.opacity = ''; document.documentElement.style.overflow = '';
    const wasQuiz = quiz; quiz = null; resShown = false; resBox.hidden = true;
    lb.querySelector('.qz-end').hidden = true;
    if (!wasQuiz) listSync(list[i]);                 // 換題時已經同步過；這裡只在卡片不在畫面內時補捲
    setTimeout(() => { history.scrollRestoration = prevRestore; }, 200);
  };
  // 測驗中途關閉（✕、Esc、手機返回）：答過題就先顯示結果
  const close = () => {
    if (answered() && !resShown) { showResult(); return; }
    if (history.state && history.state.lb) history.back(); else doClose();
  };
  addEventListener('popstate', () => {
    if (open && answered() && !resShown) { history.pushState({ lb: 1 }, ''); showResult(); }
    else doClose();
  });
  document.addEventListener('click', e => {
    const im = e.target.closest('article img');
    if (im && !lb.contains(im)) openAt(im.closest('article'), im);
  });
  lb.querySelector('.lb-x').onclick = close;
  // 提早結束：不管答了幾題都直接看結果（沒作答的算未作答，可以再按「繼續作答」回來）
  lb.querySelector('.qz-end').onclick = () => { if (quiz && !resShown) showResult(); };
  lb.querySelector('.lb-p').onclick = lb.querySelector('.lb-bp').onclick = () => step(-1);
  lb.querySelector('.lb-back').onclick = () => showResult();
  lb.querySelector('.lb-n').onclick = lb.querySelector('.lb-bn').onclick = () => step(1);
  addEventListener('resize', () => { if (open) { fit(); clamp(); apply(false); } });

  // ---- 滑鼠（電腦）；手機的點擊由下面的觸控處理 ----
  let lastTouch = 0, moved = false;
  stage.addEventListener('click', e => {
    if (Date.now() - lastTouch < 700 || moved) return;
    if (e.target === big) toggleAt(e.clientX, e.clientY);
    else if (s > 1.01) reset(true);   // 點圖片旁暗區不關閉，免得誤觸跳出
  });
  stage.addEventListener('wheel', e => { e.preventDefault(); zoomAt(s * Math.exp(-e.deltaY / 300), e.clientX, e.clientY, false); }, { passive: false });
  let drag = null;
  stage.addEventListener('mousedown', e => { if (s > 1.01 && e.button === 0) { drag = [e.clientX, e.clientY, x, y]; moved = false; e.preventDefault(); } });
  addEventListener('mousemove', e => {
    if (!drag) return;
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    x = drag[2] + dx; y = drag[3] + dy; clamp(); apply(false);
  });
  addEventListener('mouseup', () => { drag = null; setTimeout(() => { moved = false; }); });

  // ---- 觸控：雙指縮放、放大後單指拖曳、左右滑換題、往下滑關閉、點兩下放大／還原 ----
  let g = null, lastTap = 0, lastTapXY = [0, 0];
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = t => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  const one = (t, mv) => ({ pinch: false, p0: [t.clientX, t.clientY], x0: x, y0: y, s0: s, move: mv });
  lb.addEventListener('touchstart', e => {
    lastTouch = Date.now();
    if (e.target.closest('button, .lb-bar, .qz-res')) { g = null; return; }   // 底部面板：可選字、按按鈕，不當成滑動或點背景
    const t = e.touches;
    if (t.length === 2) g = { pinch: true, d0: dist(t), s0: s, m0: mid(t), x0: x, y0: y };
    else if (t.length === 1) { g = one(t[0], false); g.onImg = e.target === big; }
  }, { passive: true });
  lb.addEventListener('touchmove', e => {
    if (!g) return;
    e.preventDefault();
    const t = e.touches;
    if (g.pinch && t.length === 2) {
      const ns = Math.min(MAX, Math.max(1, g.s0 * dist(t) / g.d0)), m = mid(t), [cx, cy] = center();
      // 兩指中點下的那一點固定不動，同時跟著中點平移
      x = m[0] - cx - (g.m0[0] - cx - g.x0) * ns / g.s0;
      y = m[1] - cy - (g.m0[1] - cy - g.y0) * ns / g.s0;
      s = ns; clamp(); apply(false);
    } else if (!g.pinch && t.length === 1) {
      const dx = t[0].clientX - g.p0[0], dy = t[0].clientY - g.p0[1];
      if (Math.abs(dx) + Math.abs(dy) > 8) g.move = true;
      if (g.s0 > 1.01) { x = g.x0 + dx; y = g.y0 + dy; clamp(); apply(false); }
      else if (dy > 0 && dy > Math.abs(dx)) { big.style.transition = 'none'; big.style.transform = `translateY(${dy}px)`; lb.style.opacity = Math.max(.4, 1 - dy / 400); }
    }
  }, { passive: false });
  lb.addEventListener('touchend', e => {
    lastTouch = Date.now();
    if (!g) return;
    if (g.pinch) {
      if (e.touches.length === 1) g = one(e.touches[0], true);   // 放開一指 → 改成單指拖曳
      else { if (s < 1.05) reset(true); g = null; }
      return;
    }
    if (e.touches.length) return;
    const t = e.changedTouches[0], dx = t.clientX - g.p0[0], dy = t.clientY - g.p0[1];
    lb.style.opacity = '';
    if (!g.move) {                                   // 點一下
      const now = Date.now();
      if (now - lastTap < 300 && Math.hypot(t.clientX - lastTapXY[0], t.clientY - lastTapXY[1]) < 40) {
        lastTap = 0; toggleAt(t.clientX, t.clientY);
      } else {
        lastTap = now; lastTapXY = [t.clientX, t.clientY];
      }
    } else if (g.s0 <= 1.01) {                       // 沒放大時的滑動
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      else if (dy > 90 && dy > Math.abs(dx) && !quiz) close();
      else reset(true);
    }
    g = null;
  });
  addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (resShown) return;
    if (quiz && e.key === 'Enter' && !(e.target.closest && e.target.closest('#lb button'))) { e.preventDefault(); quizEnter(); return; }
    if (e.target.tagName === 'INPUT') return;           // 在輸入框打字時，← → 空白鍵照常用
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === ' ' && !quiz && !(e.target.closest && e.target.closest('#lb button'))) { e.preventDefault(); foldAns(); }
    else if (e.key === '+' || e.key === '=') zoomAt(s * 1.5, innerWidth / 2, innerHeight / 2, true);
    else if (e.key === '-') zoomAt(s / 1.5, innerWidth / 2, innerHeight / 2, true);
  });
})();
