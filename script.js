/* No network services: all diagnosis content and state stay in this browser. */
(() => {
  'use strict';
  const {questions, results} = window.DIAGNOSIS_DATA;
  const KEY = 'video-creator-diagnosis-v1';
  const fresh = () => ({version:1, answers:{}, position:'Q1', result:null, checks:{}});
  function next(id, a) {
    const v = a[id];
    if (id === 'Q1') return [null,null,'Q2','Q4-D','Q4-E','Q5'][v];
    if (id === 'Q2') return v === 1 ? 'Q3' : null;
    if (id === 'Q5') return 'Q6';
    if (id === 'Q6') return a.Q5 === 0 ? (v === 1 ? 'Q6-1' : v === 2 ? 'Q7' : null) : null;
    if (id === 'Q6-1') return v === 1 ? 'Q7' : null;
    if (id === 'Q7') return 'Q8';
    if (id === 'Q8') return v === 5 ? 'Q9' : null;
    if (id === 'Q9') return v === 1 ? 'Q10' : null;
    return null;
  }
  function validAnswer(id, v) {
    const q=questions[id];
    return q.multiple ? Array.isArray(v) && new Set(v).size===v.length && v.every(x=>Number.isInteger(x)&&x>=0&&x<q.options.length) : Number.isInteger(v)&&v>=0&&v<q.options.length;
  }
  function route(a) {
    const path=[]; let id='Q1';
    while(id){path.push(id);if(!validAnswer(id,a[id]))return {path,complete:false};id=next(id,a);}
    return {path,complete:true};
  }
  function checklist(id) {
    const r=results[id];
    if(r.checklistUI)return r.checklistUI.map(item=>({...item,id:id+'-'+item.id}));
    return (r.checks||[]).map((text,i)=>({id:id+'-'+i,text}));
  }
  function diagnose(a) {
    const r=route(a); if(!r.complete)return null;
    const commonCurrent={2:'動画編集を学び終え、これから実務経験を積む段階',3:'会社の中で実務経験を積んでいる段階',4:'副業で実務経験を積んでいる段階'}[a.Q1];
    const end=r.path.at(-1); const ids=[];
    if(end==='Q1') ids.push(a.Q1===0?'A':'B');
    else if(end==='Q2') ids.push(a.Q2===0?'C1':'C2');
    else if(end==='Q3') ids.push(a.Q3===0?'C3':'C4');
    else if(end.startsWith('Q4')) {
      const missing=questions[end].actions.filter((_,i)=>!a[end].includes(i));
      if(missing.length)return {route:r.path.map(q=>[q,a[q]]),current:commonCurrent,actions:missing.map((text,i)=>({id:end+'-'+i,text})),checklist:missing.map((text,i)=>({id:end+'-'+i,text})),advice:null};
      ids.push('DE');
    } else if(end==='Q6') ids.push('F'+(a.Q5===1?a.Q6+1:a.Q6+4));
    else if(end==='Q6-1') ids.push('F5-dependent');
    else {
      ids.push(a.Q6===1?'F5-independent':'F6');
      if(a.Q7===1)ids.push('G1');
      ids.push(end==='Q8'?'H'+a.Q8:end==='Q9'?'I0':'J'+a.Q10);
    }
    const postedCurrent=r.path.includes('Q8')&&a.Q8>=2
      ? (a.Q6===1?'月30万円以上を安定して見込める収入基盤があり、業務委託先は1社。':'月30万円以上を安定して見込める収入基盤があり、複数の業務委託先もある。')+'独自サービスをココナラに出品し、市場で試している段階。'
      : null;
    return {route:r.path.map(q=>[q,a[q]]),current:postedCurrent||commonCurrent||ids.map(id=>results[id].current).find(Boolean)||null,actions:ids.filter(id=>results[id].action).map(id=>({id,text:results[id].action})),checklist:ids.flatMap(checklist),advice:r.path.includes('Q7')&&a.Q7===0?results.G0.advice:null};
  }
  function answer(s,id,value) {
    if(!validAnswer(id,value)||!route(s.answers).path.includes(id))return;
    if(JSON.stringify(s.answers[id])!==JSON.stringify(value)){
      const previous=applicableChecklist(s.answers);
      const identity=item=>(item.id.startsWith('Q4-')?item.id.split('-').slice(0,2).join('-'):item.id)+'|'+item.text;
      const checked=new Set(previous.filter(item=>s.checks[item.id]).map(identity));
      s.answers[id]=value;
      const allowed=route(s.answers).path;
      s.answers=Object.fromEntries(Object.entries(s.answers).filter(([q])=>allowed.includes(q)));
      s.result=null;
      s.checks=Object.fromEntries(applicableChecklist(s.answers).filter(item=>checked.has(identity(item))).map(item=>[item.id,true]));
    }
  }
  function applicableChecklist(answers) {
    const result=diagnose(answers);
    if(result)return result.checklist;
    return route(answers).path.includes('Q7')&&answers.Q7===1?checklist('G1'):[];
  }
  function advance(s) {
    const id=s.position;
    if(questions[id]?.multiple && s.answers[id]===undefined) answer(s,id,[]);
    if(!validAnswer(id,s.answers[id]))return;
    const target=next(id,s.answers);
    s.position=target||'result';
    if(!target)s.result=diagnose(s.answers);
  }
  function back(s) {
    const path=route(s.answers).path;
    s.position=s.position==='result'?path.at(-1):path[Math.max(0,path.indexOf(s.position)-1)];
  }
  function restore(raw) {
    const s=JSON.parse(raw);if(!s||s.version!==1||!s.answers||typeof s.answers!=='object')return null;
    const clean=fresh();
    for(const id of route(s.answers).path){if(!validAnswer(id,s.answers[id]))break;clean.answers[id]=s.answers[id];}
    const r=route(clean.answers);
    clean.position=s.position==='result'&&r.complete?'result':r.path.includes(s.position)?s.position:r.path.at(-1);
    clean.result=r.complete&&(s.result||s.position==='result')?diagnose(clean.answers):null;
    for(const item of applicableChecklist(clean.answers)) if(s.checks?.[item.id]===true)clean.checks[item.id]=true;
    return clean;
  }
  window.DiagnosisCore={KEY,fresh,next,route,diagnose,answer,advance,back,restore};
  const app=document.getElementById('app');
  const warning=document.getElementById('storage-warning');
  let state=null,saved=null;
  try {const raw=localStorage.getItem(KEY);if(raw)saved=restore(raw);} catch {warning.hidden=false;}
  function save(){saved=state;try{localStorage.setItem(KEY,JSON.stringify(state));}catch{warning.hidden=false;}}
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inline=s=>escape(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');
  function markdown(text){
    let out='',list=false,paragraph=[];
    const flush=()=>{if(paragraph.length){out+='<p>'+paragraph.map(inline).join('<br>')+'</p>';paragraph=[];}};
    for(const line of text.split('\n')){
      if(line.startsWith('- ')){flush();if(!list){out+='<ul>';list=true;}out+='<li>'+inline(line.slice(2))+'</li>';}
      else{if(list){out+='</ul>';list=false;}if(!line.trim())flush();else paragraph.push(line.trim());}
    }
    flush();if(list)out+='</ul>';return out;
  }
  const icon=(type)=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+({current:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',action:'<path d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h4"/>',check:'<path d="m4 6 2 2 3-4m3 2h8M4 14l2 2 3-4m3 2h8M12 20h8"/>',advice:'<path d="M20 11a8 8 0 0 1-8 8H5l-3 3V11a9 9 0 0 1 18 0Z"/><path d="M8 10h8M8 14h5"/>'}[type])+'</svg>';
  function focusTitle(){requestAnimationFrame(()=>{const title=app.querySelector('h1');title?.focus({preventScroll:true});window.scrollTo(0,0);});}
  function start(){state=fresh();save();render();}
  function review(){state=saved||fresh();state.position='Q1';save();render();}
  function home(){
    app.innerHTML='<section class="panel start"><div class="start-icon">'+icon('check')+'</div><h1 tabindex="-1"><span>フリーランス</span><wbr><span>動画クリエイター</span><br>現在地診断</h1><div class="actions">'+(saved?'<button class="button primary" id="resume">'+(saved.position==='result'?'診断結果を見る':'前回の続きから始める')+'</button>'+(saved.position==='result'?'<button class="button secondary" id="restart">次のステップを確認する</button>':''):'<button class="button primary" id="start">診断を始める</button>')+'</div></section>';
    app.querySelector('#start')?.addEventListener('click',start);
    app.querySelector('#restart')?.addEventListener('click',review);
    app.querySelector('#resume')?.addEventListener('click',()=>{state=saved;render();});
  }
  function render(){if(state.position==='result')renderResult();else renderQuestion();focusTitle();}
  function renderQuestion(){
    const id=state.position,q=questions[id],path=route(state.answers).path;
    app.innerHTML='<section class="panel"><div class="question-top"><span class="eyebrow">'+id+'</span><div class="steps" aria-hidden="true">'+path.slice(0,path.indexOf(id)+1).map(()=>'<span class="step"></span>').join('')+'</div></div><form id="question-form"><fieldset><legend><h1 tabindex="-1">'+escape(q.title)+'</h1></legend>'+(q.multiple?'<p class="hint">当てはまるものを選ぶ。</p>':'')+'<div class="options">'+q.options.map((text,i)=>'<label class="option"><input type="'+(q.multiple?'checkbox':'radio')+'" name="answer" value="'+i+'" '+(q.multiple?(state.answers[id]||[]).includes(i)?'checked':'':state.answers[id]===i?'checked':'')+'><span>'+(id==='Q1'?'<span class="option-code">'+String.fromCharCode(65+i)+'.</span>':'')+inline(text)+'</span></label>').join('')+'</div></fieldset><div class="actions"><button class="button secondary" id="back" type="button">戻る</button><button class="button primary" id="next" type="submit">次へ</button></div></form></section>';
    const button=app.querySelector('#next');
    button.disabled=!q.multiple&&!validAnswer(id,state.answers[id]);
    app.querySelectorAll('input[name="answer"]').forEach(input=>input.addEventListener('change',()=>{
      const value=q.multiple?[...app.querySelectorAll('input:checked')].map(el=>Number(el.value)):Number(input.value);
      answer(state,id,value);button.disabled=false;save();
    }));
    app.querySelector('#question-form').addEventListener('submit',event=>{event.preventDefault();advance(state);save();render();});
    app.querySelector('#back').addEventListener('click',()=>{if(id==='Q1'){save();home();focusTitle();}else{back(state);save();render();}});
  }
  function section(title,type,content,extra='') {return '<section class="panel result-section '+extra+'"><div class="section-heading"><span class="section-icon">'+icon(type)+'</span><h2>'+title+'</h2></div>'+content+'</section>';}
  function renderResult(){
    const result=state.result||diagnose(state.answers);state.result=result;
    app.innerHTML='<h1 class="result-title" tabindex="-1">診断結果</h1>'+(result.current?section('現在地','current','<div class="prose">'+markdown(result.current)+'</div>','current'):'')+section('次にやること','action',result.actions.map(a=>'<div class="prose action-block">'+markdown(a.text)+'</div>').join(''))+'<section class="panel result-section"><div class="section-heading"><span class="section-icon">'+icon('check')+'</span><h2>チェックリスト</h2><span class="check-count" id="check-count" aria-live="polite"></span></div><div class="checklist">'+result.checklist.map((item,i)=>(item.before?'<div class="check-context prose">'+markdown(item.before)+'</div>':'')+'<label class="check-item"><input type="checkbox" data-index="'+i+'" '+(state.checks[item.id]?'checked':'')+'><div class="prose">'+markdown(item.text)+'</div></label>'+(item.after?'<div class="check-context prose">'+markdown(item.after)+'</div>':'')).join('')+'</div></section>'+(result.advice?section('補足アドバイス','advice','<div class="prose">'+markdown(result.advice)+'</div>','advice'):'')+'<div class="actions result-actions"><button class="button primary" id="done">完了</button><button class="button secondary" id="restart">最初から診断し直す</button></div>';
    const count=()=>{app.querySelector('#check-count').textContent=result.checklist.filter(item=>state.checks[item.id]).length+' / '+result.checklist.length;};count();
    app.querySelectorAll('.check-item input').forEach(input=>input.addEventListener('change',()=>{state.checks[result.checklist[Number(input.dataset.index)].id]=input.checked;count();save();}));
    app.querySelector('#done').addEventListener('click',()=>{save();home();focusTitle();});
    app.querySelector('#restart').addEventListener('click',start);
  }
  home();
})();


