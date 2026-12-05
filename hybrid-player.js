/* Pure, timestamp-driven interval engine. It never advances an unfinished manual set. */
function hybridBuildSteps(blocks,records){
  const steps=[];
  blocks.forEach((b,blockIndex)=>{
    const add=(id,kind,extra={})=>steps.push({id:`${b.id}:${id}`,blockId:b.id,blockIndex,kind,title:b.title,...extra});
    if(b.kind==='transition'){add('transfer','transition',{seconds:b.durationSeconds,title:b.title,target:'Presun · bez cieľového tepu'});return;}
    if(b.kind==='cardio'){
      if(b.steps?.length)b.steps.forEach((s,i)=>add(i,'timed',{...s,machine:b.machine,seconds:s.seconds,cardio:true}));
      else if(b.interval){const t=b.interval;for(let round=1;round<=t.rounds;round++){
        add(`work-${round}`,'timed',{seconds:t.workSeconds,title:t.workTitle||`${b.title} · práca`,target:t.workTarget||b.note,round,rounds:t.rounds,phase:'work',cardio:true,aerobic:!!t.aerobic,machine:b.machine});
        add(`easy-${round}`,'timed',{seconds:t.easySeconds,title:t.easyTitle||'Ľahké zotavenie',target:t.easyTarget||'Voľne',round,rounds:t.rounds,phase:'easy',cardio:true,machine:b.machine});
      }}else add('steady','timed',{seconds:b.durationSeconds,title:b.title,target:b.note,cardio:true,aerobic:!!b.zone2,machine:b.machine});return;
    }
    const seq=[],rounds=Math.max(0,...(b.exercises||[]).map(e=>(records[b.id]?.sets?.[e.id]||[]).length));
    for(let i=0;i<rounds;i++)for(const e of b.exercises||[])if(records[b.id]?.sets?.[e.id]?.[i])seq.push({e,index:i,round:i+1});
    seq.forEach(({e,index,round},i)=>{
      add(`${e.id}-${index}`,'manual',{exerciseId:e.id,setIndex:index,title:e.name,round,rounds:records[b.id].sets[e.id].length,sides:e.sides||1,target:e.power?'Výbušne · kvalita pohybu':e.rir?`Technická rezerva RIR ${e.rir}`:b.note});
      const endRound=seq[i+1]?.round!==round;
      if(i<seq.length-1&&(b.restMode!=='pair'||endRound))add(`rest-${i}`,'rest',{seconds:b.restSeconds||45,title:'Prestávka',target:b.restMode==='pair'?'Po dvojici':'Po sérii / úseku',round,rounds});
    });
  });return steps;
}
function hybridNewPlayer(now=Date.now()){return {index:0,stepSeconds:0,totalSeconds:0,blockSeconds:{},extensions:{},anchorAt:new Date(now).toISOString(),paused:false,waiting:false,finished:false};}
function hybridPlayerCopy(p){return {...p,player:{...p.player,blockSeconds:{...p.player.blockSeconds},extensions:{...p.player.extensions}},stepLog:{...p.stepLog},records:JSON.parse(JSON.stringify(p.records||{}))};}
function hybridPlayerCompleteStep(p,status,now=Date.now(),reason=''){
  const player=p.player,step=p.steps[player.index];if(!step)return;
  p.stepLog[step.id]={status,seconds:player.stepSeconds,finishedAt:new Date(now).toISOString(),...(reason?{reason}:{})};
  const record=p.records[step.blockId];if(step.kind==='manual')Object.assign(record.sets[step.exerciseId][step.setIndex],{complete:status==='completed',skipped:status==='skipped'});
  player.index++;player.stepSeconds=0;
  if(status==='skipped'&&step.kind==='manual'&&p.steps[player.index]?.kind==='rest'){
    p.stepLog[p.steps[player.index].id]={status:'skipped',seconds:0,reason:'after-skipped-set'};player.index++;
  }
  const next=p.steps[player.index];
  if(!next||next.blockId!==step.blockId){
    const blockSteps=p.steps.filter(s=>s.blockId===step.blockId&&s.kind!=='rest');
    record.done=blockSteps.every(s=>p.stepLog[s.id]?.status==='completed');record.partial=!record.done;record.durationSeconds=player.blockSeconds[step.blockId]||0;
    if(next){const oldBlock=p.blocks[step.blockIndex],newBlock=p.blocks[next.blockIndex];
      player.waiting=oldBlock.kind==='transition'||step.kind==='manual'||step.kind==='rest'||next.kind==='manual'||(newBlock.kind==='cardio'&&oldBlock.kind==='cardio'&&newBlock.machine!==oldBlock.machine);
    }
  }
  if(!next){player.finished=true;player.paused=true;player.waiting=false;}
}
function hybridPlayerTick(payload,now=Date.now()){
  const p=hybridPlayerCopy(payload),player=p.player;let delta=Math.max(0,(now-Date.parse(player.anchorAt))/1000);player.anchorAt=new Date(now).toISOString();
  if(player.paused||player.finished||!Number.isFinite(delta))return p;
  if(player.waiting){player.totalSeconds+=delta;player.readySeconds=(player.readySeconds||0)+delta;return p;}
  let guard=0;
  while(delta>0&&player.index<p.steps.length&&!player.waiting&&!player.paused&&guard++<500){
    const step=p.steps[player.index];
    const consume=step.kind==='manual'?delta:Math.min(delta,Math.max(0,Number(step.seconds)-player.stepSeconds));
    player.stepSeconds+=consume;player.totalSeconds+=consume;player.blockSeconds[step.blockId]=(player.blockSeconds[step.blockId]||0)+consume;delta-=consume;
    if(step.kind==='manual')break;
    if(player.stepSeconds>=step.seconds-0.0001)hybridPlayerCompleteStep(p,'completed',now-delta*1000);else break;
  }
  if(player.waiting&&!player.paused&&delta>0){player.totalSeconds+=delta;player.readySeconds=(player.readySeconds||0)+delta;}
  return p;
}
function hybridPlayerAction(payload,action,now=Date.now()){
  const p=hybridPlayerTick(payload,now),player=p.player,step=p.steps[player.index];
  if(action==='pause'){player.paused=true;return p;}
  if(action==='resume'){if(!player.finished)player.paused=false;return p;}
  if(action==='start-block'){if(!player.finished){player.waiting=false;player.paused=false;}return p;}
  if(!step||player.finished)return p;
  if(action==='done'&&(step.kind==='manual'||step.kind==='transition'))hybridPlayerCompleteStep(p,'completed',now);
  if(action==='skip')hybridPlayerCompleteStep(p,'skipped',now,'user');
  if(action==='extend')player.extensions[step.blockId]=(player.extensions[step.blockId]||0)+120;
  if(action==='skip-block'){
    const id=step.blockId;while(p.steps[player.index]?.blockId===id&&!player.finished){player.waiting=false;hybridPlayerCompleteStep(p,'skipped',now,'user-block');}
  }
  player.anchorAt=new Date(now).toISOString();return p;
}
function hybridPlayerRemaining(p){const step=p.steps[p.player.index];if(!step)return 0;return step.kind==='manual'?null:Math.max(0,Math.ceil(step.seconds-p.player.stepSeconds));}
function hybridBlockRemaining(p){const step=p.steps[p.player.index];if(!step)return 0;return Math.max(0,Math.ceil(p.blocks[step.blockIndex].durationSeconds+(p.player.extensions[step.blockId]||0)-(p.player.blockSeconds[step.blockId]||0)));}
function hybridPlayerStats(p){
  const counts={completed:0,skipped:0,intervals:0,blocks:0,aerobicSeconds:0,cardioSeconds:0};
  for(const s of p.steps||[]){const log=p.stepLog?.[s.id];if(s.kind==='rest')continue;if(log?.seconds>0){if(s.cardio)counts.cardioSeconds+=Math.min(Number(s.seconds)||0,Number(log.seconds)||0);if(s.aerobic)counts.aerobicSeconds+=Math.min(Number(s.seconds)||0,Number(log.seconds)||0);}if(log?.status==='completed'){counts.completed++;if(s.kind==='timed'&&s.round)counts.intervals++;}if(log?.status==='skipped')counts.skipped++;}
  counts.blocks=(p.blocks||[]).filter(b=>p.records?.[b.id]?.done).length;return counts;
}
