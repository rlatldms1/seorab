'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const screen = $('#screen'), tabs = $('#tabs');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 저장 ---------- */
const KEY = 'seorab-v1';
const blank = () => ({ result: null, today: [], later: [], inbox: [], done: 0, draft: [], medTime: '08:00', meds: {}, weekly: [] });
let S = blank(), UID = null;
const cacheKey = () => `${KEY}:${UID}`;
const cache = () => { try { localStorage.setItem(cacheKey(), JSON.stringify(S)); } catch (e) {} };
const save = () => { if (!UID) return; S.at = Date.now(); cache(); Cloud.save(S); };
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* ---------- 소리(직접 합성) ---------- */
let ac;
function audio() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {}
  return ac;
}
function tone(f, d = .12, type = 'sine', vol = .18, to) {
  if (!audio()) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
function noise(d = .08, vol = .25, hp = 800) {
  if (!audio()) return;
  const n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.buffer = b;
  s.connect(f).connect(g).connect(ac.destination); s.start();
}
const buzz = ms => { if (navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(ms); };

/* ---------- 뭉치(캐릭터) ---------- */
function mung(cls = '') {
  const fur = Array.from({ length: 22 }, (_, i) => {
    const a = i / 22 * Math.PI * 2;
    return `<circle cx="${(60 + Math.cos(a) * 33).toFixed(1)}" cy="${(66 + Math.sin(a) * 31).toFixed(1)}" r="9"/>`;
  }).join('');
  return `<svg class="mascot ${cls}" viewBox="0 0 120 120" aria-label="뭉치"><g fill="#17181c">${fur}<ellipse cx="60" cy="66" rx="36" ry="34"/></g>
  <path d="M55 30q-4-14 8-18M66 30q4-10 13-9" fill="none" stroke="#17181c" stroke-width="4" stroke-linecap="round"/>
  <ellipse cx="47" cy="60" rx="11" ry="14" fill="#fff"/><ellipse cx="73" cy="60" rx="11" ry="14" fill="#fff"/>
  <circle cx="50" cy="63" r="5.5" fill="#17181c"/><circle cx="71" cy="63" r="5.5" fill="#17181c"/>
  <path d="M51 82q9 9 18 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`;
}
const squiggle = (style) => `<svg class="squiggle" viewBox="0 0 90 40" style="${style}"><path d="M4 34C10 2 34 2 38 30c4-14 14-14 16-4 3 10 8-6 14-6s6 12 18 2"/></svg>`;
const icon = {
  dump: '<path d="M9 18V5l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="15" r="3"/>',
  drum: '<path d="M4 9c0-4 16-4 16 0v8c0 4-16 4-16 0zM4 9c0 4 16 4 16 0M8 2l4 6M16 2l-4 6"/>',
  meds: '<path d="M5 14 14 5a4 4 0 0 1 6 6l-9 9a4 4 0 0 1-6-6zM9.5 9.5l5 5"/>',
  record: '<path d="M5 20V11M12 20V4M19 20v-7"/>',
};
const ico = k => `<svg class="ico" viewBox="0 0 24 24">${icon[k]}</svg>`;

/* ---------- 문제 검사 ---------- */
const AREAS = [
  { k: 'head', n: '머릿속이 꽉 참', go: 'dump', tip: '지금 생각나는 거 3개만 쏟아보기', q: ['할 일이 많아지면 머리가 아프다', '머릿속이 시끄럽다', '뭐부터 할지 몰라 멈춘다', '생각이 꼬리를 물어서 잠이 안 온다', '할 일을 떠올리기만 해도 지친다', '여러 개를 붙잡다가 하나도 못 끝낸다', '수업이나 대화 중에 머리가 딴 얘기를 한다'] },
  { k: 'lose', n: '물건 분실', tip: '지금 지갑·이어폰 위치를 눈으로 확인하기', q: ['물건을 잃어버린다', '챙길 걸 두고 나온다', '어디 뒀는지 찾느라 시간을 쓴다', '방금 손에 든 것도 어디 뒀는지 모른다', '가방이나 책상 속이 뒤죽박죽이다', '필요한 파일이나 사진을 못 찾는다', '잃어버려서 똑같은 걸 다시 산다'] },
  { k: 'miss', n: '실수', tip: '내기 전에 이름과 뒷장 한 번 보기', q: ['아는 것도 틀린다', '빠뜨리고 넘어간다', '약속이나 마감을 깜빡한다', '설명을 듣다가 중간을 놓친다', '글을 읽다가 같은 줄을 또 읽는다', '시간 계산을 잘못해서 늦는다', '마지막 확인을 건너뛰고 끝낸다'] },
  { k: 'talk', n: '말실수·충동', tip: '말하기 전에 숨 한 번 쉬기', q: ['말하고 나서 후회한다', '남의 말에 끼어든다', '갑자기 사거나 결정한다', '내 차례를 기다리기 힘들다', '상대 말이 끝나기 전에 대답한다', '화가 확 올라오면 바로 말해버린다', '하지 말아야지 한 걸 이미 하고 있다'] },
  { k: 'move', n: '가만히 못 있음', go: 'drum', tip: '지우개 대신 화면 속 지우개 뜯기', q: ['물건을 뜯거나 부순다', '오래 앉아 있기 힘들다', '몸을 계속 움직여 지적받는다', '다리를 떨거나 손가락을 두드린다', '손톱·입술·펜 뚜껑을 뜯거나 문다', '조용히 있어야 할 때 답답해 죽겠다', '쉴 때도 뭔가 해야 할 것 같다'] },
  { k: 'late', n: '미루기·집중', tip: '타이머 5분만 켜고 첫 동작 하기', q: ['지루한 일은 시작을 못 한다', '마감 직전에야 한다', '하다가 금방 딴짓한다', '재밌는 것에 빠지면 멈추지 못한다', '해야 하는 걸 알면서 휴대폰만 본다', '시작한 걸 안 끝내고 새 걸 벌인다', '오래 집중해야 하는 일은 피한다'] },
];
const PER = 7, MAX = PER * 4, PART = 14;
const QS = Array.from({ length: PER }, (_, i) => AREAS.map(a => ({ k: a.k, t: a.q[i] }))).flat();
const area = k => AREAS.find(a => a.k === k);
/* 답은 S.draft에 바로 저장해서 중간에 나가도 이어서 한다 */
const startTest = () => { S.draft = []; save(); go('quiz', 0); };
const resumeTest = () => S.draft.length < QS.length ? go('quiz', S.draft.length) : go('pick');

/* ---------- 화면 전환 ---------- */
let cleanup = () => {};
function go(name, arg) {
  cleanup(); cleanup = () => {};
  tabs.classList.toggle('off', ['login', 'signup', 'splash', 'quiz', 'rest', 'pick', 'game'].includes(name));
  $$('button', tabs).forEach(b => b.classList.toggle('on', b.dataset.go === name));
  screen.innerHTML = '';
  screen.scrollTop = 0;
  VIEWS[name](arg);
}
tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.go); });
const on = (sel, fn, ev = 'click') => $$(sel, screen).forEach(el => el.addEventListener(ev, fn));

const KAKAO = '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#191919" d="M12 4C6.9 4 3 7.2 3 11.1c0 2.5 1.7 4.7 4.2 5.9l-.9 3.4c-.1.3.2.5.5.4l4-2.7h1.2c5.1 0 9-3.1 9-7S17.1 4 12 4z"/></svg>';
const social = verb => `<button class="cta social kakao" data-login="kakao">${KAKAO}카카오로 ${verb}</button>
  <button class="cta social white" data-login="google"><b class="g">G</b>구글로 ${verb}</button><p class="p" id="msg" role="status"></p>`;
function bindLogin(before) {
  on('[data-login]', async e => {
    const provider = e.currentTarget.dataset.login;
    if (before && !before()) return;
    if (!Cloud.ready) return $('#msg').textContent = '아직 로그인 서버가 연결 안 됐어';
    const { error } = await Cloud.login(provider);
    if (error) $('#msg').textContent = '로그인을 못 했어. 다시 눌러줘';
  });
}

const VIEWS = {
  login() {
    screen.innerHTML = `<div class="cover">
      <div class="meta"><span><b>머릿속 서랍</b>ADHD daily service</span><span><b>1.0</b>내 방식대로</span></div>
      <h1 class="logo xl" style="margin-top:28px">머릿속<br>서랍</h1>
      <div class="stagecircle">
        <div style="width:130px;height:130px">${mung()}</div>
        <p class="title">머리가 시끄러우면<br>여기다 쏟아</p>
        ${social('로그인')}
        <button class="link strong" id="join">처음이야? 회원가입</button>
      </div></div>`;
    bindLogin();
    on('#join', () => go('signup'));
  },

  // UID가 있으면: 간편로그인은 했는데 아직 동의 전인 새 계정
  signup() {
    screen.innerHTML = `<div class="cover">
      <div class="meta"><span><b>회원가입</b>비밀번호 없이 3초</span></div>
      <h1 class="logo xl" style="margin-top:28px">반가워!</h1>
      <div class="stagecircle">
        <div style="width:130px;height:130px">${mung('hop')}</div>
        <p class="title">가입하면 바로<br>검사부터 할게</p>
        <label class="agree"><input type="checkbox" id="agree">검사 결과·약 기록을 저장하는 데 동의해</label>
        ${UID ? '<button class="cta white" id="start">동의하고 검사 시작</button><p class="p" id="msg" role="status"></p>' : social('가입하기')}
        <button class="link" id="tologin">${UID ? '다른 계정으로 로그인' : '이미 계정 있어 · 로그인'}</button>
      </div></div>`;
    const agreed = () => $('#agree').checked || ($('#msg').textContent = '동의에 체크해줘', false);
    bindLogin(() => { if (!agreed()) return false; try { sessionStorage.setItem('agree', '1'); } catch (e) {} return true; });
    on('#start', () => { if (!agreed()) return; S.agreed = true; startTest(); });
    on('#tologin', async () => { if (UID) await logout(); else go('login'); });
  },

  splash() {
    screen.innerHTML = `<div class="cover">
      <div class="meta"><span><b>머릿속 서랍</b>ADHD daily service</span><span><b>1.0</b>내 방식대로</span></div>
      <h1 class="logo xl" style="margin-top:34px">머릿속<br>서랍</h1>
      <div class="stagecircle">
        <div style="width:170px;height:170px">${mung()}</div>
        <p class="title">머리가 시끄러우면<br>여기다 쏟아</p>
        <p class="p">검사 5분이면 나한테 급한 것부터 도와줘</p>
        <button class="cta white" id="start">${S.draft.length ? `이어서 검사하기 (${S.draft.length}/${QS.length})` : '검사하고 시작하기'}</button>
      </div></div>`;
    on('#start', () => S.draft.length ? resumeTest() : startTest());
  },

  quiz(i) {
    const q = QS[i];
    screen.innerHTML = `<div class="band"><div class="bar"><button id="back" aria-label="뒤로">‹</button><span>${i + 1} / ${QS.length}</span><span style="width:28px"></span></div>
      <div style="width:110px;height:110px;margin:6px auto">${mung()}</div>${squiggle('left:36px;top:80px')}${squiggle('right:30px;top:130px')}</div>
      <div class="progress"><div style="width:${i / QS.length * 100}%"></div></div>
      <div class="sec"><span class="tag">지난 한 달</span><p class="title" style="min-height:62px">${q.t}</p><p class="p">이것 때문에 얼마나 곤란했어?</p></div>
      <div class="sec" style="padding-top:0;display:grid;gap:8px">
      ${['괜찮았어', '가끔 좀', '꽤 곤란', '자주 곤란', '아주 곤란'].map((t, v) => `<button class="box${S.draft[i]?.v === v ? ' on' : ''}" data-v="${v}" aria-pressed="${S.draft[i]?.v === v}">${t}</button>`).join('')}</div>
      <div class="foot stick" id="nextbar"${S.draft[i] ? '' : ' hidden'}><button class="cta" id="next">다음 질문으로 넘어가기</button></div>`;
    on('[data-v]', e => {
      const b = e.currentTarget;
      S.draft[i] = { k: q.k, v: +b.dataset.v }; save();
      $$('[data-v]', screen).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      $('#nextbar').hidden = false;
      tone(500 + (i % PART) * 40, .07, 'triangle');
    });
    on('#next', () => {
      if (i + 1 >= QS.length) go('pick');
      else if ((i + 1) % PART === 0) go('rest', i + 1);
      else go('quiz', i + 1);
    });
    on('#back', () => i ? go('quiz', i - 1) : go('splash'));
  },

  rest(n) {
    screen.innerHTML = `<div class="cover"><div class="meta"><span><b>${QS.length}문항 중</b>${n}개 답함</span></div>
      <h1 class="logo xl" style="margin-top:30px">${n / PART}/${QS.length / PART}<br>끝!</h1>
      <div class="stagecircle"><div style="width:150px;height:150px">${mung('hop')}</div>
      <p class="title">여기까지 잘 왔어</p><p class="p">저장해뒀으니까 나갔다 와도 돼</p>
      <button class="cta white" id="next">계속하기</button><button class="link" id="later">나중에 이어서 할래</button></div></div>`;
    on('#next', () => go('quiz', n));
    on('#later', () => go('home'));
  },

  pick() {
    screen.innerHTML = `<div class="band"><h2 class="logo md">마지막!</h2></div>
      <div class="sec"><p class="title">지금 제일 해결하고 싶은 건?</p></div>
      <div class="sec chips" style="border:0;padding-top:0">${AREAS.map(a => `<button class="chip" data-k="${a.k}">${a.n}</button>`).join('')}</div>`;
    on('[data-k]', e => {
      const first = e.currentTarget.dataset.k;
      const score = {};
      AREAS.forEach(a => score[a.k] = 0);
      S.draft.forEach(a => score[a.k] += a.v);
      const second = AREAS.map(a => a.k).filter(k => k !== first).sort((a, b) => score[b] - score[a])[0];
      S.result = { main: [first, second], score, max: MAX, date: ymd() };
      S.draft = [];
      save(); go('result');
    });
  },

  result() {
    const { main, score, max = 12 } = S.result;
    screen.innerHTML = `<div class="band"><div style="width:120px;height:120px;margin:auto">${mung('hop')}</div><p class="title">지금 제일 힘든 건<br>이 두 가지야</p></div>
      ${main.map((k, i) => { const a = area(k); return `<div class="sec"><span class="tag">${i ? '2순위' : '1순위'}</span><p class="title">${a.n}</p><p class="p" style="margin:6px 0 10px">바로 해볼 것: ${a.tip}</p>${a.go ? '' : '<span class="chip">전용 게임은 다음 버전</span>'}</div>`; }).join('')}
      <div class="sec"><p class="h">전체 점수 (${max}점 만점)</p>${AREAS.map(a => `<div class="item" style="padding:5px 0"><small style="width:100px">${a.n}</small><div class="progress" style="flex:1;margin:0"><div style="width:${score[a.k] / max * 100}%"></div></div><i>${score[a.k]}</i></div>`).join('')}
      <p class="p">진단이 아니라 앱이 먼저 보여줄 기능을 고르는 참고용이야.</p></div>
      <div class="foot"><button class="cta" id="ok">시작하기</button></div>`;
    on('#ok', () => go('home'));
  },

  home() {
    const task = S.today[0];
    const main = S.result?.main || [];
    const tools = [
      { go: 'dump', n: '생각 쳐내기', d: '쏟고 리듬에 맞춰 정리', i: 'dump', k: 'head' },
      { go: 'drum', n: '부수기 드럼', d: '지우개 말고 여기서 부숴', i: 'drum', k: 'move' },
      { go: 'meds', n: '약 챙기기', d: S.meds[ymd()]?.taken ? '오늘 먹었어' : `${S.medTime} 아직 기록 없음`, i: 'meds' },
      { go: 'record', n: '주간 확인', d: '30초면 끝', i: 'record' },
    ].sort((a, b) => (main.indexOf(a.k) + 1 || 9) - (main.indexOf(b.k) + 1 || 9));
    screen.innerHTML = `<div class="graybg">${squiggle('left:28px;top:34px;color:#8b9099')}${squiggle('right:30px;top:96px;color:#8b9099')}
        <div class="avatar" id="pet">${mung()}</div><p class="title">뭉치</p>
        <p class="p">지금까지 ${S.done}개 치웠어</p></div>
      <div class="sec"><span class="tag">지금 할 것 하나</span>
        ${task ? `<p class="title">${esc(task.t)}</p>${task.step ? `<p class="p" style="margin-top:6px">원래 할 일: ${esc(task.step)}</p>` : ''}
          <div class="chips" style="margin-top:14px"><button class="chip on" id="did">했다!</button><button class="chip" id="small">더 작게</button><button class="chip" id="other">다른 거</button></div><div id="smallbox"></div>`
        : `<p class="title">지금은 비어 있어</p><p class="p" style="margin:6px 0 14px">머릿속에 있는 걸 쏟으면 하나만 골라줄게</p><button class="cta" data-go="dump">생각 쏟으러 가기</button>`}
      </div>
      <div class="sec">${main.length ? `<p class="h">나는 이게 제일 힘들어</p><div class="chips">${main.map(k => `<span class="chip">${area(k).n}</span>`).join('')}</div>` : `<p class="h">아직 검사 전이야</p>`}</div>
      ${S.draft.length ? `<div class="sec"><p class="h">검사 ${S.draft.length}/${QS.length}까지 했어</p><button class="chip on" id="resume">이어서 하기</button></div>` : main.length ? '' : '<div class="sec"><button class="chip on" id="test">5분 검사하기</button></div>'}
      <div class="sec"><p class="h">바로가기</p>${tools.map(t => `<button class="item" data-go="${t.go}"><span class="badge">${ico(t.i)}</span><span><b>${t.n}</b><small>${t.d}</small></span><i>›</i></button>`).join('')}</div>
      ${S.later.length ? `<div class="sec"><p class="h">나중 서랍 ${S.later.length}</p><div class="chips">${S.later.map((t, i) => `<button class="chip" data-later="${i}">${esc(t)} ↑</button>`).join('')}</div></div>` : ''}`;
    on('[data-go]', e => go(e.currentTarget.dataset.go));
    on('#test', startTest);
    on('#resume', resumeTest);
    on('#did', () => {
      S.today.shift(); S.done++; save();
      [660, 880, 1100].forEach((f, i) => setTimeout(() => tone(f, .15, 'triangle'), i * 80));
      buzz(30); go('home'); $('#pet svg').classList.add('hop');
    });
    on('#other', () => { S.today.push(S.today.shift()); save(); go('home'); });
    on('#small', () => {
      $('#smallbox').innerHTML = `<input class="box" id="step" maxlength="40" placeholder="30초면 되는 첫 동작 (예: 책 꺼내기)" style="margin:12px 0 8px"><button class="cta blue" id="stepok">이걸로 바꾸기</button>`;
      $('#step').focus();
      on('#stepok', () => {
        const v = $('#step').value.trim(); if (!v) return $('#step').focus();
        S.today.unshift({ t: v, step: task.step || task.t }); save(); go('home');
      });
    });
    on('[data-later]', e => { const [t] = S.later.splice(+e.currentTarget.dataset.later, 1); S.today.push({ t }); save(); go('home'); });
  },

  dump() {
    screen.innerHTML = `<div class="band"><h2 class="logo md">다 쏟아!</h2>${squiggle('left:24px;top:18px')}${squiggle('right:24px;top:30px')}<div style="width:96px;height:96px;margin:8px auto 0">${mung()}</div></div>
      <div class="sec"><p class="h">머릿속에 있는 거 아무거나</p>
        <form id="f" style="display:flex;gap:8px"><input class="box" id="t" maxlength="40" autocomplete="off" placeholder="한 줄 쓰고 엔터"><button class="cta blue" style="width:72px">넣기</button></form>
        <p class="p" style="margin-top:8px">정리하지 마. 키보드의 마이크로 말해도 돼.</p></div>
      <div class="sec"><p class="h">쌓인 생각 ${S.inbox.length}</p><div class="chips">${S.inbox.map((t, i) => `<button class="chip" data-del="${i}">${esc(t)} ×</button>`).join('') || '<span class="p">아직 없어</span>'}</div></div>
      <div class="foot">${S.inbox.length ? '<button class="cta" id="play">♪ 쳐내기 시작</button>' : ''}</div>`;
    $('#f').addEventListener('submit', e => {
      e.preventDefault();
      const v = $('#t').value.trim(); if (!v) return;
      S.inbox.push(v); save(); tone(700, .08, 'triangle'); go('dump'); $('#t').focus();
    });
    on('[data-del]', e => { S.inbox.splice(+e.currentTarget.dataset.del, 1); save(); go('dump'); });
    on('#play', () => { audio(); go('game'); });
  },

  game() {
    const total = S.inbox.length;
    const names = { today: '오늘', drop: '버려', later: '나중' };
    const count = { today: 0, drop: 0, later: 0 };
    let done = 0, note = null, born = 0, raf = 0, beat = 0, sound = true, wait = null;
    screen.innerHTML = `<div class="band" style="padding-bottom:14px"><div class="bar"><button id="quit" aria-label="나가기">×</button><span id="left"></span><button id="mute" style="font-size:13px">소리 끄기</button></div></div>
      <div class="stage" id="stage"><div class="line"></div><div class="judge logo md" id="judge"></div></div>
      <div class="hits"><button data-h="today"><span>←</span>오늘</button><button data-h="drop"><span>↑</span>버려</button><button data-h="later"><span>→</span>나중</button></div>`;
    const stage = $('#stage');
    const FALL = 2600;
    const lineY = () => stage.clientHeight - 104;
    function spawn() {
      $('#left').textContent = `${done} / ${total}`;
      if (!S.inbox.length) return finish();
      note = document.createElement('div');
      note.className = 'note'; note.textContent = S.inbox[0];
      stage.append(note); born = performance.now(); frame();
    }
    function frame() {
      cancelAnimationFrame(raf);
      if (!note) return;
      const p = (performance.now() - born) / FALL;
      note.style.transform = `translateY(${p * lineY()}px)`;
      // 놓쳐도 벌점 없이 다시 내려온다
      if (p > 1.3) born = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function hit(kind) {
      if (!note) return;
      const p = (performance.now() - born) / FALL;
      const off = Math.abs(1 - p);
      const word = off < .09 ? '딱!' : off < .25 ? '좋아' : '쳤다';
      const t = S.inbox.shift();
      if (kind === 'today') S.today.push({ t });
      if (kind === 'later') S.later.push(t);
      count[kind]++; done++; save();
      if (sound) kind === 'drop' ? noise(.18, .35, 500) : tone(kind === 'today' ? 880 : 587, .2, 'triangle', .28);
      buzz(20);
      const el = note; note = null; cancelAnimationFrame(raf);
      const to = { today: 'translate(-120%,' , drop: 'translate(0,-400px) rotate(20deg) scale(.4) ', later: 'translate(120%,' }[kind];
      el.animate([{ transform: el.style.transform }, { transform: kind === 'drop' ? to : `${to}${p * lineY()}px)`, opacity: 0 }], { duration: 250, fill: 'forwards' });
      setTimeout(() => el.remove(), 260);
      $('#judge').textContent = word;
      wait = setTimeout(() => { $('#judge').textContent = ''; spawn(); }, 420);
    }
    function finish() {
      clearInterval(beat); cancelAnimationFrame(raf);
      screen.innerHTML = `<div class="cover"><div class="meta"><span><b>한 판 끝</b>${total}개 정리</span></div>
        <h1 class="logo xl" style="margin-top:30px">머리<br>가벼워!</h1>
        <div class="stagecircle"><div style="width:150px;height:150px">${mung('hop')}</div>
        <p class="title">${Object.keys(names).map(k => `${names[k]} ${count[k]}`).join(' · ')}</p>
        <p class="p">이제 화면에는 하나만 보여줄게</p><button class="cta white" id="ok">지금 할 것 보기</button></div></div>`;
      $('#ok').addEventListener('click', () => go('home'));
    }
    let step = 0;
    beat = setInterval(() => {
      if (!sound) return;
      const s = step++ % 8;
      if (s % 4 === 0) tone(150, .18, 'sine', .3, 45);
      if (s % 4 === 2) noise(.12, .14, 1500);
      noise(.03, .05, 7000);
      if (s % 2 === 0) tone([131, 131, 175, 196][s / 2], .2, 'triangle', .1);
    }, 312);
    const key = e => { const k = { ArrowLeft: 'today', ArrowUp: 'drop', ArrowRight: 'later' }[e.key]; if (k) { e.preventDefault(); hit(k); } };
    addEventListener('keydown', key);
    let sx = 0, sy = 0;
    stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
    stage.addEventListener('pointerup', e => {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) hit(dx < 0 ? 'today' : 'later');
      else if (dy < -50) hit('drop');
    });
    on('[data-h]', e => hit(e.currentTarget.dataset.h), 'pointerdown');
    on('[data-h]', e => { if (e.detail === 0) hit(e.currentTarget.dataset.h); });
    on('#quit', () => go('dump'));
    on('#mute', e => { sound = !sound; e.currentTarget.textContent = sound ? '소리 끄기' : '소리 켜기'; });
    cleanup = () => { clearInterval(beat); clearTimeout(wait); cancelAnimationFrame(raf); removeEventListener('keydown', key); };
    spawn();
  },

  drum() {
    screen.innerHTML = `<div class="band"><h2 class="logo md">막 부숴!</h2>${squiggle('left:24px;top:14px')}${squiggle('right:24px;top:28px')}</div>
      <div class="sec"><p class="h">지우개 <small class="p">문질러서 뜯기</small></p><svg class="toy" id="eraser" viewBox="0 0 340 150"></svg></div>
      <div class="sec"><p class="h">나뭇가지 <small class="p">눌러서 뚝</small></p><svg class="toy" id="stick" viewBox="0 0 340 150"></svg></div>
      <div class="sec"><p class="h">뽁뽁이</p><div class="bubbles">${'<button aria-label="뽁뽁이"></button>'.repeat(18)}</div></div>`;
    on('.bubbles button', e => {
      const b = e.currentTarget; if (b.classList.contains('pop')) return;
      b.classList.add('pop'); tone(300 + Math.random() * 300, .07, 'square', .12, 90); buzz(12);
      if (!$('.bubbles button:not(.pop)', screen)) setTimeout(() => $$('.bubbles button', screen).forEach(x => x.classList.remove('pop')), 600);
    }, 'pointerdown');

    const er = $('#eraser');
    let w = 200, down = false, last = 0;
    const drawEraser = () => er.innerHTML = `<g transform="translate(${170 - w / 2} 45)"><rect width="${w}" height="62" rx="12" fill="#fff" stroke="#23262b" stroke-width="4"/><rect width="${w * .55}" height="62" rx="12" fill="#4a73ff" stroke="#23262b" stroke-width="4"/></g>`;
    drawEraser();
    const tear = e => {
      if (!down || performance.now() - last < 70) return;
      last = performance.now();
      const r = er.getBoundingClientRect(), s = Math.min(r.width / 340, r.height / 150);
      const x = (e.clientX - r.left - (r.width - 340 * s) / 2) / s, y = (e.clientY - r.top) / s;
      w -= 7; noise(.07, .25, 2000); buzz(10);
      if (w < 30) { w = 200; drawEraser(); return; }
      const crumbs = $$('circle', er).map(c => c.outerHTML).slice(-40).join('');
      drawEraser();
      er.insertAdjacentHTML('beforeend', crumbs + `<circle cx="${x}" cy="${Math.min(140, y + 30 + Math.random() * 30)}" r="${4 + Math.random() * 6}" fill="${Math.random() < .5 ? '#4a73ff' : '#c9ccd3'}"/>`);
    };
    er.addEventListener('pointerdown', e => { down = true; er.setPointerCapture(e.pointerId); tear(e); });
    er.addEventListener('pointermove', tear);
    er.addEventListener('pointerup', () => down = false);

    const st = $('#stick');
    let pieces;
    const drawStick = () => st.innerHTML = pieces.map(p => `<line x1="${p.x1}" y1="${p.y}" x2="${p.x2}" y2="${p.y + p.r}" stroke="#23262b" stroke-width="16" stroke-linecap="round"/>`).join('');
    const reset = () => { pieces = [{ x1: 30, x2: 310, y: 75, r: 0 }]; drawStick(); };
    reset();
    st.addEventListener('pointerdown', () => {
      const i = pieces.reduce((m, p, j) => p.x2 - p.x1 > pieces[m].x2 - pieces[m].x1 ? j : m, 0);
      const p = pieces[i];
      if (p.x2 - p.x1 < 60) return reset();
      const mid = (p.x1 + p.x2) / 2;
      const jit = () => Math.random() * 30 - 15;
      pieces.splice(i, 1, { x1: p.x1, x2: mid - 14, y: p.y + jit(), r: jit() }, { x1: mid + 14, x2: p.x2, y: p.y + jit(), r: jit() });
      drawStick(); noise(.1, .5, 900); tone(220, .08, 'square', .1, 60); buzz(30);
    });
  },

  meds() {
    const rec = S.meds[ymd()];
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
    const mark = d => { const r = S.meds[ymd(d)]; return r ? (r.taken ? '●' : '×') : '–'; };
    screen.innerHTML = `<div class="band"><h2 class="logo md">약 먹었어?</h2><div style="width:100px;height:100px;margin:8px auto 0">${mung()}</div></div>
      <div class="sec"><p class="h">먹는 시간</p><input type="time" class="box" id="time" value="${esc(S.medTime)}"><p class="p" style="margin-top:8px">웹이라 앱을 켜 뒀을 때만 알려줄 수 있어. 휴대폰 알람도 꼭 맞춰 둬.</p></div>
      <div class="sec"><span class="tag">오늘</span>
        <p class="title">${rec ? (rec.taken ? '먹었어. 잘했어!' : `안 먹음 · ${esc(rec.why)}`) : '아직 기록 없음'}</p>
        <button class="cta" id="took" style="margin:14px 0 10px">${rec?.taken ? '기록됨 ✓' : '먹었어'}</button>
        <button class="box" id="skipbtn" style="text-align:center">오늘은 안 먹어도 될 것 같아</button>
        <div id="why"></div></div>
      <div class="sec"><p class="h">최근 7일</p><div style="display:flex;justify-content:space-between;text-align:center">${days.map(d => `<div><small class="p">${'일월화수목금토'[d.getDay()]}</small><br><b style="color:var(--blue);font-size:20px">${mark(d)}</b></div>`).join('')}</div>
        <button class="chip" id="copy" style="margin-top:14px">상담용 요약 복사</button><p class="p" id="copied"></p></div>
      <div class="sec"><p class="p">약을 끊거나 건너뛰는 것, 용량을 바꾸는 건 처방한 의사와 정해. 깜빡했다고 두 번 먹지 말고 의사나 약사에게 물어봐.</p></div>`;
    $('#time').addEventListener('change', e => { S.medTime = e.target.value; save(); });
    on('#took', () => { S.meds[ymd()] = { taken: true }; save(); tone(988, .2, 'triangle', .25); buzz(30); go('meds'); });
    on('#skipbtn', () => {
      $('#why').innerHTML = `<p class="h" style="margin-top:14px">이유 하나만 눌러. 안 혼내.</p><div class="chips">${['괜찮은 것 같아서', '부작용', '귀찮아서'].map(t => `<button class="chip" data-why="${t}">${t}</button>`).join('')}</div><p class="p" style="margin-top:8px">괜찮게 느껴지는 건 약이 듣고 있어서일 수도 있어.</p>`;
      on('[data-why]', e => { S.meds[ymd()] = { taken: false, why: e.currentTarget.dataset.why }; save(); go('meds'); });
    });
    on('#copy', async () => {
      const text = '약 기록 (최근 7일)\n' + days.map(d => { const r = S.meds[ymd(d)]; return `${ymd(d)}: ${r ? (r.taken ? '먹음' : '안 먹음 - ' + r.why) : '기록 없음'}`; }).join('\n');
      try { await navigator.clipboard.writeText(text); $('#copied').textContent = '복사했어'; }
      catch (e) { $('#copied').innerHTML = `<span style="white-space:pre-line">${esc(text)}</span>`; }
    });
  },

  record() {
    const Q = ['물건 잃어버림', '실수', '말실수', '머리 시끄러움'];
    const pick = [null, null, null, null];
    const sum = w => w.v.reduce((a, b) => a + b, 0);
    const list = S.weekly.slice(-6);
    screen.innerHTML = `<div class="band"><h2 class="logo md">이번 주 어땠어?</h2></div>
      ${Q.map((q, i) => `<div class="sec"><p class="h">${q}</p><div class="chips">${['없음', '1~2번', '3~4번', '자주', '매일'].map((t, v) => `<button class="chip" data-q="${i}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('')}
      <div class="sec"><button class="cta" id="ok">저장하기</button><p class="p" id="msg" style="text-align:center;margin-top:8px"></p></div>
      <div class="sec"><p class="h">곤란한 정도 (낮을수록 좋아)</p>${list.length ? `<div class="bars">${list.map(w => `<div style="height:${sum(w) / 16 * 100}%"></div>`).join('')}</div><div style="display:flex;gap:8px">${list.map(w => `<small class="p" style="flex:1;text-align:center">${w.date.slice(5).replace('-', '/')}</small>`).join('')}</div>` : '<p class="p">저장하면 여기에 쌓여</p>'}</div>
      <div class="sec"><button class="box" id="retest" style="text-align:center">생활 문제 검사 다시 하기</button><button class="link" id="logout" style="display:block;margin:12px auto 0">로그아웃</button></div>`;
    on('#logout', logout);
    on('[data-q]', e => {
      const b = e.currentTarget, i = +b.dataset.q;
      pick[i] = +b.dataset.v;
      $$(`[data-q="${i}"]`, screen).forEach(x => x.classList.toggle('on', x === b));
    });
    on('#ok', () => {
      if (pick.includes(null)) return $('#msg').textContent = '네 칸 다 눌러줘';
      S.weekly = S.weekly.filter(w => w.date !== ymd()).concat({ date: ymd(), v: pick }); save(); go('record');
    });
    on('#retest', startTest);
  },
};

/* 앱이 켜져 있을 때 약 시간 알림 */
let alerted = '';
setInterval(() => {
  const now = new Date(), hm = now.toTimeString().slice(0, 5);
  if (UID && hm === S.medTime && alerted !== ymd() && !S.meds[ymd()]) {
    alerted = ymd(); tone(880, .4, 'triangle', .3); buzz([200, 100, 200]); go('meds');
  }
}, 15000);

async function logout() {
  await Cloud.logout();
  try { localStorage.removeItem(cacheKey()); } catch (e) {}
  UID = null; S = blank(); go('login');
}

/* 로그인하다 실패하면 주소에 에러가 붙어 돌아온다. 조용히 넘기지 말고 보여준다 */
function loginError() {
  const q = new URLSearchParams(location.search + '&' + location.hash.slice(1));
  if (!q.get('error')) return '';
  history.replaceState(null, '', location.pathname);
  return `로그인이 안 됐어. 다시 눌러줘 (${q.get('error_description') || q.get('error')})`;
}

async function boot() {
  const failed = loginError();
  try { UID = await Cloud.user(); } catch (e) { UID = null; }
  if (!UID) { go('login'); if (failed) $('#msg').textContent = failed; return; }
  let local = null, remote = null;
  try { local = JSON.parse(localStorage.getItem(cacheKey())); } catch (e) {}
  try { remote = await Cloud.load(); } catch (e) {} // 인터넷이 없으면 폰에 저장된 것으로
  const newer = local && (!remote || (local.at || 0) > (remote.at || 0));
  S = Object.assign(blank(), newer ? local : remote);
  if (newer) Cloud.save(S); else cache();
  try { if (sessionStorage.getItem('agree')) { S.agreed = true; sessionStorage.removeItem('agree'); save(); } } catch (e) {}
  if (!S.agreed) return go('signup');
  if (S.result) return go('home');
  S.draft.length ? go('splash') : startTest();
}
boot();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
