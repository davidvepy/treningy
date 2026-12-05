const fs=require('fs'),assert=require('assert/strict'),{chromium,webkit}=require('playwright'),plans=require('./fixtures/abc-v5.json');
(async()=>{
 const browser=process.env.TEST_WEBKIT?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROME_PATH});
 // WebKit covers the Safari engine when installed; Chrome covers desktop and narrow iPhone layouts.
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 fs.writeFileSync('/tmp/trening-v4.html','<!doctype html><div id="app"></div><div id="toast-root"></div>');await page.goto('file:///tmp/trening-v4.html');
 const common={owner_id:'test',client_id:'david',plan_id:'test-plan'};
 let db={trainer_hub_plans:[{...common,id:'test-plan',payload:{status:'active',trainingBlock:{reviewFrom:'2027-01-06',reviewBy:'2027-01-20'}}}],trainer_hub_workouts:plans.map((w,i)=>({...common,id:w.id,ordinal:i+1,payload:w.payload})),trainer_hub_workout_exercises:plans.flatMap(w=>w.exercises.map(e=>({...common,...e,workout_id:w.id}))),trainer_hub_workout_sessions:[],trainer_hub_session_exercises:[],trainer_hub_workout_sets:[]};
 const vm=require('vm'),pc={};vm.createContext(pc);vm.runInContext(fs.readFileSync('hybrid.js','utf8'),pc);
 db.trainer_hub_plans[0].payload.programEffectiveFrom='2026-12-07';
 for(const [id,title,day,kind]of [['HA','Hybrid A',2,'A'],['HB','Hybrid B',4,'B']])db.trainer_hub_workouts.push({...common,id,ordinal:day,payload:{title,type:'Hybrid',sessionType:'hybrid',days:[day],durationRange:'45 min',blocks:JSON.parse(JSON.stringify(pc.hybridProgram(kind)))}});
 db.trainer_hub_workouts.push({...common,id:'rest',ordinal:6,payload:{title:'Regenerácia',type:'Regenerácia',recovery:true,days:[6,0]}});
 await page.clock.install({time:new Date('2026-12-08T10:00:00+01:00')});
 page.on('dialog',d=>d.accept());
 async function install(){
  for(const f of ['styles.css','plan-editor.css','mobile.css'])await page.addStyleTag({content:fs.readFileSync(f,'utf8')});
  for(const f of ['core.js','sync.js','supersets.js','program-review.js','attendance.js','session-meta.js','training.js','history.js','volume.js','progress.js','measurement-fix.js','profile.js','plan-editor.js','status-fix.js','history-tonnage-fix.js','quick-edit.js','progression.js','mobile.js','hybrid.js','week-program.js'])await page.addScriptTag({content:fs.readFileSync(f,'utf8')});
  await page.evaluate(db=>{
   window.testDatabase=db;window.testNetwork=true;state.user={id:'test'};supabase.auth.getSession=async()=>({data:{session:{user:state.user}}});state.loading=false;window.__showBootError=m=>{throw Error(m);};
   supabase.from=table=>{let method='select',body,filters=[];const q={select(){return q;},order(){return q;},limit(){return q;},range(){return q;},eq(k,v){filters.push([k,v]);return q;},insert(v){method='insert';body=v;return q;},update(v){method='update';body=v;return q;},delete(){method='delete';return q;},then(resolve,reject){if(!testNetwork)return Promise.resolve({error:{message:'offline'}}).then(resolve,reject);const rows=testDatabase[table]||=[];let matched=rows.filter(r=>filters.every(([k,v])=>r[k]===v));if(method==='insert'){matched=structuredClone(Array.isArray(body)?body:[body]);rows.push(...matched);}if(method==='update')matched.forEach(r=>Object.assign(r,structuredClone(body)));if(method==='delete')testDatabase[table]=rows.filter(r=>!matched.includes(r));return Promise.resolve({data:structuredClone(matched),error:null}).then(resolve,reject);}};return q;};
  },db);await page.evaluate(()=>loadCore(false));
 }
 await install();await page.setViewportSize({width:390,height:844});
 assert.deepEqual(await page.locator('.week-workout strong').allTextContents(),['Tréning A','Hybrid A','Tréning B','Hybrid B','Tréning C','Regenerácia','Regenerácia']);
 assert.equal(await page.locator('.week-row.today .week-workout strong').innerText(),'Hybrid A');
 const strengthBefore=await page.evaluate(()=>JSON.stringify(testDatabase.trainer_hub_workout_exercises));
 async function fill(block,field,value,ex=null,index=null){let selector=`[data-hybrid-block="${block}"][data-hybrid-field="${field}"]`;if(ex)selector+=`[data-hybrid-ex="${ex}"][data-hybrid-index="${index}"]`;await page.locator(selector).fill(String(value));await page.locator(selector).press('Tab');}
 for(const [id,day]of [['HA','2026-12-08'],['HB','2026-12-10']]){
  await page.clock.setSystemTime(new Date(day+'T10:00:00+01:00'));
  await page.evaluate(id=>renderWorkoutPreview(id),id);assert.equal(await page.locator('#hybrid-start').count(),1);if(id==='HA'){await page.evaluate(()=>{testNetwork=false;});await page.locator('#hybrid-start').click();assert.equal(await page.locator('#hybrid-start').isEnabled(),true);assert.equal(await page.evaluate(()=>state.activeSession),null);await page.evaluate(()=>{testNetwork=true;});}await page.locator('#hybrid-start').click();await page.evaluate(()=>renderActive());
  assert.equal(await page.locator('#hybrid-total-clock').innerText(),'45:00');
  let blocks=await page.evaluate(()=>state.activeSession.payload.blocks.map(b=>({id:b.id,kind:b.kind,durationSeconds:b.durationSeconds,zone2:b.zone2})));
  for(const [i,b]of blocks.entries()){
   if(b.kind==='cardio'){
    await fill(b.id,'distanceMeters',b.id==='intervals'?2300:b.zone2?1800:300);await fill(b.id,'avgHr',b.zone2?145:120);await fill(b.id,'maxHr',b.zone2?153:160);await fill(b.id,'rpe',b.id==='intervals'?8:4);if(b.zone2)await fill(b.id,'zone2Minutes',Math.floor(b.durationSeconds/60)-1);
    if(b.id==='intervals'){
     await page.clock.fastForward(180000);assert.match(await page.locator('#hybrid-interval').innerText(),/1\/3 · Ľahko/);
     await page.evaluate(()=>{testNetwork=false;});await fill(b.id,'distanceMeters',2410);await page.evaluate(()=>flushHybridChanges());
     db=await page.evaluate(()=>testDatabase);await page.reload();await install();await page.evaluate(()=>renderActive());
     assert.equal(await page.locator('[data-hybrid-block="intervals"][data-hybrid-field="distanceMeters"]').inputValue(),'2410');
     assert.match(await page.locator('#hybrid-interval').innerText(),/Ľahko/);assert.equal(await page.evaluate(()=>flushHybridChanges()),true);
     await page.clock.fastForward(60000);assert.match(await page.locator('#hybrid-interval').innerText(),/2\/3 · Práca/);await page.clock.fastForward(480000);assert.match(await page.locator('#hybrid-interval').innerText(),/Hotovo/);
    }else await page.clock.fastForward(b.durationSeconds*1000);
   }else{
    if(id==='HB'&&b.id==='sled')await page.locator('[data-hybrid-add="sled"]').click();
    const seq=await page.evaluate(()=>{const p=state.activeSession.payload,b=p.blocks[p.blockIndex];return hybridSequence(b,p.records[b.id]).map(x=>({id:x.exercise.id,index:x.index,kind:x.exercise.kind}));});
    for(const [n,e]of seq.entries()){
     await fill(b.id,'weight',e.kind==='sled'?80:6,e.id,e.index);if(e.kind==='medicine')await fill(b.id,'rir',2,e.id,e.index);
     await page.locator(`[data-hybrid-set="${e.id}"][data-hybrid-index="${e.index}"]`).click();
     const remaining=await page.evaluate(()=>timerRemaining());assert(remaining<=90);if(n===seq.length-1)assert.equal(remaining,0);if(b.kind==='core'&&n===0)assert.equal(remaining,0);
     if(remaining>0){await page.locator('#rest-plus').click();assert((await page.evaluate(()=>timerRemaining()))<=90);await page.locator('#rest-skip').click();}
    }
    await page.clock.fastForward(b.durationSeconds*1000);
   }
   await page.locator('#hybrid-next').click();
   assert.equal(await page.evaluate(()=>state.activeSession.payload.blockIndex),i+1);
   for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
   await page.setViewportSize({width:390,height:844});if(i===2)await page.screenshot({path:`/tmp/hybrid-${id}.png`,fullPage:true});
  }
  await fill('session','avgHr',143);await fill('session','maxHr',173);
  assert.equal(await page.evaluate(()=>flushHybridChanges()),true);
  const sessionId=await page.evaluate(()=>state.activeSession.id);await page.locator('#hybrid-finish').click();await page.evaluate(()=>renderTraining());
  assert.equal(await page.evaluate(()=>state.activeSession),null);
  assert.equal(await page.evaluate(sid=>state.sessions.find(s=>s.id===sid).payload.partial,sessionId),false);
  assert.match(await page.locator('.week-row.today').innerText(),/Absolvoval/);
  await page.evaluate(sid=>renderSessionDetail(sid),sessionId);assert.match(await page.locator('#app').innerText(),/Veslo/);assert.match(await page.locator('#app').innerText(),/80 kg/);
  db=await page.evaluate(()=>testDatabase);await page.reload();await install();await page.evaluate(()=>{state.progressTab='conditioning';renderProgress();});
  assert.equal(await page.locator('[data-hybrid-history]').count(),id==='HA'?3:6);
 }
 assert.equal(await page.evaluate(()=>weekTrainingCount(state.sessions)),2);
 assert.equal(await page.evaluate(()=>JSON.stringify(testDatabase.trainer_hub_workout_exercises)),strengthBefore);
 assert.equal(await page.evaluate(()=>state.sessions.filter(s=>s.status==='completed'&&isHybridSession(s)).length),2);
 assert.deepEqual(errors,[]);await browser.close();console.log('Hybrid A/B: full 45-minute flow, interval phase/reload, offline records, core/sled rests, history, progress and exact weekly schedule passed.');
})().catch(e=>{console.error(e);process.exit(1)});
