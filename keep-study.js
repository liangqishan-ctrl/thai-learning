'use strict';
(() => {
  const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;};
  const by=id=>document.getElementById(id);
  const main=by('content');
  const normalize=s=>String(s).normalize('NFC').toLowerCase().replace(/[\s\u200b\u200c\u200d]/g,'');
  if(typeof thaiKeepStudy==='undefined'){ main.textContent='内容未载入，请刷新重试。';return; }
  const params=new URLSearchParams(location.search);
  const practice=params.get('view')==='practice';
  const view=practice?'practice':'course';
  const list=practice?thaiKeepStudy.practice:thaiKeepStudy.courses;
  const viewTitle=practice?'泰语替换练习':'泰语口语课程';
  by(view+'-nav').setAttribute('aria-current','page');
  by('title').textContent=viewTitle;
  by('intro').textContent=practice?'看中文提示，保留句型、只换一处；先开口，再点开答案听泰语。':'按系列看口语句型、900 句精选、主题对话与语法。原有四季听力课程仍在随手查首页。';
  const url=(id,anchor)=>'?view='+view+(id?'&id='+encodeURIComponent(id):'')+(anchor?'#'+anchor:'');
  let currentUtterance;
  function audio(text,label='▶ 听泰语'){
    const b=el('button',label);b.type='button';
    b.addEventListener('click',()=>{
      const synth=window.speechSynthesis;
      const msg=by('speech-msg');
      if(!synth||typeof SpeechSynthesisUtterance==='undefined'){
        msg.textContent='当前浏览器未提供朗读功能，请用设备浏览器打开。';return;
      }
      synth.cancel();
      currentUtterance=new SpeechSynthesisUtterance(text);
      currentUtterance.lang='th-TH';currentUtterance.rate=Number(by('rate').value);
      const voice=synth.getVoices().find(v=>/^th(?:[-_]|$)/i.test(v.lang));
      if(voice)currentUtterance.voice=voice;
      msg.textContent='';
      currentUtterance.onerror=e=>{
        if(!['interrupted','canceled'].includes(e.error))msg.textContent='发音未能播放，请检查媒体音量及设备的泰语语音。';
      };
      synth.speak(currentUtterance);
    });
    return b;
  }
  function catalog(){
    const form=el('form');const search=el('input');search.type='search';search.placeholder='例如：衣服、结账、กำลัง';
    const a=el('label','课程关键词'),b=el('label','系列');a.append(search);
    a.firstChild.textContent=practice?'练习关键词':'课程关键词';
    const select=el('select');
    select.append(new Option('全部系列',''));
    const cats=[...new Set(list.map(x=>x.theme))];
    cats.forEach(t=>select.append(new Option(t,t)));b.append(select);
    form.append(a,b);form.addEventListener('submit',e=>e.preventDefault());
    if(practice)b.hidden=true;
    const ul=el('ul',null,'index-list');const count=el('p',null,'muted');count.setAttribute('role','status');
    function draw(){
      const q=search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
      const found=list.filter(x=>(!select.value||x.theme===select.value)&&q.every(s=>normalize([x.title,x.theme,...(x.rows||x.groups.flatMap(g=>[g.title,g.pattern,...g.items.flatMap(i=>[i.th,i.zh])]))].join(' ')).includes(s)));
      count.textContent=found.length?'共 '+found.length+' 项':'没有匹配结果，请试试更短的词。';
      ul.replaceChildren(...found.map(x=>{
        const li=el('li',null,'index-card'),link=el('a');link.href=url(x.id);
        link.append(el('p',x.theme,'eyebrow'),el('strong',x.title));
        if(practice)link.append(el('p',x.groups.length+' 组','muted'));
        li.append(link);return li;
      }));
    }
    search.addEventListener('input',draw);select.addEventListener('change',draw);
    search.value=params.get('q')||'';if(cats.includes(params.get('theme')))select.value=params.get('theme');main.append(form,count,ul);draw();
  }
  function lesson(x){
    const back=el('a','← 返回'+(practice?'练习':'课程')+'目录');back.href=url('');
    const card=el('article',null,'card');card.append(el('p',x.theme,'eyebrow'),el('h2',x.title));
    if(practice){
      x.groups.forEach((g,i)=>{
        const group=el('section',null,'section');group.id='group-'+(i+1);
        const pattern=el('p',g.pattern);pattern.lang='th';
        group.append(el('h3','第'+(i+1)+'组 · '+g.title),pattern,el('p',g.meaning,'muted'));
        const deck=el('div',null,'exercise');
        g.items.forEach(({th,zh},j)=>{
          const row=el('div',null,'row');
          const p=el('p',th);p.lang='th';
          if(j===0){
            row.append(el('p','示范：'+zh,'muted'),p,audio(th,'▶ 听示范'));
          } else {
            const detail=el('details',null,'answer');
            detail.append(el('summary','把划线部分换成：'+zh),p,audio(th,'▶ 听答案'));
            row.append(detail);
          }
          deck.append(row);
        });
        group.append(deck);card.append(group);
      });
    } else {
      x.rows.forEach(line=>{
        const media=x.theme==='影音资料'&&line.match(/^\[([^\]]+)\]\((https:\/\/(?:youtube\.com|xhslink\.com)\/[^\s)]+)\)$/);
        if(media){const row=el('div',null,'row'),link=el('a',media[1]); link.href=media[2];link.rel='noopener noreferrer';row.append(link);card.append(row);return;}
        const row=el('div',null,'row');
        // Position each Thai run next to its Chinese gloss; source text is never interpreted as HTML.
        line.split(/([ก-๙][ก-๙\sๆฯ0-9.,?!-]*)/g).filter(Boolean).forEach((s,i)=>{
          const span=el('span',s);
          if(/[ก-๙]/.test(s))span.lang='th';
          row.append(span);
        });
        const thai=(line.match(/[ก-๙][ก-๙\sๆฯ0-9.,?!-]*/g)||[]).map(s=>s.trim()).filter(Boolean);
        const controls=el('div',null,'row-controls');
        if(thai.length&&x.theme!=='学习资源')controls.append(audio(thai.join(' … ')));
        row.append(controls);card.append(row);
      });
    }
    const end=back.cloneNode(true);main.append(back,card,end);
    if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});
  }
  const current=list.find(x=>x.id===params.get('id'));
  if(current)lesson(current);else catalog();
})();
