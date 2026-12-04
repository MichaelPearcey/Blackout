"use strict";

function StationHunt({SIZE,CELL,cell,center,distance,search,clear,visible,listen}){
  const trigger=3,sealSeconds=7,sprint=20,radius=.20,startleTime=2.5;
  const impact=n=>n.type==="can"||n.type==="parts";
  const spot=p=>({x:p.x,z:p.z});
  function wake(w){
    if(w.hound)return;
    const p=w.player,origin=spot(p),home=cell(p.x,p.z),field=search(w,home);
    let far=home;
    for(let i=0;i<field.dist.length;i++)if(field.dist[i]>field.dist[far])far=i;
    const route=[];
    for(let i=field.parent[far];i>=0;i=field.parent[i])route.push(center(i));
    route.push(origin);
    const start=center(far),next=route[0];
    w.hound={...start,kind:"hound",onDuty:true,mode:"approach",stageTime:p.time,phase:w.rng(),spawnCell:far,origin,
      yaw:Math.atan2(next.x-start.x,next.z-start.z),route,routeIndex:0,trail:[origin],trailIndex:1,
      detour:[],gaitDistance:0,stride:0,eye:1.18,lastMark:origin,scentActive:true,sealed:false,closedAt:null,
      frenzy:false,lastSeen:null,impact:null,brisk:false,paceUntil:0,nextAim:0};
    for(const n of w.sounds)n.delivered.add(w.hound);
  }
  function mark(h,p,force=false){
    if(!h?.scentActive||h.sealed)return;
    const d=distance(h.lastMark,p);
    if(d<.005||(!force&&d<.34))return;
    h.lastMark=spot(p);h.trail.push(h.lastMark);
  }
  function enter(w,locker){
    const h=w.hound;if(!h?.scentActive||h.sealed)return;
    // The locker door ends the exposed trail. No scent is left inside the shell.
    mark(h,w.player,true);mark(h,locker.approach,true);h.closedAt=w.player.time;
  }
  function leave(w){
    const h=w.hound;if(!h)return;
    h.closedAt=null;if(!h.sealed)mark(h,w.player,true);
  }
  function change(h,mode,time){h.mode=mode;h.stageTime=time;h.detour.length=0;}
  function walkable(w,a,b){
    const d=distance(a,b),n=Math.ceil(d/.16);
    for(let k=1;k<=n;k++){
      const f=k/n;if(!clear(w,a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f,radius))return false;
    }
    return true;
  }
  function routeTo(w,h,goal,field){
    h.detour.length=0;h.routeIndex=0;
    if(distance(h,goal)<16&&walkable(w,h,goal)){h.route=[spot(goal)];return;}
    const here=cell(h.x,h.z),end=cell(goal.x,goal.z);
    field??=search(w,here);
    const points=[];
    for(let i=end;i!==here;i=field.parent[i])points.push(center(i));
    points.push(center(here));points.reverse();
    if(distance(points[points.length-1],goal)>.007&&clear(w,goal.x,goal.z,radius))points.push(spot(goal));
    h.route=points;
  }
  function wander(w,h){
    const here=cell(h.x,h.z),field=search(w,here),far=w.rng()<.20;
    const min=far?30:h.frenzy?5:8,max=far?85:h.frenzy?23:20;
    const choices=[];
    for(let i=0;i<field.dist.length;i++)if(field.dist[i]>=min&&field.dist[i]<=max)choices.push(i);
    const next=choices[Math.floor(w.rng()*choices.length)]??w.links[here][0];
    change(h,h.frenzy?"frenzy":"roam",w.player.time);routeTo(w,h,center(next),field);
  }
  function endScent(h){
    h.scentActive=false;h.trail.length=0;h.closedAt=null;
  }
  function enrage(w){
    const h=w.hound;if(!h||h.frenzy)return;
    h.frenzy=true;endScent(h);
    // Keep an ongoing sighting and its full warning, even if the circuit comes on mid-encounter.
    if(h.mode!=="stunned"&&h.mode!=="chase")wander(w,h);
  }
  function resumeHunt(w,h){
    h.lastSeen=null;
    if(!h.scentActive){wander(w,h);return;}
    // Rejoin the chronological scent trail where the interruption occurred.
    change(h,"approach",w.player.time);routeTo(w,h,h.trail[h.trailIndex-1]);
  }
  function sees(w,h){
    const p=w.player;if(p.hidden)return false;
    const d=distance(h,p),range=p.beam?19:p.crouched?8:13;
    if(d>range)return false;
    const forward=(p.x-h.x)*Math.sin(h.yaw)+(p.z-h.z)*Math.cos(h.yaw);
    const cone=h.mode==="chase"?-.25:.42;
    return (d<1||forward>d*cone)&&visible(w,h,p);
  }
  function startle(w,h){
    change(h,"stunned",w.player.time);h.lastSeen=spot(w.player);
    h.yaw=Math.atan2(w.player.x-h.x,w.player.z-h.z);
  }
  function beginChase(w,h){
    change(h,"chase",w.player.time);h.nextAim=w.player.time+.16;
    routeTo(w,h,h.lastSeen);
  }
  // Usually scent points lie on a clear player-sized path. Resolve the occasional
  // tight turn beside furniture, or a fuse reached off the centre of its tile.
  function aroundObstacle(w,h,target){
    const spacing=.30,pad=CELL,minX=Math.max(radius,Math.min(h.x,target.x)-pad),minZ=Math.max(radius,Math.min(h.z,target.z)-pad);
    const cols=Math.ceil((Math.min(SIZE*CELL-radius,Math.max(h.x,target.x)+pad)-minX)/spacing)+1;
    const rows=Math.ceil((Math.min(SIZE*CELL-radius,Math.max(h.z,target.z)+pad)-minZ)/spacing)+1;
    const parent=new Int32Array(cols*rows).fill(-2),queue=[];
    const point=i=>({x:minX+i%cols*spacing,z:minZ+Math.floor(i/cols)*spacing});
    const col=Math.round((h.x-minX)/spacing),row=Math.round((h.z-minZ)/spacing);
    for(let z=Math.max(0,row-1);z<=Math.min(rows-1,row+1);z++)for(let x=Math.max(0,col-1);x<=Math.min(cols-1,col+1);x++){
      const i=z*cols+x;if(walkable(w,h,point(i))){parent[i]=-1;queue.push(i);}
    }
    for(let n=0;n<queue.length;n++){
      const i=queue[n],a=point(i);
      if(distance(a,target)<.7&&walkable(w,a,target)){
        const route=[];for(let j=i;j>=0;j=parent[j])route.push(point(j));return route.reverse();
      }
      for(const j of [i-cols,i+cols,i%cols?i-1:-1,i%cols<cols-1?i+1:-1]){
        if(j<0||j>=parent.length||parent[j]!==-2)continue;
        if(walkable(w,a,point(j))){parent[j]=i;queue.push(j);}
      }
    }
    return [];
  }
  function track(w,h,dt,speed,period){
    let budget=speed*dt;
    const trailing=h.mode==="trail";
    const points=trailing?h.trail:h.route,key=trailing?"trailIndex":"routeIndex";
    while(budget>.00001&&h[key]<points.length){
      const goal=h.detour[0]||points[h[key]],d=distance(h,goal);
      if(d<.007){if(h.detour.length)h.detour.shift();else h[key]++;continue;}
      const length=Math.min(budget,d,.16),dx=(goal.x-h.x)/d,dz=(goal.z-h.z)/d;
      const x=h.x+length*dx,z=h.z+length*dz;
      if(!clear(w,x,z,radius)){
        h.detour=aroundObstacle(w,h,points[h[key]]);
        if(!h.detour.length)break;
        continue;
      }
      h.x=x;h.z=z;h.yaw=Math.atan2(dx,dz);h.gaitDistance+=length;h.stride+=length/(speed*period);budget-=length;
      if(!w.player.hidden&&distance(h,w.player)<.61&&visible(w,h,w.player)){
        if(h.mode==="chase"){w.capture="hound";return true;}
        startle(w,h);return false;
      }
    }
    return false;
  }
  function step(w,dt,moved){
    const h=w.hound;if(!h||!h.onDuty)return false;
    const p=w.player,t=p.time;
    if(!p.hidden)mark(h,p,!moved);
    if(p.hidden&&h.closedAt!==null&&t-h.closedAt>=sealSeconds)h.sealed=true;
    const crash=listen(w,h,impact),sighted=sees(w,h);
    if(crash)h.impact={...spot(crash),time:t};
    else if(h.impact&&t-h.impact.time>4)h.impact=null;
    if(h.mode==="stunned"){
      if(sighted){h.lastSeen=spot(p);h.yaw=Math.atan2(p.x-h.x,p.z-h.z);}
      if(t-h.stageTime<startleTime)return false;
      beginChase(w,h);
    }else if(h.mode==="chase"){
      if(sighted)h.lastSeen=spot(p);
      if(t>=h.nextAim&&distance(h.route[h.route.length-1],h.lastSeen)>.15){
        routeTo(w,h,h.lastSeen);h.nextAim=t+.16;
      }
    }else if(sighted){
      startle(w,h);return false;
    }
    // An impact supplies a fixed point, even when the player has already gone elsewhere.
    if(h.impact&&(h.mode!=="chase"||!sighted)){
      change(h,"investigate",t);routeTo(w,h,h.impact);h.impact=null;
    }
    if(h.mode==="chase"&&!p.hidden&&distance(h,p)<.61&&visible(w,h,p)){
      w.capture="hound";return true;
    }
    if(h.mode==="cast"){
      if(!h.sealed&&h.trailIndex<h.trail.length)change(h,"trail",t);
      else if(h.sealed&&t-h.stageTime>=2.8){
        endScent(h);h.paceUntil=t+10+w.rng()*9;wander(w,h);
      }else return false;
    }
    const roaming=h.mode==="roam";
    if(roaming&&t>=h.paceUntil){
      h.brisk=!h.brisk;h.paceUntil=t+(h.brisk?2+w.rng()*2:10+w.rng()*12);
    }
    const speed=roaming?(h.brisk?2.55:1.55):sprint;
    const period=roaming?(h.brisk?.87:1.24):.58;
    if(track(w,h,dt,speed,period))return true;
    if(h.mode==="stunned")return false;
    if(h.mode==="approach"&&h.routeIndex===h.route.length)change(h,"trail",t);
    if(h.mode==="trail"&&h.trailIndex===h.trail.length)change(h,"cast",t);
    if(h.routeIndex===h.route.length){
      if((h.mode==="chase"&&!sighted)||h.mode==="investigate")resumeHunt(w,h);
      else if(h.mode==="roam"||h.mode==="frenzy")wander(w,h);
    }
    return false;
  }
  return {wake,step,enter,leave,enrage,trigger,sealSeconds};
}
if(typeof module!=="undefined"&&module.exports)module.exports=StationHunt;
