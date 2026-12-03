import * as T from './vendor/three.module.js';
import { cameraOpen, doorWidth, doorX, doorZ, floorAt, positionOpen, start } from './roam.js';
import { makeWater, tintRiverbed, waterLevel } from './water.js';
import { barkTextures, leafSprig, leafTexture, simplifySprig, stoneTexture, trunkGeometry } from './nature.js';

const $ = (selector) => document.querySelector(selector);
const musicButton=$('#sound');
const musicTrack=$('#music-track');
const musicError=$('#music-error');
musicTrack.volume=.46;
function showMusicError(){
  musicButton.setAttribute('aria-pressed','false');
  musicError.hidden=false;
}
musicTrack.addEventListener('playing',()=>musicButton.setAttribute('aria-pressed','true'));
musicTrack.addEventListener('pause',()=>musicButton.setAttribute('aria-pressed','false'));
musicTrack.addEventListener('error',showMusicError);
musicButton.addEventListener('click',async()=>{
  if(!musicTrack.paused){
    musicTrack.pause();
    return;
  }
  musicError.hidden=true;
  if(musicTrack.error) musicTrack.load();
  try {
    await musicTrack.play();
  } catch (error) {
    if(error.name!=='AbortError') showMusicError();
  }
});

const scene = new T.Scene();
const camera = new T.PerspectiveCamera(45, 1, .045, 125);
let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch {
  $('#status').textContent = '当前浏览器无法启动 WebGL 2。请启用硬件加速或换一个支持 WebGL 2 的浏览器。';
}
if(renderer) initialize().catch(error=>{
  $('#status').textContent='场景加载失败，请刷新后重试。';
  console.error(error);
});

async function initialize() {
  const world = $('#world');
  world.append(renderer.domElement);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  scene.background = new T.Color();
  scene.fog = new T.FogExp2('#7a8671', .037);
  const randomFrom = (seed) => () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const rand = randomFrom(48271);
  const range = (a,b) => a + (b-a)*rand();
  const mat = (color, options={}) => new T.MeshStandardMaterial({ color, roughness:.89, ...options });
  const boxGeo = new T.BoxGeometry();
  const pebbleGeo = new T.IcosahedronGeometry(1, 1);
  const anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),16);
  const loader=new T.TextureLoader();
  // CC0 surface scans: Poly Haven Rough Wood and Bark Brown 02.
  async function loadSurface(name,colorSrgb){
    const embedded=$('#texture-'+name)?.textContent.trim();
    const url=embedded?'data:image/jpeg;base64,'+embedded:'./textures/'+name+'.jpg';
    try{
      const texture=await loader.loadAsync(url);
      texture.anisotropy=anisotropy;
      texture.colorSpace=colorSrgb?T.SRGBColorSpace:T.NoColorSpace;
      texture.wrapS=texture.wrapT=T.RepeatWrapping;
      return texture;
    }catch{
      return null;
    }
  }
  const [timberBase,timberNormal,barkBase,barkNormal]=await Promise.all([
    loadSurface('timber-base',true),loadSurface('timber-normal',false),
    loadSurface('bark-base',true),loadSurface('bark-normal',false)
  ]);
  const group = new T.Group();
  scene.add(group);
  function mesh(geo, material, x,y,z, sx=1,sy=1,sz=1, parent=group) {
    const obj = new T.Mesh(geo, material);
    obj.position.set(x,y,z);
    obj.scale.set(sx,sy,sz);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  const box = (m,x,y,z,w,h,d) => mesh(boxGeo,m,x,y,z,w,h,d);
  function texture(kind) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const pixels = ctx.createImageData(256,256);
    const base = {wood:[125,84,54], ground:[101,112,75], roof:[78,83,72]}[kind];
    for(let y=0;y<256;y++) for(let x=0;x<256;x++){
      const grain = Math.sin(x*.25+Math.sin(y*.026+x*.07)*1.3)*11 + Math.sin(x*1.35+y*.012)*7;
      const noise = kind==='wood' ? grain+range(-8,8) : Math.sin(x*.115)*Math.sin(y*.126)*12+range(-20,20);
      const p=(y*256+x)*4;
      for(let k=0;k<3;k++) pixels.data[p+k]=base[k]+noise;
      pixels.data[p+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    return tex;
  }
  const woodFallback=texture('wood'),groundMap=texture('ground'),roofMap=texture('roof');
  function woodSurface(color,index,{deck=false,beam=false}={}){
    const map=(timberBase??woodFallback).clone();
    const normalMap=timberNormal?.clone()??null;
    for(const texture of [map,normalMap]){
      if(!texture) continue;
      texture.repeat.set(beam?1.3:.47,deck?6.8:3.1);
      texture.offset.set(index*.227,index*.393);
      texture.needsUpdate=true;
    }
    return mat(color,{map,normalMap,normalScale:new T.Vector2(.72,.72),roughness:deck?.79:.83});
  }
  const wood=[0xe8c49d,0xdcb998,0xc8a384,0xf0d6b8].map((color,i)=>woodSurface(color,i));
  const deckWood=[0xd3ad87,0xcfaa85,0xbb9475,0xdfb993].map((color,i)=>woodSurface(color,i,{deck:true}));
  const trim=woodSurface(0x9d7b60,3,{beam:true}),black=mat(0x292822);
  const zinc=mat(0xa4a79b,{map:roofMap,bumpMap:roofMap,bumpScale:.054,metalness:.33,roughness:.73});
  const stone=[0x686859,0x827d6e,0x77766c,0x908578].map(color=>mat(color));
  const linen=mat(0xe6dbc1), olive=mat(0x59634a), clay=mat(0xb06e52), brass=mat(0xb89b5c,{metalness:.46});
  const lightMat=mat(0xffd79a,{emissive:0xffa14a,emissiveIntensity:2.0});
  const glass=mat(0xadccca,{transparent:true,roughness:.12,metalness:.08,depthWrite:false,side:T.DoubleSide});
  glass.forceSinglePass=true;
  glass.onBeforeCompile=(shader)=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float incidence=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float edge=pow(1.-incidence,3.1);
      diffuseColor.a=.06+.31*edge;
      outgoingLight+=vec3(.035,.065,.062)*edge;
      #include <opaque_fragment>
    `);
  };
  const paneGeometry=new T.PlaneGeometry();
  function glassPane(x,y,z,width,height,rotation=0,parent=group){
    const pane=mesh(paneGeometry,glass,x,y,z,width,height,1,parent);
    pane.rotation.y=rotation;
    pane.castShadow=false;
    pane.renderOrder=2;
    return pane;
  }
  const pick = (items) => items[Math.floor(rand()*items.length)];
  function beam(material, a, b, width, depth=width) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b);
    const mid=start.clone().lerp(end,.5);
    const item=box(material,mid.x,mid.y,mid.z,width,start.distanceTo(end),depth);
    item.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
    return item;
  }
  function round(material,x,y,z,top,bottom,height,n=12) {
    return mesh(new T.CylinderGeometry(top,bottom,height,n),material,x,y,z);
  }

  // Cabin, raised floor and porch.
  box(stone[0],0,.19,-.7,7.6,.6,6.35);
  box(trim,0,.49,-.4,8.38,.23,7.65);
  for(let i=0;i<45;i++) box(pick(deckWood),-4.11+i*.187,.624,-.39,.176,.087,7.62);
  for(let i=0;i<3;i++){
    const top=.29+i*.13;
    box(wood[i],doorX,top-.09,4.45-i*.415,2.83,.18,.49);
    box(trim,doorX,top-.082,4.699-i*.415,2.83,.165,.022);
  }
  for(let i=0;i<41;i++){
    const x=-3.55+i*.177;
    if(x>-2.87&&x<-1.05){
      box(pick(wood),x,1.19,-3.7,.174,1.08,.16);
      box(pick(wood),x,3.23,-3.7,.174,.51,.16);
    } else {
      box(pick(wood),x,2.07,-3.7,.174,2.85,.16);
    }
    if(Math.abs(x)>3.34) box(pick(wood),x,2.07,doorZ,.174,2.85,.17);
    const rise=2.24*(1-Math.abs(x)/3.72);
    box(pick(wood),x,3.48+rise*.5,-3.7,.175,rise,.15);
    const topPanel=box(pick(wood),x,3.48+rise*.5,doorZ,.175,rise,.16);
    topPanel.material=wood[i%2];
  }
  windowAt(-1.948,2.346,-3.70,1.77,1.28);
  function windowAt(x,y,z,w,h) {
    const assembly=new T.Group();
    group.add(assembly);
    assembly.position.set(x,y,z);
    const part=(m,a,b,c,d,e)=>mesh(boxGeo,m,a,b,0,c,d,e,assembly);
    glassPane(0,0,0,w,h,0,assembly);
    for(const edge of [-1,1]){
      part(trim,edge*w/2,0,.095,h+.12,.16);
      part(trim,0,edge*h/2,w+.17,.095,.16);
    }
    part(trim,0,0,.065,h,.13);
    part(trim,0,.19,w,.065,.13);
  }
  const mullion=mat(0x3c3d37,{roughness:.43,metalness:.42});
  const sideGlazing=[-3.69,-2.24,-.78,.69,doorZ];
  for(const x of [-3.66,3.66]){
    for(const y of [.708,3.451]) box(mullion,x,y,-.77,.148,.083,5.90);
    sideGlazing.forEach((z,i)=>{
      box(mullion,x,2.08,z,.146,2.79,i===0||i===sideGlazing.length-1?.104:.061);
      if(i===0) return;
      const previous=sideGlazing[i-1];
      glassPane(x,2.079,(previous+z)/2,z-previous-.04,2.66,Math.PI/2);
    });
  }
  const leftDoor=doorX-doorWidth/2, rightDoor=doorX+doorWidth/2;
  const glazing=[-3.41,-2.54,-1.30,leftDoor,rightDoor,2.42,3.41];
  glazing.forEach((x,index)=>{
    box(mullion,x,2.07,doorZ,.075,2.82,.17);
    if(index===0 || index===4) return;
    const left=glazing[index-1], center=(x+left)/2;
    glassPane(center,2.07,doorZ,x-left-.05,2.71);
    box(mullion,center,3.02,doorZ,x-left,.039,.13);
  });
  box(mullion,0,.695,doorZ,7.11,.075,.21);
  box(mullion,doorX,3.24,doorZ,doorWidth,.46,.18);
  const doorPivot=new T.Group();
  group.add(doorPivot);
  doorPivot.position.set(rightDoor-.044,.697,doorZ);
  const doorW=doorWidth-.108, doorH=2.29;
  function doorPart(material,x,y,z,w,h,d) {
    return mesh(boxGeo,material,x,y,z,w,h,d,doorPivot);
  }
  for(const x of [-doorW+.053,-.053]) doorPart(mullion,x,doorH*.5,0,.106,doorH,.09);
  for(const y of [.066,doorH-.053,1.23]) doorPart(mullion,-doorW*.5,y,0,doorW,.093,.09);
  doorPart(wood[2],-doorW*.5,.29,0,doorW-.18,.48,.075);
  glassPane(-doorW*.5,1.394,0,doorW-.19,1.68,0,doorPivot);
  for(const z of [-.064,.064]){
    doorPart(black,-doorW+.17,1.04,z,.094,.24,.032);
    doorPart(brass,-doorW+.225,1.07,z*1.6,.19,.047,.048);
  }
  box(trim,0,3.5,2.21,7.6,.16,.25);
  for(const x of [-3.62,3.62]){
    box(trim,x,1.87,3.22,.19,2.47,.22);
    beam(trim,[x,2.63,3.22],[x*.83,3.09,3.22],.13);
  }
  for(const sign of [-1,1]){
    const roof=box(zinc,sign*2.0,4.52,-.41,4.81,.15,8.04);
    roof.rotation.z=-sign*.55;
    for(let i=0;i<14;i++){
      const x=.12+i*.3;
      const y=5.81-x*.613;
      box(black,sign*x,y,-.41,.032,.037,8.04).rotation.z=-sign*.55;
    }
    for(const z of [-4.46,3.65]) beam(trim,[0,5.75,z],[sign*4.08,3.27,z],.19,.20);
  }
  box(black,0,5.78,-.41,.16,.15,8.16);
  for(let j=0;j<12;j++) for(let i=0;i<3;i++){
    box(pick(stone),2.18+(i-1)*.285+(j%2)*.04,3.51+j*.218,-1.97,.28,.207,.85+range(-.04,.04));
  }
  box(stone[0],2.2,6.1,-1.97,1.06,.14,1.11);
  box(black,2.2,6.20,-1.97,.55,.12,.55);
  // Furnishings, shelves and warm fixtures.
  box(trim,-1.97,.81,-1.91,2.88,.34,2.93);
  box(linen,-1.97,1.03,-1.87,2.76,.27,2.83);
  box(olive,-1.97,1.19,-1.2,2.8,.12,1.47);
  box(olive,-1.97,1.05,-.46,2.81,.28,.09);
  box(trim,-1.97,1.34,-3.24,2.98,1.02,.17);
  const pillow = new T.SphereGeometry(1,20,12);
  for(const x of [-2.66,-1.28]) mesh(pillow,linen,x,1.22,-2.83,.60,.16,.36);
  box(trim,-.22,.94,-2.86,.48,.55,.48);
  box(trim,2.06,.82,-.99,2.39,.34,1.02);
  box(linen,2.06,1.04,-.9,2.21,.24,.79);
  box(linen,2.06,1.31,-1.43,2.36,.65,.24);
  for(const x of [1.01,3.1]) box(linen,x,1.19,-.88,.20,.49,1);
  for(const x of [1.53,2.66]) mesh(pillow,olive,x,1.34,-1.26,.31,.28,.13);
  box(olive,1.99,.681,.45,2.52,.023,1.59);
  round(trim,2.03,.82,.38,.22,.35,.29);
  round(wood[0],2.03,.99,.38,.55,.55,.076,24);
  box(linen,1.94,1.045,.34,.26,.03,.19).rotation.y=.2;
  round(clay,2.32,1.091,.43,.075,.058,.12);
  for(const y of [1.65,2.09]) box(trim,1.89,y,-3.48,2.1,.09,.38);
  for(let i=0;i<12;i++) box(pick([linen,olive,clay]),1.1+i*.127,1.81,-3.45,.101,range(.20,.31),.25);
  round(clay,2.57,2.26,-3.43,.12,.18,.26);
  box(trim,-.38,2.53,-3.58,.81,.67,.05);
  box(linen,-.38,2.53,-3.54,.73,.58,.032);
  for(let i=0;i<12;i++) {
    const x=-.72+i*.058, h=.08+.13*Math.sin(i*.83)**2;
    beam(olive,[x,2.37,-3.519],[x-.043,2.37+h,-3.519],.02,.014);
  }
  function fixture(x,y,z,power){
    mesh(pillow,lightMat,x,y,z,.1,.065,.1).castShadow=false;
    const lamp=new T.PointLight(0xffc281,power,9,2);
    lamp.position.set(x,y-.11,z);
    scene.add(lamp);
    return lamp;
  }
  round(clay,-.22,1.33,-2.86,.066,.115,.22);
  round(linen,-.22,1.53,-2.86,.12,.253,.241);
  fixture(-.22,1.49,-2.86,10);
  beam(black,[1.9,3.93,.1],[1.9,2.99,.1],.025);
  round(brass,1.9,2.91,.1,.11,.34,.18,20);
  fixture(1.9,2.80,.1,33);
  fixture(-1.65,2.71,-1.43,23);
  for(const x of [-2.73,2.89]){
    box(trim,x,.98,3.03,.65,.09,.66);
    box(olive,x,1.04,3.04,.63,.08,.58);
    box(olive,x,1.25,2.73,.64,.47,.10).rotation.x=-.14;
    for(const dx of [-.29,.29]) for(const dz of [-.25,.25]) box(trim,x+dx,.81,3.03+dz,.05,.32,.05);
  }
  const lantern=fixture(-.24,1.09,3.23,9);
  box(black,-.24,.76,3.23,.29,.09,.28);
  box(black,-.24,1.2,3.23,.29,.07,.28);
  for(const dx of [-.13,.13]) for(const dz of [-.12,.12]) box(black,-.24+dx,.98,3.23+dz,.023,.40,.023);
  const curtain=mat(0xcfc7ac,{side:T.DoubleSide});
  for(let i=0;i<18;i++){
    const phase=i*.58;
    const x=-3.31+i*.035;
    box(curtain,x,1.96,1.99+Math.sin(phase)*.046,.044,2.53,.054);
  }
  box(brass,-2.97,3.26,1.96,.78,.042,.042);
  for(let row=0;row<5;row++) for(let i=0;i<6-row;i++){
    const log=round(trim,3.31+(i-2)*.185+row*.085,.71+row*.162,-3.85,.077,.092,.69);
    log.rotation.x=Math.PI/2;
    round(wood[0],log.position.x,log.position.y,-4.20,.072,.072,.023).rotation.x=Math.PI/2;
  }

  const stream = (z) => -7.6+Math.sin(z*.16)*1.05+Math.sin(z*.52)*.61;
  const widthAt = (z) => 1.7+4.1*Math.exp(-((z-11)**2)/63)+.25*Math.sin(z*.65);
  const crossing = (z) => Math.max(0, 1-Math.abs(z-6.5)/.72);
  const path = (z) => .66+.44*Math.sin((z-4)*.43);
  const pond = {x:7.15,z:12.2,rx:5.10,rz:7.3};
  const clamp01 = (v) => T.MathUtils.clamp(v,0,1);
  function land(x,z) {
    const left=(Math.abs(x-stream(z))-widthAt(z)+.68)/1.19;
    const shore=Math.hypot((x-pond.x)/pond.rx,(z-pond.z)/pond.rz)+.032*Math.sin(x*1.8+z*1.35);
    const right=(shore-.76)/.24;
    const bank=clamp01(Math.min(left,right));
    const h=.21+.11*Math.sin(z*.37+x*.15)+.10*Math.cos(x*.73-z*.11);
    const rise=(Math.max(0,Math.abs(x)-7)*.041+Math.max(0,-z-12)*.038);
    const bed=-.62+.07*Math.sin(x*2.2+z*.77)*Math.cos(z*1.35)+.036*Math.sin(z*4.8-x*2.8);
    return bed+bank*(h+rise-bed);
  }
  const terrain = new T.PlaneGeometry(118,130,260,285);
  terrain.rotateX(-Math.PI/2);
  groundMap.repeat.set(53,58);
  const tp=terrain.attributes.position;
  const colors=[];
  for(let i=0;i<tp.count;i++){
    const x=tp.getX(i),z=tp.getZ(i)-12,y=land(x,z);
    tp.setXYZ(i,x,y,z);
    const trail=z>4&&Math.abs(x-path(z))<1.24;
    const hue=new T.Color(y<waterLevel ? 0xb8b89b : y<.12 ? 0x8a8f6c : trail ? 0x9b8d69 : 0x829563);
    hue.multiplyScalar(.85 + .19*Math.sin(x*.48+z*.31)*Math.cos(z*.55) + range(0,.27));
    colors.push(hue.r,hue.g,hue.b);
  }
  terrain.computeVertexNormals();
  terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const water=makeWater(scene,camera,land);
  const soil=tintRiverbed(mat(0xffffff,{vertexColors:true,map:groundMap}));
  const ground=mesh(terrain,soil,0,0,0);
  ground.castShadow=false;

  const transform = new T.Object3D();
  function batch(geo, material, entries, shadow=true) {
    const items=new T.InstancedMesh(geo,material,entries.length);
    entries.forEach(([x,y,z,sx,sy,sz,rx,ry,rz,color],i)=>{
      transform.position.set(x,y,z);
      transform.rotation.set(rx,ry,rz);
      transform.scale.set(sx,sy,sz);
      transform.updateMatrix();
      items.setMatrixAt(i,transform.matrix);
      if(color) items.setColorAt(i,color);
    });
    items.castShadow=shadow;
    items.receiveShadow=true;
    scene.add(items);
    return items;
  }
  function batchCells(geometry,material,entries,{size=12,shadow=false,far=null,distance=24}={}){
    const cells=new Map();
    for(const entry of entries){
      const key=Math.floor(entry[0]/size)+':'+Math.floor(entry[2]/size);
      if(!cells.has(key)) cells.set(key,[]);
      cells.get(key).push(entry);
    }
    for(const instances of cells.values()){
      const close=batch(geometry,material,instances,shadow);
      close.computeBoundingSphere();
      close.boundingSphere.radius+=.22; // Leaf movement extends beyond the baked bounds.
      if(!far) continue;
      const distant=new T.InstancedMesh(far,material,instances.length);
      distant.instanceMatrix=close.instanceMatrix;
      distant.instanceColor=close.instanceColor;
      distant.boundingSphere=close.boundingSphere;
      distant.castShadow=close.castShadow;
      distant.receiveShadow=close.receiveShadow;
      const level=new T.LOD();
      level.position.copy(close.boundingSphere.center);
      close.position.copy(level.position).negate();
      distant.position.copy(close.position);
      level.addLevel(close,0);
      level.addLevel(distant,distance,.12);
      const selectLevel=level.update;
      let mainUsesFar=false;
      level.update=function(view){
        if(view===water.reflectionCamera){
          close.visible=false;
          distant.visible=true;
        } else {
          close.visible=!mainUsesFar;
          distant.visible=mainUsesFar;
          selectLevel.call(this,view);
          mainUsesFar=distant.visible;
        }
      };
      scene.add(level);
    }
  }
  const rocks=[],moss=[],stems=[],branches=[],sprays=[],nearSprays=[],ferns=[],grass=[],flowers=[],treeColliders=[];
  const groveColors=[0x718b49,0x688644,0x879d5d,0x547443,0xa1a36a,0x648454].map(c=>new T.Color(c));
  const earthColors=[0x6e6959,0x858476,0x929385,0x6c7265,0x4c5149].map(c=>new T.Color(c));
  const grassColors=[0x718955,0x4a6839,0x7c9050,0x40593a,0x9b975e].map(c=>new T.Color(c));
  for(let j=0;j<64;j++){
    const z=-13+j*.56;
    for(const side of [-1,1]){
      if(crossing(z)>.13) continue;
      const x=stream(z)+side*(widthAt(z)+range(.35,1.05));
      const s=range(.18,.64), y=land(x,z);
      rocks.push([x,y,z,s*1.35,s*.52,s,range(-.2,.2),range(0,6),.08,pick(earthColors)]);
      if(rand()<.60) moss.push([x,y+s*.33,z,s*1.1,s*.22,s*.8,.04,range(0,6),0,pick(grassColors)]);
    }
  }
  for(let i=0;i<180;i++){
    const x=range(-24,25),z=range(-37,23);
    if((Math.abs(x)<4.7&&z>-4.8&&z<4.8)||land(x,z)<-.04) continue;
    const s=range(.15,.85);
    rocks.push([x,land(x,z),z,s, s*range(.4,.73),s*.9,.2,range(0,7),.19,pick(earthColors)]);
  }
  for(let i=0;i<40;i++){
    const az=i*.157+range(-.06,.06), offset=range(.88,1.03);
    const x=pond.x+Math.cos(az)*pond.rx*offset, z=pond.z+Math.sin(az)*pond.rz*offset;
    const y=land(x,z), s=range(.23,.73);
    rocks.push([x,y+.035,z,s*1.22,s*.48,s,.12,az,range(-.10,.10),pick(earthColors)]);
    if(i%3) moss.push([x,y+s*.34,z,s*.94,s*.23,s*.87,.04,az,0,pick(grassColors)]);
  }
  for(let i=0;i<17;i++){
    const z=4.8+i*.64, x=path(z)+range(-.17,.17);
    rocks.push([x,land(x,z)+.001,z,range(.44,.81),.086,range(.22,.34),0,range(-.24,.24),0,pick(earthColors)]);
  }
  const mineralMap=stoneTexture(randomFrom(1731),anisotropy);
  const mineralRelief=mineralMap.clone();
  mineralRelief.colorSpace=T.NoColorSpace;
  mineralRelief.needsUpdate=true;
  const wetStone=tintRiverbed(mat(0xffffff,{roughness:.74,map:mineralMap,bumpMap:mineralRelief,bumpScale:.065}));
  const roundedStone=new T.IcosahedronGeometry(1,2);
  const stonePoints=roundedStone.attributes.position;
  for(let i=0;i<stonePoints.count;i++){
    const x=stonePoints.getX(i),y=stonePoints.getY(i),z=stonePoints.getZ(i);
    const edge=1+.078*Math.sin(x*5.13+z*3.4)*Math.cos(y*3.6+z*6.1)+.046*Math.sin(z*11.3-x*7.28);
    stonePoints.setXYZ(i,x*edge+.092*y,y*edge+.055*x*z,z*edge);
  }
  batch(roundedStone,wetStone,rocks);
  const mossBatches=moss.map(([x,y,z,sx,sy,sz,rx,ry,rz,color],index)=>
    [x+(index%3-1)*sx*.16,y,z+Math.sin(index*4)*sz*.12,sx*.82,sy*.74,sz*.79,rx,ry,rz,color]);
  batch(roundedStone,mat(0xffffff,{map:mineralMap,bumpMap:mineralRelief,bumpScale:.057}),mossBatches,false);
  const pebbles=[];
  const riverColors=[0xa99f83,0x8a8d7b,0x8d7b66,0xc7b695,0x5e655a,0x777665].map(c=>new T.Color(c));
  for(let i=0;i<2970;i++){
    const z=range(-28,23),x=range(-14.5,13.5),y=land(x,z);
    if(y>waterLevel-.05) continue;
    const radius=range(.033,.29)*(i%9===0?1.42:1);
    pebbles.push([x,y+radius*.205,z,radius*range(.8,1.28),radius*range(.32,.65),radius,
      range(-.16,.18),range(0,6.28),range(-.2,.2),pick(riverColors)]);
  }
  batch(pebbleGeo,wetStone,pebbles,false);

  for(let i=0;i<8;i++){
    const z=6.27+i*.112;
    for(let k=0;k<15;k++){
      const x=stream(z)-widthAt(z)-.65+k*(widthAt(z)*2+1.3)/14;
      if(i===0 || i===7) box(trim,x,.355,z,.24,.15,.10);
    }
  }
  const bridgeZ=6.65, bridgeX=stream(bridgeZ), bridgeW=2*widthAt(bridgeZ)+2.32;
  box(trim,bridgeX,.27,bridgeZ,bridgeW,.17,1.28);
  for(let x=bridgeX-bridgeW/2+.08;x<bridgeX+bridgeW/2;x+=.16) box(pick(wood),x,.39,bridgeZ,.148,.075,1.33);
  for(const z of [bridgeZ-.67,bridgeZ+.67]){
    box(trim,bridgeX,.404,z,bridgeW,.085,.073);
    for(const x of [bridgeX-bridgeW/2+.11,bridgeX,bridgeX+bridgeW/2-.11]) box(trim,x,.12,z,.115,.58,.115);
  }

  const branchVector=new T.Vector3();
  const up=new T.Vector3(0,1,0);
  function branch(x,y,z,dx,dy,dz,r){
    branchVector.set(dx,dy,dz);
    const length=branchVector.length();
    transform.quaternion.setFromUnitVectors(up,branchVector.divideScalar(length));
    const {x:rx,y:ry,z:rz}=transform.rotation;
    branches.push([x+dx*.5,y+dy*.5,z+dz*.5,r,length,r,rx,ry,rz,null]);
  }
  function tree(x,z,h,baseRadius,cedar=true,hero=false,canopyDensity=1) {
    const r=baseRadius*(hero?.67:.76);
    const y=land(x,z), az=range(0,6.283);
    if(Math.hypot(x,z)<35) treeColliders.push([x,z,r*1.17]);
    stems.push([x,y+h*.46,z,r,h*.95,r,range(-.025,.025),az,range(-.027,.027),null]);
    for(let i=0;i<(hero?7:4);i++){
      const a=i*1.256+az+sway(i),reach=r*range(1.7,3.5);
      branch(x,y+.32*r,z,Math.cos(a)*reach,-.41*r,Math.sin(a)*reach,r*.45);
    }
    const detailed=Math.hypot(x,z)<30;
    const tiers=cedar?8:6;
    for(let i=0;i<tiers;i++){
      const k=i/(tiers-1), yy=y+h*((hero?.25:.37)+(hero?.72:.60)*k);
      const rw=(cedar?(1-k)*.20:Math.sin(k*2.45+.51)*.22)*h+.34;
      const limbs=cedar?4:5;
      for(let j=0;j<limbs;j++){
        const angle=az+j*6.283/limbs+i*2.39;
        const reach=rw*range(.72,1.17);
        const dx=Math.cos(angle)*reach, dz=Math.sin(angle)*reach;
        const rise=reach*range(.09,.25);
        if(i<tiers-1 && (detailed||j%2===0)){
          const thick=r*(1-k)*range(.30,.49);
          branch(x,yy,z,dx*.50,rise*.52,dz*.50,thick);
          branch(x+dx*.47,yy+rise*.47,z+dz*.47,dx*.44,rise*.53,dz*.44,thick*.63);
          if(detailed){
            for(const side of [-1,1]){
              branch(x+dx*.42,yy+rise*.43,z+dz*.42,dx*.29-dz*.26*side,rise*.57,dz*.29+dx*.26*side,thick*.38);
            }
          }
        }
        const count=Math.max(2,Math.round((hero?13:detailed?9:4)*canopyDensity));
        for(let index=0;index<count;index++){
          const offset=range(-.47,.47)*reach, along=range(.36,1.22);
          const bx=x+dx*along-Math.sin(angle)*offset, bz=z+dz*along+Math.cos(angle)*offset;
          const size=reach*range(.24,.52)*(detailed?1:1.28);
          const destination=hero&&i<3?nearSprays:sprays;
          destination.push([bx,yy+rise*along+range(-.24,.43),bz,size,size*.59,size*range(.77,1.10),
            range(-.58,.58),-angle+range(-1.3,1.3),range(-.33,.33),pick(groveColors)]);
        }
      }
    }
  }
  function sway(i){return Math.sin(i*1.6)*.17;}
  for(const [x,z,h,r] of [[-10.95,13,16,.72],[12.8,10,17.9,.78],[5.9,.78,17,.66],[-5.4,1.79,16,.73],
    [-4.83,-6.9,16,.51],[4.4,-8.1,17,.56],[13.4,17.1,18,.69],[-13.5,18.3,18,.59],
    [-8.8,-6.7,13.2,.57],[-5.65,20.8,14.7,.60],[5.9,23,13.8,.51],[8.0,-11.9,14.7,.62]]) tree(x,z,h,r,false,true);
  for(let i=0;i<262;i++){
    const x=range(-46,46),z=range(-69,48);
    if((Math.abs(x)<8.5&&z>-9&&z<4.4)||(Math.abs(x)<10.5&&z>=4.4&&z<20.5)
      ||(Math.abs(x)<3.8&&z>=20.5&&z<26)||land(x,z)<.08) continue;
    tree(x,z,range(10.5,21),range(.18,.48),rand()>.75);
  }
  const understoryTrees=[
    [-13.9,9.7],[-15,14.1],[-15.4,5.1],[-16.7,1.8],[-12.3,4.6],[-10.8,-.6],
    [-12.7,-3.6],[-11.5,-6.3],[-10.6,-9.7],[-15.1,-8.5],[-12.9,-12.7],[-16.2,-15.3],
    [-8.6,-13.9],[-6.6,-11.5],[-5.3,-17.2],[-3.8,-12.8],[-1.3,-10.4],[.8,-14.3],
    [2.7,-18.2],[4.9,-12.8],[6.9,-16.3],[9.1,-14.6],[12.4,-11.7],[15,-14.2],
    [7.4,-5.1],[10.3,-6.4],[11.8,-3.9],[8.3,-2.7],[13.7,-1.1],[15.7,1.7],
    [11.5,2.5],[8.2,3.6],[14.2,5.2],[16.2,8.2],[16.2,12.9],[15.5,16.7],
    [-9.5,19.2],[-10.9,22.3],[9.3,20.2],[11.0,23.2]
  ];
  for(const [x,z] of understoryTrees){
    if(land(x,z)<.12 || treeColliders.some(([tx,tz])=>Math.hypot(x-tx,z-tz)<1.65)) continue;
    tree(x,z,range(11.8,18.8),range(.18,.34),rand()<.21,false,.63);
  }
  const barkMaps=barkBase?{map:barkBase,normalMap:barkNormal}:barkTextures(rand,anisotropy);
  if(barkBase){
    for(const texture of [barkBase,barkNormal]) texture?.repeat.set(1.85,4.9);
  }
  const bark=mat(0xe9e2d3,{...barkMaps,bumpScale:.14,normalScale:new T.Vector2(.90,.90)});
  batchCells(trunkGeometry(),bark,stems,{size:16,shadow:true,far:trunkGeometry(false),distance:28});
  batchCells(new T.CylinderGeometry(.29,1,1,8,2),bark,branches,
    {size:14,shadow:true,far:new T.CylinderGeometry(.29,1,1,6,1),distance:24});
  const leafMaterial=mat(0xffffff,{map:leafTexture(rand,anisotropy),side:T.DoubleSide,vertexColors:true,roughness:.63});
  const canopyTime={value:0};
  leafMaterial.onBeforeCompile=(shader)=>{
    shader.uniforms.canopyTime=canopyTime;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nuniform float canopyTime;')
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 stem=instanceMatrix[3].xyz;
        float wind=sin(canopyTime*1.46+stem.x*.29+stem.z*.47+stem.y*.96);
        transformed.y+=wind*(.055+.012*sin(stem.z))*uv.y*uv.y;
        transformed.x+=wind*.035*uv.y;
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      float leafDistance=length(vViewPosition);
      if(leafDistance<2.3){
        float coverage=smoothstep(.76,2.3,leafDistance);
        float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(grain>coverage) discard;
      }
      #include <alphatest_fragment>
    `);
  };
  const commonSprig=leafSprig(rand,false);
  const fineSprig=leafSprig(rand,true);
  batchCells(commonSprig,leafMaterial,sprays,{size:10,far:simplifySprig(commonSprig,2),distance:20});
  batchCells(fineSprig,leafMaterial,nearSprays,{size:8,far:simplifySprig(fineSprig,5),distance:21});

  function fernGeometry(){
    const verts=[];
    function leaf(x,y,z, ex,ey,ez, w){
      const mid=[(x+ex)*.5,(y+ey)*.5+w*.18,(z+ez)*.5];
      verts.push(x,y,z,mid[0]-w,mid[1],mid[2],ex,ey,ez,x,y,z,ex,ey,ez,mid[0]+w,mid[1],mid[2]);
    }
    for(let f=0;f<7;f++){
      const a=f*2.399, dx=Math.sin(a),dz=Math.cos(a), len=.62+(f%3)*.13;
      const samples=(t)=>[dx*len*t,.58*Math.sin(t*2.07),dz*len*t];
      for(let i=1;i<=13;i++){
        const t=i/14, s=samples(t), e=samples(t+.062);
        leaf(...s,...e,.012);
        for(const side of [-1,1]){
          const l=.19*(1-t)*side;
          leaf(...s,s[0]+dz*l+dx*.103,s[1]-.018,s[2]-dx*l+dz*.103,.039*(1-t)+.014);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.computeVertexNormals();
    return geo;
  }
  for(let i=0;i<480;i++){
    const z=range(-32,24),x=range(-27,24), y=land(x,z);
    if(y<.01||(Math.abs(x)<4.65&&z>-4.5&&z<4.75)||(z>3.8&&Math.abs(x-path(z))<1.15)) continue;
    const s=range(.32,1.22);
    ferns.push([x,y,z,s,s*range(.82,1.25),s,0,range(0,7),0,pick(grassColors)]);
  }
  for(const [x,z,s] of [[-3.5,8.2,1.23],[3,7.1,.95],[4.5,10.6,1.25],[-2.8,11.8,1.1],[5.3,2.4,.96],[-4.82,3.5,1.28]]) ferns.push([x,land(x,z),z,s,s,s,0,range(0,7),0,pick(grassColors)]);
  const blade = new T.BufferGeometry();
  blade.setAttribute('position',new T.Float32BufferAttribute([
    -.048,0,0,.041,0,0,.091,.35,.062, .041,0,0,.16,.62,.115,.091,.35,.062,
    0,0,-.05,0,0,.046,-.061,.30,.013, -.061,.30,.013,0,0,.046,-.135,.47,.10,
    -.026,0,0,.027,0,0,.01,.39,-.094,.027,0,0,.016,.58,-.17,.01,.39,-.094
  ],3));
  blade.computeVertexNormals();
  for(let i=0;i<5800;i++){
    const z=range(-21,24), x=range(-22,22), y=land(x,z);
    if(y<.03||(Math.abs(x)<4.44&&z>-4.35&&z<4.4)||(z>4&&Math.abs(x-path(z))<range(.7,1.2))) continue;
    const s=range(.22,.85);
    grass.push([x,y-.03,z,s,s,s,0,range(0,6.28),0,pick(grassColors)]);
    if(i%37===0) flowers.push([x+.11*s,y+.51*s,z+.07*s,.041,.045,.041,0,0,0,new T.Color(rand()<.66?0xe3ce92:0xbaa394)]);
  }
  batchCells(fernGeometry(),mat(0xffffff,{side:T.DoubleSide}),ferns,{shadow:true});
  batchCells(blade,mat(0xffffff,{side:T.DoubleSide}),grass);
  batch(pebbleGeo,mat(0xffffff),flowers,false);


  const hemi=new T.HemisphereLight(0xffffff,0x625742,2);
  scene.add(hemi);
  const sun=new T.DirectionalLight();
  sun.position.set(-12,11,-9);
  sun.target.position.set(0,0,2);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:.5,far:48});
  sun.shadow.bias=-.00016;
  sun.shadow.normalBias=.028;
  sun.shadow.autoUpdate=false;
  scene.add(sun,sun.target);
  const fill=new T.DirectionalLight(0xbfd3cd,.7);
  fill.position.set(7,11,16);
  scene.add(fill);

  function softTexture(){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d');
    const g=ctx.createRadialGradient(64,64,1,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,0.95)');
    g.addColorStop(.26,'rgba(255,255,255,0.45)');
    g.addColorStop(.58,'rgba(255,255,255,0.12)');
    g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    return new T.CanvasTexture(canvas);
  }
  const soft=softTexture();
  const fireX=3.99,fireZ=5.91,fireGround=land(fireX,fireZ);
  const bowl=round(black,fireX,fireGround+.30,fireZ,.47,.26,.27,24);
  bowl.receiveShadow=true;
  round(brass,fireX,fireGround+.45,fireZ,.493,.479,.055,24);
  round(mat(0x34261d),fireX,fireGround+.477,fireZ,.433,.43,.024,24);
  const coals=mat(0xa4421d,{emissive:0xec410a,emissiveIntensity:.67});
  for(let i=0;i<17;i++){
    const a=range(0,Math.PI*2),r=range(.055,.37);
    mesh(pebbleGeo,i%3?coals:stone[0],fireX+Math.cos(a)*r,fireGround+range(.48,.55),fireZ+Math.sin(a)*r,range(.055,.105),.046,range(.034,.092));
  }
  for(let i=0;i<4;i++) {
    const a=i*2.399,r=.29;
    beam(trim,[fireX+Math.cos(a)*r,fireGround+.49,fireZ+Math.sin(a)*r],
      [fireX-Math.cos(a)*.13,fireGround+.63,fireZ-Math.sin(a)*.14],.091);
  }
  const flames=[];
  for(const [color,count] of [[0xfc691f,6],[0xffa347,4]]) for(let i=0;i<count;i++){
    const flame=new T.Sprite(new T.SpriteMaterial({map:soft,color,blending:T.AdditiveBlending,opacity:.58,depthWrite:false,fog:false}));
    scene.add(flame);
    flames.push({flame, phase:range(0,7),height:range(.25,.59),width:range(.14,.29)});
  }
  const flameMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:{value:0}},
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 vUv;
      uniform float time;
      void main(){
        float y=vUv.y;
        float x=(vUv.x-.5)*2.;
        float lean=(sin(time*5.+y*5.)*.23+sin(time*9.-y*7.)*.14)*y;
        float width=(1.-y)*(.52+sin(y*10.-time*7.)*.20);
        float flame=1.-smoothstep(width*.35,width+.04,abs(x-lean));
        float alpha=flame*smoothstep(0.,.12,y)*(1.-smoothstep(.64,1.,y));
        vec3 color=mix(vec3(1.,.80,.32),vec3(1.,.24,.035),clamp(y*1.36+abs(x)*.37,0.,1.));
        gl_FragColor=vec4(color,alpha*.94);
        #include <colorspace_fragment>
      }
    `
  });
  const flameCore=new T.Mesh(new T.PlaneGeometry(.76,.91),flameMaterial);
  flameCore.position.set(fireX,fireGround+1.0,fireZ);
  scene.add(flameCore);
  const firelight=new T.PointLight(0xff8e43,37,7,2);
  firelight.position.set(fireX,fireGround+.95,fireZ);
  scene.add(firelight);

  const avatar=new T.Group();
  const body=new T.Group();
  scene.add(avatar);
  avatar.add(body);
  avatar.visible=false;
  const jacket=mat(0x485951), jacketEdge=mat(0x384b46), pants=mat(0x535b68);
  const leather=mat(0x49392e), cap=mat(0xb07a4c), skin=mat(0xc6906c);
  const pack=mat(0xa68856), straps=mat(0x584b38);
  const unitCapsule=new T.CapsuleGeometry(.5,.75,5,12);
  const avatarPart=(geo,material,x,y,z,sx,sy,sz,parent=body)=>mesh(geo,material,x,y,z,sx,sy,sz,parent);
  function joint(parent,x,y,z) {
    const item=new T.Group();
    item.position.set(x,y,z);
    parent.add(item);
    return item;
  }
  avatarPart(unitCapsule,jacket,0,1.25,0,.52,.415,.285);
  avatarPart(unitCapsule,pants,0,.955,.019,.45,.184,.288);
  avatarPart(unitCapsule,jacketEdge,0,1.48,0,.30,.098,.254);
  avatarPart(unitCapsule,skin,0,1.52,0,.15,.106,.151);
  avatarPart(pillow,skin,0,1.681,-.009,.137,.175,.137);
  avatarPart(pillow,skin,0,1.661,-.136,.037,.036,.039);
  for(const x of [-.127,.127]) avatarPart(pillow,skin,x,1.673,-.002,.04,.050,.027);
  avatarPart(pillow,cap,0,1.771,.012,.150,.106,.153);
  avatarPart(pillow,leather,0,1.727,-.006,.153,.018,.156);
  avatarPart(pillow,cap,0,1.736,-.114,.133,.022,.115);
  avatarPart(unitCapsule,pack,0,1.20,.202,.377,.305,.244);
  avatarPart(unitCapsule,cap,0,1.287,.295,.331,.165,.101);
  avatarPart(unitCapsule,leather,0,1.041,.300,.302,.094,.109);
  avatarPart(boxGeo,straps,0,1.231,.364,.067,.171,.014);
  avatarPart(boxGeo,brass,0,1.155,.378,.060,.033,.012);
  avatarPart(unitCapsule,brass,0,1.479,.225,.071,.045,.063);
  for(const x of [-.155,.155]){
    avatarPart(unitCapsule,straps,x,1.38,.035,.049,.118,.247);
    avatarPart(unitCapsule,straps,x,1.226,-.135,.048,.171,.035).rotation.z=x*.58;
  }
  const limbs=[];
  for(const side of [-1,1]){
    const hip=joint(body,side*.121,.93,.015);
    const knee=joint(hip,0,-.425,0);
    const shoulder=joint(body,side*.277,1.397,0);
    const elbow=joint(shoulder,0,-.254,0);
    avatarPart(unitCapsule,pants,0,-.185,0,.219,.276,.231,hip);
    avatarPart(unitCapsule,pants,0,-.178,0,.185,.232,.191,knee);
    avatarPart(unitCapsule,leather,0,-.382,-.051,.193,.103,.296,knee);
    avatarPart(boxGeo,black,0,-.437,-.06,.177,.040,.263,knee);
    avatarPart(unitCapsule,jacket,0,-.097,0,.178,.176,.175,shoulder);
    avatarPart(unitCapsule,jacketEdge,0,-.101,0,.152,.158,.155,elbow);
    avatarPart(pillow,skin,0,-.232,-.009,.061,.077,.059,elbow);
    shoulder.rotation.z=side*.13;
    limbs.push({side,hip,knee,shoulder,elbow});
  }
  const hazeTint=new T.Color();
  const haze=[];
  for(let i=0;i<33;i++){
    const material=new T.SpriteMaterial({map:soft,transparent:true,opacity:0,depthWrite:false,fog:false});
    const puff=new T.Sprite(material);
    const z=range(-48,14),x=range(-32,31), y=z>0?range(.38,.88):range(.63,2.6);
    puff.position.set(x,y,z);
    puff.scale.set(range(8,22),z>0?range(.65,1.65):range(2.6,5),1);
    scene.add(puff);
    haze.push({puff,x,phase:range(0,8),opacity:z>0?.014:.079});
  }
  const smoke=[];
  for(let i=0;i<11;i++){
    const puff=new T.Sprite(new T.SpriteMaterial({map:soft,color:0xbbb7a7,depthWrite:false,transparent:true,opacity:.1}));
    scene.add(puff);
    smoke.push(puff);
  }
  const glows=[];
  for(let i=0;i<37;i++){
    const puff=new T.Sprite(new T.SpriteMaterial({map:soft,color:0xffcf79,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
    const x=range(-10,10),z=range(-3,17);
    if(Math.abs(x)<4&&z<3) continue;
    puff.scale.setScalar(range(.065,.175));
    scene.add(puff);
    glows.push({puff,x,y:range(.35,2.3),z,phase:range(0,9)});
  }
  const presets={
    morning:{label:'清晨',time:'07:16',sky:0xb8cfca,sunlight:0xffe7b9,ambient:0xe3f0e6,fillTint:0xffefcf,fog:0xa4bdb3,sun:4.25,hemi:2.52,fill:1.35,density:.020,haze:.61,sparks:.16},
    dusk:{label:'暮光',time:'17:48',sky:0x8a9d90,sunlight:0xffc193,ambient:0xc4d9d0,fillTint:0xbfd3cd,fog:0x879b8c,sun:2.26,hemi:1.29,fill:.66,density:.024,haze:.78,sparks:.67},
    night:{label:'月夜',time:'22:08',sky:0x2a3e4b,sunlight:0xa0bfff,ambient:0x7e9bcc,fillTint:0xbfd3cd,fog:0x4c6376,sun:.60,hemi:.57,fill:.14,density:.032,haze:.54,sparks:1}
  };
  const mobile=matchMedia('(max-width: 680px)');
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const experience=$('#experience');
  const explore=$('#explore');
  const hint=$('#hint');
  const focus=new T.Vector3();
  const desiredFocus=new T.Vector3();
  const desiredCamera=new T.Vector3();
  const orbit=new T.Spherical();
  const visibleOrbit=new T.Spherical();
  const facing=new T.Vector3();
  const cameraAnchor=new T.Vector3();
  const chase=new T.Vector3();
  const motion=new T.Vector2();
  const player={x:start.x,z:start.z,y:land(start.x,start.z),yaw:0,pitch:0,heading:0,stride:0,pace:0};
  const movementKeys=new Map([
    ['KeyW','forward'],['ArrowUp','forward'],['KeyS','back'],['ArrowDown','back'],
    ['KeyA','left'],['ArrowLeft','left'],['KeyD','right'],['ArrowRight','right']
  ]);
  const heldKeys=new Set();
  const heldPointers=new Map();
  let mode='cinema', viewerInside=false, light='dusk', mist=true, pointer=null,tour=null,orbitActive=false;
  let doorAngle=0, previousShadow=0;
  const buttons=(selector)=>[...document.querySelectorAll(selector)];
  function setWeather(){
    const p=presets[light];
    $('#time').textContent=p.time;
    $('#weather').textContent=p.label+' · '+(mist?'林间有雾':'林间无雾');
  }
  function resetPlayer(){
    Object.assign(player,{x:start.x,z:start.z,y:land(start.x,start.z),yaw:0,pitch:0,heading:0,stride:0,pace:0});
  }
  function snapCamera(){
    camera.position.copy(desiredCamera);
    focus.copy(desiredFocus);
    camera.lookAt(focus);
  }
  function setView(inside){
    viewerInside=inside;
    experience.dataset.view=inside?'inside':'forest';
    $('#title').textContent=inside?'屋里的暖光':'杉林小屋';
    $('#description').textContent=inside?'松木、亚麻和还亮着的灯。':'沿着溪岸，走进林深处的暖光。';
    explore.textContent=inside?'返回林间':'走进小屋';
  }
  function homeCamera(){
    orbitActive=false;
    desiredCamera.set(mobile.matches? .77 : -.35,mobile.matches?3.08:2.64,mobile.matches?23.45:19.8);
    desiredFocus.set(.27,mobile.matches?2.71:2.48,.28);
    orbit.setFromVector3(desiredCamera.clone().sub(desiredFocus));
    setView(false);
  }
  function clearMovement(){
    heldKeys.clear();
    heldPointers.clear();
    buttons('[data-move][data-active]').forEach(button=>delete button.dataset.active);
  }
  function setMode(next){
    const changed=mode!==next;
    mode=next;
    tour=null;
    orbitActive=false;
    clearMovement();
    experience.dataset.mode=mode;
    buttons('button[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
    $('.roam-tools').hidden=mode==='cinema';
    avatar.visible=mode==='third';
    hint.textContent=mode==='cinema'?'拖动 360° 环绕 · 滚轮缩放':'WASD 或方向键移动 · 拖动转向 · R 回到起点';
    if(mode==='cinema'){
      homeCamera();
    } else {
      setView(false);
      measureRoamCamera();
    }
    if(changed || reduceMotion.matches) snapCamera();
    sun.shadow.needsUpdate=true;
  }
  function animateTour(){
    if(mode!=='cinema') return;
    if(tour || viewerInside){
      tour=null;
      homeCamera();
      if(reduceMotion.matches) snapCamera();
      return;
    }
    if(orbitActive && (desiredCamera.z<8.5 || Math.abs(desiredCamera.x)>desiredCamera.z*.75 || desiredCamera.y>8)){
      homeCamera();
      snapCamera();
    }
    orbitActive=false;
    const points=[
      desiredCamera.clone(),new T.Vector3(doorX,2.31,7.4),
      new T.Vector3(doorX,2.09,3.49),new T.Vector3(doorX,2.12,1.12),
      new T.Vector3(.47,2.10,.56)
    ];
    const targets=[
      desiredFocus.clone(),new T.Vector3(.60,2.05,1.47),
      new T.Vector3(doorX,1.98,.39),new T.Vector3(-.10,1.55,-2.53),
      new T.Vector3(-.73,1.31,-2.36)
    ];
    if(reduceMotion.matches){
      desiredCamera.copy(points.at(-1));
      desiredFocus.copy(targets.at(-1));
      setView(true);
      snapCamera();
      return;
    }
    tour={time:0,length:9,path:new T.CatmullRomCurve3(points),look:new T.CatmullRomCurve3(targets)};
    explore.textContent='取消运镜';
  }
  function updateTour(dt){
    if(!tour) return;
    tour.time+=dt;
    const t=Math.min(1,tour.time/tour.length);
    const f=t*t*(3-2*t);
    tour.path.getPointAt(f,desiredCamera);
    tour.look.getPoint(f,desiredFocus);
    if(t===1){
      tour=null;
      setView(true);
    }
  }
  function measureRoamCamera(){
    const cosine=Math.cos(player.pitch);
    facing.set(Math.sin(player.yaw)*cosine,Math.sin(player.pitch),-Math.cos(player.yaw)*cosine);
    const isFirst=mode==='first';
    const bob=reduceMotion.matches?0:Math.sin(player.stride*2)*player.pace*(isFirst?.018:.012);
    cameraAnchor.set(player.x,player.y+(isFirst?1.66:1.53)+bob,player.z);
    if(isFirst){
      desiredCamera.copy(cameraAnchor);
      desiredFocus.copy(desiredCamera).addScaledVector(facing,4);
      return;
    }
    const indoor=player.z<doorZ&&player.z>-3.8&&Math.abs(player.x)<3.7;
    chase.copy(cameraAnchor).addScaledVector(facing,indoor?-2.75:-3.65);
    chase.x-=Math.cos(player.yaw)*.27;
    chase.z-=Math.sin(player.yaw)*.27;
    chase.y+=indoor?.57:.80;
    chase.y=Math.max(chase.y,land(chase.x,chase.z)+1.38);
    desiredCamera.copy(cameraAnchor);
    const doorOpen=Math.abs(doorAngle)>1.08;
    for(let i=1;i<=28;i++){
      const t=i/28;
      desiredCamera.lerpVectors(cameraAnchor,chase,t);
      if(!cameraOpen(desiredCamera.x,desiredCamera.y,desiredCamera.z,doorOpen)){
        desiredCamera.lerpVectors(cameraAnchor,chase,Math.max(0,t-.064));
        break;
      }
    }
    desiredFocus.copy(cameraAnchor).addScaledVector(facing,.78);
  }
  function updateAvatar(dt){
    const headingDelta=Math.atan2(Math.sin(player.yaw-player.heading),Math.cos(player.yaw-player.heading));
    player.heading+=headingDelta*(1-Math.exp(-dt*14));
    avatar.position.set(player.x,player.y,player.z);
    avatar.rotation.y=-player.heading;
    body.position.y=(reduceMotion.matches?0:Math.sin(player.stride*2)*.027*player.pace);
    body.rotation.z=Math.sin(player.stride)*.030*player.pace;
    for(const {side,hip,knee,shoulder,elbow} of limbs){
      const step=Math.sin(player.stride+(side===1?0:Math.PI));
      hip.rotation.x=step*.47*player.pace;
      knee.rotation.x=Math.max(-step,0)*.69*player.pace;
      shoulder.rotation.x=-step*.32*player.pace-.04;
      elbow.rotation.x=-.12-Math.max(step,0)*.26*player.pace;
    }
  }
  function updatePlayer(dt){
    const directions=new Set([...heldKeys].map(key=>movementKeys.get(key)));
    heldPointers.forEach(direction=>directions.add(direction));
    motion.set(Number(directions.has('right'))-Number(directions.has('left')),
      Number(directions.has('forward'))-Number(directions.has('back')));
    const oldX=player.x,oldZ=player.z;
    if(motion.lengthSq()>0){
      const walkingInside=player.z<doorZ+.15&&player.z>-3.8&&Math.abs(player.x)<3.8;
      motion.normalize().multiplyScalar((walkingInside?1.65:2.47)*dt);
      const dx=Math.cos(player.yaw)*motion.x+Math.sin(player.yaw)*motion.y;
      const dz=Math.sin(player.yaw)*motion.x-Math.cos(player.yaw)*motion.y;
      const open=Math.abs(doorAngle)>1.08;
      if(positionOpen(player.x+dx,player.z,land,treeColliders,open)) player.x+=dx;
      if(positionOpen(player.x,player.z+dz,land,treeColliders,open)) player.z+=dz;
    }
    const travelled=Math.hypot(player.x-oldX,player.z-oldZ);
    player.stride=(player.stride+travelled*5.35)%(Math.PI*2);
    player.pace=T.MathUtils.lerp(player.pace,travelled>.001?1:0,1-Math.exp(-dt*13));
    player.y=T.MathUtils.lerp(player.y,floorAt(player.x,player.z,land),1-Math.exp(-dt*13));
    measureRoamCamera();
    updateAvatar(dt);
  }

  homeCamera();
  snapCamera();
  setWeather();
  mobile.addEventListener('change',()=>{if(mode==='cinema'&&!tour&&!viewerInside) homeCamera();});
  buttons('button[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
  buttons('button[data-light]').forEach(b=>b.onclick=()=>{
    light=b.dataset.light;
    buttons('button[data-light]').forEach(other=>other.setAttribute('aria-pressed',other===b));
    setWeather();
  });
  $('#mist').onclick=()=>{
    mist=!mist;
    $('#mist').setAttribute('aria-pressed',mist);
    setWeather();
  };
  explore.onclick=animateTour;
  function reset(){
    resetPlayer();
    setMode(mode);
    if(mode!=='cinema') snapCamera();
  }
  $('#reset').onclick=reset;
  $('#full').onclick=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await experience.requestFullscreen();
    } catch {
      showStatus('当前浏览器无法切换全屏。');
    }
  };
  let statusTimer;
  function showStatus(message){
    const status=$('#status');
    status.hidden=false;
    status.textContent=message;
    clearTimeout(statusTimer);
    statusTimer=setTimeout(()=>{status.hidden=true;},2700);
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.code==='KeyR' && !e.repeat) reset();
    if(mode==='cinema'||!movementKeys.has(e.code)) return;
    e.preventDefault();
    heldKeys.add(e.code);
  });
  window.addEventListener('keyup',e=>heldKeys.delete(e.code));
  window.addEventListener('blur',clearMovement);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) clearMovement();});
  buttons('[data-move]').forEach(button=>{
    button.addEventListener('pointerdown',e=>{
      if(e.button!==0) return;
      button.setPointerCapture(e.pointerId);
      button.dataset.active='';
      heldPointers.set(e.pointerId,button.dataset.move);
    });
    button.addEventListener('lostpointercapture',e=>{
      heldPointers.delete(e.pointerId);
      if(![...heldPointers.values()].includes(button.dataset.move)) delete button.dataset.active;
    });
  });
  world.addEventListener('pointerdown',e=>{
    if(e.button!==0 || pointer) return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
    world.setPointerCapture(e.pointerId);
  });
  world.addEventListener('lostpointercapture',()=>{pointer=null;});
  world.addEventListener('pointermove',e=>{
    if(pointer?.id!==e.pointerId) return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    pointer.x=e.clientX; pointer.y=e.clientY;
    if(mode!=='cinema'){
      player.yaw=(player.yaw-dx*.0042)%(Math.PI*2);
      player.pitch=T.MathUtils.clamp(player.pitch-dy*.0042,-.93,.85);
      return;
    }
    if(tour) return;
    if(viewerInside){
      const gaze=new T.Spherical().setFromVector3(facing.copy(desiredFocus).sub(desiredCamera));
      gaze.theta-=dx*.004;
      gaze.phi=T.MathUtils.clamp(gaze.phi-dy*.004,.55,2.55);
      desiredFocus.copy(desiredCamera).add(facing.setFromSpherical(gaze));
      return;
    }
    startOrbit();
    orbit.theta-=dx*.0042;
    orbit.phi=T.MathUtils.clamp(orbit.phi-dy*.0037,.31,1.64);
  });
  function startOrbit(){
    if(orbitActive) return;
    orbitActive=true;
    visibleOrbit.copy(orbit);
  }
  function updateOrbit(blend){
    visibleOrbit.theta=T.MathUtils.lerp(visibleOrbit.theta,orbit.theta,blend);
    visibleOrbit.phi=T.MathUtils.lerp(visibleOrbit.phi,orbit.phi,blend);
    visibleOrbit.radius=T.MathUtils.lerp(visibleOrbit.radius,orbit.radius,blend);
    desiredCamera.setFromSpherical(visibleOrbit).add(desiredFocus);
    let clearance=0;
    for(const [x,z,radius] of treeColliders){
      const distance=Math.hypot(desiredCamera.x-x,desiredCamera.z-z);
      if(distance>radius+.85) continue;
      const influence=1-T.MathUtils.smoothstep(distance,radius*.55,radius+.85);
      clearance=Math.max(clearance,influence*(radius+.42));
    }
    if(clearance){
      const length=Math.hypot(desiredCamera.x-desiredFocus.x,desiredCamera.z-desiredFocus.z);
      const scale=Math.max(.70,1-clearance/Math.max(2,length));
      desiredCamera.x=desiredFocus.x+(desiredCamera.x-desiredFocus.x)*scale;
      desiredCamera.z=desiredFocus.z+(desiredCamera.z-desiredFocus.z)*scale;
    }
    desiredCamera.y=Math.max(desiredCamera.y,land(desiredCamera.x,desiredCamera.z)+1.42,1.45);
  }
  world.addEventListener('wheel',e=>{
    if(mode!=='cinema'||tour||viewerInside) return;
    e.preventDefault();
    startOrbit();
    orbit.radius=T.MathUtils.clamp(orbit.radius*Math.exp(e.deltaY*.00075),7.2,32);
  },{passive:false});
  const qualityLevels=[1,.91,.82];
  let qualityIndex=0,screenWidth=1,screenHeight=1,fullPixelRatio=1;
  let smoothedFrame=16.7,slowFrames=0,stillSince=0;
  function applyResolution(){
    renderer.setDrawingBufferSize(screenWidth,screenHeight,fullPixelRatio*qualityLevels[qualityIndex]);
  }
  function adaptResolution(frameMs,now,moving){
    if(!moving){
      if(!stillSince) stillSince=now;
      slowFrames=0;
      if(qualityIndex>0&&now-stillSince>=240){
        qualityIndex=0;
        applyResolution();
      }
      return;
    }
    stillSince=0;
    if(frameMs>160) return;
    smoothedFrame+=.075*(frameMs-smoothedFrame);
    slowFrames=smoothedFrame>27?slowFrames+1:0;
    if(slowFrames<18||qualityIndex===qualityLevels.length-1) return;
    qualityIndex++;
    slowFrames=0;
    applyResolution();
  }
  function resize(){
    screenWidth=Math.max(1,world.clientWidth);
    screenHeight=Math.max(1,world.clientHeight);
    camera.aspect=screenWidth/screenHeight;
    camera.fov=camera.aspect<.8?53:43;
    camera.updateProjectionMatrix();
    fullPixelRatio=Math.min(Math.max(devicePixelRatio,1.36),2,Math.sqrt(3_600_000/(screenWidth*screenHeight)));
    applyResolution();
    water.resize(screenWidth,screenHeight,fullPixelRatio);
  }
  new ResizeObserver(resize).observe(world);
  resize();

  const desiredColor=new T.Color();
  const mixColor=(current,hex,amount)=>current.lerp(desiredColor.setHex(hex),amount);
  let previous=0, elapsed=0;
  function frame(now){
    const frameMs=previous?now-previous:16.7;
    const dt=Math.min(.10,frameMs*.001);
    previous=now;
    const orbitMoving=orbitActive&&(Math.abs(orbit.theta-visibleOrbit.theta)>.002||
      Math.abs(orbit.phi-visibleOrbit.phi)>.002||Math.abs(orbit.radius-visibleOrbit.radius)>.028);
    const moving=Boolean(pointer||tour||heldKeys.size||heldPointers.size||orbitMoving||
      (!orbitActive&&camera.position.distanceToSquared(desiredCamera)>.005));
    adaptResolution(frameMs,now,moving);
    if(!reduceMotion.matches) elapsed+=dt;
    updateTour(dt);
    const roam=mode!=='cinema';
    const doorPosition=roam?player:camera.position;
    const doorIsNear=Math.abs(doorPosition.x-doorX)<1.14 && Math.abs(doorPosition.z-doorZ)<1.63;
    const nextAngle=doorIsNear?-Math.PI*.53:0;
    const previousAngle=doorAngle;
    doorAngle=T.MathUtils.lerp(doorAngle,nextAngle,1-Math.exp(-dt*6.8));
    doorPivot.rotation.y=doorAngle;
    if(roam) updatePlayer(dt);
    if((Math.abs(previousAngle-doorAngle)>.002||(mode==='third'&&player.pace>.035))&&now-previousShadow>120){
      previousShadow=now;
      sun.shadow.needsUpdate=true;
    }
    const amount=reduceMotion.matches?1:1-Math.exp(-dt*(roam?19:5));
    const p=presets[light];
    if(orbitActive){
      updateOrbit(reduceMotion.matches?1:1-Math.exp(-dt*19));
      camera.position.copy(desiredCamera);
    } else {
      camera.position.lerp(desiredCamera,amount);
    }
    if(roam && !cameraOpen(camera.position.x,camera.position.y,camera.position.z,Math.abs(doorAngle)>1.08)){
      camera.position.copy(desiredCamera);
    }
    focus.lerp(desiredFocus,amount);
    camera.lookAt(focus);
    const fov=mode==='third'?(camera.aspect<.8?61:51):mode==='first'?(camera.aspect<.8?58:49):(camera.aspect<.8?53:43);
    if(Math.abs(camera.fov-fov)>.02){
      camera.fov=T.MathUtils.lerp(camera.fov,fov,amount);
      camera.updateProjectionMatrix();
    }
    const blend=Math.min(1,dt*2.6);
    mixColor(scene.background,p.sky,blend);
    mixColor(scene.fog.color,p.fog,blend);
    mixColor(sun.color,p.sunlight,blend);
    mixColor(hemi.color,p.ambient,blend);
    mixColor(fill.color,p.fillTint,blend);
    mixColor(hazeTint,p.fog,blend);
    sun.intensity=T.MathUtils.lerp(sun.intensity,p.sun,blend);
    hemi.intensity=T.MathUtils.lerp(hemi.intensity,p.hemi,blend);
    fill.intensity=T.MathUtils.lerp(fill.intensity,p.fill,blend);
    scene.fog.density=T.MathUtils.lerp(scene.fog.density,mist?p.density:.009,blend);
    lantern.intensity=9+1.3*Math.sin(elapsed*3.4)+.63*Math.sin(elapsed*6.3);
    firelight.intensity=32+6*Math.sin(elapsed*10.4)+4*Math.cos(elapsed*18.3);
    flameCore.quaternion.copy(camera.quaternion);
    flameCore.scale.y=.94+Math.sin(elapsed*9.2)*.12;
    flameMaterial.uniforms.time.value=elapsed;
    for(const {flame,phase,height,width} of flames){
      const t=(elapsed*(1.08+height)+phase)%1;
      flame.position.set(fireX+Math.sin(phase+elapsed*6)*.16*(1-t)+t*.065,
        fireGround+.54+t*height,fireZ+Math.cos(phase+elapsed*5)*.13*(1-t));
      flame.scale.set(width*(1-.53*t),height*(.82+.25*t),1);
      flame.material.opacity=.58*(1-t)**.55;
    }
    canopyTime.value=elapsed;
    for(const {puff,x,phase,opacity} of haze){
      puff.material.opacity=T.MathUtils.lerp(puff.material.opacity,mist?p.haze*opacity:0,blend);
      puff.material.color.copy(hazeTint);
      puff.position.x=x+Math.sin(elapsed*.16+phase)*2.15;
    }
    smoke.forEach((puff,i)=>{
      const t=(elapsed*.19+i/smoke.length)%1;
      puff.position.set(2.2+2.8*t,6.27+2.8*t,-1.97+.48*t+Math.sin(t*7)*.18);
      puff.scale.setScalar(.17+1.53*t);
      puff.material.opacity=(1-t)*.17;
    });
    for(const {puff,x,y,z,phase} of glows){
      puff.position.set(x+Math.sin(elapsed*.91+phase)*.55,y+Math.cos(elapsed*.76+phase)*.27,z+Math.cos(elapsed*.69+phase)*.38);
      puff.material.opacity=p.sparks*Math.max(0,Math.sin(elapsed*1.47+phase))**2;
    }
    water.prepareFrame(now,Math.abs(sun.intensity-p.sun)>.045||Math.abs(previousAngle-doorAngle)>.005);
    renderer.render(scene,camera);
  }
  scene.background.setHex(presets.dusk.sky);
  sun.shadow.needsUpdate=true;
  try{
    frame(performance.now());
    $('#status').hidden=true;
    renderer.setAnimationLoop(frame);
  } catch(error){
    $('#status').textContent='场景加载失败，请刷新后重试。';
    console.error(error);
  }
}
