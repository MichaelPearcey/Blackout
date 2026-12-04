"use strict";
class StationAudio {
  constructor(){this.enabled=true;this.active=false;this.stepClock=0;this.pulseClock=0;this.bootClock=0;}
  unlock(){try{if(!this.ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const c=this.ctx=new AC();
    this.out=c.createGain();this.out.gain.value=this.enabled?.48:0;this.out.connect(c.destination);
    this.room=c.createGain();this.room.gain.value=.008;this.room.connect(this.out);
    for(const hz of [46,69.12,92.25]){const o=c.createOscillator();o.type="sine";o.frequency.value=hz;o.connect(this.room);o.start();}
    this.noise=c.createBuffer(1,c.sampleRate*.65,c.sampleRate);const data=this.noise.getChannelData(0);let v=0;for(let i=0;i<data.length;i++){v=(v+.44*(Math.random()*2-1))/1.34;data[i]=v;}
  }if(this.ctx.state==="suspended")this.ctx.resume().catch(()=>{});this.level();}catch{}}
  level(){if(this.ctx&&this.out){this.out.gain.setTargetAtTime(this.enabled?.47:0,this.ctx.currentTime,.02);this.room.gain.setTargetAtTime(this.active?.067:.008,this.ctx.currentTime,.3);}}
  tone(f,to,t,vol=.14,type="sine",delay=0,pan=0){
    if(!this.ctx||!this.enabled||vol<.002)return;
    const c=this.ctx,o=c.createOscillator(),g=c.createGain(),s=c.currentTime+delay;
    o.type=type;o.frequency.setValueAtTime(f,s);o.frequency.exponentialRampToValueAtTime(Math.max(1,to),s+t);
    g.gain.setValueAtTime(.001,s);g.gain.exponentialRampToValueAtTime(vol,s+.012);g.gain.exponentialRampToValueAtTime(.001,s+t);o.connect(g);
    const stereo=pan&&c.createStereoPanner?c.createStereoPanner():null;
    if(stereo){stereo.pan.value=pan;g.connect(stereo);stereo.connect(this.out);}else g.connect(this.out);
    o.onended=()=>{o.disconnect();g.disconnect();stereo?.disconnect();};o.start(s);o.stop(s+t+.02);
  }
  grit(duration,cut,vol,pan=0,delay=0){if(!this.ctx||!this.enabled)return;const c=this.ctx,s=c.currentTime+delay,n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();n.buffer=this.noise;f.type="lowpass";f.frequency.value=cut;g.gain.setValueAtTime(vol,s);g.gain.exponentialRampToValueAtTime(.002,s+duration);n.connect(f);f.connect(g);
    const stereo=pan&&c.createStereoPanner?c.createStereoPanner():null;
    if(stereo){stereo.pan.value=pan;g.connect(stereo);stereo.connect(this.out);}else g.connect(this.out);
    n.onended=()=>{n.disconnect();f.disconnect();g.disconnect();stereo?.disconnect();};n.start(s);n.stop(s+duration);}
  event(name){if(name==="fuse"||name==="restored"||name==="win"){this.tone(310,350,.16);this.tone(526,570,.22,.13,"sine",.13);if(name!=="fuse")this.tone(720,870,.55,.13,"sine",.28);}
    if(name==="scan"){this.tone(920,530,.35,.105);this.tone(610,410,.22,.06,"sine",.38);}
    if(name==="beam")this.grit(.058,3200,.32);
    if(name==="burst"){this.grit(.30,1350,.25);this.tone(71,43,.15,.23);this.tone(69,39,.13,.16,"sine",.18);}
    if(name==="lost"){this.grit(.49,1700,.46);this.tone(103,29,.9,.32,"triangle");}
  }
  environment(w){
    if(this.soundWorld!==w){this.soundWorld=w;this.playedNoise=0;this.echoPlayback=new WeakMap();this.houndTime=null;this.listenerCell=-1;this.houndMode="";this.houndStride=null;this.scrubbed=false;}
    for(const n of w.sounds){
      if(n.id<=this.playedNoise)continue;this.playedNoise=n.id;
      const p=w.player,d=BlackoutMaze.distance(n,p),v=1/(1+.09*d);
      const pan=Math.max(-1,Math.min(1,((n.x-p.x)*Math.cos(p.yaw)+(n.z-p.z)*Math.sin(p.yaw))/Math.max(1,d)));
      if(n.type==="can"||n.type==="parts"){
        const can=n.type==="can";this.grit(.23,can?1600:2700,.67*v,pan);
        const rings=can?[560,830,470,370]:[1190,615,1770,870,520];
        rings.forEach((hz,i)=>this.tone(hz,hz*.62,.13+i*.022,.27*v/(1+i*.43),"triangle",i*(can?.092:.054)));
      }else if(n.type==="latch"||n.type==="locker"||n.type==="slam"){
        const gain=n.type==="latch"?.26:n.type==="locker"?.64:1;
        this.grit(.18,1100,.5*gain,pan);this.tone(158,43,.19,.29*gain,"triangle",.035);
        this.tone(710,390,.085,.12*gain,"triangle",.12);
      }
    }
    for(const e of w.echoes)if(e.onDuty)this.echo(w,e);
    if(w.hound?.onDuty){
      this.hound(w,w.hound);
      if(w.hound.sealed&&!this.scrubbed){
        this.scrubbed=true;
        if(w.player.hidden){this.grit(.38,1640,.27);this.tone(610,530,.13,.075,"sine",.29);}
      }
    }
  }
  hound(w,h){
    const p=w.player,t=p.time,mode=h.mode;
    const previous=this.houndTime??t,switched=this.houndMode!==mode;
    const end=h.stride+h.phase,start=this.houndStride??end;
    this.houndMode=mode;this.houndTime=t;this.houndStride=end;
    const direct=BlackoutMaze.distance(p,h);if(direct>=92||!this.enabled)return;
    const blocked=!!BlackoutMaze.rayWall(w,p.x,p.z,h.x-p.x,h.z-p.z,1);
    let travel=direct,source=h;
    if(blocked){
      const here=BlackoutMaze.cell(p.x,p.z),there=BlackoutMaze.cell(h.x,h.z);
      if(here!==this.listenerCell){this.houndField=BlackoutMaze.search(w,here);this.listenerCell=here;}
      const field=this.houndField;travel=Math.max(direct,field.dist[there]*BlackoutMaze.CELL);
      if(travel>=92)return;
      let door=there;while(field.parent[door]>=0&&field.parent[door]!==here)door=field.parent[door];
      source=BlackoutMaze.center(door);
    }
    const pan=Math.max(-1,Math.min(1,((source.x-p.x)*Math.cos(p.yaw)+(source.z-p.z)*Math.sin(p.yaw))/Math.max(1,BlackoutMaze.distance(p,source))));
    const gain=(1-travel/92)**1.12*(blocked?.69:1)*(p.hidden?.61:1);
    if(gain<.015)return;
    if(mode==="stunned"){
      if(switched){
        this.grit(.14,blocked?860:2300,.84*gain,pan);
        this.tone(174,82,.23,.38*gain,"triangle",.015,pan);
        this.grit(.36,blocked?460:990,.45*gain,pan,.16);
      }
      return;
    }
    if(mode==="cast"){
      if(travel<17&&(switched||Math.floor(t/.96)!==Math.floor(previous/.96))){
        this.grit(.27,blocked?470:1280,.42*gain,pan);this.grit(.12,760,.30*gain,pan,.28);
      }
      return;
    }
    if(end<=start)return;
    const walking=mode==="roam",contacts=walking?[.04,.54,.78,.28]:[.05,.18,.51,.64];
    for(let cycle=Math.floor(start);cycle<=Math.floor(end);cycle++)for(let foot=0;foot<4;foot++){
      const hit=cycle+contacts[foot];if(hit<=start||hit>end)continue;
      const delay=(hit-start)/(end-start)*Math.min(.25,t-previous),heavy=foot===0||foot===2;
      const v=gain*(walking?.91:1.13)*(heavy?1:.78),at=Math.max(-1,Math.min(1,pan+(foot%2?.055:-.055)));
      this.grit(heavy?.17:.105,blocked?670:heavy?1560:2200,.98*v,at,delay);
      this.tone(heavy?121:158,heavy?35:53,heavy?.19:.13,.52*v,"triangle",delay,at);
      this.grit(.105,blocked?350:730,.26*v,at,delay+.092);
    }
  }
  echo(w,e){
    const p=w.player;
    const d=BlackoutMaze.distance(e,p);if(d>32)return;
    let played=this.echoPlayback.get(e);if(!played){played={};this.echoPlayback.set(e,played);}
    const pan=Math.max(-1,Math.min(1,((e.x-p.x)*Math.cos(p.yaw)+(e.z-p.z)*Math.sin(p.yaw))/Math.max(.01,d)));
    const vol=Math.max(.14,1-d/34)*(p.hidden?.45:1);
    if(e.replyAt!==undefined&&e.replyAt!==played.reply&&p.time-e.replyAt>=.22&&p.time-e.replyAt<.65&&e.mode==="listen"){
      played.reply=e.replyAt;this.grit(.17,440,.52*vol,pan);this.tone(83,36,.19,.16*vol);
    }
    if(!["windup","charge","recover"].includes(e.mode))return;
    const age=p.time-e.stageTime,beat=e.mode==="windup"?Math.min(2,Math.floor(age/.44)):0;
    const key=e.signal*3+beat;if(key===played.knock)return;played.knock=key;
    if(e.mode==="windup"){this.grit(.105,1240+beat*200,(.60+beat*.12)*vol,pan);this.tone(245+beat*60,47,.23,.24*vol,"triangle");}
    if(e.mode==="charge"){this.grit(.49,2500,.72*vol,pan);this.tone(590,72,.48,.21*vol,"sawtooth");}
    if(e.mode==="recover"){this.grit(.31,600,.83*vol,pan);this.tone(116,28,.40,.31*vol);}
  }
  tick(dt,state,near){this.stepClock-=dt;this.pulseClock-=dt;this.bootClock-=dt;
    if(state.boots>.085&&this.bootClock<=0){this.grit(.22,240+520*state.boots,.46*state.boots,state.bootPan);this.tone(88,37,.17,.13*state.boots,"triangle");this.bootClock=state.bootRun?.21:.58;}
    if(state.walking&&this.stepClock<=0){this.grit(.14,state.running?930:660,state.crouched?.048:state.running?.35:.24);this.tone(72,31,.105,state.crouched?.018:.09);this.stepClock=state.crouched?.78:state.running?.35:.53;}
    if(this.pulseClock<=0&&(state.threat>.17||near<5)){if(state.threat>.17){this.tone(64,36,.19,.23*state.threat);this.tone(62,34,.13,.16*state.threat,"sine",.19);this.pulseClock=1.15-.53*state.threat;}else{this.tone(620,614,.13,.032);this.pulseClock=1.7;}}}
}
