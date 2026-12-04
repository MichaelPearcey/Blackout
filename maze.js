"use strict";
const BlackoutMaze = (() => {
  const layout=typeof StationLayout!=="undefined"?StationLayout:require("./layout.js");
  const SIZE=72, CELL=3.8, GOAL=5, VECTORS=[[0,-1],[1,0],[0,1],[-1,0]];
  const SPEED={patrol:.97, investigate:1.31, search:.85, chase:4.55, inspect:1.5,charge:22,burst:8.8};
  const hunt=(typeof StationHunt!=="undefined"?StationHunt:require("./hunt.js"))({SIZE,CELL,cell,center,distance,search,clear,visible,listen});
  const ECHO_WINDUP=1.35;
  const egress=(typeof StationEgress!=="undefined"?StationEgress:require("./egress.js"))({CELL,VECTORS,center,cell,search});
  // Reach in metres for a patrol in an unobstructed passage.
  const noises={step:[7,"Footsteps"],run:[21,"Running"],burst:[32,"Burst"],scan:[27,"Scanner pulse"],
    latch:[11,"Latch click"],locker:[25,"Locker clank"],slam:[36,"Locker slam"],
    can:[39,"Tin clatter"],parts:[48,"Spilled parts"]};
  const waveSpeed=68,echoHearing=1.48;
  const SECTORS=["A / PUMP HALL","B / RELAY WORKS","C / AIR INTAKE","D / SWITCHGEAR"];
  function sector(i){return SECTORS[(i%SIZE>=SIZE/2?1:0)+(Math.floor(i/SIZE)>=SIZE/2?2:0)];}
  function random(seed) {
    return () => {seed|=0; seed=seed+0x6D2B79F5|0;let n=Math.imul(seed^seed>>>15,1|seed);n=n+Math.imul(n^n>>>7,61|n)^n;return ((n^n>>>14)>>>0)/4294967296;};
  }
  function center(i){return {x:((i%SIZE)+.5)*CELL,z:(Math.floor(i/SIZE)+.5)*CELL};}
  function cell(x,z){return Math.max(0,Math.min(SIZE-1,Math.floor(x/CELL)))+SIZE*Math.max(0,Math.min(SIZE-1,Math.floor(z/CELL)));}
  function adjacent(i,d){const x=i%SIZE+VECTORS[d][0],z=Math.floor(i/SIZE)+VECTORS[d][1];return x>=0&&x<SIZE&&z>=0&&z<SIZE?z*SIZE+x:-1;}
  function search(world,start) {
    const parent=Array(SIZE*SIZE).fill(-1),dist=parent.slice(),q=[start];dist[start]=0;
    for(let k=0;k<q.length;k++){const from=q[k];for(const to of world.links[from])if(dist[to]<0){parent[to]=from;dist[to]=dist[from]+1;q.push(to);}}
    return {parent,dist};
  }
  function path(world,from,to){const {parent}=search(world,from),out=[to];while(out[0]!==from){const p=parent[out[0]];if(p<0)return [];out.unshift(p);}return out;}
  function distance(a,b){return Math.hypot(a.x-b.x,a.z-b.z);}
  function beamProfile(slopeSquared){
    return .79*Math.exp(-27*slopeSquared)+.21*Math.exp(-5.2*slopeSquared);
  }
  function generate(seed) {
    const rng=random(seed),count=SIZE*SIZE,links=Array.from({length:count},()=>[]);
    const connect=(a,b)=>{links[a].push(b);links[b].push(a);};
    const plan=layout.build(SIZE,CELL,rng,links,connect,adjacent);
    const entry=plan.entries[Math.floor(rng()*plan.entries.length)],start=entry.start;
    const world={...plan,seed,rng,start,links,walls:[],wallAt:Array(count*4).fill(null),items:[],enemies:[],lockers:[],lockerAt:Array(count).fill(null),sounds:[],soundId:0,goal:GOAL,firstMoveAt:null};
    const {dist}=search(world,start);
    const edges=Array.from({length:count},(_,i)=>i).filter(i=>VECTORS.some((_,d)=>adjacent(i,d)<0));
    world.exit=edges.reduce((a,b)=>dist[a]>=dist[b]?a:b);
    world.exitSide=VECTORS.findIndex((_,d)=>adjacent(world.exit,d)<0);
    const door=center(world.exit);world.door={x:door.x+VECTORS[world.exitSide][0]*(CELL/2-.18),z:door.z+VECTORS[world.exitSide][1]*(CELL/2-.18)};
    for(let i=0;i<count;i++){const x=i%SIZE*CELL,z=Math.floor(i/SIZE)*CELL;for(let d=0;d<4;d++){
      const n=adjacent(i,d);if(n>=0&&(links[i].includes(n)||n<i))continue;
      const w=[[x,z,x+CELL,z],[x+CELL,z,x+CELL,z+CELL],[x,z+CELL,x+CELL,z+CELL],[x,z,x,z+CELL]][d];
      const wall={x1:w[0],z1:w[1],x2:w[2],z2:w[3],i,d,exit:i===world.exit&&d===world.exitSide};
      world.walls.push(wall);world.wallAt[i*4+d]=wall;if(n>=0)world.wallAt[n*4+(d+2)%4]=wall;
    }}
    const chosen=[entry.far];
    // Every district has a fuse. The first few are within a reasonable
    // exploration radius, while the evacuation route still spans the station.
    for(const room of world.rooms){
      if(room===world.roomAt[entry.far])continue;
      const choices=room.cells.filter(i=>!room.doors.some(d=>d.inside===i));
      chosen.push(choices[Math.floor(rng()*choices.length)]??room.cells[0]);
    }
    for(const radius of [10,18,26]){
      const eligible=dist.map((n,i)=>n>=radius&&n<radius+4&&!world.roomAt[i]&&!chosen.includes(i)?i:-1).filter(i=>i>=0);
      if(eligible.length)chosen.push(eligible[Math.floor(rng()*eligible.length)]);
    }
    world.items=chosen.map(i=>({i,...center(i),taken:false}));
    populateEnemies(world,dist);
    placeClutter(world);
    placeLockers(world);
    world.lampField=buildLampField(world);
    const facing=center(entry.near),pos=center(start);
    world.player={...pos,yaw:Math.atan2(facing.x-pos.x,pos.z-facing.z),pitch:0,beam:true,battery:100,stamina:100,exhausted:false,collected:0,time:0,scan:0,cooldown:0,stride:0,bob:0,
      crouched:false,eye:1.57,hidden:null,stepDistance:0,burstLeft:0,burstCooldown:0,velocity:{x:0,z:0},noise:"Quiet",sanity:100};
    return world;
  }
  function populateEnemies(w,fromStart){
    // Circuits are assigned once. A silent player can watch a patrol pass and double back.
    const pick=list=>list[Math.floor(w.rng()*list.length)];
    const reserved=new Set(w.items.map(item=>item.i));
    const entry=center(w.start),entryRoom=w.roomAt[w.items[0].i];
    const cells=w.links.map((_,i)=>i).filter(i=>fromStart[i]>=18&&distance(center(i),entry)>=52&&i!==w.exit&&!reserved.has(i));
    const nearbyFuses=w.items.filter(f=>w.roomAt[f.i]!==entryRoom&&fromStart[f.i]>=13&&distance(f,entry)>=34)
      .sort((a,b)=>fromStart[a.i]-fromStart[b.i]);
    const exitPath=path(w,w.start,w.exit),along=f=>exitPath[Math.floor((exitPath.length-1)*f)];
    const posts=[0,1,3,5,8].map(index=>nearbyFuses[index].i).concat([along(.28),along(.48),along(.73),w.exit]);
    const spacing=new Float32Array(w.links.length).fill(Infinity);
    w.echoes=[];
    for(let n=0;n<15;n++){
      const echo=n>=12,post=posts[n]??(n===13?along(.43):n===14?along(.81):null);
      const local=post!==null?search(w,post).dist:null;
      const available=cells.filter(i=>spacing[i]>=6&&(!echo||fromStart[i]>=25&&distance(center(i),entry)>=75));
      let pool=available;
      if(local){
        const near=available.filter(i=>local[i]>=4&&local[i]<=(n===0?8:12));
        if(near.length)pool=near;
      }else if(n===12){
        const near=available.filter(i=>fromStart[i]<=37);
        if(near.length)pool=near;
      }else{
        const spread=available.filter(i=>spacing[i]>=18);if(spread.length)pool=spread;
      }
      const i=pick(pool),field=search(w,i).dist;
      for(let j=0;j<spacing.length;j++)spacing[j]=Math.min(spacing[j],field[j]);
      const target=pick(w.links[i]),pos=center(i),next=center(target);
      const e={...pos,i,target,previous:i,kind:echo?"echo":"stalker",mode:"patrol",onDuty:false,
        deployAfter:echo?52+(n-12)*7:30+n*1.8,destination:-1,clue:-1,route:[],memory:0,alert:0,
        heading:[0,0],visited:[],examined:new Set(),witness:null,latch:0,looking:0,phase:w.rng()*6,held:false,
        yaw:Math.atan2(next.x-pos.x,next.z-pos.z),nextWatchAt:0,watchUntil:0,noticedFor:0};
      if(echo){
        Object.assign(e,{signal:0,stageTime:0,soundTarget:null});w.echoes.push(e);
      }else if(local){
        const turnoffs=w.links.map((_,j)=>j).filter(j=>local[j]>=4&&local[j]<=9&&field[j]>=4&&fromStart[j]>=12&&w.roomAt[j]!==entryRoom);
        e.beat=[post,pick(turnoffs)??i,i];e.beatIndex=0;
      }
      w.enemies.push(e);
    }
  }
  function placeClutter(w){
    w.clutter=[];w.falling=[];
    for(const prop of w.props){
      if(prop.type!=="bench"&&prop.type!=="rack")continue;
      const rack=prop.type==="rack",sn=Math.sin(prop.yaw),cs=Math.cos(prop.yaw);
      const side=rack?.56:-.68,edge=rack?.51:.55,y=rack?1.732:1.005;
      const o={type:rack?"can":"parts",x:prop.x+side*cs+edge*sn,z:prop.z-side*sn+edge*cs,y:y+.16,
        nx:sn,nz:cs,yaw:prop.yaw,dropAt:null,flight:Math.sqrt(2*y/9.81),floor:rack?.14:.105};
      prop.loose=o;w.clutter.push(o);
    }
  }
  function loosePose(o,time){
    if(o.dropAt===null)return {x:o.x,y:o.y,z:o.z,tilt:0};
    const t=Math.max(0,time-o.dropAt),hit=.13+o.flight,after=Math.max(0,t-hit);
    const fall=Math.max(0,t-.13),bounce=after<.32?Math.abs(Math.sin(after/.32*Math.PI*2))*.105*(1-after/.32):0;
    const slide=.37*Math.min(1,t/.13)+.58*Math.min(1,fall/o.flight)+.26*Math.min(1,after/.45);
    return {x:o.x+o.nx*slide,z:o.z+o.nz*slide,y:Math.max(o.floor,o.y-4.905*fall*fall)+bounce,
      tilt:Math.min(Math.PI/2,2.75*t)+bounce*.8};
  }
  function brushFurniture(w,from,to,running){
    const dist=(p,q)=>Math.hypot(Math.max(q.x1-p.x,0,p.x-q.x2),Math.max(q.z1-p.z,0,p.z-q.z2));
    for(const prop of w.solidsAt[cell(to.x,to.z)]){
      const o=prop.loose;if(!o||o.dropAt!==null)continue;
      const gap=dist(to,prop);
      if(gap>(running?.57:.33)||gap>dist(from,prop)+.00001)continue;
      o.dropAt=w.player.time;w.falling.push(o);
    }
  }
  function placeLockers(w){
    const reached=new Uint8Array(w.links.length);
    const order=w.links.map((_,i)=>i);
    for(let k=order.length-1;k>0;k--){const j=Math.floor(w.rng()*(k+1));[order[k],order[j]]=[order[j],order[k]];}
    order.unshift(w.start);
    for(const i of order){
      if(i===w.exit||reached[i])continue;
      const faces=[0,1,2,3].filter(d=>{const wall=w.wallAt[i*4+d];return wall&&!wall.exit&&!wall.locker;});
      if(!faces.length)continue;
      const d=faces[Math.floor(w.rng()*faces.length)],dir=VECTORS[d],mid=center(i),wall=w.wallAt[i*4+d];
      const locker={i,d,x:mid.x+dir[0]*(CELL/2-.28),z:mid.z+dir[1]*(CELL/2-.28),nx:-dir[0],nz:-dir[1]};
      locker.approach={x:locker.x+locker.nx*.83,z:locker.z+locker.nz*.83};
      w.lockers.push(locker);w.lockerAt[i]=locker;wall.locker=locker;
      const visited=new Set([i]);let fringe=[i];reached[i]=1;
      for(let depth=0;depth<4;depth++){const next=[];for(const a of fringe)for(const b of w.links[a])if(!visited.has(b)){
        visited.add(b);reached[b]=1;next.push(b);
      }fringe=next;}
    }
  }
  function clear(world,x,z,r=.30){
    if(x<r||z<r||x>SIZE*CELL-r||z>SIZE*CELL-r)return false;
    const pad=r+.10,loX=Math.max(0,Math.floor((x-pad)/CELL)),hiX=Math.min(SIZE-1,Math.floor((x+pad)/CELL)),
      loZ=Math.max(0,Math.floor((z-pad)/CELL)),hiZ=Math.min(SIZE-1,Math.floor((z+pad)/CELL));
    for(let iz=loZ;iz<=hiZ;iz++)for(let ix=loX;ix<=hiX;ix++){
      for(const solid of world.solidsAt[iz*SIZE+ix]){
        const ox=x-Math.max(solid.x1,Math.min(solid.x2,x)),oz=z-Math.max(solid.z1,Math.min(solid.z2,z));
        if(ox*ox+oz*oz<r*r)return false;
      }
      for(let d=0;d<4;d++){
      const wall=world.wallAt[(iz*SIZE+ix)*4+d];if(!wall)continue;
      const ex=x-Math.max(wall.x1,Math.min(wall.x2,x)),ez=z-Math.max(wall.z1,Math.min(wall.z2,z));
      if(ex*ex+ez*ez<pad*pad)return false;
      }
    }
    return true;
  }
  function move(world,actor,dx,dz,r=.30){if(clear(world,actor.x+dx,actor.z,r))actor.x+=dx;if(clear(world,actor.x,actor.z+dz,r))actor.z+=dz;}
  // Grid traversal shares the same wall faces between sight and the software renderer.
  function rayWall(w,x,z,dx,dz,limit=Infinity){
    let ix=Math.floor(x/CELL),iz=Math.floor(z/CELL);
    const sx=Math.sign(dx),sz=Math.sign(dz),stepX=dx?CELL/Math.abs(dx):Infinity,stepZ=dz?CELL/Math.abs(dz):Infinity;
    let tx=dx?((ix+(sx>0?1:0))*CELL-x)/dx:Infinity,tz=dz?((iz+(sz>0?1:0))*CELL-z)/dz:Infinity;
    while(ix>=0&&ix<SIZE&&iz>=0&&iz<SIZE){
      const alongX=tx<=tz,t=alongX?tx:tz;if(t>=limit||!Number.isFinite(t))return null;
      const i=iz*SIZE+ix,d=alongX?(sx>0?1:3):(sz>0?2:0),wall=w.wallAt[i*4+d];
      if(wall)return {wall,t,i,d,u:alongX?z+dz*t:x+dx*t};
      if(Math.abs(tx-tz)<.0000001){
        const cornerSide=alongX?(sz>0?2:0):(sx>0?1:3),edge=w.wallAt[i*4+cornerSide];
        if(edge)return {wall:edge,t,i,d:cornerSide,u:alongX?x+dx*t:z+dz*t};
        const across=adjacent(i,cornerSide),other=across>=0?w.wallAt[across*4+d]:null;
        if(other)return {wall:other,t,i:across,d,u:alongX?z+dz*t:x+dx*t};
      }
      if(alongX){ix+=sx;tx+=stepX;}else{iz+=sz;tz+=stepZ;}
    }
    return null;
  }
  function obstructed(w,a,b,height=1.45,padding=0){
    const dx=b.x-a.x,dz=b.z-a.z;
    const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-padding)/CELL)),x1=Math.min(SIZE-1,Math.floor((Math.max(a.x,b.x)+padding)/CELL));
    const z0=Math.max(0,Math.floor((Math.min(a.z,b.z)-padding)/CELL)),z1=Math.min(SIZE-1,Math.floor((Math.max(a.z,b.z)+padding)/CELL));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)for(const q of w.solidsAt[z*SIZE+x]){
      if(q.cover<height)continue;
      const left=q.x1-padding,right=q.x2+padding,near=q.z1-padding,far=q.z2+padding;
      if(!dx&&(a.x<=left||a.x>=right)||!dz&&(a.z<=near||a.z>=far))continue;
      const tx0=dx?(left-a.x)/dx:-Infinity,tx1=dx?(right-a.x)/dx:Infinity;
      const tz0=dz?(near-a.z)/dz:-Infinity,tz1=dz?(far-a.z)/dz:Infinity;
      if(Math.max(0,Math.min(tx0,tx1),Math.min(tz0,tz1))<Math.min(1,Math.max(tx0,tx1),Math.max(tz0,tz1)))return true;
    }
    return false;
  }
  function visible(w,a,b){return !rayWall(w,a.x,a.z,b.x-a.x,b.z-a.z,1)&&!obstructed(w,a,b,Math.min(a.eye??1.45,b.eye??1.45));}
  function hasFixture(w,i){
    const room=w.roomAt[i];
    return i===w.start||(room?i%13===0||i===room.cells[Math.floor(room.cells.length/2)]:i%10===0);
  }
  // Each tile has its own edge samples so a lamp cannot bleed across a closed wall.
  function buildLampField(w){
    const field=new Float32Array(w.links.length*9);
    for(let i=0;i<w.links.length;i++){
      if(!hasFixture(w,i))continue;
      const lamp=center(i),col=i%SIZE,row=Math.floor(i/SIZE);
      for(let z=Math.max(0,row-1);z<=Math.min(SIZE-1,row+1);z++)for(let x=Math.max(0,col-1);x<=Math.min(SIZE-1,col+1);x++){
        const offset=(z*SIZE+x)*9;
        for(let j=0;j<9;j++){
          const dx=(x+.005+(j%3)*.495)*CELL-lamp.x,dz=(z+.005+Math.floor(j/3)*.495)*CELL-lamp.z;
          const strength=Math.max(0,1-(dx*dx+dz*dz)/25)**2;
          if(strength>field[offset+j]&&!rayWall(w,lamp.x,lamp.z,dx,dz,1))field[offset+j]=strength;
        }
      }
    }
    return field;
  }
  function lampLight(w,x,z,i=cell(x,z)){
    const u=Math.max(0,Math.min(2,2*(x/CELL-i%SIZE))),v=Math.max(0,Math.min(2,2*(z/CELL-Math.floor(i/SIZE))));
    const a=Math.min(1,Math.floor(u)),b=Math.min(1,Math.floor(v)),k=i*9+b*3+a,fx=u-a,fz=v-b,s=w.lampField;
    return (s[k]*(1-fx)+s[k+1]*fx)*(1-fz)+(s[k+3]*(1-fx)+s[k+4]*fx)*fz;
  }
  function nearby(world){const p=world.player;return world.items.find(o=>!o.taken&&distance(o,p)<1.65&&visible(world,p,o));}
  function atDoor(world){return distance(world.player,world.door)<1.9&&cell(world.player.x,world.player.z)===world.exit;}
  function lockerNear(w){
    const p=w.player,i=cell(p.x,p.z);
    const l=w.lockerAt[i];return l&&distance(l,p)<1.45&&
      ((l.x-p.x)*Math.sin(p.yaw)-(l.z-p.z)*Math.cos(p.yaw))>.30*distance(l,p)?l:null;
  }
  function interact(world){
    const p=world.player;
    if(p.hidden){
      const l=p.hidden;sound(world,"latch",l.approach);p.hidden=null;p.x=l.approach.x;p.z=l.approach.z;p.crouched=true;p.stepDistance=0;
      hunt.leave(world);return "leave";
    }
    const l=lockerNear(world);
    if(l){
      let witnessed=false;
      for(const e of world.enemies)if(e.onDuty&&e.kind!=="echo"&&senses(world,e).seen){
        e.witness=l;e.latch=0;e.held=false;e.mode="inspect";e.alert=1;e.destination=-1;e.looking=0;witnessed=true;
      }
      sound(world,p.crouched?"latch":p.burstLeft>0||p.noise==="Loud"?"slam":"locker",l.approach);
      hunt.enter(world,l);p.hidden=l;p.x=l.x+l.nx*.17;p.z=l.z+l.nz*.17;p.yaw=Math.atan2(l.nx,-l.nz);
      p.pitch=0;p.eye=1.48;p.beam=false;p.scan=0;p.bob=0;p.burstLeft=0;p.noise="Quiet";p.velocity={x:0,z:0};
      return witnessed?"witnessed":"hide";
    }
    const item=nearby(world);if(item&&p.collected<GOAL){
      item.taken=true;item.takenAt=p.time;p.collected++;p.battery=Math.min(100,p.battery+16);
      if(p.collected===hunt.trigger)hunt.wake(world);
      if(p.collected===GOAL)hunt.enrage(world);
      return p.collected===GOAL?"restored":"fuse";
    }
    if(atDoor(world))return p.collected>=GOAL?"win":"locked";return "";}
  function scan(world){const p=world.player;if(p.hidden||p.cooldown>0||p.collected>=GOAL)return false;p.scan=5;p.cooldown=12;sound(world,"scan");return true;}
  function toggle(world){const p=world.player;if(p.hidden||(!p.beam&&p.battery<8))return false;p.beam=!p.beam;return true;}
  function crouch(w){if(!w.player.hidden)w.player.crouched=!w.player.crouched;return w.player.crouched;}
  function burst(w){
    const p=w.player;if(p.hidden||p.burstCooldown>0)return false;
    p.burstLeft=1.25;p.burstCooldown=14;p.crouched=false;
    return true;
  }
  function limitLook(p){
    if(!p.hidden)return;
    const base=Math.atan2(p.hidden.nx,-p.hidden.nz),delta=p.yaw-base;
    p.yaw=base+Math.max(-.64,Math.min(.64,Math.atan2(Math.sin(delta),Math.cos(delta))));
    p.pitch=Math.max(-.24,Math.min(.24,p.pitch));
  }
  function guide(world){const p=world.player,here=cell(p.x,p.z);if(p.collected>=GOAL)return {route:egress.exitPath(world,here),target:world.door};
    const {dist}=search(world,here);const item=world.items.filter(o=>!o.taken).sort((a,b)=>dist[a.i]-dist[b.i]||distance(a,p)-distance(b,p))[0];return {route:path(world,here,item.i),target:item};}
  function sound(w,type,origin=w.player){
    const [reach,label]=noises[type],i=cell(origin.x,origin.z),hops=new Map([[i,0]]),queue=[i];
    // Only the loudest listener's neighbourhood can receive the wave.
    const limit=Math.ceil(reach*echoHearing/CELL)+2;
    for(let j=0;j<queue.length;j++){
      const a=queue[j],depth=hops.get(a)+1;if(depth>limit)break;
      for(const b of w.links[a])if(!hops.has(b)){hops.set(b,depth);queue.push(b);}
    }
    const event={id:++w.soundId,type,label,i,x:origin.x,z:origin.z,time:w.player.time,reach,hops,delivered:new Set()};
    w.sounds.push(event);
    if(!["step","run","burst"].includes(type))w.lastNoise=event;
    return event;
  }
  function soundDistance(w,n,e){
    const direct=distance(n,e);
    if(!rayWall(w,n.x,n.z,e.x-n.x,e.z-n.z,1))return direct;
    const end=cell(e.x,e.z),steps=n.hops.get(end);
    if(steps===undefined)return Infinity;
    // Sound that cannot travel straight must take open passages around the obstruction.
    return Math.max(direct,steps*CELL+distance(n,center(n.i))+distance(e,center(end)));
  }
  function listen(w,e,accept){
    let best=null,bestStrength=-1;
    for(const n of w.sounds){
      const radius=n.reach*(e.kind==="echo"?echoHearing:1);
      if((accept&&!accept(n))||n.delivered.has(e)||distance(n,e)>radius)continue;
      const travel=soundDistance(w,n,e);
      const age=w.player.time-n.time;
      if(travel>radius||travel>age*waveSpeed)continue;
      n.delivered.add(e);
      if(age-travel/waveSpeed>.14)continue;
      const strength=1-travel/radius;
      if(strength>=bestStrength){best=n;bestStrength=strength;}
    }
    if(!best)return null;
    const last=e.heard;
    if(last&&w.player.time-last.time<1.4&&bestStrength+.26<last.strength)return null;
    e.heard={type:best.type,x:best.x,z:best.z,time:w.player.time,strength:bestStrength,id:best.id,reach:best.reach};
    return best;
  }
  function senses(w,e){
    const p=w.player,dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
    if(p.hidden||d>16||!visible(w,e,p))return {seen:false,beam:false,d};
    const inverse=1/Math.max(d,.00001);
    const toward=(dx*Math.sin(e.yaw)+dz*Math.cos(e.yaw))*inverse;
    const facing=(-dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))*inverse;
    const beam=p.beam&&d<11&&Math.abs(p.pitch)<.65&&facing>.925;
    const range=p.beam?15:p.crouched?4.5:8.5;
    return {seen:beam||d<1.7||(d<range&&toward>(e.mode==="chase"?-.15:.32)),beam,d,facing:facing*Math.cos(p.pitch)};
  }
  function heard(w,e){
    const noise=listen(w,e);
    if(!noise)return -1;
    if(e.heard.strength<.22&&w.rng()<.55){
      const choices=w.links[noise.i];return choices[Math.floor(w.rng()*choices.length)];
    }
    return noise.i;
  }
  function stepToward(w,e,point,budget){
    const dx=point.x-e.x,dz=point.z-e.z,length=Math.hypot(dx,dz);
    if(length<.018)return true;
    const step=Math.min(length,budget);e.yaw=Math.atan2(dx,dz);
    move(w,e,dx/length*step,dz/length*step,.21);
    return distance(e,point)<.025;
  }
  function navigate(w,e,goal,budget){
    if(e.destination!==goal){
      e.destination=goal;e.route=path(w,cell(e.x,e.z),goal);
    }
    while(e.route.length&&distance(e,center(e.route[0]))<.035)e.route.shift();
    if(!e.route.length)return true;
    const stop=e.route[0];e.target=stop;
    if(stepToward(w,e,center(stop),budget)){
      e.route.shift();e.previous=e.i;e.i=stop;
    }
    return !e.route.length;
  }
  function roam(w,e){
    if(e.beat){
      e.clue=e.beat[e.beatIndex];e.beatIndex=(e.beatIndex+1)%e.beat.length;
      e.mode="patrol";e.destination=-1;e.witness=null;e.looking=0;e.memory=0;return;
    }
    const i=cell(e.x,e.z),dist=search(w,i).dist;
    const options=dist.map((n,j)=>n>=6&&n<=17?j:-1).filter(j=>j>=0);
    e.clue=options.length?options[Math.floor(w.rng()*options.length)]:w.links[i][0];
    e.mode="patrol";e.destination=-1;e.witness=null;e.looking=0;e.memory=0;
  }
  function beginSearch(w,e){
    e.mode="search";e.memory=9+w.rng()*6;e.visited=[cell(e.x,e.z)];
    e.looking=.35+w.rng()*.65;e.clue=-1;e.destination=-1;
  }
  function guessBranch(w,e){
    const here=cell(e.x,e.z),from=center(here);let best=-Infinity;
    for(const next of w.links[here]){
      const pt=center(next),forward=((pt.x-from.x)*e.heading[0]+(pt.z-from.z)*e.heading[1])/CELL;
      const score=w.rng()*2.7+forward*.95-(e.visited.includes(next)?3:0);
      if(score>best){best=score;e.clue=next;}
    }
    e.visited.push(e.clue);
  }
  function findDisturbedSocket(w,e){
    for(let j=0;j<w.items.length;j++){
      const item=w.items[j];
      if(!item.taken||e.examined.has(j)||w.player.time-item.takenAt>28)continue;
      if(distance(e,item)>2.3||!visible(w,e,item))continue;
      e.examined.add(j);e.heading=[0,0];beginSearch(w,e);return;
    }
  }
  function advanceEnemy(w,e,dt){
    if(e.kind==="echo")return advanceEcho(w,e,dt);
    const p=w.player,perception=senses(w,e),noise=heard(w,e);
    e.held=perception.beam;
    if(perception.seen){
      const length=Math.hypot(p.velocity.x,p.velocity.z);
      if(length>.15)e.heading=[p.velocity.x/length,p.velocity.z/length];
      else if(e.mode!=="chase"){
        const d=Math.max(.01,perception.d);e.heading=[(p.x-e.x)/d,(p.z-e.z)/d];
      }
      e.witness=null;e.latch=0;e.looking=0;e.clue=cell(p.x,p.z);e.lastSeen={x:p.x,z:p.z};
      if(e.mode!=="chase"&&e.mode!=="watch"&&p.time>=e.nextWatchAt&&perception.d>=5.5&&perception.facing<.40){
        if(w.rng()<.38){
          e.mode="watch";e.watchUntil=p.time+7+w.rng()*7;e.noticedFor=0;
        }
      }
      if(e.mode==="watch"){
        e.yaw=Math.atan2(p.x-e.x,p.z-e.z);
        e.noticedFor=perception.facing>.78?e.noticedFor+dt:0;
        if(perception.d>3.8&&p.time<e.watchUntil&&e.noticedFor<.85&&!e.held){
          e.alert=0;return false;
        }
      }
      // A broken sightline cannot immediately give a chasing patrol another roll.
      e.nextWatchAt=p.time+22;e.mode="chase";e.alert=1;
      if(e.held)return false;
      // Keep to open corridors around tight corners even when the head is visible.
      const d=Math.max(.01,perception.d),sideX=(p.z-e.z)*.29/d,sideZ=(e.x-p.x)*.29/d;
      const clearSide=sign=>!rayWall(w,e.x+sideX*sign,e.z+sideZ*sign,p.x-e.x,p.z-e.z,1);
      if(clearSide(1)&&clearSide(-1)&&!obstructed(w,e,p,0,.22)){e.destination=-1;stepToward(w,e,p,SPEED.chase*dt);}
      else {if(navigate(w,e,e.clue,SPEED.chase*dt)&&!obstructed(w,e,p,0,.21))stepToward(w,e,p,SPEED.chase*dt); }
      return distance(e,p)<.66&&visible(w,e,p);
    }
    if(e.mode==="chase"||e.mode==="watch"){
      e.nextWatchAt=p.time+22;
      e.mode="investigate";e.destination=-1;e.memory=15;
    }
    if(noise>=0&&!e.witness){
      e.mode="investigate";e.clue=noise;e.memory=Math.max(15,e.heard.reach*.5);e.looking=0;e.lastSeen=null;e.heading=[0,0];
    }
    if(e.mode==="patrol")findDisturbedSocket(w,e);
    e.alert=e.mode==="inspect"||e.mode==="investigate"?1:0;
    if(e.mode==="inspect"){
      const l=e.witness;
      if(navigate(w,e,l.i,SPEED.inspect*dt)&&stepToward(w,e,l.approach,SPEED.inspect*dt)){
        e.yaw=Math.atan2(l.x-e.x,l.z-e.z);e.latch+=dt;
        if(e.latch>=1.45){
          if(p.hidden===l){w.capture="locker";return true;}
          e.witness=null;beginSearch(w,e);
        }
      }
      return false;
    }
    if(e.mode==="investigate"){
      e.memory-=dt;
      if(e.memory<=0||navigate(w,e,e.clue,SPEED.investigate*dt)){
        // Visit the actual last sighting if it was off the centre of the corridor.
        if(e.memory<=0||!e.lastSeen||stepToward(w,e,e.lastSeen,SPEED.investigate*dt)){
          e.lastSeen=null;beginSearch(w,e);
        }
      }
    }else if(e.mode==="search"){
      e.memory-=dt;
      if(e.memory<=0){roam(w,e);return false;}
      if(e.looking>0){e.looking-=dt;e.yaw+=dt*1.65;return false;}
      if(e.clue<0)guessBranch(w,e);
      if(navigate(w,e,e.clue,SPEED.search*dt)){e.clue=-1;e.looking=.28+w.rng()*.73;}
    }else{
      if(e.clue<0)roam(w,e);
      if(navigate(w,e,e.clue,SPEED.patrol*dt))roam(w,e);
    }
    return false;
  }
  function echoStage(w,e,mode){
    e.mode=mode;e.stageTime=w.player.time;e.signal++;e.destination=-1;
  }
  function advanceEcho(w,e,dt){
    const p=w.player,elapsed=p.time-e.stageTime;
    // Ignore later sounds once the first knock commits the charge to a line.
    if(e.mode==="windup"||e.mode==="charge"||e.mode==="recover"){
      for(const n of w.sounds)n.delivered.add(e);
      if(e.mode==="windup"){
        if(elapsed>=ECHO_WINDUP)echoStage(w,e,"charge");
        return false;
      }
      if(e.mode==="recover"){
        if(elapsed>=3.1){e.soundTarget=null;roam(w,e);}
        return false;
      }
      const budget=Math.min(e.remaining,SPEED.charge*dt);
      // Small swept steps catch contact with a pillar or player at full speed.
      for(let travel=0;travel<budget;){
        const step=Math.min(.13,budget-travel),x=e.x+e.heading[0]*step,z=e.z+e.heading[1]*step;
        if(!clear(w,x,z,.29)){echoStage(w,e,"recover");return false;}
        e.x=x;e.z=z;travel+=step;
        if(!p.hidden&&distance(p,e)<.75&&visible(w,e,p)){w.capture="echo";return true;}
      }
      e.remaining-=budget;if(e.remaining<.001)echoStage(w,e,"recover");
      return false;
    }
    const n=listen(w,e);
    if(n){
      e.soundTarget={x:n.x,z:n.z,i:n.i,expires:p.time+Math.max(8,n.reach*.50)};
      if(e.replyAt===undefined||p.time-e.replyAt>3.6)e.replyAt=p.time;
      e.mode="listen";
    }
    const target=e.soundTarget;
    if(target&&target.expires>p.time){
      const distanceToSound=distance(e,target);
      if(distanceToSound<20&&visible(w,e,target)){
        if(distanceToSound>.08)e.yaw=Math.atan2(target.x-e.x,target.z-e.z);
        e.heading=[Math.sin(e.yaw),Math.cos(e.yaw)];
        e.remaining=Math.min(25,distanceToSound+5.5);
        echoStage(w,e,"windup");return false;
      }
      navigate(w,e,target.i,2.8*dt);return false;
    }
    if(target){e.soundTarget=null;roam(w,e);}
    if(e.clue<0)roam(w,e);
    if(navigate(w,e,e.clue,1.65*dt))roam(w,e);
    return false;
  }
  function update(world,dt,input) {
    const p=world.player;p.time+=dt;p.scan=Math.max(0,p.scan-dt);p.cooldown=Math.max(0,p.cooldown-dt);
    p.yaw+=input.turn*dt*1.85;limitLook(p);
    const length=Math.hypot(input.x,input.z),walking=!p.hidden&&length>.04;
    if(p.stamina<1)p.exhausted=true;if(p.stamina>24)p.exhausted=false;
    const surging=p.burstLeft>0&&!p.crouched;
    const running=walking&&(surging||input.run&&!p.crouched&&!p.exhausted);
    const speed=surging?SPEED.burst:running?4.65:p.crouched?1.4:2.7;
    p.burstLeft=Math.max(0,p.burstLeft-dt);p.burstCooldown=Math.max(0,p.burstCooldown-dt);
    p.stamina=Math.max(0,Math.min(100,p.stamina+(running?-16:13)*dt));
    p.battery=Math.max(0,Math.min(100,p.battery+(p.beam?-.83:3.8)*dt));if(!p.battery)p.beam=false;
    const startX=p.x,startZ=p.z;
    if(walking){
      const s=speed*dt/Math.max(1,length),sn=Math.sin(p.yaw),cs=Math.cos(p.yaw);
      const dx=(input.x*cs+input.z*sn)*s,dz=(input.x*sn-input.z*cs)*s;
      if(!p.crouched)brushFurniture(world,p,{x:p.x+dx,z:p.z+dz},running);
      move(world,p,dx,dz);
    }
    const moved=Math.hypot(p.x-startX,p.z-startZ);
    if(world.firstMoveAt===null&&moved>.0001)world.firstMoveAt=p.time-dt;
    p.velocity.x=(p.x-startX)/Math.max(.001,dt);p.velocity.z=(p.z-startZ)/Math.max(.001,dt);
    const stepping=moved>.0001;
    if(stepping){
      p.stride+=moved*(running?2.6:3);p.bob=Math.sin(p.stride)*(p.crouched?.010:.028);
      p.stepDistance+=moved;
      if(p.stepDistance>=(running?2.05:1.45)){
        p.stepDistance=0;if(!p.crouched)sound(world,surging?"burst":running?"run":"step");
      }
    }else p.bob*=Math.max(0,1-8*dt);
    p.noise=stepping&&!p.crouched?(running?"Loud":"Footsteps"):"Quiet";
    p.eye+=((p.hidden?1.48:p.crouched?1.01:1.57)-p.eye)*(1-Math.exp(-12*dt));
    for(let j=world.falling.length-1;j>=0;j--){
      const o=world.falling[j];if(p.time-o.dropAt<.13+o.flight)continue;
      sound(world,o.type==="can"?"can":"parts",loosePose(o,o.dropAt+.13+o.flight));world.falling.splice(j,1);
    }
    while(world.sounds.length&&p.time-world.sounds[0].time>2.5)world.sounds.shift();
    let threat=0,boots=0,bootPan=0,bootRun=false,lost=false,watched=false;
    for(const e of world.enemies){
      if(!e.onDuty){
        if(world.firstMoveAt===null||p.time-world.firstMoveAt<e.deployAfter)continue;
        // Release distant patrols out of view. For a nearer post, all of the
        // creature's silhouette must be behind a wall before it can enter.
        const d=distance(e,p);
        if(d<26)continue;
        if(d<38){
          const dx=e.x-p.x,dz=e.z-p.z,sx=dz*.8/d,sz=-dx*.8/d;
          if([-1,0,1].some(s=>!rayWall(world,p.x,p.z,dx+s*sx,dz+s*sz,1)))continue;
        }
        e.onDuty=true;
        for(const n of world.sounds)n.delivered.add(e);
      }
      const oldX=e.x,oldZ=e.z;
      if(advanceEnemy(world,e,dt)){lost=true;break;}
      if(e.mode==="watch")watched=true;
      const d=distance(e,p);
      if(e.kind==="echo"){
        if(!p.hidden&&(e.mode==="windup"||e.mode==="charge"))threat=Math.max(threat,Math.max(0,1-d/22)*.85);
      }else if(d<14){
        const sight=visible(world,e,p);
        if(!p.hidden&&e.mode==="chase"&&sight)threat=Math.max(threat,1-d/14);
        const loudness=(1-d/14)*(sight?1:.27);
        if(loudness>boots&&Math.hypot(e.x-oldX,e.z-oldZ)>.001){
          boots=loudness;bootRun=e.mode==="chase";
          bootPan=Math.max(-1,Math.min(1,((e.x-p.x)*Math.cos(p.yaw)+(e.z-p.z)*Math.sin(p.yaw))/Math.max(.01,d)));
        }
      }
    }
    if(!lost)lost=hunt.step(world,dt,stepping);
    const evac=egress.route(world);
    const light=p.hidden?0:Math.max(lampLight(world,p.x,p.z),p.beam?.74:0,evac?egress.spill(evac.fixtures[0],p.x,p.z):0);
    const sanityRate=-.56+1.5*light-(watched?2.7:0);
    p.sanity=Math.max(0,Math.min(100,p.sanity+sanityRate*dt));
    return {lost,threat,running,walking:stepping,crouched:p.crouched,boots,bootPan,bootRun};
  }
  return {SIZE,CELL,GOAL,SPEED,egress,HOUND_FUSE:hunt.trigger,SCENT_SEAL:hunt.sealSeconds,loosePose,ECHO_WINDUP,VECTORS,random,generate,center,cell,adjacent,search,path,distance,clear,move,visible,rayWall,hasFixture,lampLight,beamProfile,nearby,atDoor,lockerNear,interact,scan,toggle,crouch,burst,limitLook,sector,guide,update};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=BlackoutMaze;
