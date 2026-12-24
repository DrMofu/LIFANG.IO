// Adapted from ms3bf/yubi-gui (MIT). See public/licenses/YUBI.txt.
import skeleton from "../skeleton.json";
import type { Side, HandPose, Digit } from "../playback";
import * as THREE from 'three';
import {productMath} from './rig';
import {gloveLighting, gloveOcclusion} from './glove-light';
import {wristFade} from './wrist-fade';

// xyz and w for the rotation and dual part, plus the uniform scale of each
// joint. The artist's thumb scale survives independently of wrist scale.
const definitions=`
  uniform vec4 jointQ[26];
  uniform vec4 jointD[26];
  uniform float jointSize[26];
  ${gloveOcclusion}
  uniform float highlight[5];
  attribute vec4 jointIds;
  attribute vec4 influence;
  vec3 handRotate(vec4 q,vec3 v){
    return v+2.0*cross(q.xyz,cross(q.xyz,v)+q.w*v);
  }
`;
const skin=`
  ivec4 ids=ivec4(jointIds);
  vec4 reference=jointQ[ids.x];
  vec4 qr=vec4(0.0),qd=vec4(0.0);
  float handScale=0.0;
  for(int k=0;k<4;k++){
    int id=ids[k];
    vec4 q=jointQ[id];
    float weight=dot(q,reference)<0.0?-influence[k]:influence[k];
    qr+=weight*q;
    qd+=weight*jointD[id];
    handScale+=influence[k]*jointSize[id];
  }
  float invLength=inversesqrt(max(dot(qr,qr),0.0000001));
  qr*=invLength;
  qd*=invLength;
  vec3 shift=2.0*(qr.w*qd.xyz-qd.w*qr.xyz+cross(qr.xyz,qd.xyz));
  vec3 objectNormal=handRotate(qr,normal);
  vec3 transformed=handRotate(qr,position*handScale)+shift;
`;
const varyings=`
  varying vec3 surfaceNormal;
  varying vec3 toEye;
  varying vec3 wristPoint, wristEye;
  varying float activeFinger;
  varying float occlusion;
`;
const geometryStage=skin+`
  vec3 world=(modelMatrix*vec4(transformed,1.0)).xyz;
  surfaceNormal=normalMatrix*objectNormal;
  toEye=-(modelViewMatrix*vec4(transformed,1.0)).xyz;
  // Work in the glove's bind pose. Fingers bent back towards the wrist
  // must keep their opacity, even when their projected positions coincide.
  wristPoint=position*1000.-vec3(-1.,0.,-3.);
  vec3 viewDir=(isOrthographic ? vec3(0.,0.,1.) : toEye)*mat3(modelViewMatrix);
  wristEye=handRotate(vec4(-jointQ[0].xyz,jointQ[0].w),viewDir);
  float tint=0.;
  for(int k=0;k<4;k++){
    float joint=jointIds[k];
    if(joint>0. && joint<25.) {
      tint+=highlight[int(joint/5.)]*influence[k]*smoothstep(.5,3.,mod(joint,5.));
    }
  }
  // Pigment follows the physical joint, never the screen-space silhouette.
  activeFinger=tint;
  // Soft contact darkening where fingers face the cube or each other.
  vec3 gap=max(abs(world)-vec3(.36),vec3(0.0));
  float toward=dot(normalize(surfaceNormal),-(mat3(viewMatrix)*world)/max(.001,length(world)));
  float cubeShade=(1.0-smoothstep(.0,.18,length(gap)))*smoothstep(-.52,.86,toward);
  occlusion=gloveShadow(transformed,objectNormal,cubeShade);
`;
const lightStage=`
  vec3 glaze=vec3(.82,.885,.98);
    // The old cuff has a wide flat end. Only protect the palm side of
    // the wrist from fading, otherwise the outer rim turns opaque again.
    float distal=smoothstep(29.,55.,length(wristPoint)*smoothstep(-28.,4.,wristPoint.y));
    diffuseColor.a*=wristOpacity(wristPoint,vec3(0.,1.,0.),wristEye,1.-distal);
  vec3 outgoingLight=lightGlove(surfaceNormal,toEye,glaze,activeFinger,occlusion);
`;

export function makeHand(geometry: THREE.BufferGeometry, side: Side){
  const math=productMath(),rig=math.rigInfo(skeleton.sides[side]),names=rig.names;
  const transforms={root:new THREE.Matrix4(),bones:{}};
  if(names.length!==25)throw Error('Invalid pose channels');
  const [x,y,z]=skeleton.coordinate_system.center;
  const toViewer=new THREE.Matrix4().set(1,0,0,-x, 0,0,1,-z, 0,-1,0,y, 0,0,0,1);
  const real=new Float32Array(26*4),dual=new Float32Array(26*4),size=new Float32Array(26);
  // One sphere per phalanx for a smooth, pose-dependent approximation
  // of how much ambient light nearby fingers block. Store squared radii.
  const segments=new Float32Array(15*4);
  const radii=[.013,.011,.0095,.010,.009,.008,.010,.009,.008,.0095,.0085,.0076,.008,.0075,.0067];
  for(let i=0;i<15;i++)segments[4*i+3]=radii[i]*radii[i];
  const digits: Digit[] = ["thumb", "index", "middle", "ring", "little"];
  const highlight = { value: new Float32Array(5) };
  function bindSkin(shader: THREE.WebGLProgramParametersWithUniforms){
    shader.uniforms.jointQ={value:real};
    shader.uniforms.jointD={value:dual};
    shader.uniforms.jointSize={value:size};
  }
  function skinOnly(shader: THREE.WebGLProgramParametersWithUniforms){
    bindSkin(shader);
    shader.vertexShader=definitions+shader.vertexShader.replace('#include <begin_vertex>',skin);
  }
  const material=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false});
  material.onBeforeCompile=shader=>{
    bindSkin(shader);
    shader.uniforms.segments={value:segments};
    shader.uniforms.highlight=highlight;
    shader.vertexShader=definitions+varyings+shader.vertexShader
      .replace('#include <begin_vertex>',geometryStage);
    shader.fragmentShader=wristFade+gloveLighting+varyings+(shader.fragmentShader||'')
      .replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;',lightStage);
  };
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  // Resolve the nearest surface before blending, just as on the new rig.
  const depth=new THREE.MeshBasicMaterial({transparent:true,colorWrite:false});
  depth.onBeforeCompile=skinOnly;
  const mask=new THREE.Mesh(geometry,depth);
  mask.frustumCulled=false;
  mask.renderOrder=-2;
  mesh.renderOrder=-1;
  mesh.add(mask);
  material.addEventListener('dispose',()=>depth.dispose());

  function update(pose: HandPose, levels?: Partial<Record<Digit, number>>) {
    for (let i = 0; i < 5; i++) highlight.value[i] = .9 * (levels?.[digits[i]] ?? 0);
    const {root,bones}=math.forward(pose,rig,transforms);
    for(let i=0;i<15;i++){
      const id=1+5*Math.floor(i/3)+i%3;
      const a=bones[names[id]].elements,b=bones[names[id+1]].elements;
      for(let k=0;k<3;k++)segments[4*i+k]=.5*(a[12+k]+b[12+k]);
    }
    let wrist: THREE.Matrix4 = bones[names[0]];
    for(let j=0;j<26;j++){
      const name=names[j];
      const matrix=j<25?bones[name].multiply(rig.inverse[name]):wrist;
      if(j===0)wrist=matrix;
      math.writeDual(matrix,real,dual,size,j);
    }
    mesh.matrix.multiplyMatrices(toViewer,root);
    mesh.matrixWorldNeedsUpdate=true;
  }
  return { mesh, update };
}
