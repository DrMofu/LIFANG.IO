// Adapted from ms3bf/yubi-gui (MIT). See public/licenses/YUBI.txt.
// Product matrix_basis contract; all matrices in this module are Blender-space.
import * as T from "three";
import type { HandPose, Transform } from "../playback";

type Rig = {
  bones: Record<string, {parent: string | null; rest_matrix: number[][]}>;
  matrix_parent_inverse: number[][];
  parent_world: number[][];
};
type Matrices = { root: T.Matrix4; bones: Record<string, T.Matrix4> };

export function productMath() {
  const matrix = (rows: number[][]) => new T.Matrix4().fromArray(rows.flat()).transpose();
  // Each hand owns one workspace. Intermediates never escape the synchronous update.
  const position=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3(),local=new T.Matrix4();
  const trs=(n: Transform)=>local.compose(position.fromArray(n.position),rotation.fromArray(n.quaternion),scale.fromArray(n.scale));
  function rigInfo(rig: Rig) {
    const rest=Object.fromEntries(Object.entries(rig.bones).map(([n,b])=>[n,matrix(b.rest_matrix)]));
    return {rig,rest,names:Object.keys(rest),inverse:Object.fromEntries(Object.entries(rest).map(([n,m])=>[n,m.clone().invert()])),
      local:Object.fromEntries(Object.entries(rig.bones).map(([n,b])=>[n,b.parent?rest[b.parent].clone().invert().multiply(rest[n]):rest[n].clone()])),
      parent:(rig.parent_world?matrix(rig.parent_world):new T.Matrix4()).multiply(matrix(rig.matrix_parent_inverse))};
  }
  function forward(pose: HandPose, info: ReturnType<typeof rigInfo>, out: Matrices) {
    out.root.copy(info.parent).multiply(trs(pose.wrist));
    for(const name of info.names) {
      const parent=info.rig.bones[name].parent;
      const bone=out.bones[name]??=new T.Matrix4();
      if(parent)bone.copy(out.bones[parent]);
      else bone.identity();
      bone.multiply(info.local[name]).multiply(trs(pose.joints[name]));
    }
    return out;
  }
  const linear=new T.Matrix3(),rot=new T.Matrix3(),inv=new T.Matrix3(),rm=new T.Matrix4();
  const q=new T.Quaternion(),d=new T.Quaternion();
  function writeDual(m: T.Matrix4,real: Float32Array,dual: Float32Array,size: Float32Array,index: number) {
    // Polar rotation supports non-uniform scale/shear in pose-bone matrices.
    linear.setFromMatrix4(m);
    rot.copy(linear);
    for(let step=0;step<12;step++){
      inv.copy(rot).invert().transpose();
      const a=rot.elements,b=inv.elements;let error=0;
      for(let j=0;j<9;j++){const v=.5*(a[j]+b[j]);error=Math.max(error,Math.abs(v-a[j]));a[j]=v;}
      if(error<1e-10)break;
    }
    const r=rot.elements,e=m.elements;
    rm.set(r[0],r[3],r[6],0,r[1],r[4],r[7],0,r[2],r[5],r[8],0,0,0,0,1);
    q.setFromRotationMatrix(rm).normalize().toArray(real,4*index);
    d.set(e[12],e[13],e[14],0).multiply(q);
    dual[4*index]=d.x*.5;
    dual[4*index+1]=d.y*.5;
    dual[4*index+2]=d.z*.5;
    dual[4*index+3]=d.w*.5;
    const a=rot.transpose().multiply(linear).elements;
    size[index]=(a[0]+a[4]+a[8])/3;
  }
  return {rigInfo,forward,writeDual};
}
