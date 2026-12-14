// Pure logic: scoring, filtering, state helpers. No DOM, no storage access.
export const AXES = [
  { id:'closeness', left:'距離感・自由', right:'密着・溺愛・独占', lc:'C', rc:'D', color:'#e08bb0' },
  { id:'taboo', left:'健全・安心', right:'背徳・タブー', lc:'S', rc:'T', color:'#b39ddb' },
  { id:'lead', left:'主導したい', right:'委ねたい・受け身', lc:'L', rc:'U', color:'#82b4c9' },
  { id:'stim', left:'甘い・癒やし', right:'刺激・羞恥・緊張', lc:'G', rc:'H', color:'#e0957a' },
  { id:'world', left:'現実・日常', right:'空想・特殊設定', lc:'R', rc:'F', color:'#6fc2b2' },
  { id:'read', left:'物語重視', right:'シチュ・実用重視', lc:'N', rc:'E', color:'#dcb96f' },
  { id:'pair', left:'複数・変化', right:'固定1対1', lc:'V', rc:'O', color:'#a87fb8' },
  { id:'ending', left:'ハッピー・明るい', right:'余韻・暗め・切ない', lc:'A', rc:'M', color:'#8fb8a2' },
];

// Each question: axis id, direction (+1 right pole when agreeing), text.
export const QUESTIONS = [
  ['closeness',1,'相手が自分だけを見てくれていると感じると、安心して惹かれる'],
  ['closeness',-1,'束縛されず、お互い自由でいる関係のほうが心地いい'],
  ['closeness',1,'嫉妬や独占欲を見せられると、愛されている実感が増す'],
  ['closeness',-1,'連絡の頻度は少なくても、信頼できていれば十分だ'],
  ['taboo',1,'秘密を共有する共犯感があると、ドキドキが増す'],
  ['taboo',-1,'後ろめたさのない、堂々とした関係のほうが気持ちいい'],
  ['taboo',1,'理性が崩れる瞬間のギャップに惹かれる'],
  ['taboo',-1,'安心できる日常の延長にある甘さが好きだ'],
  ['lead',1,'相手にリードされて身を委ねるほうが気持ちいい'],
  ['lead',-1,'自分が主導して相手を翻弄するほうが楽しい'],
  ['lead',1,'焦らされたりからかわれたりすると、余計に燃える'],
  ['lead',-1,'相手の反応を見ながら攻めるのが好きだ'],
  ['stim',1,'恥ずかしさや緊張感があるほど盛り上がる'],
  ['stim',-1,'ほっとする甘さや癒やしが一番大事だ'],
  ['stim',1,'言葉で責められると強く反応してしまう'],
  ['stim',-1,'キスや抱擁の多さで満足度が決まる'],
  ['world',1,'催眠や常識改変のような特殊設定に惹かれる'],
  ['world',-1,'同棲や職場のような現実の日常設定が刺さる'],
  ['world',1,'非日常の世界観があると没入しやすい'],
  ['world',-1,'部屋着や生活感のある描写が好きだ'],
  ['read',1,'短くても刺さるシチュエーションがあれば満足できる'],
  ['read',-1,'物語の積み重ねがあるからこそエロさが増す'],
  ['read',1,'実用性が高く、すぐ本題に入る作品が好きだ'],
  ['read',-1,'感情の変化をじっくり描く作品を読みたい'],
  ['pair',1,'固定カップルの一途さが満足度を大きく左右する'],
  ['pair',-1,'相手が変わる展開のほうが新鮮で楽しい'],
  ['pair',1,'第三者が入ると不安や不快感のほうが勝つ'],
  ['pair',-1,'複数人の関係性の変化も楽しめる'],
  ['ending',1,'切なさや余韻の残る結末に惹かれる'],
  ['ending',-1,'最後は明るく幸せに終わってほしい'],
  ['ending',1,'少し暗い影があるほうが深みを感じる'],
  ['ending',-1,'読後感はすっきり爽やかなほうがいい'],
].map(([axis,dir,text],i)=>({id:'q'+(i+1),axis,dir,text}));

export const TAG_GROUPS = {
  '物語':['純愛','イチャラブ','溺愛','背徳','秘密の恋','同棲','職場恋愛','一夜限り','セフレ','再会','幼なじみ','お隣さん'],
  '関係':['彼女','妻','お姉さん','年上女性','後輩','先輩','上司','部下','メイド','女教師（成人）','OL','人妻'],
  '性格':['清楚','真面目','一途','嫉妬深い','独占欲','ヤンデレ','依存','甘えん坊','甘サド','変態','積極的','照れ屋','母性','敬語崩れ'],
  '見た目・服装':['ロング','黒髪','茶髪','金髪','ポニーテール','ツリ目','薄い唇','細身','巨乳','むちむち','長身','脚が綺麗','部屋着','ワンピース','制服風','水着','下着'],
  '展開・感情':['言葉責め','羞恥','焦らし','寸止め','からかい','委ねる','リードする','見せつけ','快楽堕ち','堕落','執着','嫉妬','束縛','清純が乱れる'],
  'プレイ':['キス多め','フェラ','パイズリ','中出し','騎乗位','だいしゅきホールド','支配される','支配する','拘束','調教'],
  '特殊設定':['催眠','常識改変','時間停止','夢','異世界','ファンタジー','SF','サキュバス'],
  '雰囲気':['甘々','癒やし','日常','固定カップル','1対1','ハッピーエンド','切ない','コメディ','シリアス'],
};
export const NG_TAGS = ['NTR','浮気・不倫','グロ・リョナ','獣系','ふたなり・男の娘','熟女','刺青','鬱・胸糞','バッドエンド','筋肉質','BL','百合','近親','強制','複数人','悲劇'];

// Synonyms used to catch NG content even when the tag itself is absent.
export const NG_SYNONYMS = {
  'NTR':['NTR','寝取られ','寝取り','ネトラレ','ネトラセ','彼女が他の男','妻が他の男','人妻が他の男','他の男と','別の男と','男友達と関係'],
  '浮気・不倫':['浮気','不倫','浮気相手','不倫相手','二股','愛人'],
  'グロ・リョナ':['グロ','リョナ','流血','切断','拷問'],
  '獣系':['獣姦','獣系','犬と','馬と'],
  'ふたなり・男の娘':['ふたなり','男の娘','女装少年'],
  '熟女':['熟女','おばさん','中年女性'],
  '刺青':['刺青','タトゥー','淫紋'],
  '鬱・胸糞':['鬱展開','胸糞','救いなし','絶望'],
  'バッドエンド':['バッドエンド','悲劇的結末','死別'],
  '筋肉質':['筋肉質','マッチョ','ボディビル'],
  'BL':['BL','ボーイズラブ','やおい'],
  '百合':['百合','ガールズラブ'],
  '近親':['近親','母と息子','姉と弟','妹と兄','父親と娘','家族相姦'],
  '強制':['レイプ','強姦','無理やり','脅迫して'],
  '複数人':['乱交','複数プレイ','3P','4P','輪姦'],
  '悲劇':['悲劇','心中','自殺'],
};
// Always excluded everywhere (adults only).
export const MINOR_WORDS = ['未成年','小学生','中学生','高校生','女子高生','男子高生','JK','JC','JS','ロリ','ショタ','児童','幼女','幼い少女','学校の制服','放課後','部活の後輩','クラスメイト','同級生'];

export function workText(w){
  return [w.title,w.author,w.description,(w.tags||[]).join(' '),w.series||''].join(' ');
}
export function containsAny(text, words){ return words.some(x=>x && text.includes(x)); }
export function isMinorWork(w){ return containsAny(workText(w), MINOR_WORDS); }
export function ngHits(w, ngList){
  const text = workText(w); const hits=[];
  for(const ng of ngList||[]){
    const words = NG_SYNONYMS[ng] || [ng];
    if(containsAny(text, words)) hits.push(ng);
  }
  return hits;
}
// mode: 'recommend' applies NG; 'manual' does not. Minors always excluded.
export function filterWorks(works, {mode='recommend', ng=[], aiPref='any', dislikedTags=[]}={}){
  return (works||[]).filter(w=>{
    if(isMinorWork(w)) return false;
    if(mode==='recommend' && ngHits(w,ng).length) return false;
    if(mode==='recommend' && dislikedTags.length && containsAny(workText(w), dislikedTags)) return false;
    if(aiPref==='ng' && w.ai) return false;
    if(aiPref==='ok' && w.ai===false && w.aiKnown) { /* keep: OK means allowed, not required */ }
    return true;
  });
}

export function scoreDiagnosis(answers, selectedTags=[]){
  // answers: {qid: -2..2} right = agree
  const sums={}, counts={};
  for(const q of QUESTIONS){
    const a = answers?.[q.id]; if(a==null) continue;
    sums[q.axis]=(sums[q.axis]||0)+a*q.dir; counts[q.axis]=(counts[q.axis]||0)+1;
  }
  const axes = AXES.map(ax=>{
    const max = (counts[ax.id]||0)*2;
    const pct = max? Math.round(((sums[ax.id]||0)/max*0.5+0.5)*100) : 50;
    return {...ax, pct, pole: pct>=50? ax.right: ax.left, code: pct>=50? ax.rc: ax.lc};
  });
  const code = axes.map(a=>a.code).join('');
  const strong = [...axes].sort((a,b)=>Math.abs(b.pct-50)-Math.abs(a.pct-50))[0];
  const typeName = `${strong.pole.split('・')[0]}・${axes[6].pole}・${axes[2].pct>=50?'委ね型':'主導型'}タイプ`;
  const tagScore={};
  for(const t of selectedTags) tagScore[t]=(tagScore[t]||0)+3;
  // axis-derived tag hints
  const hints={closeness:['独占欲','溺愛','束縛'],taboo:['背徳','秘密の恋'],lead:['委ねる','焦らし'],stim:['羞恥','言葉責め'],world:['催眠','常識改変'],read:['純愛'],pair:['固定カップル','1対1'],ending:['切ない']};
  for(const ax of axes) if(ax.pct>=60) for(const t of hints[ax.id]||[]) tagScore[t]=(tagScore[t]||0)+Math.round((ax.pct-50)/10);
  const topTags = Object.entries(tagScore).sort((a,b)=>b[1]-a[1]).map(([t])=>t);
  const hypothesis = `核は「${strong.pole}」。${axes[6].pct>=50?'固定の相手に選ばれている安心感':'関係の変化'}が満足度を左右し、${axes[3].pct>=50?'羞恥や緊張がスイッチになる':'甘さと癒やしが土台になる'}タイプ。`;
  return {axes, code, typeName, topTags, hypothesis};
}

export function dedupeWorks(works){
  const seen=new Map();
  for(const w of works||[]){
    const key=(w.title||'').replace(/\s+/g,'').toLowerCase();
    if(!key) continue;
    if(!seen.has(key)) seen.set(key,w);
    else { const prev=seen.get(key); prev.sources=[...(prev.sources||[prev.source]), w.source].filter(Boolean); }
  }
  return [...seen.values()];
}
export function sortWorks(works, key){
  const arr=[...works];
  const num=v=>typeof v==='number'?v:-1;
  switch(key){
    case 'relevance': return arr; case 'new': return arr.sort((a,b)=>(b.releaseDate||'').localeCompare(a.releaseDate||''));
    case 'old': return arr.sort((a,b)=>(a.releaseDate||'9999').localeCompare(b.releaseDate||'9999'));
    case 'popular': return arr.sort((a,b)=>num(b.sales)-num(a.sales));
    case 'rating': return arr.sort((a,b)=>num(b.rating)-num(a.rating));
    case 'priceAsc': return arr.sort((a,b)=>num(a.price)-num(b.price));
    case 'priceDesc': return arr.sort((a,b)=>num(b.price)-num(a.price));
    default: return arr;
  }
}
// Saved-search list editing helpers (pure, tested)
export function moveItem(list, index, delta){
  const arr=[...list]; const j=index+delta;
  if(index<0||index>=arr.length||j<0||j>=arr.length) return arr;
  [arr[index],arr[j]]=[arr[j],arr[index]]; return arr;
}
export const DEFAULT_STATE = {
  tab:'home', exploreMode:'diagnosis', openDiagnosisId:null,
  searchQuery:'', searchPage:1, genreSelected:[], listPage:1, scrollY:0,
  quiz:{mode:'full', phase:0, answers:{}, tags:[], ng:[], aiPref:'any', intensity:{}},
  sort:'relevance', perPage:12, workType:'manga', homeMode:'full', ageOk:false, shelfTab:'read', quizStarted:false, recordDetail:false,
};
export function mergeState(saved){
  if(!saved || typeof saved!=='object') return structuredClone(DEFAULT_STATE);
  const s={...structuredClone(DEFAULT_STATE), ...saved};
  s.quiz={...structuredClone(DEFAULT_STATE.quiz), ...(saved.quiz||{})};
  return s;
}

// Work type separation: manga / game / voice(ASMR) / other
export const WORK_TYPES=[['manga','漫画'],['game','ゲーム'],['voice','ASMR・音声'],['other','その他'],['all','全部']];
export function workTypeOf(w){
  if(w?.type && ['manga','game','voice','other'].includes(w.type)) return w.type;
  const t=[w?.title,w?.description,(w?.tags||[]).join(' ')].join(' ');
  if(/ASMR|音声作品|ボイス作品|耳かき|囁きボイス|バイノーラル|ボイスコミック|ボイスドラマ|音声特典|CV\./.test(t)) return 'voice';
  if(/ゲーム|RPG|アドベンチャー|シミュレーション|アクション|パズル|ノベルゲーム|体験版|SLG|シミュレーションゲーム|育成ゲーム|経営ゲーム|アプリで/.test(t)) return 'game';
  if(/動画|アニメーション|CG集|イラスト集|写真集|アップデートパッチ|修正パッチ|パッチ|素材集|設定資料集/.test(t)) return 'other';
  return 'manga';
}
export function filterByType(works,type){
  if(!type||type==='all') return works||[];
  return (works||[]).filter(w=>workTypeOf(w)===type);
}
