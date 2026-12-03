"use strict";
const StationLayout=(()=>{
  const kit=typeof StationFittings!=="undefined"?StationFittings:require("./fittings.js");
  const programs=[
    {name:"Pump chamber",equipment:["pump","pump","cabinet","bench"]},
    {name:"Relay control",equipment:["console","console","cabinet","table"]},
    {name:"Parts stores",equipment:["rack","pallet","rack","pallet"]},
    {name:"Repair shop",equipment:["bench","rack","bench","pallet"]},
    {name:"Crew quarters",equipment:["bunk","table","bunk","cabinet"]}
  ];
  function shuffle(list,rng){for(let i=list.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;}
  function footprint(shape,x,z,w,h){
    const armX=Math.max(2,Math.ceil(w*.44)),armZ=Math.max(2,Math.ceil(h*.45));
    const x0=Math.floor((w-armX)/2),z0=Math.floor((h-armZ)/2);
    const middleX=x>=x0&&x<x0+armX,middleZ=z>=z0&&z<z0+armZ;
    switch(shape){
      case "L":return x<armX||z<armZ;
      case "T":return z<armZ||middleX;
      case "cross":return middleX||middleZ;
      case "notched":return !(x<2&&z>=h-2);
      default:return true;
    }
  }
  function build(size,C,rng,links,connect,adjacent){
    const count=size*size,roomAt=Array(count).fill(null),hallAt=Array(count).fill(null);
    const rooms=[],halls=[],entries=[],props=[],solidsAt=Array.from({length:count},()=>[]);
    const kinds=shuffle(programs.slice(),rng),shapes=shuffle(["rectangle","L","T","cross","notched"],rng);
    const int=(a,b)=>a+Math.floor(rng()*(b-a+1));
    // Each service block leaves a walkable perimeter. Irregular footprints
    // and both orientations keep adjacent blocks from sharing the same plan.
    for(let bz=0;bz<size;bz+=9)for(let bx=0;bx<size;bx+=9){
      const n=rooms.length,horizontal=rng()<.5,large=n%5===0,breadth=large?0:(rng()<.65?2:3);
      if(breadth){
        const length=int(6,9),offset=int(0,9-length),h={width:breadth,axis:horizontal?"x":"z",cells:[]};
        for(let a=0;a<length;a++)for(let b=0;b<breadth;b++){
          const x=bx+(horizontal?a+offset:b),z=bz+(horizontal?b:a+offset),i=z*size+x;
          h.cells.push(i);hallAt[i]=h;
        }
        halls.push(h);
      }
      const w=int(large?6:4,Math.min(7,8-(horizontal?0:breadth))),h=int(large?6:4,Math.min(7,8-(horizontal?breadth:0)));
      const ox=bx+int(Math.max(1,horizontal?0:breadth),8-w),oz=bz+int(Math.max(1,horizontal?breadth:0),8-h);
      const flipX=rng()<.5,flipZ=rng()<.5,program=kinds[n%kinds.length],shape=shapes[(n+Math.floor(n/5))%5];
      const room={id:n,name:program.name,shape,height:large?5.65:4.45+rng()*.65,cells:[],doors:[],props:[],w,h,ox,oz};
      for(let z=0;z<h;z++)for(let x=0;x<w;x++)if(footprint(shape,flipX?w-1-x:x,flipZ?h-1-z:z,w,h)){
        const i=(oz+z)*size+ox+x;roomAt[i]=room;room.cells.push(i);
      }
      rooms.push(room);
      // A fitting sits between four navigation centres. The aisles through
      // those centres remain clear for pursuers, the scanner and exit lights.
      const anchors=[];
      for(const i of room.cells){const x=i%size,z=Math.floor(i/size);
        if(x>ox&&z>oz&&[i-1,i-size,i-size-1].every(j=>roomAt[j]===room))anchors.push(i);
      }
      shuffle(anchors,rng);
      const amount=Math.min(anchors.length,Math.max(2,Math.round(anchors.length*(.38+rng()*.16))));
      const rowAngle=rng()<.5?0:Math.PI/2;
      for(let j=0;j<amount;j++){
        const i=anchors[j],type=program.equipment[j%program.equipment.length],spec=kit.models[type];
        const x=(i%size)*C,z=Math.floor(i/size)*C,yaw=rowAngle+(rng()<.3?Math.PI:0);
        const sideways=Math.abs(Math.sin(yaw))>.5,hw=(sideways?spec.depth:spec.width)/2,hd=(sideways?spec.width:spec.depth)/2;
        const prop={i,type,x,z,yaw,x1:x-hw,x2:x+hw,z1:z-hd,z2:z+hd,height:spec.height,cover:spec.cover};
        room.props.push(prop);props.push(prop);for(const j of [i,i-1,i-size,i-size-1])solidsAt[j].push(prop);
      }
    }
    const seen=new Uint8Array(count),neighbors=i=>[0,1,2,3].map(d=>adjacent(i,d)).filter(j=>j>=0);
    const start=roomAt.findIndex(r=>!r),stack=[start];seen[start]=1;
    while(stack.length){
      const i=stack.at(-1),choices=neighbors(i).filter(j=>!roomAt[j]&&!seen[j]);
      if(!choices.length){stack.pop();continue;}
      const j=choices[int(0,choices.length-1)];connect(i,j);seen[j]=1;stack.push(j);
    }
    for(let i=0;i<count;i++)for(const d of [1,2]){
      const j=adjacent(i,d);if(j<0||links[i].includes(j))continue;
      if(roomAt[i]){if(roomAt[j]===roomAt[i])connect(i,j);}
      else if(!roomAt[j]&&((hallAt[i]&&hallAt[j]===hallAt[i])||rng()<.105))connect(i,j);
    }
    for(const room of rooms){
      const options=[];
      for(const inside of room.cells)for(let d=0;d<4;d++){
        const outside=adjacent(inside,d),far=adjacent(inside,(d+2)%4);
        if(outside>=0&&!roomAt[outside]&&far>=0&&roomAt[far]===room)options.push({inside,outside,far});
      }
      shuffle(options,rng);const target=int(2,4);
      for(const door of options){
        if(room.doors.some(a=>Math.abs(a.inside%size-door.inside%size)+Math.abs(Math.floor(a.inside/size)-Math.floor(door.inside/size))<3))continue;
        connect(door.inside,door.outside);room.doors.push(door);entries.push({start:door.outside,near:door.inside,far:door.far});
        if(room.doors.length===target)break;
      }
    }
    return {rooms,roomAt,halls,hallAt,entries,props,solidsAt};
  }
  return {build};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=StationLayout;
