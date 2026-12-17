import * as T from 'three';
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {at,type ArtScene} from './village-art-types.ts';
import {findRoute,terrainHeight,type Position} from './world3d.ts';

const companions={
  ShibaInu:{label:'강아지와 인사하기',height:.94,speed:.86,reaction:'jump_toidle',wait:6,
    stops:[[-1.4,5.4],[-2.4,6.6],[-1.0,7.1]]},
  Horse:{label:'말에게 건초 주기',height:2.32,speed:1.05,reaction:'eating',wait:4,
    stops:[[4.0,10.3],[5.2,11.0],[7.1,10.3]]},
  Cow:{label:'소에게 풀 주기',height:1.84,speed:.61,reaction:'eating',wait:5,
    stops:[[-6.85,7.2],[-7.7,7.7],[-8.55,7.45]]},
};

export function placeCompanion(env:ArtScene,name:keyof typeof companions,gltf:GLTF){
  const spec=companions[name],actor=new T.Group(),model=gltf.scene;
  const mixer=new T.AnimationMixer(model);
  const clips=new Map(gltf.animations.map(c=>[c.name.split('|').pop()!.toLowerCase(),c]));
  function action(key:string){
    const clip=clips.get(key);
    if(!clip)throw new Error(name+' is missing '+key);
    return mixer.clipAction(clip);
  }
  const idle=action('idle'),walk=action('walk'),greet=action(spec.reaction);
  let active=idle;
  function play(next:T.AnimationAction){
    if(active===next)return;
    next.reset().setEffectiveWeight(1).play();
    active.crossFadeTo(next,.22,false);
    active=next;
  }
  idle.play();mixer.update(.01);model.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(model,true);
  const scale=spec.height/(bounds.max.y-bounds.min.y);
  model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;
  model.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});
  actor.add(model);actor.name=name;env.scene.add(actor);
  const stops=spec.stops.map(([x,z])=>({x,z}));
  const legs=stops.map((p,i)=>findRoute(p,stops[(i+1)%stops.length]));
  if(legs.some(leg=>leg.length===0))throw new Error(name+' has an obstructed path');
  actor.position.copy(at(stops[0].x,stops[0].z));
  actor.rotation.y=name==='ShibaInu'?1.3:.9;
  let leg=0,waypoint=0,pause=spec.wait,reacting=0,waiting=false;
  let facing:Position|undefined;
  function turn(x:number,z:number,dt:number){
    const delta=Math.atan2(x,z)-actor.rotation.y;
    actor.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*7);
  }
  env.watch(actor,{name,label:spec.label,position:actor.position,reach:name==='ShibaInu'?2.4:3.1,
    hold(value){waiting=value;},
    use(who){
      reacting=greet.getClip().duration;
      facing={x:who.x,z:who.z};
      greet.reset();play(greet);
    },
  });
  env.tick((dt)=>{
    if(reacting>0){
      reacting-=dt;
      if(facing)turn(facing.x-actor.position.x,facing.z-actor.position.z,dt);
      if(reacting<=0){play(idle);pause=1.1;}
    }else if(waiting||pause>0){
      play(idle);pause=Math.max(0,pause-dt);
    }else{
      const target=legs[leg][waypoint],dx=target.x-actor.position.x,dz=target.z-actor.position.z;
      const distance=Math.hypot(dx,dz),step=dt*spec.speed;
      if(distance<=step){
        actor.position.x=target.x;actor.position.z=target.z;waypoint++;
        if(waypoint>=legs[leg].length){leg=(leg+1)%legs.length;waypoint=0;pause=spec.wait;play(idle);}
      }else{
        actor.position.x+=step*dx/distance;actor.position.z+=step*dz/distance;
        turn(dx,dz,dt);play(walk);
      }
      actor.position.y=terrainHeight(actor.position.x,actor.position.z);
    }
    mixer.update(dt);
  });
}
