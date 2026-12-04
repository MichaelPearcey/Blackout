"use strict";
// The Seam Hound is an original skinned quadruped. Its directional atlas
// is rendered from the same clips used by the realtime model.
const StationHound=(()=>{
  const fw=156,fh=100,span=2.68,pivot=1.03;
  const names=["Gallop","Scent_cast","Withdrawal","Prowl","Startle"],durations=[.58,2.6,.79,1.24,2.5];
  const rows=names.length*4;
  let source,atlas;
  function prepare(){return source??=new StationGLTF.GLTFLoader().loadAsync("hound-body.glb").catch(err=>{source=null;throw err;});}
  function atlasImage(){if(!atlas){atlas=new Image();atlas.src="hound-poses.webp";}return atlas;}
  function pose(e,time){
    if(e.mode==="stunned")return [4,Math.min(.999,Math.max(0,(time-e.stageTime)/durations[4]))];
    if(e.mode==="cast")return [1,((time-e.stageTime)/durations[1])%1];
    return [e.mode==="roam"?3:0,(e.stride+e.phase)%1];
  }
  function frame(e,time,p){
    const [clip,phase]=pose(e,time),yaw=e.yaw-Math.atan2(p.x-e.x,p.z-e.z);
    const dir=(Math.round(yaw/(Math.PI/4))%8+8)%8;
    return {col:(dir%2)*8+Math.floor(phase*8),row:clip*4+Math.floor(dir/2)};
  }
  function create(){
    const root=new THREE.Group(),actor={root,dead:false,clip:-1,previous:null},img=atlasImage();
    const texture=new THREE.Texture(img);texture.colorSpace=THREE.SRGBColorSpace;texture.repeat.set(1/16,1/rows);
    const onLoad=()=>{if(!actor.dead)texture.needsUpdate=true;};
    if(img.complete&&img.naturalWidth)onLoad();else img.addEventListener("load",onLoad,{once:true});
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,color:0xb9b8ab,transparent:true,alphaTest:.10,depthWrite:false}));
    sprite.scale.set(span*fw/fh,span,1);sprite.position.y=pivot;root.add(sprite);
    Object.assign(actor,{sprite,texture});
    prepare().then(gltf=>{
      if(actor.dead)return;
      const model=StationGLTF.clone(gltf.scene);model.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;}});
      const mixer=new THREE.AnimationMixer(model);
      Object.assign(actor,{model,mixer,actions:names.map(name=>mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations,name)))});
      root.add(model);sprite.visible=false;
    }).catch(()=>{ /* A light-weight directional animation is ready while the model is unavailable. */ });
    return actor;
  }
  function update(actor,e,time,player){
    const dt=actor.previous===null?0:Math.min(.25,Math.max(0,time-actor.previous));actor.previous=time;
    actor.root.position.set(e.x,0,e.z);if(!actor.root.visible)return;
    if(!actor.model){
      if(player){const {row,col}=frame(e,time,player);actor.texture.offset.set(col/16,1-(row+1)/rows);}
      return;
    }
    actor.model.rotation.y=e.yaw;
    const [clip,phase]=pose(e,time),action=actor.actions[clip];
    if(clip!==actor.clip){
      const old=actor.actions[actor.clip];action.reset().play().setEffectiveTimeScale(0);
      if(old)old.crossFadeTo(action,.13,false);actor.clip=clip;
    }
    action.time=phase*action.getClip().duration;actor.mixer.update(dt);
  }
  function dispose(actor){
    actor.dead=true;actor.texture.dispose();actor.sprite.material.dispose();
    if(!actor.model)return;
    actor.mixer.stopAllAction();actor.mixer.uncacheRoot(actor.model);
    const rigs=new Set();actor.model.traverse(o=>{if(o.isSkinnedMesh)rigs.add(o.skeleton);});for(const rig of rigs)rig.dispose();
  }
  return {create,update,dispose,prepare,atlasImage,frame,fw,fh,span,pivot,names,durations};
})();
