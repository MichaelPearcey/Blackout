"use strict";
// The Echo uses vinish.dev's Blind Stalker. Model attribution is in the field manual.
const StationEcho=(()=>{
  const names=["Idle","Walk","Roar","Run","Attack"],durations=[3,1.05,2.6,.72,1.2];
  const fw=112,fh=132,span=2.8,pivot=1.18,scale=1.18;
  let source,atlas;
  function prepare(){return source??=new StationGLTF.GLTFLoader().loadAsync("listener.glb").catch(error=>{source=null;throw error;});}
  function atlasImage(){if(!atlas){atlas=new Image();atlas.src="listener-poses.webp";}return atlas;}
  function pose(e,time){
    const elapsed=Math.max(0,time-e.stageTime);
    switch(e.mode){
      case "windup":return [2,Math.min(.69,.06+.63*elapsed/BlackoutMaze.ECHO_WINDUP)];
      case "charge":return [3,(elapsed*1.95/durations[3])%1];
      case "recover":return elapsed<.78?[4,elapsed/.78*.92]:[0,((elapsed-.78)/durations[0])%1];
      case "listen":return [1,(time*1.25/durations[1]+e.phase)%1];
      default:return [1,(time*.78/durations[1]+e.phase)%1];
    }
  }
  function frame(e,time,player){
    const [clip,phase]=pose(e,time),angle=e.yaw-Math.atan2(player.x-e.x,player.z-e.z);
    const direction=(Math.round(angle/(Math.PI/4))%8+8)%8;
    return {col:(direction%2)*8+Math.floor(phase*8),row:clip*4+Math.floor(direction/2)};
  }
  function create(){
    const root=new THREE.Group(),actor={root,dead:false,lastTime:null,current:-1};
    const img=atlasImage(),texture=new THREE.Texture(img);
    const upload=()=>{texture.needsUpdate=true;};if(img.complete&&img.naturalWidth)upload();else img.addEventListener("load",upload,{once:true});
    texture.colorSpace=THREE.SRGBColorSpace;texture.repeat.set(1/16,1/20);
    const material=new THREE.SpriteMaterial({map:texture,transparent:true,alphaTest:.10,depthWrite:false,color:0xb0b6a7});
    const fallback=new THREE.Sprite(material);fallback.scale.set(span*fw/fh,span,1);fallback.position.y=pivot;root.add(fallback);
    actor.sprite=fallback;actor.texture=texture;
    prepare().then(gltf=>{
      if(actor.dead)return;
      const model=StationGLTF.clone(gltf.scene);model.scale.setScalar(scale);
      model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
      root.add(model);actor.model=model;
      actor.mixer=new THREE.AnimationMixer(model);
      actor.actions=names.map(name=>actor.mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations,name)));
      fallback.visible=false;
    }).catch(()=>{ /* The directional animation atlas remains playable if the model cannot load. */ });
    return actor;
  }
  function update(actor,e,time,player){
    const dt=actor.lastTime===null?0:Math.min(.25,Math.max(0,time-actor.lastTime));actor.lastTime=time;
    actor.root.position.set(e.x,0,e.z);
    if(!actor.root.visible)return;
    if(!actor.model){
      const {col,row}=frame(e,time,player);actor.texture.offset.set(col/16,1-(row+1)/20);return;
    }
    actor.model.rotation.y=e.yaw;
    const [clip,phase]=pose(e,time),next=actor.actions[clip];
    if(clip!==actor.current){
      const old=actor.actions[actor.current];next.reset().play().setEffectiveTimeScale(0);
      if(old)old.crossFadeTo(next,.10,false);actor.current=clip;
    }
    next.time=phase*next.getClip().duration;actor.mixer.update(dt);
  }
  function dispose(actor){
    actor.dead=true;actor.texture.dispose();actor.sprite.material.dispose();
    if(actor.model){actor.mixer.stopAllAction();actor.mixer.uncacheRoot(actor.model);
      const skeletons=new Set();actor.model.traverse(o=>{if(o.isSkinnedMesh)skeletons.add(o.skeleton);});skeletons.forEach(s=>s.dispose());}
  }
  return {create,update,dispose,prepare,atlasImage,frame,names,fw,fh,span,pivot,scale};
})();
