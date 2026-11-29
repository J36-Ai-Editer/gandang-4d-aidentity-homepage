import * as T from 'three';
import {terrainHeight,type Position} from './world3d.ts';

export type ArtTarget = {
  name:string;
  label:string;
  icon?:string;
  position:T.Vector3;
  reach:number;
  walkTo?:Position;
  hold?:(waiting:boolean)=>void;
  use:(who:Position)=>void;
};
export type ArtScene = {
  scene:T.Scene;
  watch:(obj:T.Object3D,targets:ArtTarget|ArtTarget[])=>void;
  tick:(step:(dt:number,time:number,who:Position)=>void)=>void;
  block:(x:number,z:number,r:number)=>void;
  seat:(x:number,z:number,height:number)=>void;
};

export function at(x:number,z:number,y=0){return new T.Vector3(x,terrainHeight(x,z)+y,z);}
