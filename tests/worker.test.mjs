import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest, parseDlsiteIds, parseToranoana } from '../worker/src/index.js';

const detail = {
  RJ123456: { work_name:'同棲お姉さん', maker_name:'サークル', price:550,
    regist_date:'2026-01-01', dl_count:100, rate_average_2dp:4.8,
    genres:[{name:'同棲'},{name:'お姉さん'}], intro:'年上彼女と同棲する甘い話',
    work_image:'https://example.com/c.jpg', sample_images:[{url:'https://example.com/s1.jpg'}] },
  RJ654321: { work_name:'秘密の関係', maker_name:'サークル2', price:440,
    regist_date:'2026-02-01', genres:[{name:'純愛'}],
    intro:'彼女が他の男と関係を持つ話' },
};
function mockFetch(url){
  const u=String(url);
  let body='';
  if(u.includes('product/info/ajax')){
    const id=u.match(/RJ\d+/)[0]; body=JSON.stringify({[id]:detail[id]});
  } else if(u.includes('dlsite.com')) body='<a href="/work/RJ123456.html">a</a><a href="/work/RJ654321.html">b</a>';
  else if(u.includes('toranoana')) body='<a href="/tora/ec/app/catalog/detail/?ecItemCode=040001">とらの作品</a>';
  return Promise.resolve({ ok:true, status:200, text:async()=>body });
}
test('parsers', () => {
  assert.deepEqual(parseDlsiteIds('x RJ123456 y RJ123456 z RJ999999'), ['RJ123456','RJ999999']);
  const t=parseToranoana('<a href="/tora/ec/app/catalog/detail/?ecItemCode=1">題名</a>');
  assert.equal(t[0].title,'題名');
});
test('health', async () => {
  const r=await handleRequest(new Request('https://x/health'), mockFetch);
  assert.equal((await r.json()).ok,true);
});
test('manual search keeps NG work, recommend removes it', async () => {
  let r=await handleRequest(new Request('https://x/search?q=同棲&mode=manual&ng=NTR'), mockFetch);
  let titles=(await r.json()).works.map(w=>w.title);
  assert.ok(titles.includes('秘密の関係'));
  r=await handleRequest(new Request('https://x/search?q=同棲&mode=recommend&ng=NTR'), mockFetch);
  titles=(await r.json()).works.map(w=>w.title);
  assert.ok(!titles.includes('秘密の関係'));
  assert.ok(titles.includes('同棲お姉さん'));
});
test('detail returns samples', async () => {
  const r=await handleRequest(new Request('https://x/detail?url='+encodeURIComponent('https://www.dlsite.com/maniax/work/=/product_id/RJ123456.html')), mockFetch);
  assert.deepEqual((await r.json()).samples, ['https://example.com/s1.jpg']);
});
