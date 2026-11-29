import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** Batch solids in each moving joint's local frame, leaving the joint itself animated. */
export function batchResidents(roots:T.Object3D[]){
  const materials=new Map<string,T.MeshStandardMaterial>();
  function batch(frame:T.Object3D){
    const buckets=new Map<string,{material:T.MeshStandardMaterial;parts:T.Mesh[]}>();
    for(const part of [...frame.children]){
      if(part instanceof T.Group){batch(part);continue;}
      if(!(part instanceof T.Mesh)||!part.visible||part.children.length)continue;
      const mat=part.material;
      if(!(mat instanceof T.MeshStandardMaterial)||mat.map||mat.transparent)continue;
      const key=[mat.side,mat.roughness,mat.metalness,part.castShadow,part.receiveShadow].join('/');
      const bucket=buckets.get(key)??{material:mat,parts:[]};
      bucket.parts.push(part);buckets.set(key,bucket);
    }
    for(const [key,{material,parts}] of buckets){
      if(parts.length<2)continue;
      const geometry=parts.map(part=>{
        const g=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
        part.updateMatrix();g.applyMatrix4(part.matrix);
        for(const attr of Object.keys(g.attributes))if(attr!=='position'&&attr!=='normal')g.deleteAttribute(attr);
        const colors=new Float32Array(g.getAttribute('position').count*3);
        const shade=(part.material as T.MeshStandardMaterial).color;
        for(let i=0;i<colors.length;i+=3)shade.toArray(colors,i);
        g.setAttribute('color',new T.BufferAttribute(colors,3));return g;
      });
      const joined=mergeGeometries(geometry);
      geometry.forEach(g=>g.dispose());
      if(!joined)continue;
      let surface=materials.get(key);
      if(!surface){
        surface=material.clone();surface.color.set(0xffffff);surface.vertexColors=true;materials.set(key,surface);
      }
      const solid=new T.Mesh(joined,surface);
      solid.castShadow=parts[0].castShadow;solid.receiveShadow=parts[0].receiveShadow;
      frame.add(solid);frame.remove(...parts);
      // Each procedural villager owns its primitive geometry; shader materials are shared.
      for(const part of parts)part.geometry.dispose();
    }
  }
  roots.forEach(batch);
}
