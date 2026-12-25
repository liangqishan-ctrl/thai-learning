'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(__dirname+'/'+n,'utf8');
class El{
 querySelector(sel){if(sel==='summary')return this.children.find(x=>x.tag==='summary');return null}
 closest(){return null}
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

for(const n of ['search-index.js','quick-data.js','vocabulary-book.js','keep-study-data.js','lookup-examples.js','drive-vocab-dec20.js','drive-meat.js','drive-gluten-dec25.js','example-glosses.js','search.js'])vm.runInContext(read(n),ctx,{filename:n});
const visible=()=>get('results').children;
const all=()=>visible().flatMap(e=>getAll(e,()=>true));
assert.equal(get('book-summary').textContent,'日常词汇本 · 46 类 · 663 条（含常用专题）');
const btn=get('book-more-buttons').children.find(e=>e.textContent==='麸质过敏与餐厅避雷');assert(btn);btn.ev.click();
assert.equal(get('theme').value,'daily-35');assert.equal(visible().length,12);
const words=all().filter(x=>x.className==='thai').map(x=>x.textContent);assert.equal(new Set(words).size,12);
for(const w of ['แป้งสาลี','น้ำปลา','แพ้กลูเตน','กลูเตน','ไม่มีกลูเตน','ปราศจากกลูเตน','ซีอิ๊ว','น้ำมันหอย'])assert(words.includes(w),w);
const examples=all().filter(e=>e.className==='lookup-example');assert(examples.length>=36);
for(const ex of examples){
 const gloss=getAll(ex,x=>x.className==='sentence-gloss')[0];assert(gloss,ex.children[0].textContent);
 const words=getAll(gloss,x=>x.className==='gloss-word');assert(words.length>0);
 const text=ex.children[0].textContent;ex.children.find(x=>x.tag==='button').ev.click();assert.equal(spoken.at(-1).text,text);spoken.at(-1).onend();
 const first=words[0].textContent;words[0].ev.click();assert.equal(spoken.at(-1).text,first);spoken.at(-1).onend();
}
get('keyword').value='蚝油';get('keyword').ev.input();assert(all().filter(x=>x.className==='thai').some(x=>x.textContent==='น้ำมันหอย'));
console.log({unique:663,category:12,examples:examples.length,glosses:examples.length,allPlaybackCallbacks:'pass'});
