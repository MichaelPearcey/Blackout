"use strict";

// Fixtures use the same exit-rooted wiring in the hardware and software views.
function StationEgress({CELL,VECTORS,center,cell,search}){
  const lookahead=12;
  function wiring(w){
    if(!w.evacWiring)w.evacWiring={...search(w,w.exit),fixtures:new Array(w.links.length)};
    return w.evacWiring;
  }
  function fixture(w,i){
    const net=wiring(w);
    if(net.fixtures[i])return net.fixtures[i];
    const next=net.parent[i],p=center(i),q=next<0?w.door:center(next);
    const dx=Math.sign(q.x-p.x),dz=Math.sign(q.z-p.z),alongX=dx!==0;
    const side=VECTORS.findIndex(v=>v[0]===dx&&v[1]===dz);
    const walls=[(side+3)%4,(side+1)%4].filter(d=>w.wallAt[i*4+d]);
    const wall=walls.find(d=>!w.wallAt[i*4+d].locker)??walls[0];
    const ceiling=w.roomAt[i]?.height??3.35;
    const suspended=wall===undefined,[nx,nz]=suspended?[0,0]:VECTORS[wall];
    const x=p.x+dx*.18+nx*(CELL/2-.19),z=p.z+dz*.18+nz*(CELL/2-.19);
    const y=suspended?2.77:w.wallAt[i*4+wall].locker?2.48:2.16;
    const pieces=[];
    const piece=(x,y,z,length,height,width,across,finish,slot=-1)=>{
      pieces.push({x,y,z,sx:across?length:width,sy:height,sz:across?width:length,finish,slot});
    };
    // The dark backplate and mounting clips stay in the station when the feed is off.
    piece(x,y,z,2.68,.145,.13,alongX,"case");
    for(const shift of [-1.24,1.24]){
      const ax=x+dx*shift,az=z+dz*shift;
      piece(ax,y,az,.07,.18,.17,alongX,"clip");
      if(suspended)piece(ax,(ceiling+y)/2,az,.035,ceiling-y,.035,alongX,"clip");
    }
    for(let j=0;j<4;j++){
      const shift=(j-1.5)*.59;
      piece(x+dx*shift-nx*.075,y-(suspended?.086:0),z+dz*shift-nz*.075,.52,suspended?.066:.085,suspended?.15:.045,alongX,"lens",j);
    }
    const gate=next<0,portal=gate||w.roomAt[i]!==w.roomAt[next],railCount=pieces.length;
    const mounts=[{x,y,z,pieces:pieces.slice()}];
    let lamp={x:x-nx*.36,y:y-.13,z:z-nz*.36,intensity:6.2};
    if(portal){
      const reach=CELL/2-(gate?.26:.19),mx=p.x+dx*reach,mz=p.z+dz*reach;
      const spread=gate?1.04:1.76,midY=gate?1.49:2.42,height=gate?1.9:.83;
      for(const sign of [-1,1]){
        const ax=mx-dz*spread*sign,az=mz+dx*spread*sign;
        piece(ax,midY,az,.145,height+.10,.115,!alongX,"case");
        piece(ax-dx*.065,midY,az-dz*.065,.072,height,.05,!alongX,"lens",4);
      }
      lamp={x:mx-dx*.42,y:2.35,z:mz-dz*.42,intensity:gate?15:11};
      mounts.push({x:mx,y:midY,z:mz,pieces:pieces.slice(railCount)});
    }
    return net.fixtures[i]={i,next,steps:net.dist[i],dx,dz,x,y,z,suspended,portal,gate,pieces,mounts,lamp};
  }
  function route(w){
    if(w.player.collected<w.goal)return null;
    const here=cell(w.player.x,w.player.z);
    if(w.evacRoute?.here===here)return w.evacRoute;
    const fixtures=[],byCell=new Map();
    for(let i=here;i>=0&&fixtures.length<lookahead;){
      const f=fixture(w,i);fixtures.push(f);byCell.set(i,f);i=f.next;
    }
    return w.evacRoute={here,fixtures,byCell};
  }
  function brightness(steps,slot,time){
    if(slot===4)return .88;
    const phase=time*1.08+steps*.64-slot*.16;
    const turn=phase-Math.floor(phase);
    const crest=Math.max(0,1-4.6*Math.min(turn,1-turn));
    return .16+.84*crest*crest;
  }
  function spill(f,x,z){
    if(!f)return 0;
    const d2=(x-f.lamp.x)**2+(z-f.lamp.z)**2;
    return Math.max(0,1-d2/(f.portal?17:12))*(f.portal?.62:.36);
  }
  function exitPath(w,here){
    const parent=wiring(w).parent,path=[];
    for(let i=here;i>=0;i=parent[i])path.push(i);
    return path;
  }
  return {fixture,route,exitPath,brightness,spill,lookahead};
}
if(typeof module!=="undefined"&&module.exports)module.exports=StationEgress;
