// Cloudflare Worker: legitimate-store search proxy.
// Endpoints: GET /health, GET /search?q=&page=&mode=manual|recommend&ng=a,b&ai=any|ok|ng
//            GET /detail?url=
// Adults only: minor/school-implying works are always excluded.
// mode=recommend additionally excludes NG (tag + description synonyms).
// mode=manual (user's own search/genre) does NOT filter NG.

const MINOR_WORDS = ['未成年','小学生','中学生','高校生','女子高生','男子高生','JK','JC','JS','ロリ','ショタ','児童','幼女','放課後','クラスメイト','同級生'];
const NG_SYNONYMS = {
  'NTR':['NTR','寝取られ','寝取り','ネトラレ','ネトラセ','彼女が他の男','妻が他の男','他の男と','別の男と'],
  '浮気・不倫':['浮気','不倫','二股','愛人'],
  'グロ・リョナ':['グロ','リョナ','流血','切断'],
  '獣系':['獣姦','獣系'],
  'ふたなり・男の娘':['ふたなり','男の娘'],
  '熟女':['熟女','おばさん'],
  '刺青':['刺青','タトゥー','淫紋'],
  '鬱・胸糞':['鬱展開','胸糞','救いなし'],
  'バッドエンド':['バッドエンド','死別'],
  '筋肉質':['筋肉質','マッチョ'],
  'BL':['ボーイズラブ','やおい'],
  '百合':['百合','ガールズラブ'],
  '近親':['近親','母と息子','姉と弟','妹と兄','父親と娘'],
  '強制':['レイプ','強姦','無理やり'],
  '複数人':['乱交','3P','4P','輪姦'],
  '悲劇':['悲劇','心中','自殺'],
};
const UA = 'Mozilla/5.0 (compatible; EromangaDiagnosis/1.0)';
const cache = new Map(); // url -> {at, body}; per-isolate, best effort
const CACHE_MS = 10*60*1000;

export function workText(w){ return [w.title,w.author,w.description,(w.tags||[]).join(' '),w.series||''].join(' '); }
export function isMinor(w){ const t=workText(w); return MINOR_WORDS.some(x=>t.includes(x)); }
export function ngHit(w, ngList){
  const t=workText(w);
  return (ngList||[]).some(ng=>(NG_SYNONYMS[ng]||[ng]).some(x=>t.includes(x)));
}
export function filterWorks(works,{mode='manual',ng=[],ai='any'}={}){
  return works.filter(w=>{
    if(isMinor(w)) return false;
    if(mode==='recommend' && ngHit(w,ng)) return false;
    if(ai==='ng' && w.ai) return false;
    return true;
  });
}
export function dlsiteType(p){
  const code=String(p.work_type||p.work_type_name||'').toUpperCase();
  if(['MNG','COMIC','漫画','マンガ'].some(x=>code.includes(x))) return 'manga';
  if(['GAM','GAME','ゲーム'].some(x=>code.includes(x))) return 'game';
  if(['SOU','VOICE','音声','ASMR'].some(x=>code.includes(x))) return 'voice';
  if(code) return 'other';
  return undefined;
}
export function dedupe(works){
  const seen=new Map();
  for(const w of works){ const k=(w.title||'').replace(/\s+/g,'').toLowerCase();
    if(k && !seen.has(k)) seen.set(k,w); }
  return [...seen.values()];
}

async function fetchText(url, fetchFn){
  const hit=cache.get(url);
  if(hit && Date.now()-hit.at<CACHE_MS) return hit.body;
  const r=await fetchFn(url,{headers:{'User-Agent':UA,'Accept-Language':'ja'}});
  if(!r.ok) throw new Error('upstream '+r.status);
  const body=await r.text();
  cache.set(url,{at:Date.now(),body});
  return body;
}
const stripTags=s=>s.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"')
  .replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();

// --- DLsite ---
export function parseDlsiteIds(html){
  return [...new Set([...html.matchAll(/\b(RJ\d{6,8})\b/g)].map(m=>m[1]))];
}
export async function dlsiteDetail(id, fetchFn){
  const url=`https://www.dlsite.com/maniax/product/info/ajax?product_id=${id}`;
  const body=await fetchText(url,fetchFn);
  let j; try{ j=JSON.parse(body); }catch{ return null; }
  const p=j[id]||Object.values(j)[0]; if(!p) return null;
  const tags=[...(p.genres||[]).map(g=>g.name||g), ...(p.creaters?.voice_by||[]).map(c=>c.name||c)].filter(Boolean);
  const desc=stripTags(p.intro||p.description||'');
  return {
    id:'dlsite:'+id, source:'DLsite', type:dlsiteType(p),
    title:stripTags(p.work_name||p.name||id),
    author:p.maker_name||p.circle||'',
    cover:p.work_image||p.image_main?.url||'',
    description:desc, tags,
    price:p.price??null,
    releaseDate:(p.regist_date||'').slice(0,10),
    sales:p.dl_count??null, rating:p.rate_average_2dp??p.rate_average??null,
    ai:/AI生成|AIイラスト/.test(tags.join(' ')+desc),
    aiKnown:true,
    samples:(p.sample_images||[]).map(s=>s.url||s).filter(Boolean),
    url:`https://www.dlsite.com/maniax/work/=/product_id/${id}.html`,
  };
}
export async function searchDlsite(q,page,fetchFn,type='manga'){
  const wt={manga:'MNG',game:'GAM',voice:'SOU'}[type];
  const kw=encodeURIComponent(q);
  const url=`https://www.dlsite.com/maniax/fsr/=/language/jp/sex_category%5B0%5D/male/keyword/${kw}/${wt?`work_type%5B0%5D/${wt}/`:''}per_page/30/page/${page}/`;
  const html=await fetchText(url,fetchFn);
  const ids=parseDlsiteIds(html).slice(0,24);
  const works=[];
  for(const id of ids){
    try{ const w=await dlsiteDetail(id,fetchFn); if(w) works.push(w); }catch{}
  }
  return {works, exhausted:ids.length===0};
}
// --- Toranoana ---
export function parseToranoana(html){
  const works=[]; const seen=new Set();
  const re=/href="(\/tora\/ec\/app\/catalog\/detail\/\?[^"]*?ecItemCode=([^"&]+)[^"]*)"[^>]*>([\s\S]{0,400}?)<\/a>/g;
  for(const m of html.matchAll(re)){
    const code=m[2]; if(seen.has(code)) continue; seen.add(code);
    const inner=m[3];
    const img=inner.match(/<img[^>]+src="([^"]+)"/);
    const title=stripTags(inner.replace(/<img[^>]*>/g,''));
    if(!title) continue;
    works.push({ id:'toranoana:'+code, source:'とらのあな', title,
      author:'', cover:img?img[1]:'', description:'', tags:[],
      price:null, releaseDate:'', sales:null, rating:null,
      ai:false, aiKnown:false, samples:[],
      url:'https://ec.toranoana.jp'+m[1].replace(/&amp;/g,'&') });
  }
  return works;
}
export async function searchToranoana(q,page,fetchFn){
  const url=`https://ec.toranoana.jp/tora/ec/app/catalog/list?searchWord=${encodeURIComponent(q)}&page=${page}`;
  const html=await fetchText(url,fetchFn);
  const works=parseToranoana(html).slice(0,24);
  return {works, exhausted:works.length===0};
}

function json(data,status=200){
  return new Response(JSON.stringify(data),{status,headers:{
    'Content-Type':'application/json; charset=utf-8',
    'Access-Control-Allow-Origin':'*',
    'Access-Control-Allow-Methods':'GET,OPTIONS',
    'Cache-Control':'public, max-age=300',
  }});
}
export async function handleRequest(request, fetchFn=fetch){
  const url=new URL(request.url);
  if(request.method==='OPTIONS') return json({});
  if(url.pathname==='/health') return json({ok:true,service:'eromanga-search'});
  if(url.pathname==='/search'){
    const q=(url.searchParams.get('q')||'').trim();
    const page=Math.max(1,Number(url.searchParams.get('page')||1));
    const mode=url.searchParams.get('mode')==='recommend'?'recommend':'manual';
    const ng=(url.searchParams.get('ng')||'').split(',').map(s=>s.trim()).filter(Boolean);
    const ai=url.searchParams.get('ai')||'any'; const type=url.searchParams.get('type')||'manga';
    if(!q) return json({works:[],exhausted:true});
    // multi-word: search whole phrase and each word for coverage
    const queries=[q,...q.split(/\s+/).filter(w=>w.length>1&&w!==q)];
    let works=[], exhausted=true;
    for(const query of queries){
      for(const searcher of [searchDlsite,searchToranoana]){
        try{ const r=await searcher(query,page,fetchFn,type);
          works.push(...r.works); if(!r.exhausted) exhausted=false;
        }catch{ /* one store failing must not kill search */ }
      }
    }
    works=filterWorks(dedupe(works),{mode,ng,ai});
    // modern works first when dates known
    works.sort((a,b)=>(b.releaseDate||'').localeCompare(a.releaseDate||''));
    return json({works,exhausted});
  }
  if(url.pathname==='/detail'){
    const target=url.searchParams.get('url')||'';
    const m=target.match(/(RJ\d{6,8})/);
    if(m){ try{ const w=await dlsiteDetail(m[1],fetchFn);
      if(w) return json({samples:w.samples||[],work:w}); }catch{} }
    return json({samples:[]});
  }
  return json({error:'not found'},404);
}
export default { fetch:(req)=>handleRequest(req) };
