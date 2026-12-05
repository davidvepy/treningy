function programWeekStart(date=todayIso()){
  const monday=weekStart(date),effective=safeJson(state.plan?.payload).programEffectiveFrom;return effective&&monday<effective?effective:monday;
}
function programDateForWeekDay(day,date=todayIso()){
  const start=new Date(programWeekStart(date)+'T12:00:00');start.setDate(start.getDate()+(day===0?6:day-1));return `${start.getFullYear()}-${String(start.getMonth()+1).padStart(2,'0')}-${String(start.getDate()).padStart(2,'0')}`;
}
function nextProgramWorkout(){
  const now=todayIso(),effective=safeJson(state.plan?.payload).programEffectiveFrom||now;let best=null;
  for(const w of state.workouts){if(safeJson(w.payload).recovery)continue;for(const day of workoutDays(w.payload)){let date=programDateForWeekDay(day);if(date<now){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+7);date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}if(date<effective)continue;if(!best||date<best.date||date===best.date&&Number(w.ordinal)<Number(best.w.ordinal))best={w,date,day,delta:Math.round((Date.parse(date+'T12:00:00')-Date.parse(now+'T12:00:00'))/86400000)};}}return best;
}
function renderRecoveryPreview(w){app.innerHTML=shell(`<div class="preview-page"><header class="detail-header"><button id="recovery-back" class="back-button">${icon('back')}</button><div><span>VOĽNO</span><h1>${h(safeJson(w.payload).title||'Regenerácia')}</h1></div></header><div class="preview-panel"><p>Regeneračný deň bez naplánovaného tréningu.</p></div></div>`,'training');bindNav();window.scrollTo(0,0);document.getElementById('recovery-back').onclick=()=>updateUrl('#/training');}
