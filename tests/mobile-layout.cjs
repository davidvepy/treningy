const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROME_PATH?{executablePath:process.env.PLAYWRIGHT_CHROME_PATH}:{})});
 const page=await browser.newPage();
 fs.writeFileSync('/tmp/trening-layout.html','<!doctype html><title>Layout test</title>');
 await page.goto('file:///tmp/trening-layout.html');
 await page.setContent('<div id="app"></div><div id="toast-root"></div>');
 for(const file of ['styles.css','plan-editor.css','mobile.css'])await page.addStyleTag({content:fs.readFileSync(file,'utf8')});
 for(const file of ['core.js','sync.js','supersets.js','program-review.js','attendance.js','session-meta.js','training.js','history.js','volume.js','progress.js','measurement-fix.js','profile.js','plan-editor.js','status-fix.js','history-tonnage-fix.js','quick-edit.js','progression.js','mobile.js','hybrid-player.js','hybrid.js','week-program.js'])await page.addScriptTag({content:fs.readFileSync(file,'utf8')});
 await page.evaluate(()=>{
 localStorage.clear();
 state.user={id:'test',email:'test@example.com'};state.loading=false;state.plan={id:'test-plan'};
 state.workouts=[{id:'test',ordinal:1,payload:{title:'Tréning A · prsia, ramená a triceps',type:'Silový tréning',days:[2],durationRange:'45–60 min',ramp:[{name:'Príprava',items:[{name:'Chôdza',dose:'5 min'}]}]}}];
 state.planExercises=['Low Incline Dumbbell Press','Cable Lateral Raise','Rope Triceps Pushdown'].map((name,i)=>({id:'e'+i,workout_id:'test',exercise_key:'e'+i,ordinal:i+1,payload:{name,englishName:name,sets:3,weight:20,repMin:8,repMax:12,restSeconds:90,rirMin:1,rirMax:2}}));
 });
 for(const width of [320,375,390,430]){
  await page.setViewportSize({width,height:844});await page.evaluate(()=>{renderTraining();window.scrollTo(0,document.body.scrollHeight);renderWorkoutPreview('test');if(window.scrollY!==0)throw new Error('Preview retained previous scroll');});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(overflow)throw new Error(`Preview overflows at ${width}`);
  if(width===390)await page.screenshot({path:'/tmp/trening-preview.png',fullPage:true});
  await page.evaluate(()=>renderStrengthUnitEditor('test'));
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error(`Editor overflows at ${width}`);
 }
 await page.evaluate(()=>{
  window.testNetwork=true;window.testDatabase={trainer_hub_workouts:structuredClone(state.workouts),trainer_hub_workout_exercises:structuredClone(state.planExercises),trainer_hub_exercises:[{id:'library-press',payload:{name:'Dumbbell Press',equipment:'dumbbell'}}]};
  supabase.auth.getSession=async()=>({data:{session:{user:state.user}}});
  supabase.from=table=>{
   let method='select',body,filters=[];const q={select(){return q;},order(){return q;},limit(){return q;},eq(k,v){filters.push([k,v]);return q;},insert(v){method='insert';body=v;return q;},update(v){method='update';body=v;return q;},delete(){method='delete';return q;},then(resolve,reject){
    if(!window.testNetwork)return Promise.resolve({data:null,error:{message:'offline'}}).then(resolve,reject);
    const rows=window.testDatabase[table]||=[];const matched=rows.filter(r=>filters.every(([k,v])=>r[k]===v));
    if(method==='insert')rows.push(...structuredClone(Array.isArray(body)?body:[body]));
    if(method==='update')matched.forEach(r=>Object.assign(r,structuredClone(body)));
    if(method==='delete')window.testDatabase[table]=rows.filter(r=>!matched.includes(r));
    return Promise.resolve({data:structuredClone(method==='select'?rows.filter(r=>filters.every(([k,v])=>r[k]===v)):matched),error:null}).then(resolve,reject);
   }};return q;
  };
  state.workouts.forEach(w=>Object.assign(w,{owner_id:'test',client_id:CLIENT_ID,plan_id:state.plan.id}));state.planExercises.forEach(e=>Object.assign(e,{owner_id:'test',client_id:CLIENT_ID,plan_id:state.plan.id}));
  renderStrengthUnitEditor('test');
 });
 await page.locator('.bulk-plan summary').click();await page.locator('#bulk-value').fill('120');await page.locator('#bulk-apply').click();
 if(await page.locator('[data-plan-field="restSeconds"]').first().inputValue()!=='120')throw new Error('Bulk edit failed');
 await page.locator('#bulk-undo').click();if(await page.locator('[data-plan-field="restSeconds"]').first().inputValue()!=='90')throw new Error('Undo failed');
 await page.locator('#unit-add-exercise').click();await page.locator('#library-search').fill('dumbbell');await page.locator('[data-library-id]').click();if(await page.locator('#plan-new-english').inputValue()!=='Dumbbell Press')throw new Error('Library selection failed');
 await page.evaluate(async()=>{renderWorkoutPreview('test');await duplicateWorkoutUnit(state.workouts[0]);if(state.workouts.length!==2||state.workouts[1].payload.days.length)throw new Error('Copy failed');});
 await page.evaluate(async()=>{await startWorkout('A',state.workouts[0]);renderActive();});
 for(const width of [320,375,390,430]){await page.setViewportSize({width,height:844});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error(`Active workout overflows at ${width}`);}
 await page.evaluate(async()=>{window.testNetwork=false;const row=state.activeSets[0];await saveSetField(row.id,'weight','22');await currentSetQueue().flush();if(!currentSetQueue().items.length||row.weight!==22)throw new Error('Offline patch was lost');window.testNetwork=true;if(!(await flushWorkoutChanges()))throw new Error('Retry failed');if(currentSetQueue().items.length)throw new Error('Queue not drained');});
 await page.evaluate(async()=>{const ex=state.activeExercises[0],count=state.activeExercises.length,plan=JSON.stringify(state.planExercises);await setExerciseSkipped(ex,true);if(state.activeExercises.length!==count-1||state.activeSets.some(s=>s.exercise_id===ex.id))throw new Error('Skipped exercise still active');if(JSON.stringify(state.planExercises)!==plan)throw new Error('Skip changed plan');setActive(state.activeSession);if(state.activeExercises.some(e=>e.id===ex.id))throw new Error('Skip lost on reopen');await setExerciseSkipped(ex,false);if(state.activeExercises.length!==count)throw new Error('Restore failed');const last=state.activeSets.filter(s=>s.exercise_id===ex.id).at(-1);last.rir=0;if(!renderSessionExercise(ex,state.activeSession.id).includes('RIR poslednej série: 0'))throw new Error('Zero RIR missing from summary');});
 await page.evaluate(async()=>{
  state.activeExercises.slice(0,2).forEach((ex,i)=>Object.assign(ex.payload,{superset:'SS1',roundRestSeconds:120,restSeconds:120,supersetOrder:i+1}));
  const b=state.activeSets.find(s=>s.exercise_id===state.activeExercises[1].id);await saveSetField(b.id,'weight','');renderActive();
 });
 const ids=await page.evaluate(()=>({a:state.activeSets.find(s=>s.exercise_id===state.activeExercises[0].id).id,b:state.activeSets.find(s=>s.exercise_id===state.activeExercises[1].id).id}));
 await page.locator(`[data-complete="${ids.a}"]`).click();
 if(await page.evaluate(()=>state.timer!==null))throw new Error('Rest started between paired exercises');
 if(await page.evaluate(()=>nextIncompleteSet().set_id)!==ids.b)throw new Error('Superset did not advance to second exercise');
 await page.locator(`[data-complete="${ids.b}"]`).click();
 if(await page.evaluate(id=>state.activeSets.find(s=>s.id===id).complete,ids.b))throw new Error('Unknown weight was silently accepted');
 await page.locator(`[data-set-row="${ids.b}"] [data-set-field="weight"]`).fill('15');
 await page.locator(`[data-set-row="${ids.b}"] [data-set-field="rir"]`).fill('2');
 await page.locator(`[data-complete="${ids.b}"]`).click();
 if(!(await page.evaluate(()=>timerRemaining()>=118&&timerRemaining()<=120)))throw new Error('Shared round rest is wrong');
 await page.evaluate(async()=>{if(!(await flushWorkoutChanges()))throw new Error('Set sync failed');});
 if(await page.evaluate(id=>window.testDatabase.trainer_hub_workout_sets.find(s=>s.id===id).rir,ids.b)!==2)throw new Error('Per-set RIR was not persisted');
 await page.evaluate(async()=>{
  const before=sessionStats(state.activeSession.id).workingSets;await addSet(state.activeExercises[0],'warmup');const warm=state.activeSets.find(s=>s.set_type==='warmup');if(warm.weight!==null)throw new Error('Warmup weight invented');
  queueSetPatch(warm,{weight:5,reps:10,complete:true});if(sessionStats(state.activeSession.id).workingSets!==before)throw new Error('Warmup counted as work');
  state.activeSession.payload.startedAt=new Date(Date.now()-3060000).toISOString();renderActive();
 });
 if(!(await page.locator('#workout-elapsed').innerText()).startsWith('51:'))throw new Error('Whole workout clock did not survive elapsed time');
 for(const width of [320,375,390,430]){await page.setViewportSize({width,height:844});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error(`Superset table overflows at ${width}`);}
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:'/tmp/trening-superset.png',fullPage:true});
 await page.evaluate(()=>{renderHistory();renderProgress();state.volumeData={owner:state.user.id,week:weekStart(bratislavaToday()),sessions:[],sessionExercises:[],sets:[]};state.progressTab='volume';renderProgress();});
 for(const width of [320,375,390,430]){await page.setViewportSize({width,height:844});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error(`Volume overflows at ${width}`);}
 await page.locator('[data-volume-period="average"]').click();
 await page.screenshot({path:'/tmp/trening-volume.png',fullPage:true});
 await page.evaluate(()=>{
  state.plan.payload=state.plan.payload||{};state.plan.payload.trainingBlock={reviewFrom:'2027-01-05',reviewBy:'2027-01-19'};
  const id=state.activeSession.payload.workoutId;
  state.sessions.push(...[1,2].map(i=>({id:'overrun'+i,status:'completed',recorded_date:'2026-11-2'+i,payload:{workoutId:id,durationSeconds:3100}})));
  renderActive();state.finishOpen=true;renderActive();
 });
 await page.locator('[data-review-feedback="fatigue"]').selectOption('4');
 await page.locator('[data-review-feedback="recovery"]').selectOption('2');
 await page.evaluate(()=>renderActive());
 if(await page.locator('[data-review-feedback="fatigue"]').inputValue()!=='4')throw new Error('Feedback lost on render');
 for(const width of [320,375,390,430]){await page.setViewportSize({width,height:844});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('Feedback overflows');}
 if(!await page.evaluate(()=>renderProgramReview().includes('presiahli 50 minút')))throw new Error('Repeated overrun notice missing');
 await page.evaluate(async()=>{await finishWorkoutV33();});
 if(!await page.evaluate(()=>state.sessions.some(s=>s.payload.feedback?.fatigue===4&&s.payload.feedback?.recovery===2)))throw new Error('Feedback not persisted in session');
 await page.evaluate(()=>renderProfile());
 await browser.close();console.log('Preview and editor fit 320, 375, 390 and 430 px.');
})().catch(e=>{console.error(e);process.exit(1)});
