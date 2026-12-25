/* Client-only guided moments. Nothing entered here is persisted or transmitted. */
(function () {
  'use strict';
  const moments = {
    start: {area:'Get unstuck', color:'unstuck', title:'Shrink the first step.', description:'You don’t need the whole plan. Just the first motion.', action:'Open the email. That’s enough for now.', seconds:120, full:'start'},
    overwhelm: {area:'Unwind', color:'unwind', title:'Make this moment smaller.', description:'Let your shoulders soften, look at one thing near you, and breathe normally. You don’t have to solve anything right now.', seconds:60, full:'overwhelm'},
    focus: {area:'Focus', color:'focus', title:'Put one thing in front of you.', description:'Choose a task. Give it five minutes without needing to finish.', action:'Work on one small part of my task.', seconds:300, full:'focus'},
    rest: {area:'Unwind', color:'unwind', title:'You can stop for a moment.', description:'Sit, stand, fidget, or stretch. Let this minute be yours, with nothing to accomplish.', seconds:60, full:'rest'},
    decide: {area:'Get unstuck', color:'unstuck', title:'Choose just one thing.', seconds:120, full:'dump'},
    sleep: {area:'Sleep', color:'sleep', title:'Let the day be done.', description:'Get comfortable. If a thought arrives, notice it and let it wait until tomorrow. Breathe at your own pace.', seconds:120, full:'sleep'}
  };
  const esc = x => String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const time = n => Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  function mount(root, key) {
    let interval=0, deadline=0, left=0, total=0, running=false, action='', chosen='', pauseMode=false;
    const m=moments[key];
    root.className='home-guide accent-'+(m?.color||'unstuck');
    const q=s=>root.querySelector(s);
    const bind=(s,fn)=>q(s)?.addEventListener('click',fn);
    const clear=()=>{clearInterval(interval); interval=0; running=false;};
    const exits=()=>'<div class="guide-exits"><a href="#explore">Choose something else</a>'+ (key==='rest' ? '<a href="#explore">Stop for now</a>' : '<a href="#guide-rest">I’d rather rest</a>')+'</div>';
    const pre=(label,step,title,desc='')=>'<div class="guide-top"><span>'+esc(label)+'</span><small>'+esc(step)+'</small></div><h2 tabindex="-1">'+esc(title)+'</h2>'+(desc?'<p>'+esc(desc)+'</p>':'');
    const change=(html, focus=true)=>{root.innerHTML=html; if(focus)q('h2')?.focus({preventScroll:true});};
    const button=(id,label,secondary=false)=>'<button type="button" id="'+id+'" class="btn '+(secondary?'guide-secondary':'guide-primary')+'">'+esc(label)+'</button>';
    if(!m){
      change('<p class="guide-kicker">Start here</p><h2 tabindex="-1">One small thing at a time.</h2><p>Choose how you’re feeling. We’ll find a tiny next step together, and you get to decide when to stop.</p><div class="guide-example"><div class="guide-clock" aria-hidden="true">2:00</div><p>Two minutes can be enough. No need to finish the whole task.</p></div><a class="btn guide-primary" href="#guide-start">Help me get started</a><div class="guide-exits"><a href="#guide-rest">I’d rather rest</a><a href="#tools">Explore all tools</a></div>',false);
      return clear;
    }
    action=m.action||'';
    function chooseOptions(focus=false){
      clear();
      change(pre(m.area,'One choice','Let’s narrow it down.','Write two or three things you could do. If something has a real deadline, choose that. Otherwise, choose the one that feels smallest.')+'<form id="guide-decide-form"><label for="opt-1">Option 1</label><input id="opt-1" maxlength="120" required placeholder="One thing"><label for="opt-2">Option 2</label><input id="opt-2" maxlength="120" required placeholder="Another thing"><label for="opt-3">Option 3 (optional)</label><input id="opt-3" maxlength="120" placeholder="One more"><button class="btn guide-primary" type="submit">Narrow my choices</button><p id="guide-option-status" role="status"></p></form>'+exits(),focus);
      q('#guide-decide-form').addEventListener('submit',e=>{
        e.preventDefault();
        const options=[q('#opt-1'),q('#opt-2'),q('#opt-3')].map(x=>x.value.trim()).filter(Boolean);
        if(options.length<2){q('#guide-option-status').textContent='Add at least two options, or choose something else.';return;}
        change(pre(m.area,'Choose one','Which one needs your attention first?','If one has a real deadline, pick it. If not, choose the easiest to begin.')+'<div class="guide-options">'+options.map((x,i)=>'<button type="button" class="guide-option" data-option="'+i+'">'+esc(x)+'</button>').join('')+'</div><button class="btn guide-secondary" id="guide-rechoose" type="button">Change options</button>'+exits());
        root.querySelectorAll('[data-option]').forEach(b=>b.addEventListener('click',()=>{chosen=options[Number(b.dataset.option)];action='Take the first small step toward: '+chosen;ready(true);}));
        bind('#guide-rechoose',()=>chooseOptions(true));
      });
    }
    function ready(focus=false){
      clear(); pauseMode=false; total=left=m.seconds;
      const hasAction=['start','focus','decide'].includes(key);
      change(pre(m.area,key==='decide'?'One step':'Your next step',key==='decide'?'Make that choice smaller.':m.title,key==='decide'?'What is the first motion? You can edit this before starting.':m.description)+
        (hasAction?'<label for="guide-action">Your one small step (optional)</label><input id="guide-action" type="text" maxlength="180" value="'+esc(action)+'">':'')+
        '<div class="guide-timer-row"><div class="guide-clock" id="guide-time" aria-label="Time remaining">'+time(left)+'</div><p id="guide-message">Start when you’re ready. Pause or stop anytime.</p></div>'+
        '<div class="guide-actions">'+button('guide-start', 'Start '+(total===60?'one minute':total===120?'two minutes':'five minutes'))+button('guide-pause-first','Pause first',true)+button('guide-stop','Stop',true)+'</div><p class="guide-status" id="guide-status" role="status"></p>'+exits(),focus);
      const edit=q('#guide-action'); if(edit)edit.addEventListener('input',()=>{action=edit.value;});
      bind('#guide-start',toggle);bind('#guide-stop',done);bind('#guide-pause-first',pause);
    }
    function paint(){q('#guide-time').textContent=time(left);q('#guide-time').style.setProperty('--progress',((total-left)/total*100)+'%');}
    function tick(){left=Math.max(0,Math.ceil((deadline-Date.now())/1000));paint();if(!left){clear();pauseMode?ready(true):done();}}
    function toggle(){const b=q('#guide-start');if(running){tick();if(!running)return;clear();b.textContent='Resume';q('#guide-status').textContent='Paused. Take your time.';}else{deadline=Date.now()+left*1000;running=true;b.textContent='Pause';q('#guide-status').textContent='Timer started.';interval=setInterval(tick,200);}}
    function pause(){
      clear();pauseMode=true;total=left=30;
      change(pre(m.area,'Optional pause','Take thirty quiet seconds.','Breathe naturally. No need to sit still.')+'<div class="guide-timer-row"><div id="guide-time" class="guide-clock">'+time(left)+'</div><p>No sound will play.</p></div><div class="guide-actions">'+button('guide-start','Start pause')+button('guide-skip','Continue',true)+'</div><p class="guide-status" id="guide-status" role="status"></p>'+exits());
      bind('#guide-start',toggle);bind('#guide-skip',()=>ready(true));
    }
    function done(){
      clear();
      change(pre(m.area,'Your choice','That counts.','Whether you started, paused, or stopped, you get to choose what you need next.')+'<div class="guide-actions">'+button('guide-again','Try again')+(key==='focus'?'':'<a class="btn guide-secondary" href="#guide-focus">Try a focus sprint</a>')+'</div><p><a class="guide-exit" href="#'+m.full+'">Explore more tools for this moment</a></p>'+exits());
      bind('#guide-again',()=>key==='decide'?chooseOptions(true):ready(true));
    }
    if(key==='decide')chooseOptions();else ready();
    return clear;
  }
  window.UnwindHomeGuide={mount};
})();
