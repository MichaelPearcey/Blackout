"use strict";
class StationView {
  constructor(host) {
    this.host=host;
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
    const r=this.renderer;r.setPixelRatio(Math.min(devicePixelRatio||1,1.45));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
    r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=.88;r.setClearColor(0x06090a);
    host.replaceChildren(r.domElement);this.camera=new THREE.PerspectiveCamera(72,1,.055,65);this.camera.rotation.order="YXZ";
    this.geometry={box:new THREE.BoxGeometry(1,1,1),tube:new THREE.CylinderGeometry(1,1,1,10),orb:new THREE.SphereGeometry(1,10,8)};
    this.colors={};this.slowSeconds=0;this.resize();
  }
  resize(){const w=innerWidth,h=innerHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  adjustResolution(dt){
    this.slowSeconds=Math.max(0,this.slowSeconds+(dt>.055?dt:-dt));
    const r=this.renderer,ratio=r.getPixelRatio();
    if(this.slowSeconds>1.2&&ratio>.66){r.setPixelRatio(Math.max(.66,ratio*.80));this.slowSeconds=0;}
  }
  canvasTexture(canvas,repeat=false){const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;this.textures.push(t);return t;}
  beamTexture(angle){
    const c=document.createElement("canvas");c.width=c.height=256;
    const ctx=c.getContext("2d"),gradient=ctx.createRadialGradient(128,128,0,128,128,128);
    for(let i=0;i<=32;i++){
      const radius=i/32,slope=radius*Math.tan(angle);
      const level=Math.round(255*BlackoutMaze.beamProfile(slope*slope));
      gradient.addColorStop(radius,`rgb(${level},${level},${level})`);
    }
    ctx.fillStyle=gradient;ctx.fillRect(0,0,256,256);
    const texture=this.canvasTexture(c);texture.colorSpace=THREE.NoColorSpace;
    return texture;
  }
  surface(type){
    const c=document.createElement("canvas");c.width=c.height=512;const g=c.getContext("2d"),r=BlackoutMaze.random(type==="wall"?62016:708);
    const pixels=g.createImageData(512,512),coarse=new Float32Array(33*33);for(let i=0;i<coarse.length;i++)coarse[i]=r();
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){const k=(y*512+x)*4,fx=(x%16)/16,fy=(y%16)/16,ix=(y>>4)*33+(x>>4);
      const noise=(coarse[ix]*(1-fx)+coarse[ix+1]*fx)*(1-fy)+(coarse[ix+33]*(1-fx)+coarse[ix+34]*fx)*fy;
      const wall=type==="wall",paint=wall&&y>295, base=wall?(paint?74:111):type==="floor"?85:65;
      const grain=(noise-.5)*30+(r()-.5)*31,edge=wall?Math.max(0,(100-y)/100,(y-430)/85)*20:0;
      const b=base+grain-edge;pixels.data[k]=b+(paint?-6:3);pixels.data[k+1]=b+(paint?4:3);pixels.data[k+2]=b-3;pixels.data[k+3]=255;
    }g.putImageData(pixels,0,0);
    for(let i=0;i<160;i++){const x=r()*512,y=r()*512,w=1+r()*13,h=8+r()*124;const grad=g.createLinearGradient(x,y,x,y+h);grad.addColorStop(0,"rgba(38,28,16,"+(r()*.18)+")");grad.addColorStop(1,"rgba(38,28,16,0)");g.fillStyle=grad;g.fillRect(x,y,w,h);}
    if(type==="wall"){g.fillStyle="#333d38";g.fillRect(0,290,512,5);g.fillStyle="#95927a";g.fillRect(0,286,512,3);for(const x of [20,256,490])for(const y of [25,255,475]){g.fillStyle="#42463f";g.beginPath();g.arc(x,y,3.5,0,7);g.fill();g.fillStyle="#646760";g.fillRect(x-1,y,3,1);}}
    g.strokeStyle="#242b2677";g.lineWidth=2;g.strokeRect(1,1,510,510);
    for(let i=0;i<17;i++){let x=r()*512,y=r()*512;g.beginPath();g.moveTo(x,y);for(let j=0;j<4;j++){x+=(r()-.38)*14;y+=r()*10;g.lineTo(x,y);}g.lineWidth=r()+.3;g.strokeStyle="rgba(28,31,26,.3)";g.stroke();}
    return this.canvasTexture(c,true);
  }
  material(color,basic=false,props={}){const m=basic?new THREE.MeshBasicMaterial({color,...props}):new THREE.MeshStandardMaterial({color,roughness:.85,...props});this.materials.push(m);return m;}
  add(geo,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
    const obj=this.dummy;obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz);obj.scale.set(sx,sy,sz);obj.updateMatrix();
    const key=geo+mat.uuid;
    let batch=this.batches.get(key);if(!batch){batch={geo:this.geometry[geo],mat,mats:[]};this.batches.set(key,batch);}batch.mats.push(obj.matrix.clone());
  }
  batchScene(group=this.scene){for(const batch of this.batches.values()){const mesh=new THREE.InstancedMesh(batch.geo,batch.mat,batch.mats.length);batch.mats.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=!batch.mat.isMeshBasicMaterial;mesh.receiveShadow=true;group.add(mesh);}this.batches.clear();}
  part(group,geo,mat,x,y,z,sx,sy,sz){const m=new THREE.Mesh(this.geometry[geo],mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);group.add(m);return m;}
  sign(text,sub,fg,bg){const c=document.createElement("canvas");c.width=384;c.height=144;const g=c.getContext("2d");g.fillStyle=bg;g.fillRect(0,0,384,144);g.strokeStyle=fg;g.lineWidth=3;g.strokeRect(6,6,372,132);g.fillStyle=fg;g.font="bold 63px Arial";g.fillText(text,17,78);g.font="19px monospace";g.fillText(sub,20,115);return this.material(0xffffff,false,{map:this.canvasTexture(c)});}
  releaseChunk(chunk){
    if(!chunk.group)return;
    chunk.group.removeFromParent();
    chunk.group.traverse(obj=>{if(obj.isInstancedMesh)obj.dispose();});
    chunk.group=null;chunk.lights=[];
  }
  updateChunks(w,p){
    const here=BlackoutMaze.cell(p.x,p.z);if(here===this.lastCell)return;
    this.lastCell=here;const distance=this.chunkSpan,reach=30;
    this.lightSites.length=0;
    const x=p.x,z=p.z;
    for(const chunk of this.chunks){
      const dx=Math.max(chunk.cx*distance-x,0,x-(chunk.cx+1)*distance);
      const dz=Math.max(chunk.cz*distance-z,0,z-(chunk.cz+1)*distance);
      if(dx*dx+dz*dz>reach*reach){chunk.group?.removeFromParent();continue;}
      if(!chunk.group){
        chunk.group=new THREE.Group();chunk.lights=[];this.populate(chunk,chunk.group);
      }
      if(!chunk.group.parent)this.scene.add(chunk.group);
      chunk.used=++this.chunkClock;this.lightSites.push(...chunk.lights);
    }
    const resident=this.chunks.filter(c=>c.group);
    if(resident.length>24){
      const old=resident.filter(c=>!c.group.parent).sort((a,b)=>a.used-b.used);
      old.slice(0,resident.length-24).forEach(c=>this.releaseChunk(c));
    }
  }
  build(w){
    if(this.scene){this.chunks?.forEach(c=>this.releaseChunk(c));this.creatures.forEach(actor=>actor.driver.dispose(actor));this.scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();});this.scene.clear();this.materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.flash.shadow.dispose();}
    this.world=w;this.scene=new THREE.Scene();this.scene.fog=new THREE.FogExp2(0x06090a,.087);this.batches=new Map();this.materials=[];this.textures=[];this.dummy=new THREE.Object3D();this.lightSites=[];this.items=[];this.creatures=[];
    const mat=(...args)=>this.material(...args),r=BlackoutMaze.random(w.seed^1819),C=BlackoutMaze.CELL,N=BlackoutMaze.SIZE,L=C*N,H=3.35;
    const wall=mat(0xc4c7bc,false,{map:this.surface("wall")}),floor=mat(0xa4acaa,false,{map:this.surface("floor"),roughness:.4,metalness:.15}),ceiling=mat(0x92958b,false,{map:this.surface("ceiling")});
    floor.map.repeat.set(N,N);
    const metal=mat(0x454c49,false,{metalness:.45,roughness:.55}),dark=mat(0x242c2b),rust=mat(0x6b4935,false,{metalness:.38}),yellow=mat(0xac8750),caseMetal=mat(0x677065,false,{metalness:.32}),grate=mat(0x343e3d);
    const white=mat(0xb9d8c9,true),orange=mat(0xffb651,true),red=mat(0xed6240,true),green=mat(0x64efb4,true);
    const railFinish={case:dark,clip:metal,lens:mat(0x475248,false,{roughness:.48})};
    const box=(...a)=>this.add("box",...a),pipe=(...a)=>this.add("tube",...a);
    box(floor,L/2,-.09,L/2,L,.18,L);this.batchScene();
    const signs=["PUMP HALL","RELAY WORKS","AIR INTAKE","SWITCHGEAR"].map((name,i)=>this.sign("09-"+String.fromCharCode(65+i),name,"#c4c7a9","#333d37"));
    const exitPlate=this.sign("EXIT","EVACUATION  GATE","#b0d1b1","#214537");
    this.exitPlate=exitPlate;exitPlate.emissiveMap=exitPlate.map;exitPlate.emissive.setHex(0xd9ffe2);exitPlate.emissiveIntensity=0;
    const lockerShell=mat(0x435c54,false,{metalness:.32,roughness:.76});
    const lockerDoor=mat(0x59776b,false,{metalness:.25,roughness:.75});
    const lockerGlow=mat(0x8ce5be,true),lockerPlate=this.sign("REFUGE","PERSONNEL  LOCKER","#d7e6ce","#29473c");
    const finishes={};
    for(const [name,[color,roughness,metalness]] of Object.entries(StationFittings.finishes)){
      const emissive=name==="phosphor"||name==="amber"?color:0;
      const map=StationFittings.finishTexture(name);if(map)this.textures.push(map);
      finishes[name]=mat(color,false,{map,roughness,metalness,emissive,emissiveIntensity:.40});
    }
    const roomSigns=new Map(w.rooms.map(room=>[room.name,null]));
    for(const name of roomSigns.keys())roomSigns.set(name,this.sign(name.split(" ")[0].toUpperCase(),"09  /  "+name.toUpperCase(),"#e1cd9e","#34392f"));
    this.buildLooseObjects(w,finishes);
    const cellsPerChunk=8,across=Math.ceil(N/cellsPerChunk);this.chunkSpan=C*cellsPerChunk;
    this.chunkClock=0;this.lastCell=-1;this.doorLamp=null;
    this.chunks=Array.from({length:across*across},(_,i)=>({cx:i%across,cz:Math.floor(i/across),cells:[],walls:[],props:[],doors:[],lights:[],group:null,used:0}));
    const bucket=i=>this.chunks[Math.floor(Math.floor(i/N)/cellsPerChunk)*across+Math.floor(i%N/cellsPerChunk)];
    for(let i=0;i<N*N;i++)bucket(i).cells.push(i);
    for(const wallPart of w.walls)bucket(wallPart.i).walls.push(wallPart);
    for(const prop of w.props)bucket(prop.i).props.push(prop);
    for(const room of w.rooms)for(const door of room.doors)bucket(door.inside).doors.push({room,door});
    this.populate=(chunk,group)=>{
    const r=BlackoutMaze.random(w.seed^Math.imul(chunk.cx+1,1819)^Math.imul(chunk.cz+1,39019));
    for(const wallPart of chunk.walls){const {x1,z1,x2,z2,d,i}=wallPart,cx=(x1+x2)/2,cz=(z1+z2)/2,horizontal=z1===z2,angle=horizontal?0:Math.PI/2;
      const adjacent=BlackoutMaze.adjacent(i,d),H=Math.max(w.roomAt[i]?.height??3.35,w.roomAt[adjacent]?.height??3.35);
      box(wall,cx,H/2,cz,C+.16,H,.20,0,angle);
      box(dark,cx,.105,cz,C+.16,.21,.25,0,angle);box(metal,cx,H-.11,cz,C+.16,.19,.25,0,angle);
      const normal=BlackoutMaze.VECTORS[d],fx=-normal[0],fz=-normal[1],tx=fz,tz=-fx;
      const local=(m,along,height,out,width,h,depth)=>box(m,cx+tx*along+fx*out,height,cz+tz*along+fz*out,width,h,depth,0,angle);
      if(wallPart.locker){
        const l=wallPart.locker;
        const panel=(m,along,y,out,width,height,depth)=>box(m,cx+l.nz*along+l.nx*out,y,cz-l.nx*along+l.nz*out,width,height,depth,0,angle);
        panel(dark,0,1.115,.13,1.11,2.23,.19);panel(lockerShell,0,1.12,.205,1.05,2.18,.13);
        panel(lockerDoor,0,1.12,.276,.94,2.08,.023);panel(lockerPlate,0,1.85,.301,.65,.244,.025);
        panel(lockerGlow,0,2.16,.286,.43,.025,.018);
        for(let n=0;n<5;n++){panel(dark,0,1.38+n*.065,.298,.59,.027,.017);panel(metal,0,1.402+n*.065,.310,.61,.017,.028);}
        panel(dark,.34,1.03,.302,.10,.25,.025);panel(metal,.34,1.03,.34,.034,.16,.07);
        for(const y of [.35,1.12,1.94])panel(metal,-.465,y,.285,.035,.13,.045);
        panel(grate,0,.19,.302,.78,.14,.018);
        chunk.lights.push({x:l.x+l.nx*.4,y:2.12,z:l.z+l.nz*.4,color:0x72d7af,intensity:2.4});
        continue;
      }
      if(wallPart.exit){
        local(dark,0,1.19,.13,1.94,2.38,.13);local(caseMetal,0,1.14,.24,1.66,2.22,.1);local(dark,0,1.12,.302,.036,2.2,.03);
        for(const side of [-1,1]){local(yellow,side*.88,1.13,.25,.12,2.25,.13);for(let j=0;j<6;j++)local(dark,side*.88,.18+j*.38,.324,.123,.15,.02);}
        local(metal,0,1.03,.33,1.4,.12,.08);local(exitPlate,0,2.68,.19,1.06,.40,.06);this.doorLamp=new THREE.Mesh(this.geometry.box,red);this.doorLamp.scale.set(.64,.055,.08);this.doorLamp.position.set(cx+fx*.27,2.43,cz+fz*.27);this.doorLamp.rotation.y=angle;this.doorLamp.material=w.player.collected>=w.goal?green:red;group.add(this.doorLamp);
        chunk.lights.push({x:cx+fx*.63,z:cz+fz*.63,y:2.55,color:0xc2623a,intensity:7,door:true});continue;
      }
      if(r()<.33){
        for(let row=0;row<2;row++){const yy=2.67+row*.20,off=.19;
          pipe(row?metal:rust,cx+fx*off,yy,cz+fz*off,.061,C+.15,.061,horizontal?0:Math.PI/2,0,horizontal?Math.PI/2:0);
          for(const t of [-1.3,.72])local(dark,t,yy,.19,.09,.17,.20);}
      }
      if(r()<.20){local(dark,-.45,1.55,.14,.95,1.23,.2);local(caseMetal,-.45,1.55,.24,.86,1.14,.1);
        for(let j=0;j<6;j++)local(dark,-.45,1.38+j*.083,.306,.63,.025,.018);local(orange,-.72,1.96,.307,.05,.045,.02);local(metal,.03,1.55,.26,.04,.17,.06);
      }else if(r()<.23){local(signs[(i%N>=N/2?1:0)+(Math.floor(i/N)>=N/2?2:0)],0,1.82,.12,.9,.34,.04);}
      if(r()<.085){local(dark,.9,2.38,.18,.32,.44,.2);local(orange,.9,2.38,.29,.18,.28,.06);for(let k=0;k<3;k++)local(metal,.9,2.28+.1*k,.33,.21,.02,.025);
        chunk.lights.push({x:cx+tx*.9+fx*.48,z:cz+tz*.9+fz*.48,y:2.32,color:0xff984b,intensity:5.6});}
    }
    for(const i of chunk.cells){const room=w.roomAt[i],H=room?.height??3.35,p=BlackoutMaze.center(i),horizontal=w.links[i].some(j=>Math.abs(j-i)===1),angle=horizontal?Math.PI/2:0;
      box(ceiling,p.x,H+.09,p.z,C+.002,.18,C+.002);
      for(const b of BlackoutMaze.egress.fixture(w,i).pieces)box(railFinish[b.finish],b.x,b.y,b.z,b.sx,b.sy,b.sz);
      for(const offset of [-.53,-.3]){const x=p.x+(horizontal?0:offset),z=p.z+(horizontal?offset:0);pipe(metal,x,H-.18,z,.051,C,.051,horizontal?0:Math.PI/2,0,horizontal?Math.PI/2:0);}
      box(metal,p.x,H-.08,p.z,3.72,.15,.12,0,angle);
      if(BlackoutMaze.hasFixture(w,i)){box(dark,p.x,H-.14,p.z,.51,.14,1.15,0,angle);for(const f of [-.13,.13])box(white,p.x+(horizontal?0:f),H-.225,p.z+(horizontal?f:0),.06,.04,.97,0,angle);
        chunk.lights.push({x:p.x,z:p.z,y:H-.43,color:room?0xa5b5a9:0x9ab6b0,intensity:room?14:7.5});}
      if(r()<.43){box(dark,p.x,.008,p.z,.48,.016,1.27,0,angle);for(let s=0;s<12;s++){
        const v=-.56+s*.102;box(grate,p.x+(horizontal?v:0),.026,p.z+(horizontal?0:v),.47,.024,.04,0,angle);}}
    }
    for(const {room,door} of chunk.doors){
      const a=BlackoutMaze.center(door.inside),b=BlackoutMaze.center(door.outside),x=(a.x+b.x)/2,z=(a.z+b.z)/2,angle=a.z===b.z?Math.PI/2:0;
      const dx=(a.x-b.x)/C,dz=(a.z-b.z)/C;
      box(metal,x,(room.height+3.35)/2,z,C,room.height-3.35,.20,0,angle);
      box(dark,x,3.19,z,C,.30,.28,0,angle);
      box(roomSigns.get(room.name),x-dx*.166,3.16,z-dz*.166,1.06,.31,.045,0,angle);
      for(const side of [-1,1]){
        const ax=x+dz*side*1.76,az=z-dx*side*1.76;
        box(metal,ax,1.55,az,.15,3.1,.21,0,angle);
        for(let j=0;j<3;j++)box(yellow,ax,.33+j*.23,az,.16,.09,.22,0,angle);
      }
      box(yellow,x,.008,z,C-.22,.016,.10,0,angle);
    }
    for(const prop of chunk.props){
      const model=StationFittings.models[prop.type],sn=Math.sin(prop.yaw),cs=Math.cos(prop.yaw);
      const rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),prop.yaw);
      const partRotation=new THREE.Quaternion(),euler=new THREE.Euler();
      for(const part of model.parts){
        partRotation.setFromEuler(euler.set(part.rx,part.ry,part.rz)).premultiply(rotation);euler.setFromQuaternion(partRotation);
        this.add(part.shape,finishes[part.mat],prop.x+cs*part.x+sn*part.z,part.y,prop.z-sn*part.x+cs*part.z,part.w,part.h,part.d,euler.x,euler.y,euler.z);
      }
    }
    this.batchScene(group);
    };
    const fuseAmber=mat(0xffc55b,true),fuseBands=mat(0x9b7435,false,{metalness:.55});
    for(const item of w.items){const group=new THREE.Group();group.position.set(item.x,0,item.z);
      this.part(group,"box",metal,0,.25,0,.44,.5,.44);this.part(group,"box",yellow,0,.52,0,.51,.07,.51);
      this.part(group,"tube",dark,0,.565,0,.14,.03,.14);
      const fuse=new THREE.Group();group.add(fuse);this.part(fuse,"tube",fuseAmber,0,.81,0,.115,.46,.115);
      for(const y of [.59,1.04]){this.part(fuse,"tube",fuseBands,0,y,0,.145,.085,.145);this.part(fuse,"tube",metal,0,y+(y>.8?.055:-.055),0,.082,.05,.082);}
      for(const x of [-.11,.11])this.part(fuse,"box",dark,x,.81,0,.02,.39,.04);this.scene.add(group);this.items.push(fuse);}
    for(const enemy of w.enemies){
      const driver=enemy.kind==="echo"?StationEcho:StationStalker;
      const actor=driver.create(enemy.phase);actor.driver=driver;
      this.creatures.push(actor);this.scene.add(actor.root);
    }
    this.batchScene();this.scene.add(new THREE.HemisphereLight(0xa1b8b6,0x505949,.10),new THREE.AmbientLight(0x82978c,.028));
    this.lights=Array.from({length:5},()=>{const l=new THREE.PointLight(0xffffff,1,8,2);this.scene.add(l);return l;});
    this.flash=new THREE.SpotLight(0xffedcf,155,26,.60,.62,1.42);this.flash.castShadow=true;this.flash.map=this.beamTexture(this.flash.angle);this.flash.shadow.mapSize.set(512,512);this.flash.shadow.bias=-.0006;this.flash.shadow.normalBias=.025;this.flash.shadow.camera.near=.22;this.scene.add(this.flash,this.flash.target);
    this.personal=new THREE.PointLight(0xc6c6a5,1.9,3.9,1.8);this.scene.add(this.personal);
    this.exitLenses=new THREE.InstancedMesh(this.geometry.box,mat(0xffffff,true),BlackoutMaze.egress.lookahead*6);
    this.exitLenses.count=0;this.exitLenses.frustumCulled=false;this.scene.add(this.exitLenses);
    this.poweredRoute=null;this.lensOrder=[];this.lensTint=new THREE.Color();this.green=green;
    this.viewScene=new THREE.Scene();this.viewCam=new THREE.PerspectiveCamera(60,this.camera.aspect,.02,4);this.hand=new THREE.Group();this.viewScene.add(this.hand);
    const coat=mat(0x252a25),grip=mat(0x282c28),body=mat(0x54605b,false,{roughness:.5,metalness:.55}),rim=mat(0x79837c,false,{metalness:.54});
    const flashlight=(m,z,rad,len)=>{const o=this.part(this.hand,"tube",m,0,0,z,rad,len,rad);o.rotation.x=Math.PI/2;};
    flashlight(body,0,.056,.29);flashlight(grip,.077,.06,.15);for(let n=0;n<7;n++)flashlight(dark,.015+n*.017,.062,.006);
    flashlight(body,-.15,.076,.09);flashlight(rim,-.205,.083,.047);flashlight(dark,-.231,.068,.012);this.lens=this.part(this.hand,"tube",white,0,0,-.240,.058,.007,.058);this.lens.rotation.x=Math.PI/2;
    this.part(this.hand,"orb",grip,-.03,-.061,.13,.085,.092,.115);this.part(this.hand,"orb",coat,-.02,-.12,.24,.106,.102,.21);
    for(let j=0;j<3;j++)this.part(this.hand,"orb",grip,-.044,-.043,.045+j*.034,.05,.032,.025);
    this.viewScene.add(new THREE.HemisphereLight(0xc6d3c2,0x403f35,1.4));const dl=new THREE.DirectionalLight(0xf1d7ae,1.8);dl.position.set(-1,2,-1);this.viewScene.add(dl);this.buildDust(r);
  }
  buildLooseObjects(w,finishes){
    const groups={can:[],parts:[]};this.looseGroups=groups;
    const part=(type,geo,mat,x,y,z,sx,sy,sz)=>{
      const mesh=new THREE.InstancedMesh(this.geometry[geo],finishes[mat],w.clutter.length);
      mesh.count=0;mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(mesh);
      const local=new THREE.Matrix4().makeScale(sx,sy,sz).setPosition(x,y,z);
      groups[type].push({mesh,local});
    };
    part("can","tube","oxide",0,0,0,.155,.30,.155);
    for(const y of [-.145,.145])part("can","tube","steel",0,y,0,.16,.024,.16);
    part("can","tube","paper",0,.035,0,.156,.088,.156);
    part("parts","box","blue",0,-.025,0,.42,.22,.26);
    part("parts","box","safety",0,.083,0,.43,.035,.27);
    part("parts","box","iron",0,.105,0,.38,.022,.224);
    for(const x of [-.102,.062])part("parts","tube","steel",x,.143,.012,.061,.075,.061);
    this.looseMatrix=new THREE.Matrix4();
  }
  renderLooseObjects(w,p){
    for(const parts of Object.values(this.looseGroups))for(const {mesh} of parts)mesh.count=0;
    for(const o of w.clutter){
      if(Math.abs(o.x-p.x)>25||Math.abs(o.z-p.z)>25)continue;
      const a=BlackoutMaze.loosePose(o,p.time),d=this.dummy;
      d.position.set(a.x,a.y,a.z);d.scale.setScalar(1);d.rotation.set(a.tilt,o.yaw,0,"YXZ");d.updateMatrix();
      for(const {mesh,local} of this.looseGroups[o.type])mesh.setMatrixAt(mesh.count++,this.looseMatrix.multiplyMatrices(d.matrix,local));
    }
    this.dummy.rotation.order="XYZ";
    for(const parts of Object.values(this.looseGroups))for(const {mesh} of parts)mesh.instanceMatrix.needsUpdate=true;
  }
  buildDust(r){if(this.dustGeo)this.dustGeo.dispose();const g=new THREE.BufferGeometry(),a=new Float32Array(960);for(let i=0;i<a.length;i+=3){a[i]=(r()-.5)*15;a[i+1]=r()*3.1;a[i+2]=(r()-.5)*15;}g.setAttribute("position",new THREE.BufferAttribute(a,3));this.dustGeo=g;const m=new THREE.PointsMaterial({color:0xc4c7af,size:.017,transparent:true,opacity:.42,depthWrite:false});this.materials.push(m);this.dust=new THREE.Points(g,m);this.scene.add(this.dust);}
  powerRoute(w){
    const circuit=BlackoutMaze.egress.route(w);
    if(!circuit)return null;
    if(this.doorLamp)this.doorLamp.material=this.green;
    if(circuit!==this.poweredRoute){
      this.exitPlate.emissiveIntensity=.9;
      this.poweredRoute=circuit;this.lensOrder=[];const d=this.dummy;
      d.rotation.set(0,0,0);
      for(const f of circuit.fixtures)for(const b of f.pieces){
        if(b.slot<0)continue;
        d.position.set(b.x,b.y,b.z);d.scale.set(b.sx+.004,b.sy+.004,b.sz+.004);d.updateMatrix();
        this.exitLenses.setMatrixAt(this.lensOrder.length,d.matrix);
        this.lensOrder.push({steps:f.steps,slot:b.slot});
      }
      this.exitLenses.count=this.lensOrder.length;this.exitLenses.instanceMatrix.needsUpdate=true;
    }
    this.lensOrder.forEach(({steps,slot},i)=>{
      const v=BlackoutMaze.egress.brightness(steps,slot,w.player.time);
      this.lensTint.setRGB(.012+v*v*1.12,.085+v*1.75,.032+v*v*.83);
      this.exitLenses.setColorAt(i,this.lensTint);
    });
    this.exitLenses.instanceColor.needsUpdate=true;
    return circuit;
  }
  render(w){const p=w.player,t=p.time,cam=this.camera;
    this.updateChunks(w,p);cam.position.set(p.x,p.eye+p.bob,p.z);cam.rotation.set(p.pitch,-p.yaw,0,"YXZ");const f=new THREE.Vector3();cam.getWorldDirection(f);
    this.flash.position.copy(cam.position);this.flash.target.position.copy(cam.position).addScaledVector(f,10);this.flash.intensity=p.beam?(p.battery<12?119+11*Math.sin(t*9):155):0;
    this.personal.position.copy(cam.position);this.personal.intensity=p.beam?.62:.14;
    const circuit=this.powerRoute(w);
    this.lightSites.sort((a,b)=>((a.x-p.x)**2+(a.z-p.z)**2)-((b.x-p.x)**2+(b.z-p.z)**2));
    const lit=circuit?circuit.fixtures.slice(0,2):[];
    this.lights.forEach((l,i)=>{
      const evac=lit[i],s=evac?evac.lamp:this.lightSites[i-lit.length];
      if(!s){l.intensity=0;return;}
      l.position.set(s.x,s.y,s.z);l.distance=evac?5.6:8;
      l.intensity=s.intensity*.72*(evac?1:.96+.04*Math.sin(t*2.3+s.x));
      l.color.setHex(evac?0xa0fac0:s.door&&circuit?0x67eeaa:s.color);
    });
    w.items.forEach((o,i)=>{const fuse=this.items[i];fuse.visible=!o.taken;fuse.parent.visible=BlackoutMaze.distance(p,o)<34;});
    this.renderLooseObjects(w,p);
    if(w.hound?.onDuty&&this.creatures.length===w.enemies.length){
      const actor=StationHound.create(w.hound.phase);actor.driver=StationHound;
      this.creatures.push(actor);this.scene.add(actor.root);
    }else if(w.hound&&!w.hound.onDuty&&this.creatures.length>w.enemies.length){
      const actor=this.creatures.pop();this.scene.remove(actor.root);actor.driver.dispose(actor);
    }
    const active=w.hound?.onDuty?[...w.enemies,w.hound]:w.enemies;
    active.forEach((enemy,i)=>{
      const actor=this.creatures[i],d=BlackoutMaze.distance(p,enemy);
      if(!enemy.onDuty){actor.root.visible=false;return;}
      const sideX=(enemy.z-p.z)*.43/Math.max(.01,d),sideZ=(p.x-enemy.x)*.43/Math.max(.01,d);
      actor.root.visible=d<3||(d<34&&(BlackoutMaze.visible(w,p,enemy)||
        BlackoutMaze.visible(w,p,{x:enemy.x+sideX,z:enemy.z+sideZ})||BlackoutMaze.visible(w,p,{x:enemy.x-sideX,z:enemy.z-sideZ})));
      actor.driver.update(actor,enemy,t,p);
    });
    this.dust.position.set(8*Math.round(p.x/8),0,8*Math.round(p.z/8));const r=this.renderer;r.autoClear=true;r.render(this.scene,cam);
    this.viewCam.aspect=cam.aspect;this.viewCam.updateProjectionMatrix();const aspect=Math.min(1.95,cam.aspect);
    this.hand.visible=!p.hidden;this.hand.position.set(.21*aspect+p.bob*.13,-.255+Math.abs(p.bob)*.4,-.54);this.hand.rotation.set(.20,-.37,-.12);this.lens.visible=p.beam;r.autoClear=false;r.clearDepth();r.render(this.viewScene,this.viewCam);r.autoClear=true;
  }
}

