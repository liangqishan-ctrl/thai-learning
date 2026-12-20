'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(__dirname+'/'+n,'utf8');
class El{
 constructor(tag){this.tag=tag;this.children=[];this.ev={};this.attrs={};this.dataset={};this.value='';this.textContent='';this.isConnected=true}
 append(...x){this.children.push(...x);for(const z of x)z.parent=this}
 replaceChildren(...x){this.children=[];this.append(...x)}
 setAttribute(k,v){this.attrs[k]=String(v)}
 addEventListener(k,v){this.ev[k]=v}
 scrollIntoView(){}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(e=>e!==this);this.parent=null}}
 after(x){if(this.parent){this.parent.children.splice(this.parent.children.indexOf(this)+1,0,x);x.parent=this.parent}}
 add(x){this.options.push(x)}
}
function getAll(e,p){return [e,...e.children.flatMap(x=>getAll(x,()=>true))].filter(p)}
const nodes=new Map();
function get(id){
 if(!nodes.has(id)){const n=new El(id);n.options=[{value:''}];nodes.set(id,n)}
 return nodes.get(id);
}
get('season').options.push({value:'book'},{value:'reference'});
get('speech-rate').value='.7';
const spoken=[];
const fake={cancel(){},getVoices(){return[{lang:'en-US'},{lang:'th-TH'}]},speak(x){spoken.push(x);x.onstart?.()}};
const document={getElementById:get,createElement:x=>new El(x),addEventListener(){}};
const ctx=vm.createContext({document,window:{speechSynthesis:fake},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
 history:{replaceState(){}},location:{search:'?season=book',pathname:'/'},URLSearchParams,
 Option:class{constructor(text,value){this.text=text;this.value=value}},setTimeout,clearTimeout,console});
for(const n of ['search-index.js','quick-data.js','vocabulary-book.js','keep-study-data.js','lookup-examples.js','drive-vocab-dec20.js','drive-meat.js','search.js'])vm.runInContext(read(n),ctx,{filename:n});
const normalize=s=>s.normalize('NFC').replace(/[\s\u200b\u200c\u200d。！？?!\.]/g,'');
const [sources,banks]=vm.runInContext('[{q:thaiQuickReference.entries,b:thaiVocabularyBook.entries,k:thaiKeepStudy.vocab},thaiLookupExamples]',ctx);
let words=0,examples=0;const distinct=new Set();
for(const [g,src] of Object.entries(sources)){
 assert.equal(src.length,Object.keys(banks[g]).length);
 for(const e of src){
  words++;
  const key=JSON.stringify([e.theme,e.th,e.zh]);
  assert.ok(Object.hasOwn(banks[g],key),e.th);
  assert.equal(banks[g][key].length,3,e.th);
  for(const [th,zh] of banks[g][key]){
   examples++;
   const n=normalize(th);
   assert.ok(n.includes(normalize(e.th))&&n!==normalize(e.th)&&/\p{Script=Han}/u.test(zh));
   assert.ok(!distinct.has(n),th);distinct.add(n);
  }
 }
}
function visibleCards(){return get('results').children}
function sectionCard(season,q=''){
 get('season').value=season;get('keyword').value=q;get('season').ev.change();
 assert.ok(visibleCards().length>0);
 return visibleCards()[0];
}
for(const [scope,query] of [['book','เปรี้ยว'],['book','ผักบุ้ง'],['reference','วันที่สามสิบเอ็ด'],['reference','วันพุธ']]){
 const card=sectionCard(scope,query);
 const detail=getAll(card,x=>x.className==='book-detail lookup-example-detail')[0];
 assert.ok(detail&&!detail.open);const candidates=getAll(detail,x=>x.tag==='button');
 assert.equal(candidates.length,3);
 const thai=getAll(detail,x=>x.className==='example-th').map(x=>x.textContent);
 for(let i=0;i<3;i++){
  candidates[i].ev.click();
  assert.equal(spoken.at(-1).text,thai[i]);assert.equal(spoken.at(-1).lang,'th-TH');assert.equal(spoken.at(-1).rate,.7);
  assert.equal(spoken.at(-1).voice.lang,'th-TH');
  spoken.at(-1).onend();
  assert.equal(candidates[i].textContent,'听例句');
 }
}
const card=sectionCard('reference','วันพุธ'),but=getAll(card,x=>x.tag==='button').find(x=>x.textContent==='听例句');
fake.speak=x=>{spoken.push(x);x.onerror({error:'language-unavailable'})};
but.ev.click();
const fallback=getAll(card,x=>x.className==='speech-fallback')[0];
assert.ok(fallback);
const u=new URL(fallback.href);
assert.equal(u.hostname,'translate.google.com');
assert.equal(u.searchParams.get('text'),spoken.at(-1).text);
for(const n of ['index.html','search.html'])assert.ok(read(n).indexOf('lookup-examples.js')<read(n).indexOf('search.js?'));
const delta=vm.runInContext('thaiDriveUpdate',ctx);
const mainWords=new Set(Object.values(sources).flat().map(e=>normalize(e.th)));
assert.equal(delta.entries.length,16);
assert.equal(Object.keys(delta.contexts).length,17);
for(const e of delta.entries){
 assert.ok(!mainWords.has(normalize(e.th)),e.th);
 mainWords.add(normalize(e.th));
 assert.equal(e.examples.length,3);
 for(const [th,zh] of e.examples){
  assert.ok(normalize(th).includes(normalize(e.th))&&normalize(th)!==normalize(e.th)&&/\p{Script=Han}/u.test(zh));
  assert.ok(!distinct.has(normalize(th)),th);distinct.add(normalize(th));
 }
}
for(const [key,c] of Object.entries(delta.contexts)){
 const [theme,word,zh]=JSON.parse(key.slice(1));
 assert.equal(sources[key[0]].filter(e=>e.theme===theme&&e.th===word&&e.zh===zh).length,1,word);
 assert.ok(normalize(c.pair[0]).includes(normalize(word)),word);
 assert.ok(!distinct.has(normalize(c.pair[0])),c.pair[0]);distinct.add(normalize(c.pair[0]));
}
for(const q of ['吸管','冰美式','面粉','เส้นเล็ก','wep']){
 get('theme').value='';
 const card=sectionCard('book',q);
 assert.equal(getAll(card,x=>x.className==='lookup-example').length,3);
}
for(const [scope,q] of [['book','山竹'],['reference','爸爸'],['reference','找零']]){
 get('theme').value='';
 const c=sectionCard(scope,q), detail=getAll(c,x=>x.className==='book-detail drive-context')[0];
 assert.ok(detail,q);assert.ok(!detail.open);assert.equal(getAll(c,x=>x.className==='lookup-example').length,3);
 fake.speak=x=>{spoken.push(x);x.onstart?.()};
 getAll(detail,x=>x.tag==='button')[0].ev.click();
 assert.equal(spoken.at(-1).text,getAll(detail,x=>x.className==='example-th')[0].textContent);
 spoken.at(-1).onend();
}
for(const section of delta.sections){
 const button=get('book-buttons').children.find(x=>x.textContent===section.name);
 assert.ok(button,section.name);button.ev.click();
 assert.equal(get('theme').value,section.id);assert.equal(visibleCards().length,delta.entries.filter(e=>e.theme===section.id).length);
}
for(const n of ['index.html','search.html'])assert.ok(read(n).indexOf('drive-vocab-dec20.js')<read(n).indexOf('search.js?'));
const meat=vm.runInContext('thaiDriveMeat',ctx);
assert.equal(meat.entries.length,18);
assert.equal(Object.keys(meat.contexts).length,3);
for(const e of meat.entries){
 assert.ok(!mainWords.has(normalize(e.th)),e.th);
 mainWords.add(normalize(e.th));
 assert.equal(e.examples.length,3);
 for(const [th,zh] of e.examples){
  assert.ok(normalize(th).includes(normalize(e.th))&&normalize(th)!==normalize(e.th)&&/\p{Script=Han}/u.test(zh));
  assert.ok(!distinct.has(normalize(th)),th);distinct.add(normalize(th));
 }
}
for(const [key,c] of Object.entries(meat.contexts)){
 const [theme,word,zh]=JSON.parse(key.slice(1));
 assert.equal(sources[key[0]].filter(e=>e.theme===theme&&e.th===word&&e.zh===zh).length,1,word);
 assert.ok(/\p{Script=Thai}/u.test(c.pair[0])&&/\p{Script=Han}/u.test(c.pair[1]));
 assert.ok(!distinct.has(normalize(c.pair[0])),c.pair[0]);distinct.add(normalize(c.pair[0]));
}
const market=get('book-buttons').children.find(x=>x.textContent==='买肉常用表达');
assert.ok(market);market.ev.click();assert.equal(get('theme').value,'daily-33');assert.equal(visibleCards().length,18);
for(const [query,thai] of [['五花肉','หมูสามชั้น'],['去骨','เลาะกระดูก'],['200克','ขีด'],['切小块','หั่น'],['每公斤','กิโลละ'],['绞猪肉','หมูบด']]){
 get('keyword').value=query;get('keyword').ev.input();
 const c=visibleCards().find(x=>getAll(x,e=>e.className==='thai')[0]?.textContent===thai);
 assert.ok(c,query);
 const detail=getAll(c,e=>e.className==='book-detail lookup-example-detail')[0];
 assert.ok(detail&&!detail.open);
 const b=getAll(detail,e=>e.tag==='button');
 assert.equal(b.length,3);
 for(const [i,button] of b.entries()){
  button.ev.click();
  assert.equal(spoken.at(-1).text,getAll(detail,e=>e.className==='example-th')[i].textContent);
  spoken.at(-1).onend();
 }
}
for(const [scope,query,thai] of [['book','หมู','หมู'],['reference','半公斤','ครึ่งกิโล'],['reference','ชิ้น','ชิ้น']]){
 get('theme').value='';sectionCard(scope,query);
 const c=visibleCards().find(x=>getAll(x,e=>e.className==='thai')[0]?.textContent===thai);
 assert.ok(c,query);
 assert.ok(getAll(c,e=>e.className==='book-detail drive-context').length===1);
}
for(const n of ['index.html','search.html']){
 assert.ok(read(n).indexOf('drive-meat.js')<read(n).indexOf('search.js?'));
 assert.ok(read(n).includes('?season=book&amp;theme=daily-33'));
}
console.log({beforeDrive:words,driveNew:16,marketNew:18,marketContexts:3,distinct:distinct.size,searchAndPlayback:'passed'});
