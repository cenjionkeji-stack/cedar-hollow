import * as T from './vendor/three.module.js';
import { Reflector } from './vendor/Reflector.js';

export const waterLevel=-.16;

export function makeWater(scene,camera,heightAt){
  const shader={
    name:'StillWater',
    uniforms:{
      ...Reflector.ReflectorShader.uniforms,
      clearTint:{value:new T.Color(0x9bc3b8)}
    },
    vertexShader:`
      uniform mat4 textureMatrix;
      varying vec4 vReflection;
      varying vec3 vWorld;
      void main(){
        vec4 local=vec4(position,1.);
        vWorld=(modelMatrix*local).xyz;
        vReflection=textureMatrix*local;
        gl_Position=projectionMatrix*modelViewMatrix*local;
      }
    `,
    fragmentShader:`
      uniform sampler2D tDiffuse;
      uniform vec3 clearTint;
      varying vec4 vReflection;
      varying vec3 vWorld;

      void main(){
        vec3 view=normalize(cameraPosition-vWorld);
        float facing=clamp(view.y,0.,1.);
        vec2 reflectionUv=vReflection.xy/max(vReflection.w,.00001);
        vec3 mirror=texture2D(tDiffuse,clamp(reflectionUv,vec2(.001),vec2(.999))).rgb;
        float reflectance=.105+.87*pow(1.-facing,2.65);
        float tint=.035*(1.-reflectance);
        float coverage=reflectance+tint;
        vec3 surface=(mirror*reflectance+clearTint*tint)/coverage;
        gl_FragColor=vec4(surface,coverage);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  };
  const positions=[];
  for(let z=-69;z<45;z++) for(let x=-33;x<33;x++){
    const bank=Math.min(heightAt(x,z),heightAt(x+1,z),heightAt(x,z+1),
      heightAt(x+1,z+1),heightAt(x+.5,z+.5));
    if(bank>waterLevel+.18) continue;
    positions.push(x,-z,0,x,-z-1,0,x+1,-z-1,0,x,-z,0,x+1,-z-1,0,x+1,-z,0);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const surface=new Reflector(geometry,{textureWidth:1440,textureHeight:810,clipBias:.0007,multisample:0,shader});
  surface.material.transparent=true;
  surface.material.depthWrite=false;
  surface.position.y=waterLevel;
  surface.rotation.x=-Math.PI/2;
  surface.renderOrder=-1;
  scene.add(surface);

  // Reproject the previous mirror image between captures while the camera moves.
  const source=new T.PerspectiveCamera();
  const capturedPosition=new T.Vector3();
  const capturedOrientation=new T.Quaternion();
  const reflect=surface.onBeforeRender;
  let updatedAt=-Infinity,frameTime=0,reflectionDue=true;
  surface.onBeforeRender=function(renderer,activeScene,activeCamera){
    if(!reflectionDue) return;
    source.copy(activeCamera,false);
    source.updateMatrixWorld();
    source.projectionMatrix.elements[0]*=.91;
    source.projectionMatrix.elements[5]*=.91;
    reflect.call(this,renderer,activeScene,source);
    capturedPosition.copy(activeCamera.position);
    capturedOrientation.copy(activeCamera.quaternion);
    updatedAt=frameTime;
    reflectionDue=false;
  };

  function resize(width,height,pixelRatio){
    const scale=Math.min(pixelRatio,1720/Math.max(width,height));
    surface.getRenderTarget().setSize(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));
    updatedAt=-Infinity;
  }

  function prepareFrame(now,lightingChanged){
    frameTime=now;
    const distance=capturedPosition.distanceToSquared(camera.position);
    const alignment=Math.abs(capturedOrientation.dot(camera.quaternion));
    const moving=distance>.0016||alignment<.999998;
    const cut=distance>4||alignment<.965;
    const age=now-updatedAt;
    reflectionDue=cut||age>=380||(age>=31&&(moving||lightingChanged));
  }

  return {resize,prepareFrame,reflectionCamera:surface.camera};
}

export function tintRiverbed(material){
  material.onBeforeCompile=(shader)=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying float vSurfaceY;')
      .replace('#include <project_vertex>',`
        vec4 bedPosition=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          bedPosition=instanceMatrix*bedPosition;
        #endif
        vSurfaceY=(modelMatrix*bedPosition).y;
        #include <project_vertex>
      `);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vSurfaceY;')
      .replace('#include <opaque_fragment>',`
        float submerged=clamp((${waterLevel.toFixed(2)}-vSurfaceY)*1.16,0.,1.);
        outgoingLight*=mix(vec3(1.),vec3(.87,.97,1.02),submerged);
        #include <opaque_fragment>
      `);
  };
  return material;
}
