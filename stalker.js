"use strict";
// Original Sublevel 09 maintenance suit. Metres, +Y up, +Z forward.
// The same skinned mesh and animation clips drive the game, GLB and fallback artwork.
const StationStalker = (() => {
  const T = THREE;
  const TAU = Math.PI * 2;
  const boneSpec = [
    ["Pelvis", null, 0, 1.005, 0],
    ["Spine", "Pelvis", 0, 1.16, -.015],
    ["Chest", "Spine", 0, 1.44, -.025],
    ["Neck", "Chest", 0, 1.734, .012],
    ["Head", "Neck", 0, 1.806, .034]
  ];
  for (const [side, s] of [["L", 1], ["R", -1]]) {
    boneSpec.push(
      ["UpperArm"+side,"Chest",s*.236,1.649,0],
      ["Forearm"+side,"UpperArm"+side,s*.299,1.304,.008],
      ["Hand"+side,"Forearm"+side,s*.322,1.006,.033],
      ["Thigh"+side,"Pelvis",s*.124,1.005,0],
      ["Shin"+side,"Thigh"+side,s*.128,.547,.007],
      ["Foot"+side,"Shin"+side,s*.131,.122,.006]
    );
  }
  const boneIndex = new Map(boneSpec.map((b,i)=>[b[0],i]));
  const clamp = (v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  function around(lower,upper,center,width,y){
    const amount=clamp((y-center+width)/(2*width));
    return [[lower,1-amount],[upper,amount]];
  }

  function weatherMap(){
    const n=512,canvas=document.createElement("canvas");
    canvas.width=canvas.height=n;
    const g=canvas.getContext("2d"),rand=BlackoutMaze.random(8219),pixels=g.createImageData(n,n);
    const layers=[4,12,32].map(size=>({size,data:Array.from({length:size*size},rand)}));
    function smooth(x,y,layer){
      const {size,data}=layer,xx=x*size/n,yy=y*size/n,ix=Math.floor(xx),iy=Math.floor(yy);
      const u=xx-ix,v=yy-iy,at=(a,b)=>data[(b%size)*size+(a%size)];
      return (1-v)*(at(ix,iy)*(1-u)+at(ix+1,iy)*u)+v*(at(ix,iy+1)*(1-u)+at(ix+1,iy+1)*u);
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const a=smooth(x,y,layers[0]),b=smooth(x,y,layers[1]),c=smooth(x,y,layers[2]);
      const stain=Math.max(0,(a*.51+b*.32+c*.17)-.43)*268;
      const tone=183+44*b+29*c+(rand()-.5)*29+((x+y%2)%3===0?10:0)-stain;
      const i=(y*n+x)*4;
      pixels.data.set([tone+stain*.14,tone,tone-stain*.25,255],i);
    }
    g.putImageData(pixels,0,0);
    for(let i=0;i<400;i++){
      const x=rand()*n,y=rand()*n,length=2+rand()*13;
      g.strokeStyle=i%4?"rgba(42,36,26,.20)":"rgba(247,239,209,.36)";
      g.lineWidth=.3+rand()*.8;g.beginPath();g.moveTo(x,y);g.lineTo(x+length,y+(rand()-.38)*length);g.stroke();
    }
    const t=new T.CanvasTexture(canvas);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
  }
  function patchTexture(){
    const c=document.createElement("canvas");c.width=256;c.height=128;
    const g=c.getContext("2d");g.fillStyle="#35392d";g.fillRect(0,0,256,128);
    g.strokeStyle="#bdb18c";g.lineWidth=4;g.setLineDash([5,3]);g.strokeRect(5,5,246,118);
    g.fillStyle="#d9cfad";g.font="bold 63px Arial";g.fillText("09",14,76);
    g.font="bold 20px monospace";g.fillText("SUBLEVEL",104,50);g.fillText("MAINT.",104,76);
    g.fillStyle="#bd985b";g.fillRect(17,89,218,7);g.font="13px monospace";g.fillText("ELECTRICAL SERVICES",17,112);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
  }

  // Lofted cross sections give the garments a shaped silhouette. Rings at
  // the knee, elbow, cuffs and waist build folds into the actual mesh.
  function loft(rings,sections=28,fold=0,square=1){
    const pos=[],uv=[],indices=[],stride=sections+1,height=rings.at(-1)[0]-rings[0][0];
    for(let row=0;row<rings.length;row++){
      const [y,rx,rz,cx=0,cz=0]=rings[row];
      for(let j=0;j<=sections;j++){
        const a=TAU*j/sections,s=Math.sin(a),c=Math.cos(a);
        const rumple=1+fold*(Math.sin(5*a+y*9)+.55*Math.cos(9*a-y*11));
        const shape=v=>Math.sign(v)*Math.pow(Math.abs(v),square);
        pos.push(cx+shape(s)*rx*rumple,y+fold*.17*Math.sin(a*3+y*18),cz+shape(c)*rz*rumple);
        uv.push(j/sections,(y-rings[0][0])/(height||1));
        if(row&&j<sections){const v=(row-1)*stride+j;indices.push(v,v+1,v+stride,v+1,v+stride+1,v+stride);}
      }
    }
    for(let j=1;j<sections-1;j++){const last=(rings.length-1)*stride;indices.push(0,j+1,j,last,last+j,last+j+1);}
    const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
    const norms=geo.attributes.normal,v=new T.Vector3(),b=new T.Vector3();
    for(let row=0;row<rings.length;row++){
      const k=row*stride;v.fromBufferAttribute(norms,k).add(b.fromBufferAttribute(norms,k+sections)).normalize();
      for(const i of [k,k+sections])norms.setXYZ(i,v.x,v.y,v.z);
    }
    return geo;
  }
  function hardware(width,height,depth,bevel){
    const s=new T.Shape(),w=width/2-bevel,h=height/2-bevel;
    s.moveTo(-w,-h);s.lineTo(w,-h);s.lineTo(w,h);s.lineTo(-w,h);s.closePath();
    const g=new T.ExtrudeGeometry(s,{depth:Math.max(.0005,depth-2*bevel),bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,steps:1});
    g.center();return g;
  }

  function makeAsset(){
    const wear=weatherMap(),materials=[];
    const h=wear.image, relief=document.createElement("canvas"); relief.width=h.width;relief.height=h.height;
    const ctx=relief.getContext("2d"),source=h.getContext("2d").getImageData(0,0,h.width,h.height).data;
    const normalPixels=ctx.createImageData(h.width,h.height);
    for(let y=0;y<h.height;y++)for(let x=0;x<h.width;x++){
      const i=(y*h.width+x)*4,tx=(y*h.width+(x+1)%h.width)*4,ty=(((y+1)%h.height)*h.width+x)*4;
      const nx=(source[i]-source[tx])*.021,ny=(source[ty]-source[i])*.021,len=Math.hypot(nx,ny,1);
      normalPixels.data.set([128+127*nx/len,128+127*ny/len,128+127/len,255],i);
    }
    ctx.putImageData(normalPixels,0,0);
    const weave=new T.CanvasTexture(relief);weave.wrapS=weave.wrapT=T.RepeatWrapping;
    function mat(name,color,roughness,metalness=0,options={}){
      const reliefScale=roughness>.8?.59:.19;
      const m=new T.MeshStandardMaterial({name,color,roughness,metalness,map:wear,normalMap:weave,normalScale:new T.Vector2(reliefScale,reliefScale),...options});materials.push(m);return materials.length-1;
    }
    const canvas=mat("Oil-stained duck canvas",0x656453,.97),trousers=mat("Waxed trousers",0x454f46,.88);
    const leather=mat("Scuffed rubber",0x32352e,.69),webbing=mat("Woven straps and seams",0x444435,.96);
    const shell=mat("Chipped ochre enamel",0xba8350,.5,.25),steel=mat("Oxidised steel",0x888777,.50,.62);
    const stripe=mat("Faded safety tape",0xc0934e,.83),reflector=mat("Silver reflective trim",0xc9c6a3,.37,.24);
    const dark=mat("Deep filter recesses",0x1b211e,.86),lens=mat("Smoked amber glass",0x4b3820,.18,.29,{emissive:0x321b0a,emissiveIntensity:.24});
    const glint=mat("Lamp and lens glints",0xdac896,.30,.18,{emissive:0x785127,emissiveIntensity:.36}),
      patch=mat("Service identification",0xffffff,.92,0,{map:patchTexture()});
    const vest=mat("Sun-faded orange drill vest",0x97623d,.98);
    const pos=[],normal=[],uv=[],weights=[],joints=[],buckets=materials.map(()=>[]);
    const matrix=new T.Matrix4(),point=new T.Vector3(),quat=new T.Quaternion(),scale=new T.Vector3(1,1,1);
    function append(geo,material,bind,location=[0,0,0],rotation=[0,0,0]){
      quat.setFromEuler(new T.Euler(...rotation));matrix.compose(point.fromArray(location),quat,scale);geo.applyMatrix4(matrix);
      const p=geo.attributes.position,n=geo.attributes.normal,t=geo.attributes.uv,offset=pos.length/3;
      for(let i=0;i<p.count;i++){
        pos.push(p.getX(i),p.getY(i),p.getZ(i));normal.push(n.getX(i),n.getY(i),n.getZ(i));uv.push(t?t.getX(i):0,t?t.getY(i):0);
        const skin=typeof bind==="string"?[[bind,1]]:bind(p.getY(i));
        for(let k=0;k<4;k++){
          const weight=skin[k]?.[1]??0;
          joints.push(weight>0?boneIndex.get(skin[k][0]):0);weights.push(weight);
        }
      }
      const idx=geo.index;for(let i=0;i<(idx?idx.count:p.count);i++)buckets[material].push(offset+(idx?idx.getX(i):i));
      geo.dispose();
    }
    const bands=(material,bind,rings,sections=28,fold=0,square=1)=>append(loft(rings,sections,fold,square),material,bind);
    const box=(material,bind,at,dims,rot=[0,0,0],b=.004)=>append(hardware(...dims,Math.min(b,...dims.map(v=>v*.38))),material,bind,at,rot);
    function oval(material,bind,at,dims,rot=[0,0,0]){
      const g=new T.SphereGeometry(1,20,14);g.scale(...dims);append(g,material,bind,at,rot);
    }
    function tube(material,bind,coords,radius,steps=14,sides=8){
      const curve=new T.CatmullRomCurve3(coords.map(v=>new T.Vector3(...v)));
      append(new T.TubeGeometry(curve,steps,radius,sides,false),material,bind);
    }
    function disc(material,bind,at,radius,depth,tilt=0){
      const g=new T.CylinderGeometry(radius,radius,depth,24);append(g,material,bind,at,[Math.PI/2,0,tilt]);
    }
    const torso=y=>y<1.33?around("Pelvis","Spine",1.16,.13,y):around("Spine","Chest",1.43,.10,y);
    bands(canvas,torso,[
      [.968,.207,.132,0,-.014],[.99,.224,.150],[1.021,.222,.144],
      [1.041,.20,.132],[1.085,.203,.128],[1.10,.213,.14],[1.124,.187,.126],
      [1.16,.184,.124],[1.20,.194,.13],[1.235,.213,.142],[1.25,.203,.137],
      [1.31,.222,.152,0,-.008],[1.39,.235,.158,0,-.013],[1.47,.244,.158,0,-.018],
      [1.55,.253,.15,0,-.025],[1.62,.25,.137,0,-.026],[1.66,.208,.12,0,-.022],[1.704,.132,.097,0,-.006],[1.72,.093,.085]
    ],36,.019,.83);
    // High collar, its lining and the hood tucked beneath the helmet.
    bands(webbing,"Chest",[[1.663,.156,.123,0,-.014],[1.71,.147,.119,0,-.014],[1.766,.121,.105,0,-.002],[1.772,.102,.085]],28,.016);
    bands(leather,"Neck",[[1.695,.089,.076],[1.79,.086,.088,0,.02],[1.868,.084,.089,0,.03]],24,.028);
    bands(webbing,"Pelvis",[[1.045,.215,.144],[1.055,.221,.148],[1.10,.216,.145],[1.11,.207,.138]],32,.011,.8);
    box(steel,"Pelvis",[0,1.078,.152],[.070,.046,.015]);box(dark,"Pelvis",[0,1.078,.164],[.044,.021,.008]);
    tube(webbing,torso,[[.008,1.115,.136],[.016,1.31,.158],[.009,1.50,.146],[0,1.64,.116]],.009);
    for(let i=0;i<15;i++)box(steel,torso,[.008,1.18+i*.024,.142+Math.sin(i*.22)*.014],[.014,.004,.006]);
    // Tool pockets, shoulder straps, radio and electrical service patch.
    // Open vest with cut-out armholes, a split hem and two sewn-on bands.
    const vestRings=[
      [1.13,.220,.161,.16],[1.155,.222,.162,.16],[1.20,.213,.151,.18],
      [1.25,.228,.164,.18],[1.265,.230,.164,.18],[1.298,.232,.167,.18],
      [1.31,.233,.170,.18],[1.335,.238,.169,.19],[1.40,.248,.176,.25],
      [1.445,.255,.176,.29],[1.455,.257,.177,.31],[1.486,.261,.175,.33],
      [1.498,.260,.175,.35],[1.55,.261,.167,.47],[1.615,.257,.145,.62],
      [1.646,.237,.135,.74],[1.672,.193,.112,.85]
    ];
    const sides=56,vestPos=[],vestUv=[],vestFaces=[[],[],[]];
    for(let row=0;row<vestRings.length;row++){
      const [y,rx,rz,gap]=vestRings[row];
      for(let j=0;j<=sides;j++){
        const a=gap+(TAU-gap*2)*j/sides,sn=Math.sin(a),cs=Math.cos(a);
        const wrinkle=.005*Math.sin(8*a+13*y)+.003*Math.sin(16*a-12*y);
        const torn=row<2?Math.max(0,Math.sin(a*2-.2))*(.012+.022*Math.abs(Math.sin(a*7)))*(row===0?1:.36):0;
        vestPos.push(Math.sign(sn)*Math.pow(Math.abs(sn),.83)*(rx+wrinkle),y-torn+.005*Math.sin(3*a+y*6),
          Math.sign(cs)*Math.pow(Math.abs(cs),.88)*(rz+wrinkle)-.010-.014*clamp((y-1.35)*3));
        vestUv.push(j/sides,(y-1.13)*1.8);
        if(!row||j===sides)continue;
        const armhole=clamp((y-1.46)*5);
        if(Math.abs(sn)>.992-.31*armhole&&row>12)continue;
        const band=[4,6,10,12].includes(row)?1:[5,11].includes(row)?2:0;
        const k=(row-1)*(sides+1)+j;
        vestFaces[band].push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);
      }
    }
    vestFaces.forEach((indices,i)=>{
      const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(vestPos,3));g.setAttribute("uv",new T.Float32BufferAttribute(vestUv,2));
      g.setIndex(indices);g.computeVertexNormals();append(g.toNonIndexed(),[vest,stripe,reflector][i],torso);g.dispose();
    });
    for(const s of [-1,1]){
      tube(webbing,torso,[[s*.13,1.09,.11],[s*.163,1.29,.130],[s*.15,1.48,.136],[s*.164,1.63,.088],[s*.17,1.67,-.018],[s*.157,1.59,-.132],[s*.134,1.24,-.147]],.021,22);
      box(steel,"Chest",[s*.159,1.50,.143],[.053,.036,.01],[0,s*.28,0]);box(webbing,"Chest",[s*.159,1.50,.15],[.035,.018,.007],[0,s*.28,0]);
      box(canvas,"Pelvis",[s*.16,1.035,.126],[.096,.117,.052],[.02,s*.40,s*.06],.013);
      box(webbing,"Pelvis",[s*.164,1.074,.151],[.107,.042,.024],[.1,s*.4,s*.06]);
    }
    const label=new T.PlaneGeometry(.115,.057);append(label,patch,"Chest",[.082,1.533,.155],[-.12,.20,-.035]);
    box(canvas,"Chest",[.080,1.445,.152],[.108,.093,.022],[0,.14,0],.008);
    box(webbing,"Chest",[.080,1.473,.168],[.11,.026,.009],[.08,.14,0]);
    box(leather,"Chest",[-.12,1.50,.158],[.092,.14,.056],[.05,-.18,.09],.009);
    for(let i=0;i<5;i++)box(dark,"Chest",[-.121,1.495+i*.009,.188],[.067,.004,.007],[0,-.18,.09]);
    tube(leather,"Chest",[[-.145,1.56,.148],[-.15,1.62,.151],[-.157,1.66,.142]],.005);
    // Rebreather pack with a corroded bottle, valve cage, bands and hose.
    box(leather,"Chest",[0,1.402,-.163],[.28,.39,.088],[-.06,0,0],.024);
    bands(steel,"Chest",[[1.179,.046,.045,.037,-.219],[1.195,.069,.068,.037,-.219],[1.23,.078,.076,.037,-.219],[1.53,.078,.076,.037,-.219],[1.57,.065,.064,.037,-.219],[1.60,.032,.031,.037,-.219]]);
    for(const y of [1.275,1.48])bands(webbing,"Chest",[[y,.083,.081,.037,-.219],[y+.026,.083,.081,.037,-.219]]);
    box(shell,"Chest",[-.086,1.398,-.220],[.105,.30,.093],[0,0,-.045],.014);
    box(steel,"Chest",[.037,1.62,-.219],[.07,.044,.063]);
    const hose=[[.035,1.627,-.216],[.137,1.705,-.175],[.180,1.726,-.045],[.186,1.709,.077],[.192,1.636,.153],[.207,1.53,.178],[.206,1.447,.185],[.177,1.410,.197],[.149,1.453,.207],[.141,1.577,.218],[.134,1.686,.219],[.127,1.811,.214]];
    const hoseSkin=y=>around("Chest","Head",1.760,.040,y);
    tube(leather,hoseSkin,hose,.023,44,12);
    const hoseCurve=new T.CatmullRomCurve3(hose.map(v=>new T.Vector3(...v)));
    for(let i=1;i<42;i++){const t=i/42,a=hoseCurve.getPointAt(t),dir=hoseCurve.getTangentAt(t);
      const g=new T.TorusGeometry(.023,.0038,5,13);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),dir));append(g,webbing,hoseSkin,a.toArray());}

    // A sealed rubber facepiece, two angled eyepieces and asymmetric filters.
    bands(leather,"Head",[[1.777,.064,.079,0,.062],[1.799,.098,.111,0,.057],[1.851,.126,.129,0,.052],[1.925,.145,.143,0,.048],[2.008,.144,.135,0,.042],[2.069,.130,.116,0,.037],[2.094,.094,.084,0,.031]],40,.007);
    for(const s of [-1,1]){
      const a=s*.30,tilt=-s*.11,front=[-.055,a,tilt];
      oval(dark,"Head",[s*.071,1.965,.167],[.071,.060,.025],front);
      oval(steel,"Head",[s*.072,1.965,.178],[.065,.055,.022],front);
      oval(leather,"Head",[s*.073,1.965,.187],[.060,.050,.019],front);
      oval(lens,"Head",[s*.074,1.965,.194],[.053,.043,.017],front);
      tube(glint,"Head",[[s*.070,1.993,.207],[s*.083,1.992,.206],[s*.09,1.985,.204]],.0023,6);
      tube(webbing,"Head",[[s*.102,1.986,.149],[s*.145,1.980,.081],[s*.15,1.972,.027],[s*.129,1.959,-.037]],.012);
      box(steel,"Head",[s*.144,1.977,.061],[.010,.025,.038],[0,0,0]);
    }
    tube(steel,"Head",[[-.084,1.988,.207],[-.075,1.976,.214],[-.078,1.969,.214],[-.063,1.954,.215]],.0017,8,5);
    oval(leather,"Head",[0,1.873,.168],[.093,.082,.067],[-.15,0,0]);
    disc(dark,"Head",[0,1.862,.226],.049,.030);disc(steel,"Head",[0,1.862,.244],.043,.009);
    disc(leather,"Head",[0,1.862,.251],.036,.009);
    for(const s of [-1,1])for(let i=0;i<3;i++)box(dark,"Head",[s*.015,1.849+i*.011,.257],[.023,.004,.004]);
    oval(dark,"Head",[-.112,1.847,.143],[.053,.074,.056],[.21,-.45,-.32]);
    for(let j=0;j<4;j++)oval(j%2?webbing:steel,"Head",[-.128-j*.006,1.843-j*.003,.159+j*.008],[.047,.058,.015],[.12,-.57,-.18]);
    disc(webbing,"Head",[.127,1.802,.216],.035,.045);
    // Low brim and pressed ribs give the miner's helmet its characteristic profile.
    bands(shell,"Head",[[2.004,.170,.162,0,.037],[2.014,.181,.188,0,.050],[2.026,.184,.190,0,.050],[2.032,.151,.153,0,.041],[2.084,.149,.148,0,.04],[2.13,.132,.129,0,.037],[2.164,.091,.098,0,.034],[2.18,.034,.058,0,.030]],40,.005);
    bands(webbing,"Head",[[2.032,.153,.155,0,.041],[2.057,.153,.155,0,.041]],36);
    for(const x of [-.068,0,.068])tube(shell,"Head",[[x,2.065,-.090],[x,2.139,-.046],[x,2.163,.035],[x,2.139,.109],[x,2.078,.171]],.008,14);
    box(leather,"Head",[0,2.062,.185],[.071,.056,.038],[-.11,0,0],.008);
    disc(steel,"Head",[0,2.064,.209],.028,.016);disc(glint,"Head",[0,2.064,.219],.021,.007);
    // Aged scuffs along the visible brim, individually placed in its surface.
    for(let j=0;j<24;j++){const a=j*.99;box(steel,"Head",[.183*Math.sin(a),2.021+.002*Math.sin(j),.05+.189*Math.cos(a)],[.003+(j%4)*.002,.002,.0015],[0,a,.09*Math.sin(j)],.0004);}

    for(const [side,s] of [["L",1],["R",-1]]){
      const arm="UpperArm"+side,forearm="Forearm"+side,hand="Hand"+side;
      const thigh="Thigh"+side,shin="Shin"+side,foot="Foot"+side;
      const armSkin=y=>y<1.37?around(forearm,arm,1.304,.073,y):around(arm,"Chest",1.69,.043,y);
      const legSkin=y=>y<.67?around(shin,thigh,.547,.09,y):around(thigh,"Pelvis",1.03,.091,y);
      const armRings=[
        [1.003,.052,.055,.321,.032],[1.024,.060,.059,.321,.029],[1.041,.054,.057,.32,.027],[1.06,.068,.065,.319,.024],
        [1.09,.061,.060,.316,.019],[1.124,.071,.07,.313,.016],[1.148,.066,.064,.313,.015],[1.203,.078,.077,.309,.013],
        [1.254,.073,.070,.305,.011],[1.278,.082,.085,.303,.008],[1.302,.070,.067,.30,.010],[1.328,.084,.088,.298,.010],
        [1.36,.077,.075,.291,.009],[1.43,.084,.09,.28,.004],[1.50,.089,.098,.267,.001],
        [1.56,.096,.103,.257,-.002],[1.61,.10,.105,.249,-.005],[1.653,.091,.096,.238,-.005],[1.685,.067,.075,.224,-.009],[1.700,.040,.051,.209,-.011]
      ].map(([y,x,z,c,d])=>[y,x,z,s*c,d]);
      bands(canvas,armSkin,armRings,26,.033);
      for(const [y,h,m] of [[1.402,.055,stripe],[1.419,.018,reflector]])bands(m,arm,[[y,.086,.093,s*.281,.004],[y+h,.088,.095,s*.277,.004]],26,.019);
      bands(leather,forearm,[[.991,.049,.053,s*.322,.033],[1.021,.057,.058,s*.321,.032],[1.04,.056,.058,s*.32,.03]],22,.023);
      oval(leather,hand,[s*.323,.958,.044],[.052,.081,.039],[-.14,0,-s*.08]);
      for(let j=0;j<4;j++){
        const xx=s*(.289+j*.021),length=[.079,.090,.083,.069][j];
        tube(leather,hand,[[xx,.945,.057],[xx+s*.002,.912,.065],[xx-s*.001,.947-length,.080],[xx-s*.006,.954-length,.098]],.012-j*.0006,10);
      }
      tube(leather,hand,[[s*.289,.98,.048],[s*.269,.96,.064],[s*.265,.927,.083],[s*.276,.918,.088]],.017,10);
      const legRings=[
        [.227,.08,.084,.13,.002],[.25,.093,.098,.131,-.003],[.267,.087,.088,.13,.001],[.292,.096,.103,.13,-.004],
        [.315,.081,.087,.13,.001],[.36,.087,.092,.13,-.01],[.409,.101,.112,.13,-.013],[.453,.100,.101,.13,-.011],
        [.488,.092,.096,.129,-.004],[.518,.101,.107,.128,.006],[.536,.089,.103,.127,.012],[.557,.109,.117,.127,.012],
        [.581,.100,.105,.128,.005],[.619,.107,.119,.129,-.002],[.72,.119,.129,.13,-.006],
        [.83,.128,.14,.125,-.009],[.919,.128,.137,.119,-.011],[.987,.125,.137,.112,-.01],[1.044,.106,.118,.105,-.012]
      ].map(([y,x,z,c,d])=>[y,x,z,s*c,d]);
      bands(trousers,legSkin,legRings,28,.028,.91);
      for(const [y,h,m] of [[.329,.053,stripe],[.345,.016,reflector]])bands(m,shin,[[y,.087,.092,s*.13,-.002],[y+h,.096,.102,s*.13,-.011]],26,.022);
      box(canvas,thigh,[s*.228,.804,-.013],[.036,.167,.124],[.03,0,-s*.07],.012);
      box(webbing,thigh,[s*.247,.859,-.008],[.013,.050,.134],[.08,0,-s*.04]);
      oval(leather,legSkin,[s*.127,.549,.096],[.075,.089,.028],[-.10,0,s*.055]);
      for(let j=0;j<3;j++)box(webbing,legSkin,[s*.127,.51+j*.027,.124],[.09,.006,.006]);
      const bootSkin=y=>around(foot,shin,.146,.042,y);
      bands(leather,bootSkin,[[.035,.099,.174,s*.132,.065],[.059,.103,.18,s*.132,.064],[.081,.104,.179,s*.132,.061],
        [.106,.100,.166,s*.132,.052],[.131,.092,.145,s*.131,.043],[.155,.087,.118,s*.131,.028],
        [.184,.084,.101,s*.131,.012],[.227,.09,.095,s*.13,.005],[.254,.088,.092,s*.13,.002]],28,.012,.76);
      bands(dark,foot,[[.010,.098,.175,s*.132,.065],[.022,.106,.184,s*.132,.062],[.045,.106,.184,s*.132,.063],[.055,.101,.179,s*.132,.064]],28,.004,.71);
      for(let j=0;j<4;j++)tube(webbing,bootSkin,[[s*.13-.046,.145+j*.019,.140-j*.009],[s*.13,.139+j*.019,.154-j*.012],[s*.13+.046,.151+j*.019,.136-j*.009]],.004,5);
    }
    const geometry=new T.BufferGeometry(),indices=[];
    for(let i=0;i<buckets.length;i++){geometry.addGroup(indices.length,buckets[i].length,i);for(const v of buckets[i])indices.push(v);}
    geometry.setIndex(indices);geometry.setAttribute("position",new T.Float32BufferAttribute(pos,3));geometry.setAttribute("normal",new T.Float32BufferAttribute(normal,3));geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geometry.setAttribute("skinIndex",new T.Uint16BufferAttribute(joints,4));geometry.setAttribute("skinWeight",new T.Float32BufferAttribute(weights,4));
    geometry.computeTangents();
    const tangents=geometry.attributes.tangent,normals=geometry.attributes.normal;
    const tangent=new T.Vector3(),surfaceNormal=new T.Vector3();
    for(let i=0;i<tangents.count;i++){
      if(tangents.getW(i)===0)tangents.setW(i,1);
      tangent.fromBufferAttribute(tangents,i);
      if(tangent.lengthSq()<.001){
        surfaceNormal.fromBufferAttribute(normals,i);
        if(surfaceNormal.lengthSq()<.001){surfaceNormal.set(0,0,1);normals.setXYZ(i,0,0,1);}
        tangent.set(0,1,0);if(Math.abs(surfaceNormal.y)>.9)tangent.set(1,0,0);
        tangent.cross(surfaceNormal).normalize();tangents.setXYZ(i,tangent.x,tangent.y,tangent.z);
      }
    }
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    return {geometry,materials,clips:makeClips()};
  }

  function gait(kind, phase, side){
    const walking=kind==="Walk",running=kind==="Run";
    const stance=running?.40:.59,cycle=running?.77:1.22,speed=running?2.95:1.12;
    const t=(phase+(side<0?.5:0))%1;
    const bodyBob=running?-.127-.042*Math.cos(TAU*(phase*2-.22)):walking?-.074-.023*Math.cos(TAU*(phase*2-.11)):-.052+.004*Math.sin(TAU*phase);
    let footZ=0,lift=0,roll=0;
    if(walking||running){
      const reach=speed*cycle*stance*.5;
      if(t<stance){
        const s=t/stance;footZ=reach*(1-2*s);
        roll=-.16*Math.max(0,1-s*4)+(running?.56:.35)*Math.max(0,(s-.65)/.35);
      }else{
        const s=(t-stance)/(1-stance),arc=Math.sin(Math.PI*s);
        footZ=-reach*Math.cos(Math.PI*s);
        lift=arc*(running?.225:side<0?.063:.108);
        roll=(running?.66:.38)*arc-.13*s;
      }
    }
    const ankle=.122+lift+Math.max(0,.241*Math.sin(roll),-.119*Math.sin(roll));
    const drop=1.005+bodyBob-ankle,upper=.458,lower=.425;
    const length=clamp(Math.hypot(drop,footZ),.05,upper+lower-.0001);
    const hip=-Math.atan2(footZ,drop)-Math.acos(clamp((upper*upper+length*length-lower*lower)/(2*upper*length),-1,1));
    const knee=Math.PI-Math.acos(clamp((upper*upper+lower*lower-length*length)/(2*upper*lower),-1,1));
    return {hip,knee,ankle:roll-hip-knee,bob:bodyBob};
  }
  function makeClips(){
    const clips=[];
    for(const [kind,duration] of [["Idle",2.8],["Walk",1.22],["Run",.77]]){
      const run=kind==="Run",idle=kind==="Idle",samples=40,times=[],tracks=[],rotations=boneSpec.map(()=>[]);
      const positions=[],q=new T.Quaternion(),e=new T.Euler();
      for(let i=0;i<=samples;i++){
        const phase=(i%samples)/samples,a=phase*TAU,wave=Math.cos(a),wave2=Math.sin(a*2),roll=idle?.008:.026;
        const left=gait(kind,phase,1),rot=Object.fromEntries(boneSpec.map(b=>[b[0],[0,0,0]]));
        times.push(i*duration/samples);
        positions.push((idle?.003:run?.016:.023)*Math.sin(a),1.005+left.bob,0);
        rot.Pelvis=[0,(idle?.009:run?.13:.071)*Math.sin(a+.2),roll*Math.sin(a)];
        rot.Spine=[run?.245:idle?.095:.113,-rot.Pelvis[1]*.90,-.033-rot.Pelvis[2]*.55];
        rot.Chest=[.052+(idle?.019:.016)*Math.sin(idle?a:a*2),-rot.Pelvis[1]*.78,.018];
        rot.Neck=[run?-.197:-.076,idle?.095*Math.sin(a):.055*Math.sin(a+.74),.045];
      rot.Head=[-.050+(idle?.023:.019)*Math.sin(a+.35),-.105+.041*Math.sin(a-.22),-.155];
        for(const [side,s] of [["L",1],["R",-1]]){
          const leg=s>0?left:gait(kind,phase,s),swing=wave*s;
          rot["Thigh"+side]=[leg.hip,-rot.Pelvis[1]*.82,s*.015-rot.Pelvis[2]];
          rot["Shin"+side]=[leg.knee,0,0];rot["Foot"+side]=[leg.ankle,0,-s*.015];
          rot["UpperArm"+side]=[idle?.092+.021*s*Math.sin(a):run?.31+.81*swing:.049+.38*swing,-s*.095,s*(run?.15:.09)-.035];
          rot["Forearm"+side]=[run?-1.0+.27*swing:idle?-.23:-.275+.12*swing,s*.025,s*.046];
          rot["Hand"+side]=[-.088+.031*wave2,s*.038,s*(idle?.083:.046)];
        }
        boneSpec.forEach(([name],j)=>{e.set(...rot[name],"XYZ");q.setFromEuler(e);rotations[j].push(q.x,q.y,q.z,q.w);});
      }
      tracks.push(new T.VectorKeyframeTrack("Pelvis.position",times,positions));
      boneSpec.forEach(([name],i)=>tracks.push(new T.QuaternionKeyframeTrack(name+".quaternion",times,rotations[i])));
      clips.push(new T.AnimationClip(kind,duration,tracks));
    }
    return clips;
  }

  let asset;
  function create(phase=0){
    asset??=makeAsset();
    const root=new T.Group();root.name="Sublevel_09_Stalker";
    const bones=boneSpec.map(([name])=>{const b=new T.Bone();b.name=name;return b;});
    for(let i=0;i<boneSpec.length;i++){
      const [,parent,x,y,z]=boneSpec[i],b=bones[i];b.position.set(x,y,z);
      if(parent){const j=boneIndex.get(parent),spec=boneSpec[j];b.position.sub(new T.Vector3(spec[2],spec[3],spec[4]));bones[j].add(b);}
    }
    const mesh=new T.SkinnedMesh(asset.geometry,asset.materials);mesh.name="Service_suit";mesh.add(bones[0]);root.add(mesh);
    root.updateMatrixWorld(true);const rig=new T.Skeleton(bones);mesh.bind(rig);mesh.castShadow=true;mesh.receiveShadow=true;
    // Conservative bounds cover the reach of a running boot and a swung arm.
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1.04,0),1.55);
    const mixer=new T.AnimationMixer(root),actions=asset.clips.map(clip=>mixer.clipAction(clip).play());
    const actor={root,mesh,rig,mixer,actions,clips:asset.clips,...motion(phase)};
    sample(actor,actor.phase,0,1);return actor;
  }
  function sample(actor,phase,run,moving){
    const weights=[1-moving,moving*(1-run),moving*run];
    for(let i=0;i<actor.actions.length;i++){
      const action=actor.actions[i];action.setEffectiveWeight(weights[i]);action.time=((i?phase:actor.idle)%1)*action.getClip().duration;
    }
    actor.mixer.update(0);
  }
  function motion(phase){
    return {x:0,z:0,yaw:0,run:0,moving:1,phase:(phase/TAU)%1,idle:phase/TAU,first:true,previousTime:0};
  }
  function advance(actor,enemy,time){
    const dt=actor.first?0:clamp(time-actor.previousTime,0,.10);
    const traveled=actor.first?0:Math.hypot(enemy.x-actor.x,enemy.z-actor.z);
    actor.x=enemy.x;actor.z=enemy.z;actor.previousTime=time;
    if(actor.first){actor.yaw=enemy.yaw||0;actor.first=false;}
    if(enemy.held||!dt)return;
    const target=enemy.yaw??actor.yaw;
    const turn=Math.atan2(Math.sin(target-actor.yaw),Math.cos(target-actor.yaw));
    actor.yaw+=turn*(1-Math.exp(-dt*15));
    const stride=enemy.mode==="chase"?3.25:enemy.alert?2.95*.77:1.12*1.22;
    actor.phase=(actor.phase+traveled/stride)%1;actor.idle=(actor.idle+dt/2.8)%1;
    const blend=1-Math.exp(-dt*10);
    actor.run+=((enemy.alert?1:0)-actor.run)*blend;actor.moving+=(clamp(traveled/dt/.4)-actor.moving)*blend;
  }
  function update(actor,enemy,time){
    advance(actor,enemy,time);
    actor.root.position.set(actor.x,0,actor.z);actor.root.rotation.y=actor.yaw;
    if(actor.root.visible)sample(actor,actor.phase,actor.run,actor.moving);
  }
  function dispose(actor){actor.mixer.stopAllAction();actor.mixer.uncacheRoot(actor.root);actor.rig.dispose();}
  return {create,update,sample,dispose,motion,advance};
})();

