import { QUESTIONS, TAG_GROUPS, NG_TAGS, scoreDiagnosis, filterWorks, dedupeWorks, sortWorks, moveItem, mergeState, WORK_TYPES, workTypeOf, filterByType } from './logic.js';

const LS = { state:'eromanga.state.v1', diagnoses:'eromanga.diagnoses.v1', shelf:'eromanga.shelf.v1',
  saved:'eromanga.savedSearches.v1', settings:'eromanga.settings.v1', feedback:'eromanga.feedback.v1' };
const load=(k,f)=>{ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):f; }catch{ return f; } };
const save=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch{} };

let state = mergeState(load(LS.state,null));
let diagnoses = load(LS.diagnoses,[]);
let shelf = load(LS.shelf,{readLater:[],favorites:[]});
let savedSearches = load(LS.saved,[]);
let settings = load(LS.settings,{apiBase:''});
let feedback = load(LS.feedback,{dislikedTags:[],dislikedIds:[]});
// One-tap record import: #import=<base64url JSON array> (fragment is never sent to a server)
try{
  const m=location.hash.match(/#import=([A-Za-z0-9_-]+)/);
  if(m){
    const bytes=Uint8Array.from(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const imported=JSON.parse(new TextDecoder().decode(bytes));
    if(Array.isArray(imported)){
      for(const d of imported.reverse()){
        if(d&&d.id&&d.result){ diagnoses=diagnoses.filter(x=>x.id!==d.id); diagnoses.unshift(d); }
      }
      save(LS.diagnoses,diagnoses);
    }
    history.replaceState(null,'',location.pathname+location.search);
  }
}catch{}
diagnoses.forEach(d=>{ if(d.recommendations?.some(w=>!w.type)) d.recommendations=d.recommendations.filter(w=>workTypeOf(w)==='manga'); });
let currentWorks = [], currentWorksKey = '';
let loading=false, notice='';
const apiBase=()=> (settings.apiBase || window.APP_CONFIG?.apiBase || '').replace(/\/$/,'');
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const fmtDate=d=>(d||'').slice(0,10).replaceAll('-','/');
const badge=n=>n>99?'99+':(n||'');

function persist(){ state.scrollY=window.scrollY; save(LS.state,state); }
function persistAll(){ persist(); save(LS.diagnoses,diagnoses); save(LS.shelf,shelf);
  save(LS.saved,savedSearches); save(LS.settings,settings); save(LS.feedback,feedback); }
let scrollTimer; addEventListener('scroll',()=>{ clearTimeout(scrollTimer); scrollTimer=setTimeout(persist,250); },{passive:true});
addEventListener('beforeunload',persist);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) persist(); });

// --- in-app screen history (back/forward) ---
let hist=[], histIdx=-1, restoring=false;
function snapshot(){ return JSON.parse(JSON.stringify({...state,scrollY:window.scrollY})); }
function pushHist(){ if(restoring) return; hist=hist.slice(0,histIdx+1); hist.push(snapshot()); histIdx=hist.length-1; updateNavFloats(); }
function updateNavFloats(){
  const inQuiz = state.tab==='quiz' && state.quizStarted;
  $('#backBtn').hidden = inQuiz; $('#fwdBtn').hidden = inQuiz;
  $('#backBtn').disabled=histIdx<=0; $('#fwdBtn').disabled=histIdx>=hist.length-1;
}
function goHist(delta){ const i=histIdx+delta; if(i<0||i>=hist.length) return; histIdx=i; restoring=true;
  state=mergeState(JSON.parse(JSON.stringify(hist[i]))); render(); requestAnimationFrame(()=>scrollTo(0,state.scrollY||0));
  restoring=false; updateNavFloats(); }
$('#backBtn').onclick=()=>goHist(-1); $('#fwdBtn').onclick=()=>goHist(1);

let toastTimer, toastAction=null;
function toast(msg, action){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); toastAction=action||null;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),4200); }
$('#toast').onclick=()=>{ if(toastAction) toastAction(); $('#toast').classList.remove('show'); };

function setTab(tab){ state.tab=tab; persist(); render(); scrollTo(0,0); pushHist(); }
document.querySelectorAll('#bottomnav button').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
$('#settingsBtn').onclick=openSettings;

async function api(path){
  const base=apiBase(); if(!base) throw new Error('no-api');
  const r=await fetch(base+path); if(!r.ok) throw new Error('api '+r.status);
  return r.json();
}
async function fetchWorks({q,page=1,mode='manual',ng=[],aiPref='any'}){
  const params=new URLSearchParams({q,page:String(page),mode,ai:aiPref,type:state.workType||'manga'});
  if(mode==='recommend'&&ng.length) params.set('ng',ng.join(','));
  const data=await api('/search?'+params);
  let works=dedupeWorks(data.works||[]);
  works=filterWorks(works,{mode,ng,aiPref,dislikedTags:mode==='recommend'?feedback.dislikedTags:[]});
  works=works.filter(w=>!feedback.dislikedIds.includes(w.id));
  return {works, exhausted:!!data.exhausted};
}

// ---------- rendering ----------
function render(){
  document.querySelectorAll('#bottomnav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===state.tab));
  $('#badge-explore').textContent=badge(diagnoses.length);
  $('#badge-shelf').textContent=badge(shelf.readLater.length+shelf.favorites.length);
  $('#badge-records').textContent=badge(diagnoses.length);
  const app=$('#app');
  app.className = (state.tab==='quiz'&&state.quizStarted)?'pad24'
    : ['home','shelf','records'].includes(state.tab)||(state.tab==='quiz')?'pad40':'';
  ({home:renderHome,quiz:renderQuizTab,explore:renderExplore,shelf:renderShelf,records:renderRecords}[state.tab]||renderHome)(app);
  updateNavFloats(); persist();
}
function apiBanner(){
  if(apiBase()) return '';
  return `<div class="banner">検索APIが未設定です。診断・記録・本棚は使えます。</div>`;
}
function modeRowsHtml(){
  return `<div class="modes">${[['full','しっかり診断','32問 ・ 潜在意識まで'],['quick','サクッと診断','16問 ・ 気軽に']]
    .map(([m,t,d])=>`<button type="button" class="moderow ${state.homeMode===m?'on':''}" data-homemode="${m}">
      <span><span class="t">${t}</span><br><span class="d">${d}</span></span>
      <span class="check">${state.homeMode===m?'✓':''}</span></button>`).join('')}</div>
    <label class="age"><input type="checkbox" id="ageOk" ${state.ageOk?'checked':''}>
      <span>18歳以上で、登場人物は全員成人として扱うことに同意します</span></label>
    <button class="btn primary wide" id="startBtn" ${state.ageOk?'':'disabled'}>診断を始める</button>`;
}
function bindModeRows(app, preset){
  app.querySelectorAll('[data-homemode]').forEach(b=>b.onclick=()=>{ state.homeMode=b.dataset.homemode; render(); });
  $('#ageOk').onchange=e=>{ state.ageOk=e.target.checked; render(); };
  $('#startBtn').onclick=()=>startQuiz(state.homeMode, preset);
}
function renderHome(app){
  const latest=diagnoses[0];
  app.innerHTML=`<div class="hero"><h1>好み診断</h1><p>自分の性癖を、ちゃんと知る</p></div>${apiBanner()}
    ${modeRowsHtml()}
    ${latest?`<div class="sec-head"><h2><span class="dot" style="background:var(--green)"></span>最近の診断</h2>
      <a href="#" id="seeAll" style="color:var(--green)">すべて見る</a></div>
      <div class="card" style="margin:0"><div class="tiny muted">${esc(fmtDate(latest.date))}</div>
        <div class="type-name" style="font-size:24px">${esc(latest.result.typeName)}</div>
        <div class="code">${esc(latest.result.code)}</div>
        <div class="tagline">${esc(latest.result.topTags.slice(0,6).join(' / '))}</div>
        <div style="margin-top:16px"><button class="btn purple" id="latestWorks">おすすめを見る（${latest.recommendations?.length||0}件）</button>
        <button class="chip small" id="latestRedo">やり直す</button></div></div>
      ${diagnoses.slice(1,3).map(d=>`<div class="recent-sub" data-recent="${d.id}">
        <span class="type-name" style="font-size:16px">${esc(d.result.typeName)}</span>
        <span class="tiny muted"> ${esc(fmtDate(d.date))}</span></div>`).join('')}`:''}
    <div class="sec-head"><h2><span class="dot" style="background:var(--gold)"></span>本棚</h2></div>
    <div class="shelf-mini">
      <div class="card" data-goshelf="read"><div class="small" style="color:var(--blue);font-weight:700">後で読む</div>
        <div class="n">${shelf.readLater.length}</div></div>
      <div class="card gold" data-goshelf="fav"><div class="small" style="color:var(--gold);font-weight:700">お気に入り</div>
        <div class="n">${shelf.favorites.length}</div></div>
    </div>`;
  bindModeRows(app);
  const lw=$('#latestWorks'); if(lw) lw.onclick=()=>openDiagnosisWorks(latest.id);
  const lr=$('#latestRedo'); if(lr) lr.onclick=()=>startQuiz(latest.mode,{...JSON.parse(JSON.stringify(latest.quiz)),phase:0});
  const sa=$('#seeAll'); if(sa) sa.onclick=e=>{ e.preventDefault(); setTab('records'); };
  app.querySelectorAll('[data-recent]').forEach(el=>el.onclick=()=>{ state.openDiagnosisId=el.dataset.recent; setTab('records'); });
  app.querySelectorAll('[data-goshelf]').forEach(el=>el.onclick=()=>{ state.shelfTab=el.dataset.goshelf; setTab('shelf'); });
}
function startQuiz(mode, preset){
  state.quiz = preset ? JSON.parse(JSON.stringify(preset)) :
    {mode,phase:0,answers:{},tags:[],ng:[],aiPref:'any',intensity:{}};
  state.quiz.mode=mode; state.quizStarted=true; state.tab='quiz'; render(); scrollTo(0,0); pushHist();
}
function renderQuizTab(app){
  if(!state.quizStarted){
    app.innerHTML=`<h1><span class="dot"></span>診断</h1>${modeRowsHtml()}`;
    bindModeRows(app); return;
  }
  renderQuiz(app);
}
function quizQuestions(){ return state.quiz.mode==='quick'? QUESTIONS.filter((_,i)=>i%2===0) : QUESTIONS; }
const PHASES=['質問','タグ','タグ','地雷・AI','強さ'];
function renderQuiz(app){
  const q=state.quiz, qs=quizQuestions();
  const answered=qs.filter(x=>q.answers[x.id]!=null).length, un=qs.length-answered;
  const head=`<div class="quiz-head"><div class="row">
      <span><span class="stage">${q.phase+1}/5段階</span><br><span class="stage-name">${PHASES[q.phase]}</span></span>
      <span class="spacer"></span><button class="back-link" id="quitQuiz">やめる</button></div>
    <div class="progress"><i style="width:${(q.phase+(q.phase===0?answered/qs.length:1))/5*100}%"></i></div>
    <div class="tiny" style="font-weight:700">${answered}/${qs.length} 回答${un&&q.phase===0?` ・ <span style="color:var(--amber)">未回答 ${un}</span>`:''}</div></div>`;
  const foot=(nextLabel,disabled)=>`<div class="quiz-foot">
    <button class="btn" id="qBack" ${q.phase===0?'disabled':''}>戻る</button>
    <span class="small muted">${q.phase===0&&un?`未回答 ${un}件`:''}</span>
    <button class="btn primary next" id="qNext" ${disabled?'disabled':''}>${nextLabel}</button></div>`;
  if(q.phase===0){
    app.innerHTML=head+qs.map((x,i)=>`<div class="q ${q.answers[x.id]==null?'unanswered':''}" data-q="${x.id}">
        <div><span class="num">${i+1}</span>${esc(x.text)}${q.answers[x.id]==null?'<span class="unbadge">未回答</span>':''}</div>
        <div class="circles">${[-2,-1,0,1,2].map((v,j)=>`<span class="cell"><button type="button" class="circle s${j} ${q.answers[x.id]===v?'on':''}" data-v="${v}" aria-label="${v}"></button></span>`).join('')}</div>
        <div class="circle-labels"><span>ちがう</span><span>そう</span></div></div>`).join('')+foot('次へ',!!un);
    app.querySelectorAll('.q').forEach(el=>{
      el.querySelectorAll('.circle').forEach(c=>c.onclick=()=>{
        q.answers[el.dataset.q]=Number(c.dataset.v); persist();
        const y=window.scrollY; renderQuiz(app); scrollTo(0,y);
      });
    });
  }else if(q.phase===1||q.phase===2){
    const groups=Object.entries(TAG_GROUPS).slice(q.phase===1?0:4, q.phase===1?4:8);
    app.innerHTML=head+`<div class="muted small">なぞってまとめて選択できます</div>`+groups.map(([g,tags])=>{
      const sel=tags.filter(t=>q.tags.includes(t)).length;
      return `<h2>${esc(g)} <span class="muted small">${sel}/${tags.length}</span></h2>
        <div class="row"><button class="chip small" data-all="${esc(g)}">全てチェック</button>
        <button class="chip small" data-none="${esc(g)}">全て外す</button></div>
        <div>${tags.map(t=>`<button type="button" class="chip ${q.tags.includes(t)?'on':''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
    }).join('')+foot('次へ',false);
    traceSelect(app,'[data-tag]',t=>toggle(q.tags,t));
    app.querySelectorAll('[data-all]').forEach(b=>b.onclick=()=>{ for(const t of TAG_GROUPS[b.dataset.all]) if(!q.tags.includes(t))q.tags.push(t); render(); });
    app.querySelectorAll('[data-none]').forEach(b=>b.onclick=()=>{ q.tags=q.tags.filter(t=>!TAG_GROUPS[b.dataset.all].includes(t)); render(); });
  }else if(q.phase===3){
    app.innerHTML=head+`<h2>地雷（NG）</h2>
      <div>${NG_TAGS.map(t=>`<button type="button" class="chip ng ${q.ng.includes(t)?'on':''}" data-ng="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <h2>AI生成</h2><div class="ai-cards">${[['ok','AI生成OK'],['ng','AI生成NG'],['any','どちらでも']]
        .map(([v,l])=>`<button type="button" class="ai-card ${q.aiPref===v?'on':''}" data-ai="${v}">${l}</button>`).join('')}</div>`
      +foot('次へ',false);
    traceSelect(app,'[data-ng]',t=>toggle(q.ng,t));
    app.querySelectorAll('[data-ai]').forEach(b=>b.onclick=()=>{ q.aiPref=b.dataset.ai; render(); });
  }else{
    const inten=[['dark','鬱・暗さ'],['ero','エロさ・濃さ'],['special','特殊度'],['story','物語性'],['sweet','甘さ'],['taboo','背徳感']];
    app.innerHTML=head+inten.map(([k,l])=>`<div class="inten"><span class="l">${l}</span>
      <input type="range" min="1" max="5" step="1" value="${q.intensity[k]||3}" data-int="${k}">
      <span class="v">${q.intensity[k]||3}</span></div>`).join('')+foot('結果を見る',false);
    app.querySelectorAll('[data-int]').forEach(r=>r.oninput=()=>{
      q.intensity[r.dataset.int]=Number(r.value); persist(); r.nextElementSibling.textContent=r.value; });
  }
  $('#quitQuiz').onclick=()=>{ state.quizStarted=false; render(); pushHist(); };
  const back=$('#qBack'); if(back) back.onclick=()=>{ if(q.phase>0){ q.phase--; render(); scrollTo(0,0); } };
  $('#qNext').onclick=()=>{ if(q.phase<4){ q.phase++; render(); scrollTo(0,0); pushHist(); } else finishQuiz(); };
}
function toggle(arr,v){ const i=arr.indexOf(v); i>=0?arr.splice(i,1):arr.push(v); }
function traceSelect(root,sel,fn){
  let dragging=false,last=null;
  root.querySelectorAll(sel).forEach(el=>{
    el.addEventListener('pointerdown',()=>{ dragging=true; last=el; fn(el.dataset.tag||el.dataset.ng); el.classList.toggle('on'); persist(); });
    el.addEventListener('pointerenter',()=>{ if(dragging&&last!==el){ last=el; fn(el.dataset.tag||el.dataset.ng); el.classList.toggle('on'); persist(); } });
  });
  addEventListener('pointerup',()=>{ if(dragging){ dragging=false; render(); } },{once:false});
}
function finishQuiz(){
  const q=state.quiz;
  const result=scoreDiagnosis(q.answers,q.tags);
  const d={id:uid(),date:new Date().toISOString(),mode:q.mode,quiz:JSON.parse(JSON.stringify(q)),
    result,favorite:false,memo:'',recommendations:[]};
  diagnoses.unshift(d); state.quizStarted=false; persistAll();
  state.openDiagnosisId=d.id; state.tab='records'; render(); scrollTo(0,0); pushHist();
  toast('診断を保存しました');
}

// ---------- result ----------
const AXIS_NAMES=['密着度','背徳度','主導権','刺激度','世界観','読み方','構成','結末'];
function axisHtml(result){
  return result.axes.map((a,i)=>{
    const right=a.pct>=50, w=Math.abs(a.pct-50);
    return `<div class="axis"><div class="labels">
      <span class="name"><i style="background:${a.color}"></i>${AXIS_NAMES[i]||''}</span>
      <span class="pole">${esc(a.pole||(right?a.right:a.left))}</span>
      <span class="pct" style="color:${a.color}">${a.pct}%</span></div>
      <div class="bar"><i style="background:linear-gradient(90deg,${a.color}88,${a.color});${right?`left:50%;width:${w}%`:`right:50%;width:${w}%`}"></i></div></div>`;
  }).join('');
}
function resultHtml(d){
  const r=d.result;
  return `<div class="result-head"><div class="tiny muted">${esc(fmtDate(d.date))} ・ ${d.mode==='quick'?'サクッと':'しっかり'}</div>
    <div class="type-name">${esc(r.typeName)}</div><div class="code">${esc(r.code)}</div></div>
    ${axisHtml(r)}
    <div class="top-tags">${r.topTags.slice(0,8).map((t,i)=>
      `<span class="chip ${i===0?'rank1':i<3?'rank23':''}">${i+1}. ${esc(t)}</span>`).join('')}</div>
    <p class="hypothesis">${esc(r.hypothesis)}</p>
    <button class="btn purple wide" id="resultWorks" style="padding:14px;font-size:17px">おすすめを見る</button>
    <details class="analysis"><summary>詳しい分析</summary>
      <h2><span class="dot" style="background:var(--purple)"></span>分析</h2>
      <ul>
        <li>表の好みは選択タグ（${esc((d.quiz?.tags||[]).slice(0,10).join('、')||'なし')}）に表れます</li>
        <li>深層では最も強い軸「${esc([...r.axes].sort((a,b)=>Math.abs(b.pct-50)-Math.abs(a.pct-50))[0].pole)}」が核になります</li>
        <li>刺さりやすい条件は上位タグの組み合わせです</li>
        <li>避けるべきものは地雷（${esc((d.quiz?.ng||[]).join('、')||'なし')}）です</li>
      </ul>
      <h2>タグランキング</h2>
      <div>${r.topTags.slice(0,12).map((t,i)=>`<span class="chip small">${i+1}. ${esc(t)}</span>`).join('')}</div>
    </details>`;
}

// ---------- explore ----------
function openDiagnosisWorks(id){
  state.tab='explore'; state.exploreMode='diagnosis'; state.openDiagnosisId=id; state.listPage=1;
  render(); scrollTo(0,0); pushHist();
  loadRecommendations(id);
}
async function loadRecommendations(id){
  const d=diagnoses.find(x=>x.id===id); if(!d) return;
  currentWorksKey='diag:'+id;
  if(d.recommendations?.length){ currentWorks=d.recommendations; render(); return; }
  if(!apiBase()){ currentWorks=[]; render(); return; }
  loading=true; notice=''; render();
  try{
    const q=d.result.topTags.slice(0,3).join(' ')||'純愛';
    const {works}=await fetchWorks({q,mode:'recommend',ng:d.quiz?.ng||[],aiPref:d.quiz?.aiPref||'any'});
    d.recommendations=works; currentWorks=works; persistAll();
  }catch{ notice='検索に失敗しました'; }
  loading=false; render();
}
function renderExplore(app){
  if(state.exploreMode==='genre') state.exploreMode='search';
  const modes=[['diagnosis','おすすめ'],['search','検索']];
  app.innerHTML=`<h1><span class="dot" style="background:var(--purple)"></span>探す</h1>${apiBanner()}
    <div class="tabs">${modes.map(([m,l])=>`<button data-mode="${m}" class="${state.exploreMode===m?'on':''}">${l}${m==='diagnosis'&&diagnoses.length?` <span class="tiny">${diagnoses.length}</span>`:''}</button>`).join('')}</div>
    <div id="exploreBody"></div>`;
  app.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
    state.exploreMode=b.dataset.mode; state.listPage=1; render(); pushHist(); });
  const body=$('#exploreBody');
  if(state.exploreMode==='diagnosis') renderExploreDiagnosis(body);
  else renderExploreSearch(body);
}
function renderExploreDiagnosis(body){
  if(!state.openDiagnosisId || !diagnoses.some(d=>d.id===state.openDiagnosisId)){
    body.innerHTML = diagnoses.length? `<div class="diag-grid">${diagnoses.map((d,i)=>`
      <div class="card diagcard" data-diag="${d.id}">
        <div class="tiny muted">${esc(fmtDate(d.date))} ${i===0?'<span class="latest">最新</span>':''}</div>
        <div class="type-name">${esc(d.result.typeName)}</div>
        <div class="code">${esc(d.result.code)}</div>
        <div>${d.result.topTags.slice(0,4).map(t=>`<span class="matchtag">${esc(t)}</span>`).join('')}</div>
        ${d.recommendations?.length?`<div class="thumbs">${d.recommendations.slice(0,4).filter(w=>w.cover).map(w=>`<img src="${esc(w.cover)}" alt="">`).join('')}</div>`:''}
        <div class="count">おすすめ ${d.recommendations?.length||0}件</div>
      </div>`).join('')}</div>`
      : '<p class="muted">まだ診断がありません。診断タブから始めてください。</p>';
    body.querySelectorAll('[data-diag]').forEach(el=>el.onclick=()=>openDiagnosisWorks(el.dataset.diag));
    return;
  }
  const d=diagnoses.find(x=>x.id===state.openDiagnosisId);
  body.innerHTML=`<button class="back-link" id="backCards">← 探す（診断カード一覧）</button>
    <div class="row" style="margin-top:14px"><h2 style="margin:0;font-size:30px"><span class="dot"></span>${esc(d.result.typeName)}</h2>
    <span class="spacer"></span><button class="chip small" id="seeResult">結果を見る</button></div>
    <div>${d.result.topTags.slice(0,8).map(t=>`<button type="button" class="chip small genre" data-toptag="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><button class="btn purple" id="research">再検索</button></div>
    ${listControlsHtml()}<div id="works"></div>`;
  $('#backCards').onclick=()=>{ state.openDiagnosisId=null; render(); pushHist(); };
  $('#seeResult').onclick=()=>setTab('records');
  body.querySelectorAll('[data-toptag]').forEach(b=>b.onclick=()=>{
    state.exploreMode='search'; state.genreSelected=[b.dataset.toptag]; render(); runManualSearch(b.dataset.toptag); });
  $('#research').onclick=()=>{ d.recommendations=[]; persistAll(); loadRecommendations(d.id); };
  bindListControls(body);
  renderWorks($('#works'), currentWorksKey==='diag:'+d.id?currentWorks:(d.recommendations||[]),
    {appendable:true,onAppend:()=>appendRecommendations(d)});
}
async function appendRecommendations(d){
  if(loading||!apiBase()) return; loading=true;
  try{
    const page=1+Math.ceil((d.recommendations?.length||0)/24);
    const q=d.result.topTags.slice(0,3).join(' ')||'純愛';
    const {works,exhausted}=await fetchWorks({q,page,mode:'recommend',ng:d.quiz?.ng||[],aiPref:d.quiz?.aiPref||'any'});
    const known=new Set((d.recommendations||[]).map(w=>w.id));
    const add=works.filter(w=>!known.has(w.id));
    d.recommendations=[...(d.recommendations||[]),...add]; currentWorks=d.recommendations;
    if(exhausted||!add.length) notice='候補はここまでです';
    persistAll();
  }catch{ notice='追加検索に失敗しました'; }
  loading=false; render();
}
function savedHtml(kind){
  const list=savedSearches.filter(s=>s.kind===kind);
  if(!list.length) return '';
  return `<h2>保存済み</h2>${list.map(s=>{
    const idx=savedSearches.indexOf(s);
    return `<div class="card"><div class="row"><button class="btn purple" data-run="${s.id}">${esc(s.name)}</button>
    <span class="spacer"></span>
    <button class="ghost" data-up="${idx}">↑</button><button class="ghost" data-down="${idx}">↓</button>
    <button class="ghost" data-rename="${s.id}">名前</button><button class="ghost" data-del="${s.id}">削除</button></div>
    <div class="tagline">${esc(kind==='search'?s.query:(s.genres||[]).join(' / '))}</div></div>`;
  }).join('')}`;
}
function bindSaved(body,kind,run){
  body.querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>run(savedSearches.find(s=>s.id===b.dataset.run)));
  body.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{ savedSearches=moveItem(savedSearches,Number(b.dataset.up),-1); persistAll(); render(); });
  body.querySelectorAll('[data-down]').forEach(b=>b.onclick=()=>{ savedSearches=moveItem(savedSearches,Number(b.dataset.down),1); persistAll(); render(); });
  body.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{ savedSearches=savedSearches.filter(s=>s.id!==b.dataset.del); persistAll(); render(); });
  body.querySelectorAll('[data-rename]').forEach(b=>b.onclick=()=>{
    const s=savedSearches.find(x=>x.id===b.dataset.rename); const name=prompt('名前',s.name);
    if(name){ s.name=name; persistAll(); render(); } });
}
function renderExploreSearch(body){
  body.innerHTML=`<form class="searchrow" id="searchForm">
      <input id="searchInput" placeholder="タイトル・作者・タグ" value="${esc(state.searchQuery)}" autocomplete="off">
      <button class="btn purple" type="submit" style="margin:0">検索</button>
      ${state.searchQuery?'<button class="btn" type="button" id="searchClear" style="margin:0">×</button>':''}</form>
    <details ${state.genreSelected.length?'open':''}><summary>ジャンルで選ぶ${state.genreSelected.length?`（${state.genreSelected.length}個選択中）`:''}</summary>
    <div class="muted small">最大6つまで。選んだジャンル＋検索語で探します</div>
    ${Object.entries(TAG_GROUPS).map(([g,tags])=>`<h2>${esc(g)}</h2><div>${tags.map(t=>`<button type="button" class="chip genre ${state.genreSelected.includes(t)?'on':''}" data-genre="${esc(t)}">${esc(t)}</button>`).join('')}</div>`).join('')}
    <div class="row" style="margin:16px 0"><button class="btn green" id="genreGo" type="button" style="flex:1;min-height:48px">このジャンルで探す</button>
    <button class="btn" id="genreSave" type="button">保存</button>
    <button class="btn" id="genreClear" type="button">選択を消す</button></div></details>
    <div class="row" style="margin:12px 0"><button class="chip small" id="searchSave" style="color:var(--purple)">条件を保存</button>
    <span class="small muted">診断と関係なく網羅検索。地雷フィルターなし</span></div>
    ${savedHtml('search')}${savedHtml('genre')}${listControlsHtml()}<div id="works"></div>`;
  const run=()=>runManualSearch([$('#searchInput').value.trim(),...state.genreSelected].filter(Boolean).join(' '));
  $('#searchForm').onsubmit=e=>{ e.preventDefault(); run(); };
  body.querySelectorAll('[data-genre]').forEach(b=>b.onclick=()=>{ const t=b.dataset.genre;
    if(state.genreSelected.includes(t)) state.genreSelected=state.genreSelected.filter(x=>x!==t);
    else if(state.genreSelected.length<6) state.genreSelected.push(t); else return toast('最大6つまでです');
    render(); });
  $('#genreGo').onclick=run;
  $('#genreClear').onclick=()=>{ state.genreSelected=[]; render(); };
  $('#genreSave').onclick=()=>{
    if(!state.genreSelected.length) return toast('ジャンルを選んでください');
    savedSearches.push({id:uid(),kind:'genre',name:state.genreSelected.join('・'),genres:[...state.genreSelected]});
    persistAll(); render(); toast('保存しました'); };
  const clear=$('#searchClear'); if(clear) clear.onclick=()=>{ state.searchQuery=''; currentWorks=[]; currentWorksKey=''; notice=''; render(); };
  $('#searchSave').onclick=()=>{
    const q=[ $('#searchInput').value.trim(),...state.genreSelected].filter(Boolean).join(' ');
    if(!q) return toast('検索語を入れてください');
    savedSearches.push({id:uid(),kind:'search',name:q,query:q}); persistAll(); render(); toast('保存しました'); };
  bindSaved(body,'search',s=>runManualSearch(s.query));
  bindSaved(body,'genre',s=>{ state.genreSelected=[...(s.genres||[])]; render(); runManualSearch(state.genreSelected.join(' ')); });
  bindListControls(body);
  renderWorks($('#works'), currentWorksKey.startsWith('manual:')?currentWorks:[], {appendable:true,onAppend:appendManual});
}
async function runManualSearch(q){
  if(!q) return;
  state.searchQuery=q; state.searchPage=1; state.listPage=1;
  currentWorksKey='manual:'+q;
  if(!apiBase()){ currentWorks=[]; notice='検索APIが未設定です'; render(); return; }
  loading=true; notice=''; render();
  try{ const {works,exhausted}=await fetchWorks({q,page:1,mode:'manual'});
    currentWorks=works; if(exhausted) notice='候補はここまでです';
  }catch{ notice='検索に失敗しました'; currentWorks=[]; }
  loading=false; render(); pushHist();
}
async function appendManual(){
  if(loading||!apiBase()||!state.searchQuery) return; loading=true;
  try{ state.searchPage++;
    const {works,exhausted}=await fetchWorks({q:state.searchQuery,page:state.searchPage,mode:'manual'});
    const known=new Set(currentWorks.map(w=>w.id));
    const add=works.filter(w=>!known.has(w.id));
    currentWorks=[...currentWorks,...add];
    if(exhausted||!add.length) notice='候補はここまでです';
  }catch{ notice='追加検索に失敗しました'; }
  loading=false; render();
}
function listControlsHtml(){
  return `<div class="tabs wtypes">${WORK_TYPES.map(([v,l])=>`<button type="button" data-wtype="${v}" class="${state.workType===v?'on':''}">${l}</button>`).join('')}</div>
  <div class="controls"><label class="small muted">並び替え <select id="sortSel">
    ${[['relevance','合う順'],['popular','人気（販売数）'],['new','新しい順'],['old','古い順'],['rating','評価'],['priceAsc','価格が安い'],['priceDesc','価格が高い']]
      .map(([v,l])=>`<option value="${v}" ${state.sort===v?'selected':''}>${l}</option>`).join('')}</select></label>
    <label class="small muted">表示 <select id="perSel">${[12,24,48,100].map(n=>
      `<option ${state.perPage===n?'selected':''}>${n}</option>`).join('')}</select></label></div>`;
}
function bindListControls(body){
  body.querySelectorAll('[data-wtype]').forEach(b=>b.onclick=()=>{
    state.workType=b.dataset.wtype; state.listPage=1; notice='';
    const d=diagnoses.find(x=>x.id===state.openDiagnosisId);
    render();
    if(state.tab==='explore'&&state.exploreMode==='diagnosis'&&d){ d.recommendations=[]; persistAll(); loadRecommendations(d.id); }
    else if(state.tab==='explore'&&state.searchQuery) runManualSearch(state.searchQuery);
  });
  const s=body.querySelector('#sortSel'), p=body.querySelector('#perSel');
  if(s) s.onchange=()=>{ state.sort=s.value; render(); };
  if(p) p.onchange=()=>{ state.perPage=Number(p.value); state.listPage=1; render(); };
}

// ---------- work cards ----------
function workCard(w){
  const inRead=shelf.readLater.some(x=>x.id===w.id), inFav=shelf.favorites.some(x=>x.id===w.id);
  const typeLabel=(WORK_TYPES.find(([v])=>v===workTypeOf(w))||[])[1]||'';
  const d=diagnoses.find(x=>x.id===state.openDiagnosisId);
  const want=d?.result.topTags||[];
  const matched=(w.tags||[]).filter(t=>want.includes(t));
  const shown=(matched.length?matched:(w.tags||[])).slice(0,4);
  return `<article class="work" data-id="${esc(w.id)}">
    <span class="swipe-hint l">苦手</span><span class="swipe-hint r">後で読む</span>
    <div class="work-top">
    ${w.cover?`<img class="cover" src="${esc(w.cover)}" alt="" loading="lazy">`:'<div class="cover"></div>'}
    <div class="body"><h3>${esc(w.title)}</h3>
      ${w.price!=null?`<div class="price">¥${esc(w.price)}</div>`:''}
      <div>${shown.map(t=>`<span class="matchtag">${esc(t)}</span>`).join('')}</div>
    </div></div>
      <div class="ops">
        <button class="op-read ${inRead?'done':''}" data-op="read">${inRead?'✓ 後で読む':'後で読む'}</button>
        <button class="op-dislike" data-op="dislike">× 苦手</button>
        <button class="op-fav ${inFav?'done':''}" data-op="fav">${inFav?'✓ お気に入り':'お気に入り'}</button>
        <button class="op-trial" data-op="trial">試し読み</button>
        ${w.url?`<a class="op-official" href="${esc(w.url)}" target="_blank" rel="noopener">公式ページ</a>`:''}
        <a class="op-search" href="https://www.bing.com/search?q=${encodeURIComponent(w.title+' エロ')}" target="_blank" rel="noopener">検索</a>
      </div>
      <details><summary>詳細</summary>
        <div style="margin-top:10px">${w.source?`<span class="badge">${esc(w.source)}</span>`:''}<span class="badge">${esc(typeLabel)}</span>${w.ai?'<span class="badge ai">AI生成</span>':(w.aiKnown?'<span class="badge">AI表記なし</span>':'')}</div>
        <p class="small">${esc(w.description||'')}</p>
        <div class="tagline">${esc([w.author,w.releaseDate,w.sales?`販売 ${w.sales}`:'',w.rating?`評価 ${w.rating}`:''].filter(Boolean).join(' ・ '))}</div>
        <div class="tagline">${esc((w.tags||[]).join(' / '))}</div>
        ${w.author?`<button class="btn" data-author="${esc(w.author)}" style="margin-top:10px">この作者の作品だけ</button>`:''}</details>
      </article>`;
}
function renderWorks(el, works, {appendable=false,onAppend=null}={}){
  if(!el) return;
  let pool=filterByType(works,state.workType);
  if(state.sort==='relevance'){ const d=diagnoses.find(x=>x.id===state.openDiagnosisId);
    const want=[...(d?.result.topTags||[]),...state.genreSelected,...(state.searchQuery||'').split(/\s+/)].filter(Boolean);
    pool=[...pool].sort((a,b)=>{ const sc=w=>want.reduce((n,t)=>n+(((w.tags||[]).join(' ')+w.title+(w.description||'')).includes(t)?1:0),0);
      return sc(b)-sc(a)||(b.sales||0)-(a.sales||0); }); }
  const sorted=sortWorks(pool,state.sort);
  const pages=Math.max(1,Math.ceil(sorted.length/state.perPage));
  if(state.listPage>pages) state.listPage=pages;
  const slice=sorted.slice((state.listPage-1)*state.perPage,state.listPage*state.perPage);
  el.innerHTML=`${loading?'<p class="muted">探しています…</p>':''}
    ${notice?`<p class="muted small">${esc(notice)}</p>`:''}
    <p class="muted small">${sorted.length}件</p>
    <div class="works">${slice.map(workCard).join('')||'<p class="muted">作品がありません</p>'}</div>
    <div class="pager"><button class="btn" id="pgPrev" ${state.listPage<=1?'disabled':''}>← 前</button>
    <span class="small">${state.listPage}/${pages}ページ 全${sorted.length}件</span>
    <button class="btn next" id="pgNext" ${state.listPage>=pages?'disabled':''}>次 →</button></div>`;
  const prev=el.querySelector('#pgPrev'), next=el.querySelector('#pgNext');
  if(prev) prev.onclick=()=>{ state.listPage--; render(); scrollTo(0,0); };
  if(next) next.onclick=()=>{
    state.listPage++;
    if(appendable && state.listPage>=pages && onAppend) onAppend();
    render(); scrollTo(0,0);
  };
  if(appendable && onAppend && sorted.length && state.listPage>=pages && !loading && !notice) onAppend();
  el.querySelectorAll('.work').forEach(card=>{
    const w=sorted.find(x=>String(x.id)===card.dataset.id); if(!w) return;
    card.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>workOp(w,b.dataset.op));
    const ab=card.querySelector('[data-author]');
    if(ab) ab.onclick=()=>{ state.tab='explore'; state.exploreMode='search'; render(); runManualSearch(w.author); };
    attachGestures(card,w);
  });
}
function saveToShelf(w,kind){
  const list=kind==='fav'?shelf.favorites:shelf.readLater;
  if(!list.some(x=>x.id===w.id)) list.unshift(w);
  persistAll();
  toast(kind==='fav'?'お気に入りに入れました':'後で読むに入れました',()=>{ state.shelfTab=kind; setTab('shelf'); });
  render();
}
function workOp(w,op){
  if(op==='read') saveToShelf(w,'read');
  else if(op==='fav') saveToShelf(w,'fav');
  else if(op==='trial') openTrial(w);
  else if(op==='dislike') openDislike(w);
}
function openDislike(w){
  const reasons=['絵柄が好きじゃない','話が合わない','キャラが合わない',...(w.tags||[]).slice(0,8)];
  openModal(`<h2 style="margin-top:0">どこが苦手？</h2><div>${reasons.map(r=>
    `<button type="button" class="chip" data-reason="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <div style="margin-top:16px"><button class="btn wide" id="dislikeGo" style="background:var(--grayfill);color:#fff">代わりを探す</button>
    <button class="btn wide" id="modalClose" style="margin-top:8px">閉じる</button></div>`);
  const chosen=new Set();
  document.querySelectorAll('[data-reason]').forEach(b=>b.onclick=()=>{
    b.classList.toggle('on'); chosen.has(b.dataset.reason)?chosen.delete(b.dataset.reason):chosen.add(b.dataset.reason); });
  $('#modalClose').onclick=closeModal;
  $('#dislikeGo').onclick=async()=>{
    feedback.dislikedIds.push(w.id);
    for(const r of chosen) if((w.tags||[]).includes(r) && !feedback.dislikedTags.includes(r)) feedback.dislikedTags.push(r);
    currentWorks=currentWorks.filter(x=>x.id!==w.id);
    shelf.readLater=shelf.readLater.filter(x=>x.id!==w.id);
    shelf.favorites=shelf.favorites.filter(x=>x.id!==w.id);
    const d=diagnoses.find(x=>x.id===state.openDiagnosisId);
    if(d?.recommendations) d.recommendations=d.recommendations.filter(x=>x.id!==w.id);
    persistAll(); closeModal(); render();
    toast('代わりを探しています');
    if(state.tab==='explore'&&state.exploreMode==='diagnosis'&&d) await appendRecommendations(d);
    else if(state.tab==='explore') await appendManual();
    toast('代わりが見つかりました');
  };
}
async function openTrial(w){
  if(w.samples?.length){
    openModal(`<div class="small" style="color:var(--teal);font-weight:700">試し読み</div>
      <h2 style="margin:6px 0 12px">${esc(w.title)}</h2>
      ${w.samples.map(s=>`<img class="sample" src="${esc(s)}" alt="">`).join('')}
      ${w.url?`<a class="btn primary wide" href="${esc(w.url)}" target="_blank" rel="noopener">公式ページ</a>`:''}
      <button class="btn wide" id="modalClose" style="margin-top:8px">閉じる</button>`,true);
  }else if(apiBase()&&w.url){
    openModal('<p class="muted">サンプルを確認しています…</p>',true);
    try{ const data=await api('/detail?url='+encodeURIComponent(w.url));
      if(data.samples?.length){ w.samples=data.samples; return openTrial(w); }
    }catch{}
    openModal(`<p>公式サンプルなし</p><button class="btn wide" id="modalClose">閉じる</button>`,true);
  }else{
    openModal(`<p>公式サンプルなし</p><button class="btn wide" id="modalClose">閉じる</button>`,true);
  }
  const c=$('#modalClose'); if(c) c.onclick=closeModal;
}
function openModal(html,center){ const m=$('#modal');
  m.innerHTML=`<div class="sheet ${center?'center':''}">${html}</div>`; m.hidden=false;
  m.onclick=e=>{ if(e.target===m) closeModal(); }; }
function closeModal(){ $('#modal').hidden=true; $('#modal').innerHTML=''; }

// swipe / double-tap / long-press frame throw
function attachGestures(card,w){
  let sx=0,sy=0,dx=0,dy=0,dir=null,longTimer=null,lifted=false,lastTap=0,active=false;
  const hintL=card.querySelector('.swipe-hint.l'), hintR=card.querySelector('.swipe-hint.r');
  card.addEventListener('pointerdown',e=>{
    if(e.target.closest('button,a,summary')) return;
    active=true; sx=e.clientX; sy=e.clientY; dx=dy=0; dir=null; lifted=false;
    longTimer=setTimeout(()=>{ lifted=true; $('#frameHint').classList.add('show');
      card.style.transform='scale(1.02)'; },450);
  });
  card.addEventListener('pointermove',e=>{
    if(!active) return;
    dx=e.clientX-sx; dy=e.clientY-sy;
    if(!dir && Math.hypot(dx,dy)>12) dir=Math.abs(dx)>Math.abs(dy)?'h':'v';
    if(dir==='h'&&!lifted){ clearTimeout(longTimer);
      card.style.transform=`translateX(${dx}px) rotate(${dx/40}deg)`;
      if(hintL) hintL.style.opacity=dx<-20?1:0;
      if(hintR) hintR.style.opacity=dx>20?1:0; }
    if(lifted) card.style.transform=`translate(${dx}px,${dy}px) scale(1.02)`;
  });
  const end=e=>{
    if(!active) return; active=false;
    clearTimeout(longTimer); $('#frameHint').classList.remove('show');
    card.style.transform='';
    if(hintL) hintL.style.opacity=0; if(hintR) hintR.style.opacity=0;
    const edge=44, x=e.clientX, y=e.clientY;
    if(lifted && (x<edge||y<edge||x>innerWidth-edge||y>innerHeight-edge)){
      open('https://www.bing.com/search?q='+encodeURIComponent(w.title+' エロ'),'_blank'); return;
    }
    if(dir==='h'&&Math.abs(dx)>42){ dx<0?openDislike(w):saveToShelf(w,'read'); }
    else if(Math.hypot(dx,dy)<10){
      const now=Date.now();
      if(now-lastTap<320) saveToShelf(w,'fav');
      lastTap=now;
    }
  };
  card.addEventListener('pointerup',end);
  card.addEventListener('pointercancel',end);
}

// ---------- shelf / records / settings ----------
function renderShelf(app){
  const favTags={}; for(const w of shelf.favorites) for(const t of w.tags||[]) favTags[t]=(favTags[t]||0)+1;
  const top=Object.entries(favTags).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([t])=>t);
  const list=state.shelfTab==='fav'?shelf.favorites:shelf.readLater;
  app.innerHTML=`<h1><span class="dot" style="background:var(--gold)"></span>本棚</h1>
    <div class="tabs">
      <button data-shelf="read" class="${state.shelfTab!=='fav'?'on':''}">後で読む ${shelf.readLater.length}</button>
      <button data-shelf="fav" class="${state.shelfTab==='fav'?'on':''}">お気に入り ${shelf.favorites.length}</button>
    </div>
    <details><summary>絞り込み</summary>
      <div class="searchrow"><input id="shelfQ" placeholder="ワード検索"></div>
      ${listControlsHtml()}
    </details>
    ${state.shelfTab==='fav'&&top.length?`<details><summary>好み分析</summary>
      <p class="tagline">${esc(top.join(' / '))}</p></details>`:''}
    ${feedback.dislikedTags.length?`<details><summary>好きじゃないの記録</summary>
      <p class="tagline">${esc(feedback.dislikedTags.join(' / '))}</p></details>`:''}
    <div id="shelfList" style="margin-top:16px"></div>`;
  app.querySelectorAll('[data-shelf]').forEach(b=>b.onclick=()=>{
    state.shelfTab=b.dataset.shelf; state.listPage=1; render(); });
  bindListControls(app);
  const draw=q=>{
    const f=list.filter(w=>!q||(w.title+' '+(w.tags||[]).join(' ')).includes(q));
    renderWorks($('#shelfList'),f);
  };
  draw('');
  const sq=$('#shelfQ'); if(sq) sq.oninput=e=>draw(e.target.value.trim());
}
function renderRecords(app){
  const open=diagnoses.find(d=>d.id===state.openDiagnosisId);
  if(open && state.recordDetail){
    app.innerHTML=`<button class="back-link" id="backRecords">← 記録</button>
      <div style="margin-top:16px">${resultHtml(open)}</div>
      <div class="rec-ops">
        <button class="chip small" id="recFav" style="color:var(--gold)">${open.favorite?'✓ お気に入り':'お気に入り'}</button>
        <button class="chip small" id="recRedo" style="color:var(--pink)">やり直す</button>
        <button class="chip small" id="recDel">削除</button>
      </div>
      <h2>メモ</h2>
      <textarea id="recMemo" rows="3" placeholder="メモ">${esc(open.memo||'')}</textarea>
      <button class="btn primary" id="memoSave" style="margin-top:10px">メモを保存</button>`;
    $('#backRecords').onclick=()=>{ state.recordDetail=false; render(); pushHist(); };
    $('#resultWorks').onclick=()=>openDiagnosisWorks(open.id);
    $('#recRedo').onclick=()=>startQuiz(open.mode,{...JSON.parse(JSON.stringify(open.quiz)),phase:0});
    $('#recFav').onclick=()=>{ open.favorite=!open.favorite; persistAll(); render(); };
    $('#recDel').onclick=()=>{
      if(!confirm('この記録を削除しますか？')) return;
      diagnoses=diagnoses.filter(d=>d.id!==open.id);
      state.openDiagnosisId=null; state.recordDetail=false; persistAll(); render(); };
    $('#memoSave').onclick=()=>{ open.memo=$('#recMemo').value; persistAll(); toast('メモを保存しました'); };
    return;
  }
  app.innerHTML=`<h1><span class="dot" style="background:var(--green)"></span>記録</h1>
    <details><summary>絞り込み</summary>
      <div class="searchrow"><input id="recQ" placeholder="タイプ・タグで検索"></div>
    </details>
    <div id="recList" class="rec-list" style="margin-top:16px"></div>`;
  const draw=q=>{
    $('#recList').innerHTML=diagnoses.filter(d=>!q||(d.result.typeName+d.result.topTags.join('')).includes(q))
      .map(d=>`<div class="card rec-card" data-rec="${d.id}">
        <div class="tiny muted">${esc(fmtDate(d.date))}${d.favorite?' ・ <span style="color:var(--gold)">お気に入り</span>':''}</div>
        <div class="type-name">${esc(d.result.typeName)}</div>
        <div class="code">${esc(d.result.code)}</div>
        <div class="tagline">${esc(d.result.topTags.slice(0,5).join(' / '))}</div>
        <div class="rec-ops">
          <button class="chip small" data-recfav="${d.id}" style="color:var(--gold)">${d.favorite?'✓ お気に入り':'お気に入り'}</button>
          <button class="chip small" data-recredo="${d.id}" style="color:var(--pink)">やり直す</button>
          <button class="chip small" data-recdel="${d.id}">削除</button>
        </div></div>`).join('')
      ||'<p class="muted">記録がありません</p>';
    app.querySelectorAll('[data-rec]').forEach(el=>el.onclick=e=>{
      if(e.target.closest('button')) return;
      state.openDiagnosisId=el.dataset.rec; state.recordDetail=true; render(); scrollTo(0,0); pushHist(); });
    app.querySelectorAll('[data-recfav]').forEach(b=>b.onclick=()=>{
      const d=diagnoses.find(x=>x.id===b.dataset.recfav); d.favorite=!d.favorite; persistAll(); render(); });
    app.querySelectorAll('[data-recredo]').forEach(b=>b.onclick=()=>{
      const d=diagnoses.find(x=>x.id===b.dataset.recredo);
      startQuiz(d.mode,{...JSON.parse(JSON.stringify(d.quiz)),phase:0}); });
    app.querySelectorAll('[data-recdel]').forEach(b=>b.onclick=()=>{
      if(!confirm('この記録を削除しますか？')) return;
      diagnoses=diagnoses.filter(d=>d.id!==b.dataset.recdel);
      if(state.openDiagnosisId===b.dataset.recdel) state.openDiagnosisId=null;
      persistAll(); render(); });
  };
  draw(''); $('#recQ').oninput=e=>draw(e.target.value.trim());
}
function openSettings(){
  openModal(`<h2 style="margin-top:0">設定</h2>
    <p class="small muted">検索は設定済みです。空欄のままで大丈夫です。変えたい時だけ入力してください。</p>
    <input id="apiInput" style="width:100%" placeholder="https://…workers.dev" value="${esc(settings.apiBase||'')}">
    <div style="margin-top:16px"><button class="btn primary" id="apiSave">保存</button>
    <button class="btn" id="apiTest">接続テスト</button>
    <button class="btn" id="modalClose">閉じる</button></div>
    <p class="small muted" id="apiMsg"></p>`,true);
  $('#modalClose').onclick=closeModal;
  $('#apiSave').onclick=()=>{ settings.apiBase=$('#apiInput').value.trim().replace(/\/$/,'');
    persistAll(); toast('保存しました'); closeModal(); render(); };
  $('#apiTest').onclick=async()=>{
    settings.apiBase=$('#apiInput').value.trim().replace(/\/$/,'');
    try{ const d=await api('/health'); $('#apiMsg').textContent='接続OK: '+JSON.stringify(d); }
    catch(e){ $('#apiMsg').textContent='接続できません: '+e.message; }
  };
}

// restore previous screen exactly
render(); pushHist();
requestAnimationFrame(()=>scrollTo(0,state.scrollY||0));
if(state.tab==='explore'&&state.exploreMode==='diagnosis'&&state.openDiagnosisId) loadRecommendations(state.openDiagnosisId);
if(state.tab==='explore'&&state.searchQuery&&apiBase()&&state.exploreMode==='search') runManualSearch(state.searchQuery);
