"use strict";
// Perspective software view for browsers where a hardware 3D context is unavailable.
const exitLetterRows=["111010101110111","100010100100010","110001000100010","100010100100010","111010101110010"];
class SoftwareStationView {
  constructor(host){this.c=document.createElement("canvas");this.ctx=this.c.getContext("2d",{alpha:false});host.replaceChildren(this.c);this.atlas=new Image();this.atlas.src="stalker-poses.webp";this.furnitureAtlas=new Image();this.furnitureAtlas.src="furniture-views.webp";this.resize();}
  resize(){
    const W=this.c.width=Math.min(640,Math.round(innerWidth*.7)),H=this.c.height=Math.max(160,Math.round(W*innerHeight/innerWidth));
    this.buffer=this.ctx.createImageData(W,H);this.beamMask=new Float32Array(W*H);
    this.depth=new Float32Array(W);this.rayX=new Float32Array(W);this.rayZ=new Float32Array(W);
    const f=H*.74;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const r2=((x-W*.5)/f)**2+((y-H*.5)/f)**2;
      this.beamMask[y*W+x]=BlackoutMaze.beamProfile(r2);
    }
  }
  build(w){this.world=w;this.actors=new Map(w.enemies.map(e=>[e,StationStalker.motion(e.phase)]));this.mountCell=-1;}
  fixtures(w,here,circuit){
    if(here===this.mountCell&&circuit===this.circuit)return this.mounts;
    this.mountCell=here;this.circuit=circuit;this.mounts=[];
    const N=BlackoutMaze.SIZE,col=here%N,row=Math.floor(here/N),ids=new Set(circuit?.byCell.keys());
    for(let z=Math.max(0,row-3);z<=Math.min(N-1,row+3);z++)for(let x=Math.max(0,col-3);x<=Math.min(N-1,col+3);x++)ids.add(z*N+x);
    for(const id of ids){
      const f=BlackoutMaze.egress.fixture(w,id);
      for(const mount of f.mounts)this.mounts.push({o:mount,fixture:f});
    }
    return this.mounts;
  }
  drawFixture(g,b,lit,p,f,horizon,eye,sn,cs){
    const {depth,rayX,rayZ}=this,W=depth.length,H=this.c.height;
    const x1=b.x-b.sx/2-p.x,x2=x1+b.sx,z1=b.z-b.sz/2-p.z,z2=z1+b.sz;
    let left=W,right=0,minD=Infinity,maxD=-Infinity;
    for(const dx of [x1,x2])for(const dz of [z1,z2]){
      const d=dx*sn-dz*cs;minD=Math.min(minD,d);maxD=Math.max(maxD,d);
      if(d<=.055)continue;
      const x=W/2+f*(dx*cs+dz*sn)/d;left=Math.min(left,x);right=Math.max(right,x);
    }
    if(maxD<=.055||minD>30)return;
    if(minD<=.055){left=0;right=W;}
    if(left>=W||right<0)return;
    const span=Math.max(.001,maxD),fog=Math.exp(-.061*span);
    const slope=((b.x-p.x)*cs+(b.z-p.z)*sn)/span;
    const vertical=(eye-b.y)/span+Math.tan(p.pitch);
    const light=.28+(p.beam?1.15*BlackoutMaze.beamProfile(slope*slope+vertical*vertical)/(1+.05*span*span):0);
    const base=lit!==null?[67+157*lit,147+108*lit,78+117*lit]:b.finish==="clip"?[82,90,84]:b.finish==="lens"?[76,91,79]:[46,52,48];
    const shade=k=>"rgb("+base.map((c,i)=>Math.round(c*k*fog+[5,8,9][i]*(1-fog))).join(",")+")";
    const side=shade(lit!==null?1:light),under=shade(lit!==null?.92:light*.76);
    const top=(b.y+b.sy/2-eye)*f,bottom=(b.y-b.sy/2-eye)*f;
    for(let col=Math.max(0,Math.floor(left));col<Math.min(W,Math.ceil(right));col++){
      const dx=rayX[col]||1e-10,dz=rayZ[col]||1e-10;
      const ax=x1/dx,bx=x2/dx,az=z1/dz,bz=z2/dz;
      const near=Math.max(.055,Math.min(ax,bx),Math.min(az,bz));
      const far=Math.min(depth[col],Math.max(ax,bx),Math.max(az,bz));
      if(near>=far)continue;
      const y0=Math.max(0,Math.floor(horizon-top/near)),y1=Math.min(H,Math.ceil(horizon-bottom/near));
      const y2=Math.min(H,Math.ceil(horizon-bottom/far));
      if(y1>y0){g.fillStyle=side;g.fillRect(col,y0,1,y1-y0);}
      if(y2>Math.max(0,y1)){g.fillStyle=under;g.fillRect(col,Math.max(0,y1),1,y2-Math.max(0,y1));}
    }
  }
  render(w){const p=w.player,c=this.c,g=this.ctx,W=c.width,H=c.height,data=this.buffer.data,f=H*.74,horizon=H/2+Math.tan(p.pitch)*f,eye=p.eye+p.bob;
    const ceiling=w.roomAt[BlackoutMaze.cell(p.x,p.z)]?.height??3.35;
    const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw),{depth,rayX,rayZ}=this;
    const circuit=BlackoutMaze.egress.route(w);
    const lampPower=p.beam?(p.battery<12?2.75+.25*Math.sin(p.time*9):3.55):0;
    for(let x=0;x<W;x++){
      const camX=(x-W*.5)/f,dx=sin+camX*cos,dz=-cos+camX*sin,hit=BlackoutMaze.rayWall(w,p.x,p.z,dx,dz);
      rayX[x]=dx;rayZ[x]=dz;
      const dist=hit?.t??100,wall=hit?.wall,u=hit?.u??0;
      const wallH=hit?(w.roomAt[hit.i]?.height??3.35):ceiling;
      depth[x]=dist;const top=horizon-(wallH-eye)*f/dist,bot=horizon+eye*f/dist;
      for(let y=0;y<H;y++){let rr=0,gg=0,bb=0,emission=0;const isWall=y>=top&&y<=bot&&wall;let wx,wz,d,ht;
        if(isWall){d=dist;wx=p.x+dx*d;wz=p.z+dz*d;ht=eye+(horizon-y)*d/f;
          const band=ht<1.41;rr=band?53:80;gg=band?65:85;bb=band?60:79;
          if(Math.abs(ht-1.42)<.035){rr=120;gg=120;bb=88;}
          if(ht<.13||ht>wallH-.18||(u%.96)<.014){rr*=.55;gg*=.59;bb*=.59;}
          if(wall.i%3===0&&Math.abs(ht-2.82)<.062){rr=68;gg=49;bb=37;}
          const local=(u%3.8)-1.9;if(wall.exit&&Math.abs(local)<.85&&ht<2.45){rr=55;gg=75;bb=69;if(Math.abs(local)<.035||Math.abs(ht-1.05)<.035){rr=28;gg=30;bb=30;}
            if(ht>2.2){rr=p.collected>=5?46:186;gg=p.collected>=5?240:90;bb=71;emission=.72;}}
          if(wall.exit&&Math.abs(local)<.53&&ht>2.48&&ht<2.88){
            rr=22;gg=61;bb=41;emission=circuit ? .75 : 0;
            const along=hit.d<2?local:-local;
            if(Math.abs(along)<.405&&ht>2.60&&ht<=2.80){
              const col=Math.floor((along+.405)*15/.81),row=Math.floor((2.80-ht)*5/.20);
              if(exitLetterRows[row]?.[col]==="1"){rr=211;gg=246;bb=210;}
            }
          }
          if(wall.locker?.i===hit.i&&Math.abs(local)<.54&&ht<2.22){
            rr=58;gg=107;bb=89;
            if(Math.abs(local)>.48||ht<.11){rr=39;gg=56;bb=49;}
            if(Math.abs(local)<.32&&ht>1.33&&ht<1.7&&Math.floor(ht*16)%2){rr=25;gg=36;bb=32;}
            if(Math.abs(local)<.30&&ht>1.78&&ht<1.96){rr=35;gg=67;bb=54;}
            if(Math.abs(local)<.22&&ht>2.12&&ht<2.17){rr=124;gg=238;bb=181;emission=.65;}
            if(Math.abs(Math.abs(local)-.35)<.025&&ht>.95&&ht<1.12){rr=148;gg=152;bb=139;}
          }
        }else{const floor=y>horizon;d=(floor?eye:ceiling-eye)*f/Math.max(.01,Math.abs(y-horizon));wx=p.x+dx*d;wz=p.z+dz*d;ht=floor?0:ceiling;
          rr=floor?56:44;gg=floor?65:49;bb=floor?63:46;const fx=Math.abs(wx%3.8),fz=Math.abs(wz%3.8);
          if(fx<.025||fz<.025){rr*=.49;gg*=.49;bb*=.49;}
          if(floor&&Math.abs(fx-1.9)<.23&&Math.abs(fz-1.9)<.63){const grate=Math.floor(fz*17)%2?.69:.28;rr*=grate;gg*=grate;bb*=grate;}
          if(!floor&&Math.abs(fx-1.9)<.15&&Math.abs(fz-1.9)<.5&&BlackoutMaze.hasFixture(w,BlackoutMaze.cell(wx,wz))){rr=202;gg=230;bb=212;emission=.86;}
        }
        const beam=lampPower*this.beamMask[y*W+x]/(1+.043*d*d);
        const tile=isWall?hit.i:BlackoutMaze.cell(wx,wz);
        const pool=d<24?BlackoutMaze.lampLight(w,wx,wz,tile):0;
        const spill=circuit&&d<22?BlackoutMaze.egress.spill(circuit.byCell.get(tile),wx,wz):0;
        const light=emission+(.12+pool*.15+beam+.025*Math.sin(wx*.8+wz*.3))*(isWall&&wall.x1===wall.x2?.88:1),fog=Math.exp(-d*.083);
        const noise=(((Math.imul(Math.floor((isWall?u:wx)*84),6619)^Math.imul(Math.floor((isWall?ht:wz)*84),3079))>>>2)%43-21)*.58;
        const k=(y*W+x)*4;data[k]=(rr+noise)*(light+spill*.33)*fog+5*(1-fog);data[k+1]=(gg+noise)*(light+spill)*fog+8*(1-fog);data[k+2]=(bb+noise)*(light+spill*.46)*fog+9*(1-fog);data[k+3]=255;
      }
    }g.putImageData(this.buffer,0,0);
    const project=(a,height)=>{const dx=a.x-p.x,dz=a.z-p.z,d=sin*dx-cos*dz;return {d,x:W/2+f*(cos*dx+sin*dz)/d,y:horizon+(eye-height)*f/d,k:f/d};};
    for(const enemy of w.enemies)if(enemy.onDuty&&enemy.kind!=="echo")StationStalker.advance(this.actors.get(enemy),enemy,p.time);
    const loose=w.clutter.filter(o=>BlackoutMaze.distance(o,p)<24).map(item=>({o:BlackoutMaze.loosePose(item,p.time),item}));
    const creatures=w.hound?.onDuty?[...w.enemies,w.hound]:w.enemies;
    const mounts=this.fixtures(w,BlackoutMaze.cell(p.x,p.z),circuit);
    const objects=[...mounts,...loose,...creatures.filter(o=>o.onDuty&&BlackoutMaze.distance(o,p)<34).map(o=>({o,enemy:true})),...w.items.filter(o=>BlackoutMaze.distance(o,p)<32).map(o=>({o})),...w.props.filter(o=>BlackoutMaze.distance(o,p)<30).map(o=>({o,prop:true}))].sort((a,b)=>BlackoutMaze.distance(p,b.o)-BlackoutMaze.distance(p,a.o));
    for(const {o,enemy,prop,item,fixture} of objects){
      if(fixture){
        const powered=circuit?.byCell.has(fixture.i);
        for(const b of o.pieces){
          const lit=powered&&b.slot>=0?BlackoutMaze.egress.brightness(fixture.steps,b.slot,p.time):null;
          this.drawFixture(g,b,lit,p,f,horizon,eye,sin,cos);
        }
        continue;
      }
      const q=project(o,item?o.y:0),{d,x,y,k}=q;if(d<.18)continue;
      const cy=y-(item?0:enemy?1.25:1.1)*k,r2=((x-W*.5)/f)**2+((cy-H*.5)/f)**2;
      const spill=lampPower*.35*BlackoutMaze.beamProfile(r2);
      const brightness=((enemy?.31:.20)+.18*BlackoutMaze.lampLight(w,o.x,o.z)+spill)*Math.max(.32,1-d*.032);
      if(item){
        if(x<0||x>=W||d>depth[x|0]+.05)continue;
        const can=item.type==="can",width=(can?.31:.42)*k,height=(can?.31:.23)*k;
        g.save();g.filter='brightness('+brightness+')';g.translate(x,y);g.rotate(o.tilt*(item.nx*cos+item.nz*sin));
        g.globalAlpha=Math.max(.45,1-d*.023);g.fillStyle=can?"#935e45":"#626d66";g.fillRect(-width/2,-height/2,width,height);
        g.fillStyle=can?"#b7ad89":"#af9158";g.fillRect(-width/2,-height*.26,width,height*.2);
        g.fillStyle="#bcbab0";g.fillRect(-width/2,-height*.5,width,Math.max(1,height*.08));g.restore();continue;
      }
      if(enemy||prop){
        const creature=enemy&&(o.kind==="echo"?StationEcho:o.kind==="hound"?StationHound:null);
        const atlas=prop?this.furnitureAtlas:creature?creature.atlasImage():this.atlas;
        if(!atlas.complete||!atlas.naturalWidth)continue;
        let sx,sy,sw,sh,width,height,top;
        if(prop){
          const relative=o.yaw-Math.atan2(p.x-o.x,p.z-o.z);
          sx=160*((Math.round(relative/(Math.PI/4))%8+8)%8);sy=144*StationFittings.names.indexOf(o.type);
          sw=160;sh=144;width=3.05*160/144*k;height=3.05*k;top=y-(1.16+3.05/2)*k;
        }else if(creature){
          const {col,row}=creature.frame(o,p.time,p);
          sw=creature.fw;sh=creature.fh;sx=col*sw;sy=row*sh;height=creature.span*k;
          width=height*sw/sh;top=y-(creature.pivot+creature.span/2)*k;
        }else{
        const actor=this.actors.get(o),mode=actor.moving<.2?0:actor.run>.5?2:1;
        const heading=actor.yaw-Math.atan2(p.x-o.x,p.z-o.z);
        const direction=((Math.round(heading/(Math.PI/4))%8)+8)%8;
        const frame=Math.floor((mode?actor.phase:actor.idle)*8)%8;
        sx=112*frame;sy=168*(8*mode+direction);sw=112;sh=168;width=1.62*k;height=2.43*k;top=y-2.265*k;
        }
        const left=x-width/2;if(left>W||left+width<0)continue;
        // Clip the silhouette at doorways using the corridor depth per column.
        g.save();g.beginPath();let start=-1;
        for(let col=Math.max(0,Math.floor(left));col<=Math.min(W,Math.ceil(left+width));col++){
          const clear=col<W&&d<=depth[col]+.07&&col<Math.ceil(left+width);
          if(clear&&start<0)start=col;
          if(!clear&&start>=0){g.rect(start,top,col-start,height);start=-1;}
        }
        if(start>=0)g.rect(start,top,W-start,height);
        g.clip();
        g.filter='brightness('+brightness+')';
        g.drawImage(atlas,sx,sy,sw,sh,left,top,width,height);g.restore();
      }else{if(x<0||x>=W||d>depth[x|0]+.05)continue;g.fillStyle="#464d45";g.fillRect(x-.22*k,y-.53*k,.44*k,.53*k);g.fillStyle="#a68c5d";g.fillRect(x-.24*k,y-.57*k,.48*k,.06*k);
        if(o.taken){g.fillStyle="#292d25";g.fillRect(x-.12*k,y-.58*k,.24*k,.035*k);continue;}
        g.shadowBlur=8;g.shadowColor="#ffb84a";g.fillStyle="#ffd271";g.fillRect(x-.105*k,y-1.04*k,.21*k,.44*k);g.shadowBlur=0;g.fillStyle="#97794a";g.fillRect(x-.139*k,y-1.07*k,.278*k,.09*k);g.fillRect(x-.139*k,y-.65*k,.278*k,.09*k);}}
    if(!p.hidden){g.save();g.translate(W*.81,H*.91+Math.abs(p.bob)*H*.16);g.rotate(-.53);g.scale(H/390,H/390);g.fillStyle="#252c29";g.fillRect(-17,-16,34,85);g.fillStyle="#4d5650";g.fillRect(-22,-29,44,18);for(let i=0;i<4;i++){g.fillStyle="#181e1b";g.fillRect(-18,15+i*6,36,3);}g.fillStyle="#697368";g.fillRect(-22,-32,44,4);g.restore();}
  }
}

