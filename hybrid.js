/* V8 hybrid programs are data-driven. Targets are supplied by each user's saved plan. */
function isHybridWorkout(w){return safeJson(w?.payload||w).sessionType==='hybrid';}
function isHybridSession(s){return safeJson(s?.payload).sessionType==='hybrid';}
function hybridProgram(kind,targets={}){
  const aerobic=targets.aerobic||'Aeróbne tempo podľa plánu',intense=targets.intense||'Intenzívna práca podľa plánu';
  const cardio=(id,title,minutes,machine,extra={})=>({id,title,durationSeconds:minutes*60,kind:'cardio',machine,...extra});
  const transfer=(id,title)=>({id,title,kind:'transition',durationSeconds:60,note:'Po presune potvrď Začať blok.'});
  const interval=(workSeconds,workTitle,workTarget,isAerobic,rounds=3)=>({workSeconds,easySeconds:60,rounds,workTitle,workTarget,easyTitle:'Ľahké zotavenie',easyTarget:'Voľne · bez povinného tepu',aerobic:isAerobic});
  const med=(id,name,sets,reps,sides,rir,power=false)=>({id,name,kind:'medicine',sets,reps,sides,rir,power,weight:null});
  if(kind==='A')return [
    cardio('warmup','Rozohriatie · veslo',5,'rower',{note:'Ľahké rovnomerné tempo.'}),
    cardio('intervals','Rowing Intervals',12,'rower',{interval:interval(180,'Veslo · pracovný interval',intense,false)}),
    transfer('to-ski','Presun na SkiErg'),
    cardio('ski','SkiErg',10,'ski',{note:'Kontrolované aeróbne tempo.',interval:interval(240,'SkiErg · aeróbna práca',aerobic,true,2)}),
    transfer('to-sled','Presun k sánkam'),
    {id:'sled',title:'Sled Push',kind:'strength',durationSeconds:480,restSeconds:60,note:'5×15 m · východiskovo 90 kg · rozsah 80–100 kg · svižne s technickou rezervou.',exercises:[{id:'sled',name:'Sled Push',kind:'sled',sets:5,distanceMeters:15,weight:90,weightRange:'80–100 kg'}]},
    {id:'core',title:'Medicine Ball Core',kind:'core',durationSeconds:360,restSeconds:45,restMode:'series',note:'Výbušné hody bez zlyhania; Dead Bug kontrolovane, RIR 2–3. Pauzy 30–45 s.',exercises:[med('rotation','Rotational Medicine Ball Wall Throw',3,6,2,null,true),med('deadbug','Medicine Ball Dead Bug',2,8,2,'2–3')]},
    cardio('cooldown','Cooldown · chôdza alebo veslo',2,'rower',{note:'Ľahko · postupné zníženie tepu · bez cieľovej zóny'})
  ];
  return [
    cardio('warmup','Warm-up · SkiErg',4,'ski',{note:'Ľahké rovnomerné tempo, bez šprintov a povinného tepu.'}),
    cardio('ski','SkiErg Aerobic',15,'ski',{interval:interval(240,'SkiErg · aeróbna práca',aerobic,true)}),
    transfer('to-rower','Presun na veslo'),
    cardio('rower','Rowing Aerobic',15,'rower',{note:'Technicky čisté stabilné veslovanie, bez zbytočného šprintovania.',interval:interval(240,'Veslo · aeróbna práca',aerobic,true)}),
    transfer('to-sled','Presun k sánkam'),
    {id:'sled',title:'Sled Push',kind:'strength',durationSeconds:240,restSeconds:45,note:'3×15 m · východiskovo 70 kg · rozsah 60–80 kg · kontrolovane, bez maximálneho úsilia.',exercises:[{id:'sled',name:'Sled Push',kind:'sled',sets:3,distanceMeters:15,weight:70,weightRange:'60–80 kg'}]},
    {id:'core',title:'Medicine Ball Core',kind:'core',durationSeconds:300,restSeconds:45,restMode:'pair',note:'Striedaj cviky ako supersériu. Po dvojici pauza 30–45 s.',exercises:[med('situp','Medicine Ball Sit-Up Wall Throw',2,10,1,null,true),med('drag','High Plank Medicine Ball Drag',2,8,2,'2–3')]}
  ];
}
function hybridInitialRecords(blocks,previous=null){
  const records={};for(const b of blocks){records[b.id]={done:false,sets:{}};for(const e of b.exercises||[]){const old=previous?.records?.[b.id]?.sets?.[e.id]?.filter(s=>s.complete&&s.weight!=null).at(-1);records[b.id].sets[e.id]=Array.from({length:e.sets},()=>({weight:old?.weight??e.weight??null,reps:e.reps??null,distanceMeters:e.distanceMeters??null,rir:null,complete:false}));}}return records;
}
function hybridBlockElapsed(p,now=Date.now()){if(p.player){const step=p.steps[p.player.index];return step?p.player.blockSeconds[step.blockId]||0:0;}const c=p.blockClock||{};return Math.max(0,Number(c.elapsedSeconds||0)+(c.running?Math.max(0,(now-Date.parse(c.startedAt))/1000):0));}
function ensureHybridPlayer(s,now=Date.now()){
  if(s.payload.player)return s.payload;
  const defaults=hybridInitialRecords(s.payload.blocks||[]);for(const b of s.payload.blocks||[]){const old=s.payload.records?.[b.id];defaults[b.id]={...defaults[b.id],...old,sets:{...defaults[b.id].sets,...old?.sets}};}const p={...s.payload,records:JSON.parse(JSON.stringify(defaults))};
  p.steps=hybridBuildSteps(p.blocks,p.records);p.stepLog={};p.player=hybridNewPlayer(now);p.playerPrefs=p.playerPrefs||{sound:true,vibrate:false};
  if(p.blockClock||p.blockIndex){
    const oldIndex=Number(p.blockIndex||0),elapsed=hybridBlockElapsed(s.payload,now);let left=elapsed;
    p.player.totalSeconds=Math.max(0,(now-Date.parse(p.startedAt))/1000)||0;p.player.migrated=true;
    for(let i=0;i<p.steps.length;i++){
      const st=p.steps[i],b=p.blocks[st.blockIndex];
      if(st.blockIndex<oldIndex){p.stepLog[st.id]={status:st.kind==='manual'&&!p.records[b.id].sets[st.exerciseId][st.setIndex].complete?'skipped':'completed',seconds:st.seconds||0,reason:'legacy'};p.player.index=i+1;continue;}
      if(st.blockIndex>oldIndex)break;
      p.player.index=i;p.player.blockSeconds[b.id]=elapsed;
      if(st.kind==='manual'){if(p.records[b.id].sets[st.exerciseId][st.setIndex].complete){p.stepLog[st.id]={status:'completed',seconds:0,reason:'legacy'};p.player.index=i+1;continue;}break;}
      if(st.kind==='rest'){p.stepLog[st.id]={status:'completed',seconds:0,reason:'legacy'};p.player.index=i+1;continue;}
      if(left>=st.seconds){left-=st.seconds;p.stepLog[st.id]={status:'completed',seconds:st.seconds,reason:'legacy'};p.player.index=i+1;}else{p.player.stepSeconds=left;break;}
    }
    if(p.player.index>=p.steps.length){p.player.finished=true;p.player.paused=true;}
    else if(p.blockClock?.running===false)p.player.paused=true;
  }
  if(!p.steps.length){p.player.finished=true;p.player.paused=true;}
  if(typeof timerRemaining==='function'&&timerRemaining()>0){const prev=p.steps[p.player.index-1];if(prev?.kind==='rest'){p.player.index--;p.player.stepSeconds=Math.max(0,prev.seconds-timerRemaining());delete p.stepLog[prev.id];}if(typeof skipRest==='function')skipRest();}
  s.payload=p;return p;
}
function hybridDraftKey(s){return `training-hybrid:${state.user.id}:${s.id}`;}
function hybridIndexKey(){return `training-hybrid-index:${state.user.id}`;}
function hybridDraftIds(){try{return JSON.parse(localStorage.getItem(hybridIndexKey())||'[]');}catch{return [];}}
function restoreHybridDrafts(){
  const discarded=new Set();for(const id of hybridDraftIds())try{if(JSON.parse(localStorage.getItem(hybridDraftKey({id}))||'null')?.discard)discarded.add(id);}catch{}
  state.sessions=state.sessions.filter(s=>!discarded.has(s.id));
  for(const id of hybridDraftIds())if(!discarded.has(id)&&!state.sessions.some(s=>s.id===id)){try{const d=JSON.parse(localStorage.getItem(hybridDraftKey({id}))||'null');if(d?.owner===state.user.id&&d.payload?.id===id)state.sessions.push({owner_id:state.user.id,client_id:CLIENT_ID,id,recorded_date:d.date||d.payload.date,status:d.status||'active',payload:d.payload});}catch{}}
  for(const s of state.sessions.filter(isHybridSession))try{
    const key=hybridDraftKey(s),d=JSON.parse(localStorage.getItem(key)||'null');if(!d?.payload||d.payload.id!==s.id)continue;
    const status=d.status||d.payload.status||'active';if(s.status==='completed'&&status!=='completed'){localStorage.removeItem(key);continue;}s.payload=d.payload;s.status=status;
  }catch{toast('Lokálny záznam hybridu sa nepodarilo načítať.','error');}
}
const hybridWrites=new Map(),hybridFinishes=new Set(),hybridDiscards=new Set();
function hybridSaveStatus(message,pending=false,sessionId=null){for(const id of ['hybrid-save-status','hybrid-summary-sync']){const el=document.getElementById(id);if(el&&(!sessionId||el.dataset.sessionId===sessionId)){el.textContent=message;el.classList.toggle('pending',pending);}}}
function persistHybridPayload(s,payload,status=s.status||'active'){
  try{const entry={revision:crypto.randomUUID(),owner:state.user.id,date:s.recorded_date,status,payload};localStorage.setItem(hybridDraftKey(s),JSON.stringify(entry));try{localStorage.setItem(hybridIndexKey(),JSON.stringify([...new Set([...hybridDraftIds(),s.id]) ]));}catch{}s.payload=payload;s.status=status;hybridSaveStatus('Uložené v zariadení · synchronizujem…',true,s.id);void flushHybridChanges(s);return true;}catch{return false;}
}
function flushHybridChanges(s=state.activeSession){
  if(!s||!isHybridSession(s))return Promise.resolve(true);const owner=state.user.id,key=hybridDraftKey(s);if(hybridWrites.has(key))return hybridWrites.get(key);
  const work=(async()=>{try{while(true){
    if(state.user?.id!==owner)return false;const raw=localStorage.getItem(key);if(!raw){hybridSaveStatus(s.status==='active'?'Rozpracované údaje uložené':'Všetky záznamy uložené',false,s.id);return true;}
    const d=JSON.parse(raw);if(d.discard){
      const r=await supabase.from('trainer_hub_workout_sessions').delete().eq('owner_id',owner).eq('client_id',CLIENT_ID).eq('id',s.id).eq('status','active').select('id');
      if(r.error)throw Error('Zrušenie čaká na synchronizáciu.');
      if(!r.data?.length){const check=await supabase.from('trainer_hub_workout_sessions').select('*').eq('owner_id',owner).eq('client_id',CLIENT_ID).eq('id',s.id);if(check.error)throw Error('Zrušenie čaká na synchronizáciu.');const completed=check.data?.find(x=>x.status==='completed');if(completed){state.sessions=state.sessions.filter(x=>x.id!==s.id);state.sessions.push(completed);}}
      if(localStorage.getItem(key)===raw){localStorage.removeItem(key);try{localStorage.setItem(hybridIndexKey(),JSON.stringify(hybridDraftIds().filter(id=>id!==s.id)));}catch{}}continue;
    }const status=d.status||d.payload.status||'active';let q=supabase.from('trainer_hub_workout_sessions').update({payload:d.payload,status}).eq('owner_id',owner).eq('client_id',CLIENT_ID).eq('id',s.id);if(status==='active')q=q.eq('status','active');const r=await q.select('id');
    if(r.error||r.data?.length!==1)throw Error('Záznam čaká na synchronizáciu.');
    if(localStorage.getItem(key)===raw){localStorage.removeItem(key);try{localStorage.setItem(hybridIndexKey(),JSON.stringify(hybridDraftIds().filter(id=>id!==s.id)));}catch{}}
  }}catch{hybridSaveStatus('Uložené v zariadení · čaká na pripojenie',true,s.id);return false;}})();
  const result=work.finally(()=>hybridWrites.delete(key));hybridWrites.set(key,result);return result;
}
function flushAllHybrids(){const ids=new Set([...state.sessions.filter(isHybridSession).map(s=>s.id),...hybridDraftIds()]);for(const id of ids)try{if(localStorage.getItem(hybridDraftKey({id})))void flushHybridChanges(state.sessions.find(s=>s.id===id)||{id,payload:{sessionType:'hybrid'}});}catch{}}
let hybridAudio=null;
function armHybridAudio(){try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){hybridAudio=hybridAudio||new Audio();void hybridAudio.resume();}}catch{}}
function hybridCue(p){try{if(p.playerPrefs?.sound!==false&&hybridAudio?.state==='running'){const o=hybridAudio.createOscillator(),g=hybridAudio.createGain();o.frequency.value=880;g.gain.value=.12;o.connect(g);g.connect(hybridAudio.destination);o.start();o.stop(hybridAudio.currentTime+.18);}if(p.playerPrefs?.vibrate)navigator.vibrate?.([100,70,100]);}catch{}}
async function startHybridWorkout(w){
  if(state.activeSession)return updateUrl('#/active');armHybridAudio();const wp=safeJson(w.payload),now=new Date().toISOString(),id=`hybrid-${Date.now()}-${crypto.randomUUID().slice(0,8)}`,blocks=JSON.parse(JSON.stringify(wp.blocks||[]));
  if(!blocks.length)return toast('Hybrid nemá bloky.','error');
  const previous=[...state.sessions].filter(x=>x.status==='completed'&&isHybridSession(x)&&x.payload.workoutId===w.id).sort((a,b)=>String(b.payload.finishedAt||b.recorded_date).localeCompare(String(a.payload.finishedAt||a.recorded_date)))[0]?.payload;
  const payload={id,date:todayIso(),title:wp.title,type:'Hybrid',sessionType:'hybrid',workoutId:w.id,planId:state.plan?.id,status:'active',startedAt:now,targetDurationSeconds:2700,maxRestSeconds:90,hybridVersion:wp.hybridVersion||8,blocks,records:hybridInitialRecords(blocks,previous),stepLog:{},player:hybridNewPlayer(),playerPrefs:{sound:true,vibrate:false},source:'tracker_hybrid_v8',version:APP_VERSION};payload.steps=hybridBuildSteps(blocks,payload.records);
  const s={owner_id:state.user.id,client_id:CLIENT_ID,id,recorded_date:todayIso(),status:'active',payload},r=await supabase.from('trainer_hub_workout_sessions').insert(s).select('id');if(r.error||r.data?.length!==1)return toast('Hybrid sa nepodarilo spustiť. Skús to znova po pripojení.','error');
  state.sessions.unshift(s);setActive(s);skipRest();updateUrl('#/active');
}
function closeHybridEndDialog(){document.getElementById('hybrid-end-dialog')?.remove();}
function openHybridEndDialog(id=state.activeSession?.id){
  const session=state.sessions.find(s=>s.id===id);if(!session||session.status!=='active')return;closeHybridEndDialog();
  const overlay=document.createElement('div');overlay.id='hybrid-end-dialog';overlay.className='hybrid-end-overlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','hybrid-end-title');
  overlay.innerHTML=`<section class="hybrid-end-sheet"><h2 id="hybrid-end-title">Ukončiť tréning</h2><button id="hybrid-end-continue"><b>Pokračovať v tréningu</b><span>Vrátiť sa k aktuálnemu kroku</span></button><button id="hybrid-end-save" class="end-save"><b>Dokončiť a uložiť</b><span>Uložiť absolvované výsledky a otvoriť súhrn</span></button><button id="hybrid-end-discard" class="end-discard"><b>Ukončiť bez uloženia</b><span>Zrušiť reláciu bez histórie a Progressu</span></button></section>`;
  document.body.appendChild(overlay);overlay.onclick=e=>{if(e.target===overlay)closeHybridEndDialog();};overlay.onkeydown=e=>{if(e.key==='Escape')closeHybridEndDialog();if(e.key==='Tab'){const buttons=[...overlay.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);if(e.shiftKey&&i===0){e.preventDefault();buttons.at(-1).focus();}else if(!e.shiftKey&&i===buttons.length-1){e.preventDefault();buttons[0].focus();}}};
  document.getElementById('hybrid-end-continue').onclick=()=>{closeHybridEndDialog();if(state.activeSession?.id===id&&session.payload.player?.paused&&!session.payload.player.finished)hybridControl('resume');};
  document.getElementById('hybrid-end-save').onclick=()=>{closeHybridEndDialog();void finishHybridWorkout(id);};
  document.getElementById('hybrid-end-discard').onclick=()=>{if(confirm('Ukončiť bez uloženia? Táto relácia ani jej výsledky sa nezapíšu do histórie.')){closeHybridEndDialog();void discardHybridWorkout(id);}};
  document.getElementById('hybrid-end-continue').focus();
}
async function discardHybridWorkout(id=state.activeSession?.id){
  const s=state.sessions.find(s=>s.id===id);if(!s||s.status!=='active'||!isHybridSession(s)||hybridDiscards.has(id)||hybridFinishes.has(id))return;hybridDiscards.add(id);
  try{
    const entry={revision:crypto.randomUUID(),owner:state.user.id,status:'discarded',discard:true,payload:{id,sessionType:'hybrid',status:'discarded'}};
    try{localStorage.setItem(hybridDraftKey(s),JSON.stringify(entry));localStorage.setItem(hybridIndexKey(),JSON.stringify([...new Set([...hybridDraftIds(),id])]));}catch{
      await hybridWrites.get(hybridDraftKey(s));const r=await supabase.from('trainer_hub_workout_sessions').delete().eq('owner_id',state.user.id).eq('client_id',CLIENT_ID).eq('id',id).eq('status','active').select('id');if(r.error)return toast('Reláciu sa nepodarilo zrušiť. Skús to znova po pripojení.','error');try{localStorage.removeItem(hybridDraftKey(s));localStorage.setItem(hybridIndexKey(),JSON.stringify(hybridDraftIds().filter(x=>x!==id)));}catch{}
    }
    state.sessions=state.sessions.filter(x=>x.id!==id);if(state.activeSession?.id===id){setActive(null);skipRest();try{navigator.vibrate?.(0);void hybridAudio?.suspend().catch(()=>{});}catch{}}closeHybridEndDialog();updateUrl('#/training');renderTraining();
    void flushHybridChanges(s).then(ok=>{if(!ok)toast('Relácia je zrušená v zariadení; odstránenie sa dokončí po pripojení.');});
  }finally{hybridDiscards.delete(id);}
}
function hybridInput(label,block,field,value,extra=''){return `<label>${h(label)}<input type="number" inputmode="decimal" step="any" min="0" data-hybrid-field="${field}" data-hybrid-block="${h(block)}" ${extra} value="${h(value??'')}" placeholder="voliteľné"></label>`;}
function renderHybridPreview(w){
  const p=safeJson(w.payload);let offset=0;
  const cards=`<ol class="hybrid-overview">${p.blocks.map((b,i)=>{const start=offset/60;offset+=b.durationSeconds;const prescription=b.interval?`${b.interval.rounds}× (${clockText(b.interval.workSeconds)} práca + ${clockText(b.interval.easySeconds)} ľahko)`:(b.exercises||[]).map(e=>`${e.name} · ${e.sets}×${e.reps??e.distanceMeters}${e.kind==='sled'?' m':e.sides===2?'/strana':''}`).join(' + ');return `<li><div><b>${i+1}. ${h(b.title)}</b><strong>${b.durationSeconds/60} min</strong></div><p>${h(prescription||b.note||'Ľahké tempo')}</p></li>`;}).join('')}</ol>`;
  app.innerHTML=shell(`<div class="preview-page"><header class="detail-header"><button id="hybrid-back" class="back-button">${icon('back')}</button><div><span>HYBRID · ${h(workoutDaysLabel(p))}</span><h1>${h(p.title)}</h1></div></header><p class="preview-hint">Plán 45 minút · ${p.blocks.length} postupných blokov vrátane presunov</p>${cards}<div class="preview-start"><button class="btn-primary" id="hybrid-start">${state.activeSession?'POKRAČOVAŤ V TRÉNINGU':'ZAČAŤ TRÉNING'}</button></div></div>`,'training');bindNav();window.scrollTo(0,0);
  document.getElementById('hybrid-back').onclick=()=>updateUrl('#/training');document.getElementById('hybrid-start').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await startHybridWorkout(w);}catch(err){toast(err.message||'Tréning sa nepodarilo spustiť.','error');}finally{if(b.isConnected)b.disabled=false;}};
}
function hybridStepLabel(p,step){
  if(!step)return 'Všetky kroky hotové';if(step.kind==='manual'){const row=p.records[step.blockId].sets[step.exerciseId][step.setIndex],b=p.blocks[step.blockIndex],e=b.exercises.find(e=>e.id===step.exerciseId);return e.kind==='sled'?`${step.round}/${step.rounds} · ${row.distanceMeters??15} m · ${row.weight==null?'bez zadanej záťaže':fmtNumber(row.weight)+' kg'}`:`Séria ${step.round}/${step.rounds}${step.sides===2?' · obe strany':''}`;}return step.round?`Kolo ${step.round}/${step.rounds}`:step.kind==='transition'?'Presun medzi stanovišťami':step.kind==='rest'?'Automatická prestávka':'Časovaný krok';
}
function hybridNextText(p){const next=p.steps[p.player.index+1];return next?`${next.seconds?clockText(next.seconds)+' · ':''}${next.title}`:'Súhrn a dokončenie tréningu';}
function hybridPerformanceInputs(p,step){
  if(!step)return '';const b=p.blocks[step.blockIndex],r=p.records[b.id];if(step.kind==='manual'){const e=b.exercises.find(e=>e.id===step.exerciseId),row=r.sets[e.id][step.setIndex],extra=`data-hybrid-ex="${h(e.id)}" data-hybrid-index="${step.setIndex}"`;return `<div class="player-performance"><b>Výkon · nepovinné údaje</b><div class="hybrid-fields">${hybridInput(e.kind==='sled'?'Záťaž (kg)':'Medicinbal (kg)',b.id,'weight',row.weight,extra)}${hybridInput(e.kind==='sled'?'Vzdialenosť (m)':'Opakovania'+(e.sides===2?'/strana':''),b.id,e.kind==='sled'?'distanceMeters':'reps',e.kind==='sled'?row.distanceMeters:row.reps,extra)}${!e.power&&e.kind==='medicine'?hybridInput('RIR · voliteľné',b.id,'rir',row.rir,extra):''}</div></div>`;}
  return b.kind==='cardio'?`<div class="player-performance">${hybridInput('Vzdialenosť celého bloku (m)',b.id,'distanceMeters',r.distanceMeters)}</div>`:'';
}
function renderHybridActive(){
  const s=state.activeSession;if(!s)return updateUrl('#/training');ensureHybridPlayer(s);const previousIndex=s.payload.player.index,previousWaiting=s.payload.player.waiting;s.payload=hybridPlayerTick(s.payload);if(previousIndex!==s.payload.player.index||previousWaiting!==s.payload.player.waiting)persistHybridPayload(s,s.payload);const p=s.payload,pl=p.player,st=p.steps[pl.index],block=st?p.blocks[st.blockIndex]:null;
  app.innerHTML=`<main class="active-page hybrid-player hybrid-v8"><header class="active-header"><div><span>PLÁN 45 MINÚT</span><b>${h(String(p.title).split('|')[0].trim())}</b></div><button id="hybrid-finish-top">Ukončiť tréning</button></header><section class="hybrid-player-main"><span class="player-block">${block?`BLOK ${st.blockIndex+1}/${p.blocks.length} · ${h(block.title)}`:'VŠETKY KROKY PREJDENÉ'}</span><h1 id="hybrid-step-title">${h(st?.title||'Tréning máš za sebou')}</h1><p class="player-round" id="hybrid-round">${h(hybridStepLabel(p,st))}</p><div class="player-clock" id="hybrid-player-clock" aria-label="Aktuálny krok">00:00</div><p id="hybrid-clock-label"></p>${st?.target?`<p class="player-target">${h(st.target)}</p>`:''}<p class="player-next">Nasleduje: ${h(hybridNextText(p))}</p><progress id="hybrid-progress" max="2700" value="${Math.min(2700,pl.totalSeconds)}"></progress><p id="hybrid-total-label"></p><div class="player-controls">${pl.finished?'<button class="btn-primary" id="hybrid-end-main">Ukončiť tréning</button>':`<button class="btn-secondary" id="hybrid-pause">${pl.paused?'Pokračovať':'Pauza'}</button>${pl.waiting?'<button class="btn-primary" id="hybrid-ready">Pripravený</button>':st.kind==='manual'?`<button class="btn-primary" id="hybrid-done" ${pl.paused?'disabled':''}>Hotovo</button>`:st.kind==='transition'?'<button class="btn-primary" id="hybrid-done">Ďalej</button>':'<button class="btn-primary" id="hybrid-skip">Ďalej</button>'}`}</div><div class="player-limit" id="hybrid-limit"><p>Plánovaný čas bloku uplynul. Rozpracovaná séria pokračuje.</p><button id="hybrid-extend">Predĺžiť o 2 min</button><button id="hybrid-skip-block">Preskočiť zvyšok bloku</button></div></section><div class="save-status" id="hybrid-save-status" data-session-id="${h(s.id)}"></div><section class="active-content">${!pl.waiting&&st&&(st.kind==='manual'||block.kind==='cardio')?`<details class="v8-performance"><summary>Zaznamenať výkon · voliteľné</summary>${hybridPerformanceInputs(p,st)}</details>`:''}</section></main>`;
  document.getElementById('hybrid-finish-top').onclick=()=>openHybridEndDialog(s.id);
  const on=(id,fn)=>{const e=document.getElementById(id);if(e)e.onclick=fn;};on('hybrid-end-main',()=>openHybridEndDialog(s.id));on('hybrid-ready',()=>hybridControl('start-block'));on('hybrid-pause',()=>hybridControl(s.payload.player.paused?'resume':'pause'));on('hybrid-done',()=>hybridControl('done'));on('hybrid-skip',()=>hybridControl('skip'));on('hybrid-extend',()=>hybridControl('extend'));on('hybrid-skip-block',()=>{if(confirm('Preskočiť zvyšné kroky tohto bloku?'))hybridControl('skip-block');});
  document.querySelectorAll('[data-hybrid-field]').forEach(x=>x.oninput=()=>saveHybridField(x));renderHybridClock();hybridSaveStatus(localStorage.getItem(hybridDraftKey(s))?'Rozpracované údaje · synchronizujem…':'Rozpracované údaje uložené');
}
function saveHybridField(input){
  const s=state.activeSession;if(!s)return;let p=hybridPlayerTick(ensureHybridPlayer(s));p=hybridPlayerCopy(p);const field=input.dataset.hybridField,raw=input.value.trim(),v=raw===''?null:Number(raw);const bounds={weight:[0,1000],reps:[0,1000],distanceMeters:[0,100000],rir:[0,10]};if(!bounds[field]||v!==null&&(!Number.isFinite(v)||v<bounds[field][0]||v>bounds[field][1]))return;
  let target=p.records[input.dataset.hybridBlock];if(input.dataset.hybridEx)target=target.sets[input.dataset.hybridEx][Number(input.dataset.hybridIndex)];target[field]=v;
  if(field==='weight'&&v!=null&&input.dataset.hybridEx)for(const row of p.records[input.dataset.hybridBlock].sets[input.dataset.hybridEx])if(row.weight==null)row.weight=v;
  if(!persistHybridPayload(s,p))toast('Zmena sa nepodarila uložiť do zariadenia.','error');
}
function hybridControl(action){const s=state.activeSession;if(!s||!isHybridSession(s))return;armHybridAudio();const old=s.payload.player?.index,p=hybridPlayerAction(ensureHybridPlayer(s),action);if(!persistHybridPayload(s,p))return toast('Zmena sa neuložila.','error');if(old!==p.player.index)hybridCue(p);renderHybridActive();}
let hybridTickBusy=false;
function renderHybridClock(){
  const s=state.activeSession;if(!isHybridSession(s)||s.status!=='active'||!s.payload.player||hybridTickBusy)return;const old=s.payload.player.index,waiting=s.payload.player.waiting,p=hybridPlayerTick(s.payload);s.payload=p;
  if(old!==p.player.index||waiting!==p.player.waiting){hybridTickBusy=true;try{persistHybridPayload(s,p);hybridCue(p);renderHybridActive();}finally{hybridTickBusy=false;}return;}
  const st=p.steps[p.player.index],remaining=hybridPlayerRemaining(p),clock=document.getElementById('hybrid-player-clock');if(clock){if(p.player.finished)clock.textContent='HOTOVO';else if(st.kind==='manual'){const row=p.records[st.blockId].sets[st.exerciseId][st.setIndex],e=p.blocks[st.blockIndex].exercises.find(e=>e.id===st.exerciseId);clock.textContent=e.kind==='sled'?`${fmtNumber(row.distanceMeters??e.distanceMeters)} m`:`${fmtNumber(row.reps??e.reps,0)}×`;}else clock.textContent=clockText(remaining);clock.classList.toggle('last-seconds',remaining!=null&&remaining>0&&remaining<=3&&!p.player.paused&&!p.player.waiting);}
  const text=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};text('hybrid-clock-label',p.player.finished?'Všetky kroky sú prejdené':p.player.paused?'Pozastavené · všetky časovače stoja':p.player.waiting?'Potvrď začiatok nového bloku':st?.kind==='manual'?(st.sides===2?'Opakovania na každú stranu':'Potvrď krok tlačidlom Hotovo'):st?.kind==='rest'?'Zostáva z prestávky':st?.kind==='transition'?'Zostáva z presunu':'Zostáva z aktuálneho intervalu');text('hybrid-total-label',`Tréning ${clockText(Math.floor(p.player.totalSeconds))} / 45:00`);const progress=document.getElementById('hybrid-progress');if(progress)progress.value=Math.min(2700,p.player.totalSeconds);const limit=document.getElementById('hybrid-limit');if(limit)limit.hidden=!(st?.kind==='manual'&&hybridBlockRemaining(p)===0&&!p.player.waiting);
}
async function finishHybridWorkout(id=state.activeSession?.id){
  const s=state.sessions.find(s=>s.id===id);if(!s||!isHybridSession(s)||(hybridFinishes.has(id)||hybridDiscards.has(id)))return;if(s.status==='completed')return renderHybridHistory(s);hybridFinishes.add(id);
  try{let p=hybridPlayerTick(ensureHybridPlayer(s));const unfinished=p.steps.some(st=>st.kind!=='rest'&&p.stepLog[st.id]?.status!=='completed');
    const current=p.steps[p.player.index];if(current&&p.player.stepSeconds>0&&!p.stepLog[current.id])p.stepLog[current.id]={status:'partial',seconds:p.player.stepSeconds,finishedAt:new Date().toISOString()};
    p={...p,status:'completed',finishedAt:new Date().toISOString(),durationSeconds:Math.floor(p.player.totalSeconds),partial:unfinished,endedEarly:unfinished,completionStats:hybridPlayerStats(p),player:{...p.player,paused:true},wallDurationSeconds:Math.max(0,Math.floor((Date.now()-Date.parse(p.startedAt))/1000))};
    if(!persistHybridPayload(s,p,'completed')){const r=await supabase.from('trainer_hub_workout_sessions').update({status:'completed',payload:p}).eq('owner_id',state.user.id).eq('client_id',CLIENT_ID).eq('id',id).select('id');if(r.error||r.data?.length!==1)return toast('Nepodarilo sa uložiť do zariadenia ani do databázy. Tréning zostáva otvorený.','error');s.status='completed';s.payload=p;}
    setActive(null);skipRest();updateUrl(`#/session/${encodeURIComponent(id)}`);renderHybridHistory(s);
  }finally{hybridFinishes.delete(id);}
}
function hybridMetrics(s){
  const p=safeJson(s.payload),stats=p.steps?hybridPlayerStats(p):null,m={rower:0,ski:0,rowerRecorded:false,skiRecorded:false,zone2Seconds:0,aerobicSeconds:stats&&!p.player?.migrated?stats.aerobicSeconds:0,cardioSeconds:stats?.cardioSeconds||0,sledMeters:0,sledSegments:0,sledMaxWeight:null,avgHr:p.avgHr??null,maxHr:p.maxHr??null};
  for(const b of p.blocks||[]){const r=p.records?.[b.id]||{};if(b.kind==='cardio'){if(r.distanceMeters!=null&&r.distanceMeters!=='')m[b.machine+'Recorded']=true;m[b.machine]=(m[b.machine]||0)+Number(r.distanceMeters||0);m.zone2Seconds+=Number(r.zone2Minutes||0)*60;}for(const e of b.exercises||[])if(e.kind==='sled')for(const row of r.sets?.[e.id]||[])if(row.complete){m.sledMeters+=Number(row.distanceMeters||0);m.sledSegments++;if(row.weight!=null)m.sledMaxWeight=Math.max(m.sledMaxWeight??0,Number(row.weight));}}return m;
}
function weekTrainingCount(sessions,date=todayIso()){const start=weekStart(date),end=new Date(start+'T12:00:00');end.setDate(end.getDate()+7);const last=`${end.getFullYear()}-${String(end.getMonth()+1).padStart(2,'0')}-${String(end.getDate()).padStart(2,'0')}`;return sessions.filter(s=>s.status==='completed'&&!s.payload?.attendanceCancelled&&!(isHybridSession(s)&&s.payload.partial)&&s.recorded_date>=start&&s.recorded_date<last&&(isHybridSession(s)||s.payload?.template||s.payload?.type==='Silový tréning')).length;}
function renderHybridProgress(){
  const rows=state.sessions.filter(s=>s.status==='completed'&&isHybridSession(s)).sort((a,b)=>a.recorded_date.localeCompare(b.recorded_date)),full=rows.filter(s=>!s.payload.partial),early=rows.filter(s=>s.payload.partial),aerobic=rows.reduce((n,s)=>n+hybridMetrics(s).aerobicSeconds,0);
  const medicine=rows.filter(s=>(s.payload.blocks||[]).some(b=>(b.exercises||[]).some(e=>e.kind==='medicine'&&(s.payload.records?.[b.id]?.sets?.[e.id]||[]).some(r=>r.complete))));
  const medicineCard=`<div class="preview-panel"><h2>Medicinbal</h2><div class="hybrid-progress-list">${[...medicine].reverse().map(s=>`<button data-hybrid-history="${h(s.id)}"><span>${h(isoDate(s.recorded_date))} · ${h(s.payload.title)}</span>${(s.payload.blocks||[]).flatMap(b=>(b.exercises||[]).filter(e=>e.kind==='medicine').map(e=>{const done=(s.payload.records?.[b.id]?.sets?.[e.id]||[]).filter(r=>r.complete);return done.length?`<strong>${h(e.name)} · ${done.length} sérií</strong><small>${done.map(r=>`${r.weight==null?'—':fmtNumber(r.weight)+' kg'} × ${r.reps==null?'—':fmtNumber(r.reps,0)}${e.sides===2?'/strana':''}${r.rir!=null?' · RIR '+fmtNumber(r.rir,0):''}`).map(h).join(' · ')}</small>`:'';})).join('')}</button>`).join('')||'<p>Zatiaľ bez potvrdených sérií.</p>'}</div></div>`;
  return `<div class="stats-row"><div><span>Dokončené hybridy</span><b>${full.length}</b></div><div><span>Aeróbne intervaly</span><b>${fmtNumber(aerobic/60)} min</b></div><div><span>Predčasne ukončené</span><b>${early.length}</b></div></div><p class="preview-hint">${weekTrainingCount(state.sessions)} dokončených tréningov tento týždeň / 5. Aeróbne minúty sú odpracované plánované intervaly, nie meranie aktuálneho tepu alebo zóny.</p>${['rower','ski','sled'].map(metric=>`<div class="preview-panel"><h2>${metric==='rower'?'Veslo':metric==='ski'?'SkiErg':'Sánky'}</h2><div class="hybrid-progress-list">${[...rows].reverse().map(s=>{const m=hybridMetrics(s);return `<button data-hybrid-history="${h(s.id)}"><span>${h(isoDate(s.recorded_date))} · ${h(s.payload.title)}${s.payload.partial?' · predčasne':''}</span><b>${metric==='sled'?`${m.sledMaxWeight==null?'—':fmtNumber(m.sledMaxWeight)+' kg'} · ${m.sledSegments} úsekov · ${fmtNumber(m.sledMeters)} m`:m[metric+'Recorded']?`${fmtNumber(m[metric])} m`:'Bez zadanej vzdialenosti'}</b><small>Aeróbne intervaly ${fmtNumber(m.aerobicSeconds/60)} min · trvanie ${clockText(s.payload.durationSeconds||0)}</small></button>`;}).join('')||'<p>Zatiaľ bez záznamu.</p>'}</div></div>`).join('')}${medicineCard}`;
}
function renderHybridHistory(s){
  const p=s.payload,stats=p.steps?hybridPlayerStats(p):null,m=hybridMetrics(s),status=p.partial?'Predčasne ukončený':'Dokončený';
  app.innerHTML=shell(`<header class="detail-header"><div><span>${h(isoDate(s.recorded_date))}</span><h1>${h(p.title)}</h1><em class="hybrid-result-status ${p.partial?'early':''}">${status}</em></div></header><div class="stats-row"><div><span>Skutočné trvanie</span><b>${clockText(p.durationSeconds||0)}</b></div><div><span>Dokončené bloky</span><b>${stats?stats.blocks:(p.blocks||[]).filter(b=>p.records?.[b.id]?.done).length}/${p.blocks?.length||0}</b></div><div><span>Intervaly</span><b>${stats?.intervals??'—'}</b></div></div><div id="hybrid-summary-sync" data-session-id="${h(s.id)}" class="save-status"></div><button class="btn-primary hybrid-back-program" id="hybrid-history-back">Späť na týždenný program</button>${stats?.skipped?`<p class="preview-hint">Preskočené kroky: ${stats.skipped}</p>`:''}<label class="hybrid-effort">Subjektívna náročnosť po tréningu · RPE 1–10<input id="hybrid-effort" type="number" min="1" max="10" step="0.5" value="${h(p.effortRpe??'')}" placeholder="voliteľné"></label>${(p.blocks||[]).map(b=>{const r=p.records?.[b.id]||{},steps=(p.steps||[]).filter(st=>st.blockId===b.id&&st.kind!=='rest');return `<details class="preview-panel"><summary>${r.done?'✓':'○'} ${h(b.title)}</summary>${steps.map(st=>`<p>${p.stepLog?.[st.id]?.status==='completed'?'✓':p.stepLog?.[st.id]?.status==='skipped'?'↷ Preskočené ·':p.stepLog?.[st.id]?.status==='partial'?'◐ Nedokončené ·':'○'} ${h(st.title)}${st.round?' · '+st.round+'/'+st.rounds:''} · ${clockText(Math.floor(p.stepLog?.[st.id]?.seconds||0))}</p>`).join('')}${b.kind==='cardio'?`<p>Vzdialenosť: ${r.distanceMeters==null?'nezadaná':h(r.distanceMeters)+' m'}</p>${r.avgHr||r.maxHr||r.zone2Minutes?`<p>Starší záznam: priemer ${h(r.avgHr??'—')} / max ${h(r.maxHr??'—')} bpm · Zone 2 ${h(r.zone2Minutes??'—')} min</p>`:''}`:(b.exercises||[]).map(e=>`<b>${h(e.name)}</b>${(r.sets?.[e.id]||[]).map((row,i)=>`<p>${row.complete?'✓':row.skipped?'↷':'○'} ${i+1}. ${row.weight==null?'hmotnosť nezadaná':h(row.weight)+' kg'} · ${row[e.kind==='sled'?'distanceMeters':'reps']==null?'výkon nezadaný':h(row[e.kind==='sled'?'distanceMeters':'reps'])+(e.kind==='sled'?' m':e.sides===2?'/strana':' op.')}${row.rir!=null?' · RIR '+h(row.rir):''}</p>`).join('')}`).join('')}</details>`;}).join('')}`,'history');bindNav();document.getElementById('hybrid-history-back').onclick=()=>updateUrl('#/training');document.getElementById('hybrid-effort').oninput=e=>{const raw=e.target.value,v=raw===''?null:Number(raw);if(v!==null&&(!Number.isFinite(v)||v<1||v>10))return;persistHybridPayload(s,{...s.payload,effortRpe:v},'completed');};hybridSaveStatus(localStorage.getItem(hybridDraftKey(s))?'Uložené v zariadení · čaká na synchronizáciu':'Všetky záznamy uložené');
}
if(typeof window!=='undefined'){
  window.addEventListener('online',flushAllHybrids);window.addEventListener('hashchange',()=>{if(route()!=='#/active')closeHybridEndDialog();});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){flushAllHybrids();if(isHybridSession(state.activeSession))renderHybridClock();}});
  window.setInterval(renderHybridClock,250);window.setInterval(()=>{if(navigator.onLine)flushAllHybrids();},15000);
}
