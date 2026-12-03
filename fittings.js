"use strict";
// Original station fittings. The hardware and software views use the same models.
const StationFittings=(()=>{
  const finishes={
    iron:[0x3e4842,.58,.45],steel:[0x989d91,.48,.52],safety:[0x9b7841,.78,.23],
    enamel:[0x4e675e,.7,.34],oxide:[0x815540,.8,.22],rubber:[0x222a27,.91,.04],
    timber:[0x887554,.96,.03],fabric:[0x68746c,.99,.01],paper:[0xb4ad91,.92,.02],
    screen:[0x18342c,.36,.19],phosphor:[0x8ab99e,.42,.02],amber:[0xd3924f,.5,.10],
    ceramic:[0xb2ab92,.5,.10],blue:[0x475b61,.81,.22]
  };
  const models={};
  function model(name,width,depth,height,cover,build){
    const parts=[];
    function box(mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){parts.push({shape:"box",mat,x,y,z,w,h,d,rx,ry,rz});}
    function tube(mat,x,y,z,r,h,rx=0,ry=0,rz=0){parts.push({shape:"tube",mat,x,y,z,w:r,h,d:r,rx,ry,rz});}
    function legs(mat,y,w,d,h,r=.06){
      for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])box(mat,x,y,z,r,h,r);
    }
    build(box,tube,legs);models[name]={name,width,depth,height,cover,parts};
  }
  model("console",2.48,1.28,1.86,1.53,(b,c)=>{
    b("rubber",0,.09,0,2.40,.18,1.10);b("enamel",0,.64,-.045,2.35,1.04,1.01);
    b("iron",0,1.13,.12,2.46,.13,1.04);b("blue",0,1.44,-.25,2.39,.65,.48,-.10);
    for(const x of [-.76,0,.76]){
      b("iron",x,1.48,.012,.63,.43,.07,-.1);b("screen",x,1.48,.060,.54,.35,.012,-.1);
      for(let j=0;j<4;j++)b("phosphor",x-.07+j*.026,1.58-j*.049,.070,.30-j*.055,.009,.008,-.1);
      b("rubber",x,1.21,.31,.48,.039,.21);
      for(let j=0;j<5;j++)b(j===3?"amber":"steel",x-.18+j*.09,1.239,.31,.036,.018,.06);
      b("iron",x,.69,.478,.64,.66,.026);for(let k=0;k<4;k++)b("rubber",x,.78+k*.065,.50,.43,.018,.01);
    }
    c("amber",1.02,1.80,-.25,.048,.11);
  });
  model("pump",2.58,1.38,1.65,.87,(b,c)=>{
    b("iron",0,.11,0,2.52,.22,1.31);
    for(const x of [-.85,.62]){b("steel",x,.32,0,.34,.23,.78);b("safety",x,.20,.55,.34,.026,.09);}
    c("enamel",-.49,.66,0,.34,1.05,0,0,Math.PI/2);
    for(let j=0;j<8;j++)c("iron",-.93+j*.12,.66,0,.366,.042,0,0,Math.PI/2);
    c("oxide",.48,.70,0,.42,.56,0,0,Math.PI/2);c("steel",.87,.68,0,.20,.57,0,0,Math.PI/2);
    c("oxide",.49,1.11,0,.16,.48);c("steel",.49,1.29,0,.23,.08);c("iron",.49,1.43,0,.043,.25);
    // Wheel rim and spokes, on a vertical stem.
    for(let j=0;j<10;j++){const a=j*Math.PI/5;b("oxide",.49+.22*Math.cos(a),1.56,.22*Math.sin(a),.15,.038,.045,0,-a+Math.PI/2);}
    b("oxide",.49,1.55,0,.44,.028,.027);b("oxide",.49,1.55,0,.027,.028,.44);
    c("steel",-.73,1.075,.08,.105,.047,Math.PI/2);c("ceramic",-.73,1.075,.114,.087,.016,Math.PI/2);b("rubber",-.73,1.08,.125,.009,.102,.008,0,0,-.56);
  });
  model("rack",2.50,1.24,2.48,1.20,(b,c,legs)=>{
    legs("blue",1.24,2.38,1.10,2.48,.075);
    for(const y of [.16,.91,1.69,2.42]){b("iron",0,y,0,2.47,.082,1.16);b("safety",0,y+.016,.588,2.47,.06,.026);}
    for(const row of [0,1,2])for(const side of [-1,1]){
      if(row===2&&side===1)continue;
      const y=[.51,1.26,2.01][row],x=side*.53;
      b(row===1?"olive":"timber",x,y,0,.90,.56,.90);
      for(const k of [-.26,.26])b("iron",x+k,y,.002,.045,.574,.916);
      b("paper",x+.06,y+.04,.46,.22,.115,.015);
    }
    b("steel",0,1.26,-.53,.048,3.19,.034,0,0,-.77);
  });
  model("bench",2.48,1.25,1.78,.86,(b,c,legs)=>{
    legs("enamel",.46,2.24,1.01,.92);b("iron",0,.20,0,2.26,.06,1.02);b("timber",0,.95,0,2.46,.11,1.23);
    b("blue",-.67,.67,0,.80,.43,.92);
    for(const y of [.56,.72,.85]){b("iron",-.67,y,.48,.75,.10,.025);b("steel",-.67,y+.018,.51,.19,.024,.036);}
    b("enamel",0,1.39,-.54,2.44,.77,.07);
    for(let j=0;j<7;j++){const x=-.87+j*.27;b("steel",x,1.42,-.485,.030,.22+(j%3)*.06,.025,0,0,(j%3-1)*.11);c("rubber",x,1.55,-.485,.045,.028,Math.PI/2);}
    b("oxide",.71,1.085,.30,.33,.17,.22);b("steel",.71,1.18,.30,.37,.047,.28);
    b("paper",-.22,1.013,.13,.42,.013,.29,0,.17);c("steel",-.83,1.075,.19,.085,.16);
  });
  model("bunk",2.55,1.17,1.90,0,(b,c,legs)=>{
    legs("iron",.94,2.42,1.04,1.86,.055);
    for(const y of [.39,1.36]){b("iron",0,y,0,2.5,.08,1.13);b("fabric",0,y+.106,0,2.41,.15,1.02);
      b("paper",-.84,y+.211,0,.50,.10,.80);b("blue",.56,y+.196,0,1.03,.046,1.07);
      for(const s of [-1,1])b("steel",s*1.20,y+.24,0,.042,.04,1.07);}
    for(let j=0;j<4;j++)b("steel",.94,.33+j*.34,.56,.48,.04,.035);
    b("iron",.71,.90,.56,.035,1.76,.04);b("iron",1.18,.90,.56,.035,1.76,.04);
  });
  model("cabinet",2.22,1.13,2.28,2.19,(b,c)=>{
    b("rubber",0,.07,0,2.18,.14,1.03);b("blue",0,1.18,0,2.18,2.19,1.05);
    for(const s of [-1,1]){const x=s*.535;b("enamel",x,1.16,.543,1.015,2.08,.042);
      for(let k=0;k<7;k++)b("iron",x,1.56+k*.061,.57,.75,.018,.021);
      b("paper",x,1.29,.569,.28,.13,.015);b("iron",x-s*.39,.98,.60,.055,.26,.068);}
    b("safety",0,2.21,.55,2.13,.045,.053);
  });
  model("table",2.62,2.52,1.04,0,(b,c,legs)=>{
    legs("iron",.434,1.71,.81,.84);b("timber",0,.89,0,1.97,.095,1.02);
    for(const s of [-1,1]){
      const z=s*.91;b("blue",.33*s,.46,z,.49,.07,.47);
      for(const x of [-.16,.16])for(const zz of [-.16,.16])b("iron",.33*s+x,.224,z+zz,.036,.44,.036);
      b("blue",.33*s,.73,z+s*.21,.48,.43,.055,.10*s);
    }
    b("paper",-.28,.945,.13,.48,.015,.29,0,-.2);c("ceramic",.44,.989,-.16,.065,.118);
  });
  model("pallet",2.40,1.53,1.72,1.38,(b,c)=>{
    for(const x of [-.91,0,.91])b("timber",x,.085,0,.14,.17,1.43);
    for(let j=0;j<6;j++)b("timber",-1.0+j*.40,.20,0,.34,.075,1.47);
    for(const x of [-.54,.54]){b("oxide",x,.575,0,.98,.67,1.28);for(const d of [-.29,.29])b("iron",x+d,.575,0,.045,.69,1.30);}
    b("timber",-.37,1.257,-.07,1.22,.65,1.09);b("paper",-.28,1.30,.49,.36,.17,.014);
  });
  finishes.olive=[0x78765a,.89,.08];
  function finishTexture(name){
    // Simple tiling wear masks keep small parts and the independent room batches on shared materials.
    if(["screen","phosphor","amber","ceramic","rubber","paper"].includes(name))return null;
    const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d"),pixels=ctx.createImageData(128,128);
    const wood=name==="timber",cloth=name==="fabric",metal=!wood&&!cloth;
    let seed=947+name.split("").reduce((a,b)=>a+b.charCodeAt(0),0);
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const knots=Array.from({length:4},()=>[rand()*128,rand()*128,rand()*8+4]);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      let level=235+rand()*14;
      if(wood){const bend=Math.sin(x*.046)*2.4+Math.sin(x*.089+y*.04)*1.35;
        level-=11+12*Math.sin((y+bend)*1.3)+7*Math.sin((y+bend)*.3);}
      if(cloth)level-=9+(x%3===0?10:0)+(y%4===0?8:0)+(Math.floor(x/8)%8===0?17:0);
      for(const [cx,cy,r] of knots){const d=((x-cx)/(r*2.4))**2+((y-cy)/r)**2;level-=Math.max(0,1-d)*(metal?17:25);}
      const i=(y*128+x)*4;
      pixels.data[i]=level;pixels.data[i+1]=level-(wood?3:1);pixels.data[i+2]=level-(wood?10:3);pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    if(metal){for(let n=0;n<45;n++){const x=rand()*128,y=rand()*128;
      ctx.strokeStyle=n%3?"rgba(39,35,29,.22)":"rgba(248,243,219,.36)";ctx.lineWidth=rand()*.8+.3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand()*8,y+rand()*4-2);ctx.stroke();}
      for(let n=0;n<100;n++){const x=rand()*128,y=rand()*128;ctx.fillStyle="rgba(84,61,43,.24)";ctx.fillRect(x,y,rand()*2+.35,rand()*1.7+.4);}
    }
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
  }
  return {finishes,finishTexture,models,names:Object.keys(models)};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=StationFittings;
