import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {canWalk,type Position} from './world3d.ts';
import type {ArtTarget,ArtScene} from './village-art-types.ts';
export type {ArtTarget} from './village-art-types.ts';
import {placeNature,placeMarket} from './village-art-objects.ts';
import {placeCompanion} from './village-art-animals.ts';
import {batchResidents} from './resident-batching.ts';

const files = import.meta.glob<string>('../art-preview/assets/*/*.glb',{eager:true,query:'?url',import:'default'});
export type VillageArt = Awaited<ReturnType<typeof openVillageArt>>;

export async function openVillageArt(scene:T.Scene,canvas:HTMLCanvasElement,
  seats:Array<Position & {height:number}>,block:ArtScene['block'],residents:T.Object3D[]){
  batchResidents(residents);
  const lookup=new Map<T.Object3D,ArtTarget|ArtTarget[]>();
  const pickables:T.Object3D[]=[],items:ArtTarget[]=[];
  const ticks:Array<(dt:number,time:number,who:Position)=>void>=[];
  const env:ArtScene={
    scene,block,
    seat:(x,z,height)=>seats.push({x,z,height}),
    watch(obj,targets){
      lookup.set(obj,targets);pickables.push(obj);
      items.push(...(Array.isArray(targets)?targets:[targets]));
    },
    tick:fn=>ticks.push(fn),
  };
  let actors=0;
  const loader=new GLTFLoader();
  function load(path:string){
    const url=files['../art-preview/assets/'+path];
    if(!url)throw new Error('Missing preview asset '+path);
    return loader.loadAsync(url);
  }
  async function market(){
    const [models,maps]=await Promise.all([
      load('props/market-props.glb'),
      Promise.all([
        new T.TextureLoader().loadAsync(new URL('../art-preview/materials/market-wood-color.webp',import.meta.url).href),
        new T.TextureLoader().loadAsync(new URL('../art-preview/materials/market-wood-roughness.png',import.meta.url).href),
      ]).catch(()=>undefined),
    ]);
    if(!maps){placeMarket(env,models.scene);canvas.dataset.artWood='fallback';return;}
    const [albedo,roughness]=maps;
    albedo.colorSpace=T.SRGBColorSpace;
    for(const texture of [albedo,roughness]){
      texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.flipY=false;
    }
    const woodNames=['CartBody','CartWheelRight','CartWheelLeft','BenchSlats','StoolSeat'];
    let wood:T.MeshStandardMaterial|undefined;
    for(const name of woodNames){
      const part=models.scene.getObjectByName(name);
      if(!(part instanceof T.Mesh)||!(part.material instanceof T.MeshStandardMaterial))throw new Error('Missing wood part '+name);
      if(!wood){
        wood=part.material.clone();wood.name='Market oiled wood';wood.map=albedo;
        wood.roughnessMap=roughness;wood.roughness=.92;wood.metalness=0;
      }
      part.material=wood;
    }
    placeMarket(env,models.scene);canvas.dataset.artWood='ready';
  }
  const packs=await Promise.allSettled([
    load('nature/nature-v1.glb').then(g=>placeNature(env,g.scene)),
    market(),
    ...(['ShibaInu','Horse','Cow'] as const).map(name=>load('animals/'+name+'.glb').then(g=>{
      placeCompanion(env,name,g);actors++;
    })),
  ]);
  canvas.dataset.artPreview=packs.every(p=>p.status==='fulfilled')&&canvas.dataset.artWood==='ready'?'ready':'partial';
  canvas.dataset.artActors=String(actors);
  canvas.dataset.artObjects=String(items.length);
  const withinReach=(item:ArtTarget,who:Position)=>Math.hypot(item.position.x-who.x,item.position.z-who.z)<=item.reach;
  return {
    withinReach,
    nearby(x:number,z:number){
      let best:ArtTarget|undefined,distance=Infinity;
      for(const item of items){
        const d=Math.hypot(item.position.x-x,item.position.z-z);
        if(d<distance&&d<=item.reach){best=item;distance=d;}
      }
      return best;
    },
    pick(ray:T.Raycaster,maxDistance:number){
      for(const hit of ray.intersectObjects(pickables,true)){
        if(hit.distance>maxDistance)break;
        for(let node:T.Object3D|null=hit.object;node;node=node.parent){
          const target=lookup.get(node);
          if(target)return Array.isArray(target)?target[hit.instanceId!]:target;
        }
      }
    },
    approach(item:ArtTarget,who:Position):Position{
      if(item.walkTo)return item.walkTo;
      // Approach from the walker’s side and keep the chosen half-grid cell passable.
      const at=item.position,angle=Math.atan2(who.z-at.z,who.x-at.x);
      for(const radius of [item.reach*.67,item.reach*.88,.55]){
        for(const turn of [0,1,-1,2,-2,3,-3,4]){
          const a=angle+turn*Math.PI/4;
          const p={x:Math.round((at.x+Math.cos(a)*radius)*2)/2,z:Math.round((at.z+Math.sin(a)*radius)*2)/2};
          if(canWalk(p)&&withinReach(item,p))return p;
        }
      }
      return {x:at.x,z:at.z};
    },
    activate(item:ArtTarget,who:Position){
      item.use(who);
      canvas.dataset.artLastAction=item.name;
      canvas.dataset.artInteractions=String(Number(canvas.dataset.artInteractions||0)+1);
    },
    update(dt:number,ms:number,who:Position){for(const tick of ticks)tick(dt,ms/1000,who);},
  };
}
