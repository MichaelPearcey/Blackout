"use strict";

function StationHunt({SIZE,CELL,cell,center,distance,search,clear,visible}){
  const trigger=3,sealSeconds=7,sprint=20,radius=.20;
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
      detour:[],gaitDistance:0,lastMark:origin,sealed:false,closedAt:null};
  }
  function mark(h,p,force=false){
    if(!h||h.sealed||h.mode==="gone")return;
    const d=distance(h.lastMark,p);
    if(d<.005||(!force&&d<.34))return;
    h.lastMark=spot(p);h.trail.push(h.lastMark);
  }
  function enter(w,locker){
    const h=w.hound;if(!h||h.sealed)return;
    // The locker door ends the exposed trail. No scent is left inside the shell.
    mark(h,w.player,true);mark(h,locker.approach,true);h.closedAt=w.player.time;
  }
  function leave(w){
    const h=w.hound;if(!h)return;
    h.closedAt=null;if(!h.sealed)mark(h,w.player,true);
  }
  function change(h,mode,time){h.mode=mode;h.stageTime=time;h.detour.length=0;}
  function beginRetreat(w,h){
    change(h,"retreat",w.player.time);
    const here=cell(h.x,h.z),field=search(w,here);
    // Pick an actual passage leading away from the last scent, then leave the floor.
    let best=-1,score=-Infinity;
    for(let i=0;i<field.dist.length;i++)if(field.dist[i]===6){
      const b=center(i),s=distance(b,h.lastMark)+(w.links[i].length===1?4:0);
      if(s>score){score=s;best=i;}
    }
    h.route=[center(here)];
    const path=[];for(let i=best;i!==here&&i>=0;i=field.parent[i])path.push(center(i));
    h.route.push(...path.reverse());h.routeIndex=0;
  }
  function walkable(w,a,b){
    const d=distance(a,b),n=Math.ceil(d/.16);
    for(let k=1;k<=n;k++){
      const f=k/n;if(!clear(w,a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f,radius))return false;
    }
    return true;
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
  function track(w,h,budget){
    const retreat=h.mode==="retreat",trailing=h.mode==="trail";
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
      h.x=x;h.z=z;h.yaw=Math.atan2(dx,dz);h.gaitDistance+=length;budget-=length;
      if(!retreat&&!w.player.hidden&&distance(h,w.player)<.61&&visible(w,h,w.player)){w.capture="hound";return true;}
    }
    return false;
  }
  function step(w,dt,moved){
    const h=w.hound;if(!h||!h.onDuty)return false;
    const p=w.player,t=p.time;
    if(!p.hidden&&!h.sealed)mark(h,p,!moved);
    if(p.hidden&&h.closedAt!==null&&t-h.closedAt>=sealSeconds)h.sealed=true;
    if(h.mode==="cast"){
      if(!h.sealed&&h.trailIndex<h.trail.length)change(h,"trail",t);
      else if(h.sealed&&t-h.stageTime>=2.8)beginRetreat(w,h);
      else{
        if(!h.sealed&&!p.hidden&&distance(h,p)<.61&&visible(w,h,p)){w.capture="hound";return true;}
        return false;
      }
    }
    if(track(w,h,(h.mode==="retreat"?8:sprint)*dt))return true;
    if(h.mode==="approach"&&h.routeIndex===h.route.length)change(h,"trail",t);
    if(h.mode==="trail"&&h.trailIndex===h.trail.length)change(h,"cast",t);
    if(h.mode==="retreat"&&h.routeIndex===h.route.length){
      h.onDuty=false;change(h,"gone",t);h.trail.length=0;h.route.length=0;
    }
    return false;
  }
  return {wake,step,enter,leave,trigger,sealSeconds};
}
if(typeof module!=="undefined"&&module.exports)module.exports=StationHunt;
