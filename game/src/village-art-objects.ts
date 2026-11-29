import * as T from 'three';
import {at,type ArtScene,type ArtTarget} from './village-art-types.ts';

type Patch=[x:number,z:number,spread:number,count:number];
type Planting={name:string;label:string;patches:Patch[];motion:'grass'|'float'|'tree'|'solid'};
const beds:Planting[]=[
  {name:'MarshReed',label:'갈대 쓸어보기',motion:'grass',patches:[[4.1,-2.1,.6,6],[10.6,-3,.6,5],[9.7,-8.6,.5,4]]},
  {name:'GrassTuft',label:'풀잎 건드리기',motion:'grass',patches:[[-11.4,-6.7,.7,6],[3.7,-1.6,.5,6],[-15.2,6,.6,4],[12,-6,.6,5]]},
  {name:'WaterLily',label:'연잎에 물결 보내기',motion:'float',patches:[[5.4,-2.5,.54,3],[8.5,-2.4,.53,3],[10.7,-4.8,.35,2]]},
  {name:'PurpleFlower',label:'보랏빛 꽃 만져보기',motion:'grass',patches:[[-10.8,-.1,.58,5],[-4.6,-.5,.46,4],[3.5,-1.7,.51,4]]},
  {name:'GoldenFlower',label:'노란 꽃 만져보기',motion:'grass',patches:[[-10.5,.5,.6,5],[3.9,-.8,.56,5],[-13,7.1,.42,3]]},
  {name:'WoodlandMushroom',label:'버섯 포자 살펴보기',motion:'solid',patches:[[-11.6,-6,.45,4],[-13.2,9,.4,3]]},
  {name:'MeadowShrub',label:'수풀 살펴보기',motion:'grass',patches:[[-10.9,-6.9,.54,3],[10.4,-9,.6,4],[-14.8,8,.5,3]]},
  {name:'OakTree',label:'나뭇잎 흔들기',motion:'tree',patches:[[-14,-7.1,0,1],[12.9,-7.7,0,1]]},
  {name:'FallenLog',label:'통나무 아래 반딧불 깨우기',motion:'solid',patches:[[-12.5,-6.6,0,1],[-14.4,9.2,0,1]]},
  {name:'ShoreStone',label:'바위 곁에 물결 보내기',motion:'solid',patches:[[4.2,-2.3,0,1],[10.7,-3.6,0,1],[9.7,-8,0,1]]},
];
const textures=new Map<string,T.CanvasTexture>();
function glowTexture(){
  const existing=textures.get('glow');if(existing)return existing;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const c=canvas.getContext('2d')!,gradient=c.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(255,255,255,.9)');gradient.addColorStop(.35,'rgba(255,255,255,.58)');gradient.addColorStop(1,'rgba(255,255,255,0)');
  c.fillStyle=gradient;c.fillRect(0,0,64,64);
  const map=new T.CanvasTexture(canvas);textures.set('glow',map);return map;
}
function particles(env:ArtScene){
  const root=new T.Group();env.scene.add(root);
  const mat=new T.SpriteMaterial({map:glowTexture(),transparent:true,depthWrite:false});
  const bits=Array.from({length:7},()=>{const s=new T.Sprite(mat);root.add(s);return s;});
  const ring=new T.Mesh(new T.RingGeometry(.91,1,40),new T.MeshBasicMaterial({color:0xfff0bf,transparent:true,depthWrite:false,side:T.DoubleSide}));
  root.add(ring);ring.rotation.x=-Math.PI/2;root.visible=false;
  let life=0,mode:'pollen'|'steam'|'water'='pollen';
  env.tick(dt=>{
    if(life<=0)return;
    life=Math.max(0,life-dt);const t=1-life/1.65;
    root.visible=life>0;mat.opacity=Math.sin(t*Math.PI)*.82;
    bits.forEach((s,i)=>{
      const a=i*2.4+t*1.5,r=(mode==='steam'?.16:.57)*(.35+t);
      s.position.set(Math.cos(a)*r,t*(mode==='steam'?1.25:.76)+.08*Math.sin(i),Math.sin(a)*r);
      s.scale.setScalar(mode==='steam'?.23+t*.3:.12);
    });
    ring.material.opacity=(1-t)*.86;ring.scale.setScalar(.12+t*1.15);
  });
  return (pos:T.Vector3,effect:typeof mode)=>{
    mode=effect;life=1.65;root.position.copy(pos);root.visible=true;
    ring.visible=mode==='water';bits.forEach(s=>{s.visible=mode!=='water';});
    mat.color.set(mode==='steam'?0xffffff:0xffdc77);
  };
}

export function placeNature(env:ArtScene,pack:T.Group){
  const emit=particles(env),transform=new T.Object3D();
  let seed=3911;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(const bed of beds){
    const source=pack.getObjectByName(bed.name);
    if(!(source instanceof T.Mesh))throw new Error('Missing nature mesh '+bed.name);
    const spots=bed.patches.flatMap(([x,z,spread,n])=>Array.from({length:n},(_,i)=>{
      const a=i*2.39996+random()*.5,r=spread*Math.sqrt((i+.3)/n);
      const pos=at(x+Math.cos(a)*r,z+Math.sin(a)*r,bed.motion==='float'?.169:0);
      return {pos,turn:random()*Math.PI*2,scale:.76+random()*.33,phase:random()*7,reaction:0};
    }));
    const inst=new T.InstancedMesh(source.geometry,source.material,spots.length);
    inst.name=bed.name;inst.castShadow=bed.motion==='tree'||bed.name==='MeadowShrub';
    inst.receiveShadow=true;inst.instanceMatrix.setUsage(T.DynamicDrawUsage);env.scene.add(inst);
    const targets=spots.map(spot=>{
      if(bed.motion==='tree'||bed.name==='FallenLog')env.block(spot.pos.x,spot.pos.z,bed.motion==='tree'?.5:.42);
      return {name:bed.name,label:bed.label,icon:'M4 19Q2 5 20 4Q20 20 7 18M4 21L16 9',position:spot.pos,reach:bed.motion==='float'||bed.name==='ShoreStone'?3.3:2,
        use(){
          spot.reaction=1.5;
          const water=bed.motion==='float'||bed.name==='ShoreStone';
          const pos=spot.pos.clone();
          if(water){pos.x+=(7-pos.x)*.18;pos.z+=(-5-pos.z)*.18;pos.y=.19;}
          else pos.y+=bed.motion==='tree'?2.8:bed.name==='MeadowShrub'?.5:.35;
          emit(pos,water?'water':'pollen');
        }};
    });
    env.watch(inst,targets);
    const animate=(dt:number,t:number,who?:{x:number;z:number})=>{
      for(let i=0;i<spots.length;i++){
        const p=spots[i],phase=t*1.1+p.phase,bend=Math.sin(phase);
        p.reaction=Math.max(0,p.reaction-dt);
        transform.position.copy(p.pos);transform.rotation.set(0,p.turn,0);
        if(bed.motion==='grass'||bed.motion==='tree'){
          const wind=bed.motion==='tree'?.012:.047;
          transform.rotation.z=bend*wind+Math.sin(p.reaction*17)*p.reaction*wind*3;
          transform.rotation.x=Math.cos(phase*.68)*wind*.5;
          if(who&&bed.motion==='grass'){
            const dx=p.pos.x-who.x,dz=p.pos.z-who.z,d=Math.hypot(dx,dz);
            if(d<1){transform.rotation.z-=dx*(1-d)*.64;transform.rotation.x+=dz*(1-d)*.64;}
          }
        }else if(bed.motion==='float'){
          transform.position.y+=.012*bend+.024*Math.sin(p.reaction*11)*p.reaction;
          transform.rotation.z=.035*bend;
        }
        transform.scale.setScalar(p.scale);transform.updateMatrix();inst.setMatrixAt(i,transform.matrix);
      }
      inst.instanceMatrix.needsUpdate=true;
    };
    animate(0,0);inst.computeBoundingSphere();if(bed.motion!=='solid')env.tick(animate);
  }
}

export function placeMarket(env:ArtScene,pack:T.Group){
  const emit=particles(env);
  function prop(name:string,label:string,x:number,z:number,rotation=0,scale=1,y=0){
    const source=pack.getObjectByName(name);
    if(!source)throw new Error('Missing market prop '+name);
    const obj=source.clone(true);obj.position.copy(at(x,z,y));obj.rotation.y=rotation;obj.scale.setScalar(scale);
    obj.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});
    env.scene.add(obj);
    const item:ArtTarget={name,label,position:obj.position,reach:2.15,use(){}};
    env.watch(obj,item);
    return {obj,item};
  }
  const cart=prop('Handcart','손수레 밀어보기',-9.35,2.9,-.16,1.18);
  cart.item.icon='M2 5h3l3 11h11l2-8H6M9 20h1m7 0h1';
  const cartHome=cart.obj.position.clone();
  const wx=Math.sin(cart.obj.rotation.y),wz=Math.cos(cart.obj.rotation.y);
  const wheels=['CartWheelRight','CartWheelLeft'].map(n=>cart.obj.getObjectByName(n)!);
  let stroke=0;cart.item.use=()=>{stroke=2;};
  env.block(cartHome.x,cartHome.z,.95);
  const vegetables=[
    ['Cabbage','배추 살펴보기',-.38,.19,.86,1.08],
    ['Pumpkin','호박 들어보기',.23,.34,.87,1.18],
    ['Leek','대파 살펴보기',.41,-.10,.85,1],
    ['Carrot','당근 들어보기',-.12,-.23,.87,1.13],
    ['Pear','배 들어보기',.04,.09,.9,1.32],
  ] as const;
  const cargo=vegetables.map(([name,label,dx,dz,y,size])=>{
    const p=prop(name,label,cartHome.x+dx,cartHome.z+dz,dx,size,y);
    const local=p.obj.position.clone().sub(cartHome);let lift=0;
    p.item.use=()=>{lift=1.4;};
    return (dt:number)=>{
      lift=Math.max(0,lift-dt);const f=Math.sin(Math.PI*lift/1.4);
      p.obj.position.copy(cart.obj.position).add(local);p.obj.position.y+=f*.48;p.obj.rotation.z=f*.2;
    };
  });
  env.tick(dt=>{
    stroke=Math.max(0,stroke-dt);
    const d=(1-Math.cos(stroke*Math.PI))*.23;
    cart.obj.position.copy(cartHome);cart.obj.position.x+=wx*d;cart.obj.position.z+=wz*d;
    for(const wheel of wheels)wheel.rotation.x=d/.48;
    for(const update of cargo)update(dt);
  });

  for(const [name,x,z,scale,part,label] of [
    ['StewPot',-2.65,-3.25,1.5,'PotLid','솥뚜껑 열어보기'],
    ['BambooSteamer',-2.82,-4.65,1.32,'SteamerLid','찜기 김 쐬기'],
    ['MortarSet',-3.8,-1.2,1.62,'Pestle','절구 찧기'],
  ] as const){
    const {obj,item}=prop(name,label,x,z,-.2,scale);
    item.icon='M3 12h18l-2 7H6zM5 10h14M10 7h4M2 14h3m14 0h3';
    env.block(x,z,.51);
    const lid=obj.getObjectByName(part)!,base=lid.position.y;
    let rest=0;
    item.use=()=>{rest=2.2;if(part!=='Pestle')emit(obj.position.clone().add(new T.Vector3(0,base*scale,0)),'steam');};
    env.tick(dt=>{
      rest=Math.max(0,rest-dt);const phase=1-rest/2.2;
      const lift=part==='Pestle'?Math.abs(Math.sin(phase*Math.PI*3))*.37:Math.sin(Math.PI*phase)*.46;
      lid.position.y=base+lift;lid.rotation.z=lift*(part==='Pestle'?.28:.66);
    });
  }
  for(const [x,z] of [[-4.4,-2.1],[-14.6,4.7]]){
    const lamp=prop('LanternPost','등불 밝히기',x,z,0,1.15);
    lamp.item.icon='M8 18h8M10 21h4M9 16c0-3-3-3-3-7a6 6 0 0 1 12 0c0 4-3 4-3 7z';
    env.block(x,z,.22);
    const halo=new T.Sprite(new T.SpriteMaterial({map:glowTexture(),color:0xffc876,transparent:true,opacity:.38,depthWrite:false}));
    halo.position.copy(at(x,z,1.96));halo.scale.setScalar(.74);env.scene.add(halo);
    let lit=false;lamp.item.use=()=>{lit=!lit;lamp.item.label=lit?'등불 낮추기':'등불 밝히기';};
    env.tick((_dt,t)=>{halo.material.opacity=(lit?.81:.28)+.035*Math.sin(t*2+x);halo.scale.setScalar(lit?1.4:.7);});
  }
  for(const [name,x,z,turn,height] of [
    ['MarketBench',1.35,-.5,Math.PI*.45,.46],['MarketStool',-3.95,.35,.32,.49],
  ] as const){
    const {item}=prop(name,'잠시 앉기',x,z,turn);
    item.icon='M4 8h16v5H4zM3 15h18M6 15v5m12-5v5';
    item.walkTo={x,z};env.seat(x,z,height);
  }
}
