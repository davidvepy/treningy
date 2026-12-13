/* V9 hybrid journal: Garmin runs the workout. Legacy blocks remain readable. Hybrid programs are data-driven. Targets are supplied by each user's saved plan. */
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
function closeHybridEndDialog(){document.getElementById('hybrid-end-dialog')?.remove();}
function openHybridEndDialog(id=state.activeSession?.id){
  const session=state.sessions.find(s=>s.id===id);if(!session||session.status!=='active')return;closeHybridEndDialog();
  const overlay=document.createElement('div');overlay.id='hybrid-end-dialog';overlay.className='hybrid-end-overlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','hybrid-end-title');
  overlay.innerHTML=`<section class="hybrid-end-sheet"><h2 id="hybrid-end-title">Ukončiť tréning</h2><button id="hybrid-end-save" class="end-save"><b>Dokončiť a uložiť</b><span>Uložiť výsledky a vrátiť sa do programu</span></button><button id="hybrid-end-discard" class="end-discard"><b>Ukončiť bez uloženia</b><span>Zrušiť reláciu bez histórie a Progressu</span></button><button id="hybrid-end-continue"><b>Pokračovať</b><span>Vrátiť sa k zapisovaniu výsledkov</span></button></section>`;
  document.body.appendChild(overlay);overlay.onclick=e=>{if(e.target===overlay)closeHybridEndDialog();};overlay.onkeydown=e=>{if(e.key==='Escape')closeHybridEndDialog();if(e.key==='Tab'){const buttons=[...overlay.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);if(e.shiftKey&&i===0){e.preventDefault();buttons.at(-1).focus();}else if(!e.shiftKey&&i===buttons.length-1){e.preventDefault();buttons[0].focus();}}};
  document.getElementById('hybrid-end-continue').onclick=()=>{closeHybridEndDialog();};
  document.getElementById('hybrid-end-save').onclick=()=>{closeHybridEndDialog();void finishHybridWorkout(id);};
  document.getElementById('hybrid-end-discard').onclick=()=>{closeHybridEndDialog();void discardHybridWorkout(id);};
  document.getElementById('hybrid-end-continue').focus();
}
async function discardHybridWorkout(id=state.activeSession?.id){
  const s=state.sessions.find(s=>s.id===id);if(!s||s.status!=='active'||!isHybridSession(s)||hybridDiscards.has(id)||hybridFinishes.has(id))return;hybridDiscards.add(id);
  try{
    const entry={revision:crypto.randomUUID(),owner:state.user.id,status:'discarded',discard:true,payload:{id,sessionType:'hybrid',status:'discarded'}};
    try{localStorage.setItem(hybridDraftKey(s),JSON.stringify(entry));localStorage.setItem(hybridIndexKey(),JSON.stringify([...new Set([...hybridDraftIds(),id])]));}catch{
      await hybridWrites.get(hybridDraftKey(s));const r=await supabase.from('trainer_hub_workout_sessions').delete().eq('owner_id',state.user.id).eq('client_id',CLIENT_ID).eq('id',id).eq('status','active').select('id');if(r.error)return toast('Reláciu sa nepodarilo zrušiť. Skús to znova po pripojení.','error');try{localStorage.removeItem(hybridDraftKey(s));localStorage.setItem(hybridIndexKey(),JSON.stringify(hybridDraftIds().filter(x=>x!==id)));}catch{}
    }
    state.sessions=state.sessions.filter(x=>x.id!==id);if(state.activeSession?.id===id){setActive(null);skipRest();}closeHybridEndDialog();updateUrl('#/training');renderTraining();
    void flushHybridChanges(s).then(ok=>{if(!ok)toast('Relácia je zrušená v zariadení; odstránenie sa dokončí po pripojení.');});
  }finally{hybridDiscards.delete(id);}
}
function hybridInput(label,block,field,value,extra=''){return `<label>${h(label)}<input type="number" inputmode="decimal" step="any" min="0" data-hybrid-field="${field}" data-hybrid-block="${h(block)}" ${extra} value="${h(value??'')}" placeholder="voliteľné"></label>`;}
function hybridMetrics(s){
  const p=safeJson(s.payload),stats=p.steps?hybridPlayerStats(p):null,m={rower:0,ski:0,rowerRecorded:false,skiRecorded:false,zone2Seconds:0,aerobicSeconds:stats&&!p.player?.migrated?stats.aerobicSeconds:0,cardioSeconds:stats?.cardioSeconds||0,sledMeters:0,sledSegments:0,sledMaxWeight:null,avgHr:p.avgHr??null,maxHr:p.maxHr??null};
  for(const b of p.blocks||[]){const r=p.records?.[b.id]||{};if(b.kind==='cardio'){if(r.distanceMeters!=null&&r.distanceMeters!=='')m[b.machine+'Recorded']=true;m[b.machine]=(m[b.machine]||0)+Number(r.distanceMeters||0);m.zone2Seconds+=Number(r.zone2Minutes||0)*60;}for(const e of b.exercises||[])if(e.kind==='sled')for(const row of r.sets?.[e.id]||[])if(row.complete){m.sledMeters+=Number(row.distanceMeters||0);m.sledSegments++;if(row.weight!=null)m.sledMaxWeight=Math.max(m.sledMaxWeight??0,Number(row.weight));}}return m;
}
function weekTrainingCount(sessions,date=todayIso()){const start=weekStart(date),end=new Date(start+'T12:00:00');end.setDate(end.getDate()+7);const last=`${end.getFullYear()}-${String(end.getMonth()+1).padStart(2,'0')}-${String(end.getDate()).padStart(2,'0')}`;return sessions.filter(s=>s.status==='completed'&&!s.payload?.attendanceCancelled&&!(isHybridSession(s)&&s.payload.partial)&&s.recorded_date>=start&&s.recorded_date<last&&(isHybridSession(s)||s.payload?.template||s.payload?.type==='Silový tréning')).length;}
function renderLegacyHybridHistory(s){
  const p=s.payload,stats=p.steps?hybridPlayerStats(p):null,m=hybridMetrics(s),status=p.partial?'Predčasne ukončený':'Dokončený';
  app.innerHTML=shell(`<header class="detail-header"><div><span>${h(isoDate(s.recorded_date))}</span><h1>${h(p.title)}</h1><em class="hybrid-result-status ${p.partial?'early':''}">${status}</em></div></header><div class="stats-row"><div><span>Skutočné trvanie</span><b>${clockText(p.durationSeconds||0)}</b></div><div><span>Dokončené bloky</span><b>${stats?stats.blocks:(p.blocks||[]).filter(b=>p.records?.[b.id]?.done).length}/${p.blocks?.length||0}</b></div><div><span>Intervaly</span><b>${stats?.intervals??'—'}</b></div></div><div id="hybrid-summary-sync" data-session-id="${h(s.id)}" class="save-status"></div><button class="btn-primary hybrid-back-program" id="hybrid-history-back">Späť na týždenný program</button>${stats?.skipped?`<p class="preview-hint">Preskočené kroky: ${stats.skipped}</p>`:''}<label class="hybrid-effort">Subjektívna náročnosť po tréningu · RPE 1–10<input id="hybrid-effort" type="number" min="1" max="10" step="0.5" value="${h(p.effortRpe??'')}" placeholder="voliteľné"></label>${(p.blocks||[]).map(b=>{const r=p.records?.[b.id]||{},steps=(p.steps||[]).filter(st=>st.blockId===b.id&&st.kind!=='rest');return `<details class="preview-panel"><summary>${r.done?'✓':'○'} ${h(b.title)}</summary>${steps.map(st=>`<p>${p.stepLog?.[st.id]?.status==='completed'?'✓':p.stepLog?.[st.id]?.status==='skipped'?'↷ Preskočené ·':p.stepLog?.[st.id]?.status==='partial'?'◐ Nedokončené ·':'○'} ${h(st.title)}${st.round?' · '+st.round+'/'+st.rounds:''} · ${clockText(Math.floor(p.stepLog?.[st.id]?.seconds||0))}</p>`).join('')}${b.kind==='cardio'?`<p>Vzdialenosť: ${r.distanceMeters==null?'nezadaná':h(r.distanceMeters)+' m'}</p>${r.avgHr||r.maxHr||r.zone2Minutes?`<p>Starší záznam: priemer ${h(r.avgHr??'—')} / max ${h(r.maxHr??'—')} bpm · Zone 2 ${h(r.zone2Minutes??'—')} min</p>`:''}`:(b.exercises||[]).map(e=>`<b>${h(e.name)}</b>${(r.sets?.[e.id]||[]).map((row,i)=>`<p>${row.complete?'✓':row.skipped?'↷':'○'} ${i+1}. ${row.weight==null?'hmotnosť nezadaná':h(row.weight)+' kg'} · ${row[e.kind==='sled'?'distanceMeters':'reps']==null?'výkon nezadaný':h(row[e.kind==='sled'?'distanceMeters':'reps'])+(e.kind==='sled'?' m':e.sides===2?'/strana':' op.')}${row.rir!=null?' · RIR '+h(row.rir):''}</p>`).join('')}`).join('')}</details>`;}).join('')}`,'history');bindNav();document.getElementById('hybrid-history-back').onclick=()=>updateUrl('#/training');document.getElementById('hybrid-effort').oninput=e=>{const raw=e.target.value,v=raw===''?null:Number(raw);if(v!==null&&(!Number.isFinite(v)||v<1||v>10))return;persistHybridPayload(s,{...s.payload,effortRpe:v},'completed');};hybridSaveStatus(localStorage.getItem(hybridDraftKey(s))?'Uložené v zariadení · čaká na synchronizáciu':'Všetky záznamy uložené');
}
if(typeof window!=='undefined'){
  window.addEventListener('online',flushAllHybrids);window.addEventListener('hashchange',()=>{if(route()!=='#/active')closeHybridEndDialog();});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){flushAllHybrids();if(isHybridSession(state.activeSession))renderHybridClock();}});
  window.setInterval(()=>{if(navigator.onLine)flushAllHybrids();},15000);
}

// Journal activities have stable protocol keys independent of display titles and template versions.
function hybridActivities(blocks){
  return (blocks||[]).flatMap(b=>{
    if(b.kind==='transition')return [];
    if(b.activity)return [{...b.activity,blockId:b.id,protocol:JSON.stringify(b.activity.protocolSpec)}];
    if(b.kind==='cardio'){
      const cooldown=b.id==='cooldown',warmup=b.id==='warmup',i=b.interval;
      const title=cooldown?'Vydýchanie':warmup?(b.machine==='ski'?'SkiErg, rozohriatie':'Veslo, rozohriatie'):b.machine==='ski'?'SkiErg':i?.aerobic?'Veslo, aeróbne intervaly':'Veslo, intervaly';
      return [{id:b.id,blockId:b.id,kind:'cardio',machine:b.machine,title,fields:cooldown||warmup&&b.machine==='ski'?[]:['distanceMeters'],prescription:i?`${i.rounds}× (${clockText(i.workSeconds)} ${i.aerobic?'aeróbne':'intenzívne'} / ${clockText(i.easySeconds)} ľahko)`:b.durationSeconds?`${b.durationSeconds/60} min ${cooldown?'ľahko':'ľahkým tempom'}`:'Historický protokol bez podrobností',target:i?.workTarget||'',protocol:JSON.stringify(['cardio',b.machine,warmup?'warmup':cooldown?'cooldown':'main',b.durationSeconds,i?[i.rounds,i.workSeconds,i.easySeconds,!!i.aerobic]:null])}];
    }
    return (b.exercises||[]).map(e=>({id:`${b.id}:${e.id}`,blockId:b.id,exerciseId:e.id,kind:e.kind,title:e.name,sets:e.sets,reps:e.reps,sides:e.sides||1,distanceMeters:e.distanceMeters,fields:e.kind==='sled'?['weight','segments']:['weight','reps','completedSets'],prescription:e.kind==='sled'?`${e.sets}×${e.distanceMeters} m · ${e.weightRange||'záťaž podľa plánu'}`:`${e.sets}×${e.reps}${e.sides===2?'/strana':''}`,protocol:JSON.stringify([e.kind,e.id,e.sets,e.reps??null,e.sides||1,e.distanceMeters??null])}));
  });
}
function hybridJournalRecords(p){
  if(p.journalRecords)return p.journalRecords;
  const records={};for(const a of hybridActivities(p.blocks)){
    const old=p.records?.[a.blockId]||{},done=(old.sets?.[a.exerciseId]||[]).filter(r=>r.complete),last=done.at(-1);
    records[a.id]={done:a.kind==='cardio'?!!old.done:done.length===a.sets,note:'',...(a.kind==='cardio'?{distanceMeters:old.distanceMeters??null}:hybridIsDistance(a)?{weight:done.some(r=>r.weight!=null)?Math.max(...done.filter(r=>r.weight!=null).map(r=>Number(r.weight))):null,segments:done.length||null,distanceMeters:done.some(r=>r.distanceMeters!=null)?done.reduce((sum,r)=>sum+Number(r.distanceMeters||0),0):null}:{weight:last?.weight??null,reps:last?.reps??null,completedSets:done.length||null})};
  }return records;
}
function ensureHybridJournal(s){
  if(s.payload.journalVersion===9)return s.payload;
  // Convert only the open session. Completed legacy snapshots are never rewritten.
  const p={...s.payload,journalVersion:9,journalRecords:hybridJournalRecords(s.payload)};
  if(p.player)p.player={...p.player,paused:true};s.payload=p;return p;
}
async function startHybridWorkout(w){
  if(state.activeSession)return updateUrl('#/active');const wp=safeJson(w.payload),now=new Date().toISOString(),id=`hybrid-${Date.now()}-${crypto.randomUUID().slice(0,8)}`,blocks=JSON.parse(JSON.stringify(wp.blocks||[]));
  if(!blocks.length)return toast('Hybrid nemá aktivity.','error');
  const payload={id,date:todayIso(),title:wp.title,type:'Hybrid',sessionType:'hybrid',workoutId:w.id,planId:state.plan?.id,status:'active',startedAt:now,targetDurationSeconds:wp.targetDurationSeconds||2700,durationRange:wp.durationRange||'45 min',hybridVersion:9,journalVersion:9,blocks,instructions:wp.instructions||'',journalRecords:hybridJournalRecords({blocks}),source:'tracker_hybrid_v9',version:APP_VERSION};
  const s={owner_id:state.user.id,client_id:CLIENT_ID,id,recorded_date:todayIso(),status:'active',payload},r=await supabase.from('trainer_hub_workout_sessions').insert(s).select('id');if(r.error||r.data?.length!==1)return toast('Záznam sa nepodarilo otvoriť. Skús to znova po pripojení.','error');
  state.sessions.unshift(s);setActive(s);skipRest();updateUrl('#/active');
}
function hybridJournalInput(a,field,value){
  const labels={durationMinutes:'Skutočné trvanie (min)',distanceMeters:'Vzdialenosť (m)',weight:a.kind==='medicine'?'Váha lopty (kg)':a.kind==='carry'?'Záťaž (kg / ruka)':'Záťaž (kg)',segments:'Dokončené úseky',reps:'Opakovania / séria'+(a.sides===2?' / strana':''),completedSets:'Dokončené série'};
  return `<label>${h(labels[field])}<input type="number" inputmode="${['segments','completedSets','reps'].includes(field)?'numeric':'decimal'}" min="0" step="${['segments','completedSets','reps'].includes(field)?'1':'any'}" data-journal-activity="${h(a.id)}" data-journal-field="${field}" value="${h(value??'')}" placeholder="voliteľné"></label>`;
}
function hybridIsDistance(a){return a.kind==='sled'||a.kind==='carry';}
function hybridSledDistance(a,r){return r.distanceMeters??(r.segments==null?null:r.segments*a.distanceMeters);}
function hybridJournalResult(a,r){
  const val=(v,unit)=>v==null?'—':`${fmtNumber(v)} ${unit}`;
  if(!a.fields.length)return '';
  if(a.kind==='cardio')return val(r.distanceMeters,'m')+(r.durationMinutes==null?'':' · '+val(r.durationMinutes,'min'));
  if(hybridIsDistance(a))return `${val(r.weight,a.kind==='carry'?'kg / ruka':'kg')} · ${val(r.segments,'úsekov')} · ${hybridSledDistance(a,r)==null?'—':fmtNumber(hybridSledDistance(a,r))+' m'}`;
  return `${val(r.weight,'kg')} · ${val(r.completedSets,'sérií')} × ${val(r.reps,'op.')}${a.sides===2?' / strana':''}`;
}
function hybridJournalCards(p,mode){
  const records=hybridJournalRecords(p);return hybridActivities(p.blocks).map((a,i)=>{const r=records[a.id]||{},editable=mode==='active',history=mode==='history';return `<article class="journal-card ${r.done?'is-done':''}" data-journal-card="${h(a.id)}"><header><span>${i+1}</span><h2>${h(a.title)}</h2>${r.done?'<b class="journal-check">✓ Hotovo</b>':''}</header><p class="journal-prescription">${h(a.prescription)}</p>${a.target?`<p class="journal-target">${h(a.target)}${a.kind==='cardio'?' · tep sleduj na Garmine':''}</p>`:''}${a.note?`<p class="journal-target">${h(a.note)}</p>`:''}${editable?`<div class="hybrid-fields journal-fields">${a.fields.map(f=>hybridJournalInput(a,f,r[f])).join('')}</div>${hybridIsDistance(a)?`<p class="journal-distance">Celková vzdialenosť: <b data-journal-distance="${h(a.id)}">${hybridSledDistance(a,r)==null?'—':fmtNumber(hybridSledDistance(a,r))+' m'}</b></p>`:''}${a.fields.length?`<label class="journal-note">Poznámka<input type="text" maxlength="1000" data-journal-activity="${h(a.id)}" data-journal-field="note" value="${h(r.note||'')}" placeholder="voliteľné"></label>`:'<p class="journal-target">Bez evidencie výsledkov</p>'}<button class="${r.done?'btn-secondary':'btn-primary'} journal-done" data-journal-done="${h(a.id)}" aria-pressed="${!!r.done}">${r.done?'✓ Hotovo · zmeniť':'Hotovo'}</button>`:history?`<p class="journal-result">${h(hybridJournalResult(a,r))}</p>${r.note?`<p>${h(r.note)}</p>`:''}`:''}</article>`;}).join('');
}
function renderHybridPreview(w){
  const p=safeJson(w.payload);app.innerHTML=shell(`<div class="preview-page hybrid-journal"><header class="detail-header"><button id="hybrid-back" class="back-button">${icon('back')}</button><div><span>HYBRID · ${h(workoutDaysLabel(p))}</span><h1>${h(p.title)}</h1></div></header><p class="preview-hint">${h(p.durationRange||'45 min')} vrátane presunov. Tréning riadi Garmin, tu si zapíšeš výsledky. Všetky polia sú voliteľné.</p>${p.instructions?`<p class="preview-hint">${h(p.instructions)}</p>`:''}${hybridJournalCards(p,'preview')}<div class="preview-start"><button class="btn-primary" id="hybrid-start">${state.activeSession?'POKRAČOVAŤ V TRÉNINGU':'ZAČAŤ TRÉNING'}</button></div></div>`,'training');bindNav();window.scrollTo(0,0);
  document.getElementById('hybrid-back').onclick=()=>updateUrl('#/training');document.getElementById('hybrid-start').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await startHybridWorkout(w);}catch(err){toast(err.message||'Záznam sa nepodarilo otvoriť.','error');}finally{if(b.isConnected)b.disabled=false;}};
}
function renderHybridActive(){
  const s=state.activeSession;if(!s)return updateUrl('#/training');const p=ensureHybridJournal(s);
  app.innerHTML=`<main class="active-page hybrid-journal"><header class="active-header journal-header"><div><span>HYBRID · ${h(p.durationRange||'45 min')}</span><b>${h(String(p.title).split('|')[0].trim())}</b></div><button id="hybrid-finish-top">Ukončiť tréning</button></header><section class="active-content"><p class="preview-hint">Odcvič podľa Garminu, zapíš výsledky a označ aktivitu Hotovo. Nič nemusíš vyplniť.</p>${p.instructions?`<p class="preview-hint">${h(p.instructions)}</p>`:''}<div id="hybrid-save-status" class="save-status" data-session-id="${h(s.id)}"></div>${hybridJournalCards(p,'active')}<button class="btn-primary journal-end" id="hybrid-end-main">Ukončiť tréning</button></section></main>`;
  for(const id of ['hybrid-finish-top','hybrid-end-main'])document.getElementById(id).onclick=()=>openHybridEndDialog(s.id);
  document.querySelectorAll('[data-journal-field]').forEach(x=>x.oninput=()=>saveHybridJournalField(x));
  document.querySelectorAll('[data-journal-done]').forEach(b=>b.onclick=()=>{const p=JSON.parse(JSON.stringify(ensureHybridJournal(s))),r=p.journalRecords[b.dataset.journalDone];r.done=!r.done;if(!persistHybridPayload(s,p))return toast('Zmena sa neuložila do zariadenia.','error');const y=window.scrollY;renderHybridActive();window.scrollTo(0,y);});
  hybridSaveStatus(localStorage.getItem(hybridDraftKey(s))?'Rozpracované údaje · synchronizujem…':'Rozpracované údaje uložené');
}
function saveHybridJournalField(input){
  const s=state.activeSession;if(!s||s.status!=='active')return;const p=JSON.parse(JSON.stringify(ensureHybridJournal(s))),a=hybridActivities(p.blocks).find(a=>a.id===input.dataset.journalActivity),field=input.dataset.journalField;if(!a||field!=='note'&&!a.fields.includes(field))return;
  const raw=input.value.trim(),v=field==='note'?input.value.slice(0,1000):raw===''?null:Number(raw),integer=['segments','reps','completedSets'].includes(field),limit=field==='distanceMeters'?100000:field==='weight'?1000:field==='durationMinutes'?600:10000;
  if(field!=='note'&&v!==null&&(!Number.isFinite(v)||v<0||v>limit||integer&&!Number.isInteger(v))){input.setCustomValidity('Zadaj platnú nezápornú hodnotu.');return;}input.setCustomValidity('');
  p.journalRecords[a.id][field]=v;if(field==='segments')delete p.journalRecords[a.id].distanceMeters;if(!persistHybridPayload(s,p))return toast('Zmena sa neuložila do zariadenia.','error');
  if(hybridIsDistance(a)){const el=document.querySelector(`[data-journal-distance="${a.id}"]`);if(el)el.textContent=p.journalRecords[a.id].segments==null?'—':fmtNumber(p.journalRecords[a.id].segments*a.distanceMeters)+' m';}
}
// There is deliberately no hybrid countdown, audio, scheduler or automatic step advancement.
function renderHybridClock(){}
async function finishHybridWorkout(id=state.activeSession?.id){
  const s=state.sessions.find(s=>s.id===id);if(!s||!isHybridSession(s)||s.status!=='active'||hybridFinishes.has(id)||hybridDiscards.has(id))return;hybridFinishes.add(id);
  try{const p={...ensureHybridJournal(s),status:'completed',finishedAt:new Date().toISOString(),partial:false,endedEarly:false,durationSeconds:Math.max(0,Math.floor((Date.now()-Date.parse(s.payload.startedAt))/1000))};
    if(!persistHybridPayload(s,p,'completed')){const r=await supabase.from('trainer_hub_workout_sessions').update({status:'completed',payload:p}).eq('owner_id',state.user.id).eq('client_id',CLIENT_ID).eq('id',id).select('id');if(r.error||r.data?.length!==1)return toast('Uloženie sa nepodarilo. Tréning zostáva otvorený.','error');s.status='completed';s.payload=p;}
    setActive(null);skipRest();closeHybridEndDialog();updateUrl('#/training');renderTraining();toast('Tréning je dokončený.');
  }finally{hybridFinishes.delete(id);}
}
function renderHybridHistory(s){
  if(!s.payload.journalVersion)return renderLegacyHybridHistory(s);const p=s.payload;
  app.innerHTML=shell(`<div class="hybrid-journal"><header class="detail-header"><div><span>${h(isoDate(s.recorded_date))} · DOKONČENÉ</span><h1>${h(p.title)}</h1></div></header><div id="hybrid-summary-sync" data-session-id="${h(s.id)}" class="save-status"></div><button class="btn-primary hybrid-back-program" id="hybrid-history-back">Späť na týždenný program</button>${hybridJournalCards(p,'history')}</div>`,'history');bindNav();document.getElementById('hybrid-history-back').onclick=()=>updateUrl('#/training');hybridSaveStatus(localStorage.getItem(hybridDraftKey(s))?'Uložené v zariadení · čaká na synchronizáciu':'Všetky záznamy uložené');
}
function hybridProgressGroups(sessions){
  const groups=new Map();for(const s of sessions.filter(s=>s.status==='completed'&&isHybridSession(s))){const p=s.payload,records=hybridJournalRecords(p);for(const a of hybridActivities(p.blocks)){
    const r=records[a.id]||{},fields=a.kind==='cardio'?['distanceMeters']:hybridIsDistance(a)?['weight','distanceMeters']:['weight','reps'];
    const point={sessionId:s.id,date:s.recorded_date,weight:r.weight??null,reps:r.reps??null,distanceMeters:hybridIsDistance(a)?hybridSledDistance(a,r):r.distanceMeters??null,record:r,durationMinutes:r.durationMinutes??null};
    if(!fields.some(f=>point[f]!=null))continue;const baseKey=a.kind==='cardio'&&!p.blocks.find(b=>b.id===a.blockId)?.durationSeconds&&!p.blocks.find(b=>b.id===a.blockId)?.activity?.protocolSpec?`unknown:${s.id}:${a.id}`:a.protocol;const key=a.durationRangeSeconds?`${baseKey}:duration:${r.durationMinutes??s.id}`:baseKey;if(!groups.has(key))groups.set(key,{key,activity:a,points:[]});groups.get(key).points.push(point);
  }}for(const g of groups.values())g.points.sort((a,b)=>a.date.localeCompare(b.date)||a.sessionId.localeCompare(b.sessionId));return [...groups.values()];
}
function hybridJournalChart(points,field,label,unit){
  const values=points.filter(p=>p[field]!=null);if(!values.length)return '';const max=Math.max(1,...values.map(p=>p[field])),x=i=>values.length===1?150:24+i*252/(values.length-1),y=v=>94-v/max*70;
  return `<figure class="journal-chart"><figcaption>${h(label)} (${h(unit)})</figcaption><svg viewBox="0 0 300 120" role="img" aria-label="${h(label)} podľa dátumu"><path d="M24 24V94H276" fill="none" stroke="#d5e0eb"/><polyline points="${values.map((p,i)=>`${x(i)},${y(p[field])}`).join(' ')}" fill="none" stroke="#2874bd" stroke-width="2.5"/>${values.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p[field])}" r="4" fill="#2874bd"><title>${h(p.date)}: ${p[field]} ${h(unit)}</title></circle>`).join('')}<text x="24" y="113">${h(values[0].date)}</text><text x="276" y="113" text-anchor="end">${values.length>1?h(values.at(-1).date):''}</text></svg></figure>`;
}
function renderHybridProgress(){
  const rows=state.sessions.filter(s=>s.status==='completed'&&isHybridSession(s)),groups=hybridProgressGroups(rows);
  return `<div class="stats-row"><div><span>Dokončené hybridy</span><b>${rows.filter(s=>!s.payload.partial).length}</b></div><div><span>Tento týždeň</span><b>${rows.filter(s=>!s.payload.partial&&s.recorded_date>=weekStart(todayIso())&&s.recorded_date<=todayIso()).length}</b></div></div><p class="preview-hint">Ručne zapísané výsledky. Každý graf porovnáva iba rovnaký protokol; rozohriatie, rôzne dĺžky a rôzne intervaly sú oddelené.</p>${groups.map(g=>`<section class="preview-panel journal-progress"><h2>${h(g.activity.title)}</h2><p>${h(g.activity.prescription)}${g.activity.durationRangeSeconds?` · skutočne ${g.points[0]?.durationMinutes==null?'nezadané minúty':fmtNumber(g.points[0].durationMinutes)+' min'}`:''}</p>${(g.activity.kind==='cardio'?[['distanceMeters','Vzdialenosť','m']]:hybridIsDistance(g.activity)?[['weight','Záťaž',g.activity.kind==='carry'?'kg / ruka':'kg'],['distanceMeters','Celková vzdialenosť','m']]:[['weight',g.activity.kind==='medicine'?'Váha lopty':'Záťaž','kg'],['reps','Opakovania / séria','op.']]).map(([f,l,u])=>hybridJournalChart(g.points,f,l,u)).join('')}<div class="hybrid-progress-list">${[...g.points].reverse().map(p=>`<button data-hybrid-history="${h(p.sessionId)}"><span>${h(isoDate(p.date))}</span><b>${h(hybridJournalResult(g.activity,p.record))}</b></button>`).join('')}</div></section>`).join('')||'<p class="empty-card">Zatiaľ bez zapísaných výkonov.</p>'}<section class="preview-panel"><h2>História hybridov</h2><div class="hybrid-progress-list">${[...rows].sort((a,b)=>b.recorded_date.localeCompare(a.recorded_date)).map(s=>`<button data-hybrid-history="${h(s.id)}"><span>${h(isoDate(s.recorded_date))}</span><b>${h(s.payload.title)}</b>${s.payload.partial?'<small>Starší čiastočný záznam</small>':''}</button>`).join('')||'<p>Zatiaľ bez dokončeného hybridu.</p>'}</div></section>`;
}
