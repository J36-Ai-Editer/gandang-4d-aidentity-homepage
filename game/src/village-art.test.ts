import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {placeCompanion} from './village-art-animals.ts';
import type {ArtScene,ArtTarget} from './village-art-types.ts';
import {batchResidents} from './resident-batching.ts';

test('rigged animals patrol, pause when selected, animate a greeting and resume',async()=>{
  for(const name of ['ShibaInu','Horse','Cow'] as const){
    const data=await readFile(new URL('../art-preview/assets/animals/'+name+'.glb',import.meta.url));
    const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
    const updates:Array<Parameters<ArtScene['tick']>[0]>=[];
    let target:ArtTarget|undefined;
    placeCompanion({scene:new T.Scene(),tick:fn=>updates.push(fn),watch:(_obj,items)=>{
      assert.ok(!Array.isArray(items));target=items;
    },block:()=>{},seat:()=>{}},name,gltf);
    assert.ok(target);
    const origin=target.position.clone(),visitor={x:0,z:5};
    const advance=(frames:number)=>{for(let i=0;i<frames;i++)for(const update of updates)update(1/30,i/30,visitor);};
    advance(220);
    assert.ok(target.position.distanceTo(origin)>.15,name+' did not walk');
    target.hold!(true);const stopped=target.position.clone();advance(45);
    assert.ok(target.position.equals(stopped));
    const head=gltf.scene.getObjectByName('Head')!;
    const before=head.quaternion.clone();target.use(visitor);advance(16);
    assert.ok(head.quaternion.angleTo(before)>.001,name+' did not animate its rig');
    target.hold!(false);
    let resumed=false;
    for(let frame=0;frame<480&&!resumed;frame++){
      advance(1);resumed=target.position.distanceTo(stopped)>.15;
    }
    assert.ok(resumed,name+' did not resume');
  }
});

test('each wooden cart and seat part retains its Blender UV coordinates',async()=>{
  const file=new URL('../art-preview/assets/props/market-props.glb',import.meta.url);
  const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(await readFile(file)).buffer,'');
  for(const name of ['CartBody','CartWheelRight','CartWheelLeft','BenchSlats','StoolSeat']){
    const part=gltf.scene.getObjectByName(name);
    assert.ok(part instanceof T.Mesh,name);
    const uv=part.geometry.getAttribute('uv');
    assert.ok(uv,name+' is missing UVs');
    assert.equal(uv.count,part.geometry.getAttribute('position').count);
    const bounds=new T.Box2();
    for(let vertex=0;vertex<uv.count;vertex++){
      bounds.expandByPoint(new T.Vector2(uv.getX(vertex),uv.getY(vertex)));
    }
    const size=bounds.getSize(new T.Vector2());
    assert.ok(size.x>.01 && size.y>.01,name+' has degenerate UVs');
  }
});

test('batching keeps animated joints independent and preserves color and triangle counts',()=>{
  const resident=new T.Group(),arm=new T.Group();resident.add(arm);arm.position.y=1;
  for(const frame of [resident,arm]){
    for(const [i,color] of [0xaa5533,0x557788].entries()){
      const part=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color}));
      part.position.x=i;frame.add(part);
    }
  }
  batchResidents([resident]);
  assert.equal(resident.children.length,2);assert.equal(arm.children.length,1);
  const sleeve=arm.children[0] as T.Mesh;
  assert.equal(sleeve.geometry.getAttribute('position').count,72);
  assert.equal(sleeve.geometry.getAttribute('color').count,72);
  arm.rotation.z=.7;resident.updateMatrixWorld(true);
  assert.equal(sleeve.parent,arm);
});
