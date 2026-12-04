"use strict";
(() => {
  const $=id=>document.getElementById(id),M=BlackoutMaze,audio=new StationAudio();
  const keys=new Set(),stick={x:0,z:0};
  let touchDevice=matchMedia("(pointer:coarse)").matches;
  let state="home",modal="",world,view,prior=performance.now(),messageUntil=0,drag=null,stickId=null,sprintTouch=false,hudTimer=0,lastCell=-1,route=null,locked=false,backFocus=null;
  let mouseAttempt=0,waitingForMouse=false,keyboardLook=false,lockTime=0;
  const boot=performance.now();const reduced=matchMedia("(prefers-reduced-motion:reduce)").matches;
  const format=t=>{const s=Math.floor(t);return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");};
  function read(k){try{return localStorage.getItem("blackout09-"+k);}catch{return null;}}
  function save(k,v){try{localStorage.setItem("blackout09-"+k,String(v));}catch{}}
  audio.enabled=read("sound")!=="off";
  function soundLabel(){const a=$("audio");a.querySelector("span").textContent=audio.enabled?"AUDIO ON":"AUDIO OFF";a.querySelector("use").setAttribute("href",audio.enabled?"#i-volume":"#i-muted");a.setAttribute("aria-label",audio.enabled?"Mute audio":"Enable audio");a.setAttribute("aria-pressed",String(audio.enabled));}
  soundLabel();
  $("audio").onclick=()=>{audio.enabled=!audio.enabled;audio.unlock();audio.level();save("sound",audio.enabled?"on":"off");soundLabel();};
  $("full").onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{info("Fullscreen is unavailable in this window.");}};
  if(!document.fullscreenEnabled)$("full").hidden=true;
  document.addEventListener("fullscreenchange",()=>$("full").setAttribute("aria-label",document.fullscreenElement?"Exit fullscreen":"Enter fullscreen"));
  function distress(){const c=document.createElement("canvas");c.width=c.height=256;const g=c.getContext("2d"),r=M.random(2917);g.fillStyle="#e6e5dc";g.fillRect(0,0,256,256);
    for(let i=0;i<2800;i++){g.fillStyle="rgba(35,38,29,"+(r()*.6)+")";g.fillRect(r()*256,r()*256,r()*1.6+.3,r()*1.3+.3);}
    for(let i=0;i<75;i++){g.fillStyle="rgba(41,44,34,.45)";g.fillRect(r()*256,r()*256,1+r()*3,.7);}document.documentElement.style.setProperty("--distress","url("+c.toDataURL()+")");}
  distress();
  function notify(text,seconds=3){$("message").textContent=text;messageUntil=(world?.player.time||0)+seconds;}
  function info(text){if(state==="playing")notify(text);else if(state==="home"){const e=document.querySelector(".headphone");e.textContent=text;}}
  function clearInput(){keys.clear();stick.x=stick.z=0;stickId=null;sprintTouch=false;drag=null;$("stick").firstElementChild.style.transform="";}
  function sync(){const inGame=state!=="home";document.body.classList.toggle("in-game",inGame);document.body.classList.toggle("touch-mode",touchDevice);
    $("home").hidden=inGame;$("feed").hidden=inGame;$("hud").hidden=state!=="playing";$("touch").hidden=state!=="playing"||!touchDevice;$("pause").hidden=state!=="playing";audio.active=state==="playing";audio.level();}
  document.addEventListener("pointerdown",e=>{const touch=e.pointerType==="touch";if(touch!==touchDevice){touchDevice=touch;sync();}},true);
  function captureFailed(id){
    if(id!==mouseAttempt||!waitingForMouse||state!=="playing"||document.pointerLockElement===$("screen"))return;
    waitingForMouse=false;pauseGame();
    const separate=window.self!==window.top;
    const downloadable=location.protocol==="https:"||location.protocol==="http:";
    showPanel("capture","MOUSE LOOK","Capture mouse",'<p>'+(
      separate?"This window blocked mouse capture. Open the game in its own tab to keep the cursor inside while aiming.":
      "Click Capture mouse to aim freely. If your browser asks for permission, allow mouse control for this game."
    )+'</p>'+act(btn("grab","Capture mouse"),btn("arrows","Use arrow keys",false))+
      (separate?'<p class="standalone"><a id="standalone" target="_blank" rel="noopener">Open game in its own tab</a></p>':'')+
      (downloadable?'<p class="standalone"><a href="Blackout.html" download="Blackout.html">Download the standalone game</a></p>':''),false);
    if(separate)$("standalone").href=/^https?:$/.test(location.protocol)?location.href:"https://blackout-sublevel-nine.finchetto-3681.chatgpt.site";
    $("grab").onclick=resume;
    $("arrows").onclick=()=>{keyboardLook=true;resume();};
  }
  function pointer(){
    if(touchDevice||keyboardLook||waitingForMouse||document.pointerLockElement===$("screen"))return;
    const id=++mouseAttempt;waitingForMouse=true;
    // Capture inside the user's start/resume gesture, before expensive world and GPU setup.
    try{const attempt=$("screen").requestPointerLock();attempt?.then(()=>{
      if(id===mouseAttempt&&document.pointerLockElement===$("screen"))mouseCaptured();
    },()=>captureFailed(id));}
    catch{queueMicrotask(()=>captureFailed(id));}
  }
  function release(){++mouseAttempt;waitingForMouse=false;if(document.pointerLockElement===$("screen"))document.exitPointerLock();locked=false;clearInput();}
  function showPanel(name,tag,title,content,canClose=true){
    modal=name;backFocus=document.activeElement;$("modalBody").innerHTML='<div class="modaltag">'+tag+'</div><h2 id="modalTitle">'+title+'</h2>'+content;
    $("close").hidden=!canClose;$("overlay").hidden=false;$("panel").focus();
  }
  function hidePanel(){modal="";$("overlay").hidden=true;if(backFocus?.isConnected&&!backFocus.closest("[hidden]"))backFocus.focus({preventScroll:true});}
  const btn=(id,label,primary=true)=>'<button class="'+(primary?'primary':'secondary')+'" id="'+id+'">'+label+'</button>';
  const act=(...buttons)=>'<div class="actions">'+buttons.join("")+'</div>';
  function controls(){audio.unlock();const rows=touchDevice?[["Move","Left joystick"],["Look","Drag the view"],["Sprint / crouch","Hold Sprint / tap Crouch"],["Adrenaline burst","Tap Burst while moving"],["Use / enter or leave locker","Use"],["Flashlight / find a fuse","Beam / Scan"]]:
    [["Move","W A S D  /  ↑ ↓"],["Look","Move captured mouse / ← →"],["Sprint / toggle crouch","Hold Shift / C"],["Adrenaline burst","Space + movement"],["Use / enter or leave locker","E"],["Flashlight / scan for a fuse","F / Q"],["Pause / release mouse","Esc / P"]];
    showPanel("controls","FIELD MANUAL","Controls",'<dl class="control-list">'+rows.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join("")+'</dl><div class="field-notes"><p><b>Lose the patrol.</b> Sprinting and scanner pulses carry down corridors. Round a corner, switch off your beam, and crouch to move quietly.</p><p><b>Take cover.</b> Crouch before entering a green REFUGE locker to ease the latch shut. Running into one makes the door slam. A patrol that hears it will search nearby. One that sees you enter will try the handle.</p><p><b>Watch the shelves.</b> Brush a storage rack or workbench and loose metal can hit the floor. Crouch to squeeze past. The crash carries farther down an open passage than around a wall.</p><p><b>Read the sanity dial.</b> Darkness pulls the needle down. A working ceiling lamp or your flashlight steadies it. If it keeps falling in the light, a patrol may have stopped to watch you. Slip behind cover to break its sightline.</p><p><b>Hold your ground.</b> Your beam freezes a patrol stalker. Switching it off recharges it.</p><p><b>The Seam Hound.</b> The third fuse wakes a four-legged tracker. Its gallop follows your scent around corners and back along your own footsteps. Stay in a green REFUGE locker for seven uninterrupted seconds to let its air scrubber strip your scent. Once it loses the scent, it prowls the station. Fallen metal draws it at a gallop. If its head snaps up, you have a moment to break sight before it charges. The fifth fuse sends it racing through the halls.</p><p><b>The Echo.</b> Listen for an extra footstep after your own. It hunts by sound. Three knocks mark your last noisy position. Move sideways or slip behind a pillar before it charges.</p><p><b>Adrenaline.</b> Burst in any movement direction, even with empty stamina. It recharges in 14 seconds. The extra noise carries.</p></div><details class="credit"><summary>Creature credit</summary><p>“Blind Stalker” model and animations by <a href="https://vinish.dev/free-3d-models/monsters" target="_blank" rel="noopener">vinish.dev</a>, used under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Mesh and animation data optimized for Blackout. Directional sprites rendered from the model.</p></details>'+act(btn("back","Back")));
    $("back").onclick=closeDialog;
  }
  function pauseGame(){if(state!=="playing")return;state="paused";release();sync();pausePanel();}
  function pausePanel(){showPanel("pause","SUBLEVEL 09","Paused",'<p>Your descent is on hold.</p>'+runReport()+act(btn("resume","Resume"),btn("manual","Controls",false))+'<div class="actions">'+btn("abandon","End run",false)+'</div>');$("resume").onclick=resume;$("manual").onclick=controls;$("abandon").onclick=()=>{showPanel("abandon","CURRENT DESCENT","End this run?",'<p>Your current maze and collected fuses will be lost.</p>'+act(btn("keep","Keep playing"),btn("leave","End run",false)));$("keep").onclick=resume;$("leave").onclick=home;};}
  function runReport(){const p=world.player;return '<div class="report"><span>FUSES <b>'+p.collected+' / 5</b></span><span>TIME <b>'+format(p.time)+'</b></span></div>';}
  function resume(){state="playing";pointer();hidePanel();clearInput();prior=performance.now();sync();audio.unlock();}
  function home(){state="home";hidePanel();release();$("danger").style.opacity=0;sync();$("start").focus();}
  function closeDialog(){if(modal==="controls"||modal==="abandon"){if(state==="paused")pausePanel();else hidePanel();}else if(modal==="pause")resume();else if(modal==="result")home();}
  $("close").onclick=closeDialog;$("controls").onclick=controls;$("pause").onclick=pauseGame;
  function software(){view=new SoftwareStationView($("stage"));view.build(world);}
  function start(){state="playing";keyboardLook=false;pointer();audio.unlock();hidePanel();clearInput();const seed=crypto.getRandomValues(new Uint32Array(1))[0];world=M.generate(seed);
    if(!view){try{view=new StationView($("stage"));}catch{view=null;}}
    try{if(!view)software();else view.build(world);}catch(err){console.warn("Using software view",err);software();}
    state="playing";sync();view.resize();view.render(world);prior=performance.now();hudTimer=1;lastCell=-1;route=null;
    $("danger").style.opacity=0;notify(touchDevice?"Scan for fuses. Use green lockers for cover.":"Q scans for fuses · E hides in green REFUGE lockers",5);updateHud();
  }
  $("start").onclick=start;
  function finish(won){state=won?"won":"lost";release();sync();$("danger").style.opacity=won?0:.64;audio.event(won?"win":"lost");
    const record="best-"+M.SIZE;const t=world.player.time,old=Number(read(record));if(won&&(!old||t<old))save(record,t);
    const extra=won?'<p>Fastest evacuation &nbsp; <b>'+format(Math.min(old||t,t))+'</b></p>':'';
    showPanel("result",won?"EVACUATION COMPLETE":"CONTACT LOST",won?"Escaped":"Taken in the dark",'<p>'+(won?"The gate seals behind you. You made it out of Sublevel 09.":world.capture==="hound"?"The Seam Hound caught you. When it lifts its head, break sight or get into a REFUGE locker. Listen for the pounding to pass.":world.capture==="echo"?"The Echo charged at the last sound you made. On the first knock, move off that line. Crouching keeps your next steps quiet.":world.capture==="locker"?"It saw you get into the locker. Break line of sight before taking cover.":"A stalker reached you. Freeze it with the beam, break sight at a corner, then move quietly.")+'</p>'+runReport()+extra+act(btn("again","New descent"),btn("title","Title screen",false)),false);
    $("again").onclick=start;$("title").onclick=home;
  }
  function use(){if(state!=="playing")return;const result=M.interact(world);if(!result)return;if(result==="win"){finish(true);return;}
    if(result==="hide"||result==="witnessed"||result==="leave"){
      route=null;
      notify(result==="leave"?"Back in the corridor. Crouching.":result==="witnessed"?"A stalker saw you enter.":"Concealed. Listen for boots before stepping out.",3);
    }else if(result==="locked")notify("Gate offline. Recover five fuse cells.");else{
      audio.event(result);route=null;
      const pickup="Fuse recovered · "+world.player.collected+" / 5"+(world.player.collected===M.HOUND_FUSE?" · A Seam Hound is tracking you. Seal your scent in a REFUGE locker for 7 seconds.":world.player.collected===1?" · Patrols notice fresh empty sockets.":"");
      notify(result==="restored"?"Power restored. The hound is running loose. Follow the green lights to the gate.":pickup,world.player.collected===M.HOUND_FUSE?8:4);
    }
    updateHud();
  }
  function crouch(){if(state==="playing"&&!world.player.hidden){M.crouch(world);updateHud();}}
  function burst(){if(state!=="playing"||world.player.hidden)return;if(M.burst(world)){audio.event("burst");updateHud();}}
  function beam(){if(state!=="playing"||world.player.hidden)return;if(!M.toggle(world))notify("Recharging · beam available at 8%");else audio.event("beam");updateHud();}
  function scan(){if(state!=="playing"||world.player.hidden)return;if(M.scan(world)){audio.event("scan");route=null;notify("Fuse signal acquired. Follow the bearing.",2);}
    else notify(world.player.collected>=5?"Follow the green evacuation lights.":"Scanner recharging · "+Math.ceil(world.player.cooldown)+"s",1.5);updateHud();}
  function updateHud(){const p=world.player,done=p.collected>=5,idx=M.cell(p.x,p.z);
    const tremor=reduced?0:(1-p.sanity/100)*.75*Math.sin(p.time*8);
    $("sanityNeedle").setAttribute("transform","rotate("+(-60+1.2*p.sanity+tremor).toFixed(2)+" 56 54)");
    $("sanity").setAttribute("aria-valuenow",Math.round(p.sanity));
    document.body.classList.toggle("sheltered",!!p.hidden);
    const room=world.roomAt[idx];
    $("sectorName").textContent=room?room.name.toUpperCase()+" / "+String(room.id+1).padStart(2,"0"):"SECTOR "+M.sector(idx);
    const latch=p.hidden&&world.enemies.some(e=>e.witness===p.hidden&&e.latch>0);
    const h=world.hound;
    let refuge="CONCEALED";
    if(p.hidden&&h?.onDuty&&(h.scentActive||h.sealed))refuge=h.sealed?"SCENT SCRUBBED":"AIR SCRUBBER · "+Math.max(0,Math.ceil(M.SCENT_SEAL-(p.time-h.closedAt)))+"s";
    const posture=$("stealthStatus");posture.textContent=p.hidden?(latch?"HANDLE MOVING":refuge):((p.crouched?"CROUCHED":"STANDING")+" · "+p.noise.toUpperCase());
    posture.dataset.tone=latch||p.noise==="Loud"?"loud":p.hidden||p.crouched?"safe":"";
    $("mobCrouch").setAttribute("aria-pressed",String(p.crouched));
    $("objectiveText").textContent=done?"Follow the exit lights":"Recover fuse cells";$("fuseCount").textContent=p.collected+" / 5";
    if($("fusebars").childElementCount!==5)$("fusebars").innerHTML="<i></i>".repeat(5);
    [...$("fusebars").children].forEach((e,i)=>e.classList.toggle("on",i<p.collected));
    $("battery").value=p.battery;$("batteryText").textContent=(p.beam?"":"OFF · ")+Math.ceil(p.battery)+"%";$("stamina").value=p.stamina;$("staminaText").textContent=Math.ceil(p.stamina)+"%";
    const burstState=p.burstLeft>0?"ACTIVE":p.burstCooldown>0?Math.ceil(p.burstCooldown)+"s":"READY";
    $("burstValue").textContent=burstState;$("burstValue").dataset.ready=String(p.burstCooldown===0);
    $("mobBurst").disabled=p.burstCooldown>0||!!p.hidden;
    const echo=world.echoes.filter(e=>e.onDuty&&(e.mode==="windup"||e.mode==="charge")&&M.distance(p,e)<31).sort((a,b)=>M.distance(a,p)-M.distance(b,p))[0];
    const warning=!p.hidden&&!!echo;
    const cue=$("echoCue");cue.hidden=!warning;
    const noise=world.lastNoise,readout=$("noiseReadout");
    readout.hidden=!noise||p.time-noise.time>2.6;
    if(!readout.hidden){readout.querySelector("span").textContent=noise.label.toUpperCase();readout.dataset.level=noise.reach<15?1:noise.reach<30?2:noise.reach<42?3:4;}
    if(warning){
      const rushing=echo.mode==="charge",beats=rushing?3:Math.min(3,1+Math.floor((p.time-echo.stageTime)/.44));
      $("echoTitle").textContent=rushing?"INCOMING":"HOLLOW KNOCKS";cue.dataset.beats=beats;
    }
    const useText=p.hidden?"Leave refuge locker":M.lockerNear(world)?"Hide in refuge locker":!done&&M.nearby(world)?"Collect fuse cell":M.atDoor(world)?(done?"Open evacuation gate":"Inspect gate"):"";
    $("mobUse").textContent=p.hidden?"Leave locker":useText==="Hide in refuge locker"?"Hide":"Use";
    $("interact").hidden=!useText;$("interact").querySelector("span").textContent=useText;
    const guiding=!p.hidden&&(done||p.scan>0);$("bearing").hidden=!guiding;
    if(guiding){if(idx!==lastCell||!route)route=M.guide(world);lastCell=idx;
      const next=route.route.length>1?M.center(route.route[1]):route.target,d=Math.atan2(next.x-p.x,p.z-next.z)-p.yaw,angle=Math.atan2(Math.sin(d),Math.cos(d));
      $("direction").textContent=Math.abs(angle)<.32?"▲ AHEAD":Math.abs(angle)>2.55?"TURN AROUND":angle>0?"RIGHT ▸":"◂ LEFT";
      $("bearingLabel").textContent=done?"EVACUATION ROUTE":"FUSE SIGNAL";
    }else{route=null;lastCell=-1;}if(p.time>messageUntil)$("message").textContent="";
  }
  $("mobBurst").onclick=burst;
  $("interact").onclick=use;$("mobUse").onclick=use;$("mobBeam").onclick=beam;$("mobScan").onclick=scan;$("mobCrouch").onclick=crouch;
  $("mobRun").onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);sprintTouch=true;};$("mobRun").onpointerup=$("mobRun").onpointercancel=()=>sprintTouch=false;
  function joystick(e){const b=$("stick").getBoundingClientRect(),dx=(e.clientX-b.left-b.width/2)/(b.width*.39),dy=(e.clientY-b.top-b.height/2)/(b.height*.39),m=Math.max(1,Math.hypot(dx,dy));stick.x=dx/m;stick.z=-dy/m;$("stick").firstElementChild.style.transform="translate("+stick.x*26+"px,"+-stick.z*26+"px)";}
  $("stick").onpointerdown=e=>{stickId=e.pointerId;e.currentTarget.setPointerCapture(stickId);joystick(e);};
  $("stick").onpointermove=e=>{if(stickId===e.pointerId)joystick(e);};$("stick").onpointerup=$("stick").onpointercancel=()=>{stickId=null;stick.x=stick.z=0;$("stick").firstElementChild.style.transform="";};
  function look(dx,dy,factor){if(state!=="playing")return;const p=world.player;p.yaw+=dx*factor;p.pitch=Math.max(-1.16,Math.min(1.16,p.pitch-dy*factor));M.limitLook(p);}
  $("stage").onpointerdown=e=>{if(state!=="playing"||document.pointerLockElement)return;
    if(e.pointerType==="mouse"){keyboardLook=false;pointer();return;}
    e.currentTarget.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,id:e.pointerId};};
  $("stage").onpointermove=e=>{if(!drag||e.pointerId!==drag.id||document.pointerLockElement)return;look(e.clientX-drag.x,e.clientY-drag.y,.0047);drag.x=e.clientX;drag.y=e.clientY;};
  $("stage").onpointerup=$("stage").onpointercancel=()=>drag=null;
  document.addEventListener("mousemove",e=>{
    if(document.pointerLockElement!==$("screen"))return;
    if(performance.now()-lockTime<180&&(Math.abs(e.movementX)>innerWidth*.6||Math.abs(e.movementY)>innerHeight*.6))return;
    look(e.movementX,e.movementY,.00225);
  });
  document.addEventListener("pointerlockerror",()=>captureFailed(mouseAttempt));
  function mouseCaptured(){
    if(state!=="playing"||touchDevice){release();return;}
    if(!locked)lockTime=performance.now();
    locked=true;waitingForMouse=false;drag=null;
  }
  document.addEventListener("pointerlockchange",()=>{
    if(document.pointerLockElement===$("screen"))mouseCaptured();
    else if(locked||waitingForMouse){locked=false;pauseGame();}
  });
  document.addEventListener("keydown",e=>{
    if(modal&&e.key==="Tab"){const list=[...$("panel").querySelectorAll("button:not([hidden])")];if(list.length&&(e.shiftKey&&(document.activeElement===list[0]||document.activeElement===$("panel"))||!e.shiftKey&&document.activeElement===list.at(-1))){e.preventDefault();list[e.shiftKey?list.length-1:0].focus();}return;}
    if(e.key==="Escape"||e.code==="KeyP"){if(e.repeat)return;if(modal==="pause"&&e.key==="Escape")return;if(modal==="capture"){if(e.key==="Escape")pausePanel();return;}if(modal)closeDialog();else pauseGame();return;}
    if(state!=="playing")return;if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space","Tab"].includes(e.code))e.preventDefault();keys.add(e.code);if(e.repeat)return;if(e.code==="Space")burst();if(e.code==="KeyF")beam();if(e.code==="KeyE")use();if(e.code==="KeyQ")scan();if(e.code==="KeyC")crouch();
  });document.addEventListener("keyup",e=>keys.delete(e.code));
  window.addEventListener("blur",pauseGame);document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseGame();});window.addEventListener("resize",()=>{if(view){view.resize();if(world&&state!=="home")view.render(world);}});
  $("stage").addEventListener("webglcontextlost",e=>{e.preventDefault();if(!world)return;pauseGame();software();view.render(world);},true);
  const down=(...k)=>k.some(v=>keys.has(v))?1:0;
  function frame(now){requestAnimationFrame(frame);const dt=Math.max(0,Math.min(.25,(now-prior)/1000));prior=now;
    if(state==="home"){const sec=Math.floor((now-boot)/1000);$("timecode").textContent=String(Math.floor(sec/3600)).padStart(2,"0")+":"+format(sec%3600);return;}if(state!=="playing"||waitingForMouse)return;
    const input={x:down("KeyD")-down("KeyA")+stick.x,z:down("KeyW","ArrowUp")-down("KeyS","ArrowDown")+stick.z,turn:down("ArrowRight")-down("ArrowLeft"),run:down("ShiftLeft","ShiftRight")||sprintTouch};
    const steps=Math.max(1,Math.ceil(dt/.045));let result;
    for(let i=0;i<steps;i++){result=M.update(world,dt/steps,input);if(result.lost)break;}
    if(reduced)world.player.bob=0;
    view.adjustResolution?.(dt);
    view.render(world);$("danger").style.opacity=String(result.threat*.45);hudTimer+=dt;if(hudTimer>=.09){updateHud();hudTimer=0;}
    const near=Math.min(...world.items.filter(o=>!o.taken&&world.player.collected<5).map(o=>M.distance(o,world.player)));audio.tick(dt,result,near);audio.environment(world);
    if(result.lost)finish(false);
  }
  sync();requestAnimationFrame(frame);
})();

