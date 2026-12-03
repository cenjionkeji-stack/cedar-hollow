import * as T from './vendor/three.module.js';

function canvasTexture(canvas, anisotropy, srgb=true) {
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
  texture.anisotropy=anisotropy;
  return texture;
}

export function barkTextures(random, anisotropy) {
  const w=768,h=1024;
  const color=document.createElement('canvas');
  const relief=document.createElement('canvas');
  color.width=relief.width=w;
  color.height=relief.height=h;
  const ctx=color.getContext('2d'),rc=relief.getContext('2d');
  const image=ctx.createImageData(w,h), bump=rc.createImageData(w,h);
  for(let y=0;y<h;y++){
    const v=y/h;
    const bottom=Math.max(0,1-(1-v)*4.5);
    for(let x=0;x<w;x++){
      const u=x/w;
      const bend=u+.009*Math.sin(v*25+u*31)+.004*Math.sin(v*59-u*28);
      const plates=(1+Math.sin(bend*190+Math.sin(v*12+x*.019)*1.14))*.5;
      const splits=(1+Math.sin(bend*411+1.61*Math.sin(v*31+u*19)))*.5;
      const crack=Math.pow(plates,17)*36+Math.pow(splits,14)*23;
      const fiber=Math.sin(bend*1490+v*11)*5.4+Math.sin(bend*2380+v*28)*3.2;
      const knotX=(u-.33+Math.sin(v*23)*.013)*12, knotY=(v-.46)*20;
      const knot=Math.exp(-knotX*knotX-knotY*knotY)*Math.sin(Math.hypot(knotX,knotY)*15)*17;
      const patch=Math.sin(u*42+v*19)*Math.sin(v*49-u*36);
      const grain=fiber+patch*8+knot-crack+(random()-.5)*10;
      const moss=bottom*Math.pow(Math.max(0,.75+patch*.42+Math.sin(v*94+x*.033)*.25),2);
      const lichen=Math.max(0,patch+.14*Math.sin(v*204-u*71)+.14*Math.sin(u*157+v*219)-.61);
      const i=(y*w+x)*4;
      image.data[i]=107+grain-moss*14+lichen*33;
      image.data[i+1]=85+grain+moss*14+lichen*47;
      image.data[i+2]=62+grain*.81+moss*3+lichen*42;
      image.data[i+3]=255;
      bump.data[i]=bump.data[i+1]=bump.data[i+2]=175+grain*2.15;
      bump.data[i+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  rc.putImageData(bump,0,0);
  return {map:canvasTexture(color,anisotropy),bumpMap:canvasTexture(relief,anisotropy,false)};
}

export function trunkGeometry(detailed=true) {
  const geo=new T.CylinderGeometry(.21,1,1,detailed?21:12,detailed?19:7,false);
  const positions=geo.attributes.position;
  const uv=geo.attributes.uv;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const t=y+.5,a=Math.atan2(z,x);
    const twist=a+t*1.6;
    const flare=1+Math.pow(Math.max(0,1-t*4.3),2.9)*(.29+.12*Math.sin(twist*5.));
    const rib=1+.062*Math.sin(twist*8+.3)+.055*Math.sin(twist*5-1.98)+.027*Math.cos(twist*11.2);
    positions.setXYZ(i,x*flare*rib+Math.sin(t*3.1)*.095,y,z*flare*rib+Math.sin(t*4.5)*t*.10);
    uv.setY(i,Math.pow(uv.getY(i),.67));
  }
  geo.computeVertexNormals();
  return geo;
}

export function leafTexture(random, anisotropy) {
  const w=256,h=512,canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  const ctx=canvas.getContext('2d');
  const image=ctx.createImageData(w,h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const u=x/w,v=1-y/h;
    const veins=Math.sin(24*v+u*17+Math.sin(v*18)*.72)*2.5;
    const cells=Math.sin(x*.47+y*.29)*Math.sin(y*.63-x*.42)*2.1+(random()-.5)*6;
    const shade=18*Math.sin(v*2.75)-24*Math.abs(u-.49)+veins+cells;
    const i=(y*w+x)*4;
    image.data[i]=159+shade;
    image.data[i+1]=186+shade*1.04;
    image.data[i+2]=105+shade*.83;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  ctx.lineCap='round';
  for(let i=0;i<13;i++) {
    const y=h-26-i*31;
    for(const sign of [-1,1]){
      ctx.strokeStyle=i%4===0?'#dee1a665':'#cfdd8579';
      ctx.lineWidth=i%4===0?1.5:1.05;
      ctx.beginPath();
      ctx.moveTo(w*.5,y);
      ctx.quadraticCurveTo(w*(.5+sign*.23),y-7,w*(.5+sign*.48),y-39);
      ctx.stroke();
      for(let j=1;j<4;j++){
        const px=w*.5+sign*j*23,py=y-j*7;
        ctx.lineWidth=.64;
        ctx.strokeStyle='#e7edaf4a';
        ctx.beginPath();
        ctx.moveTo(px,py);
        ctx.quadraticCurveTo(px+sign*15,py-8,px+sign*19,py-21);
        ctx.stroke();
      }
    }
  }
  const vein=ctx.createLinearGradient(w*.5-3,0,w*.5+3,0);
  vein.addColorStop(0,'#c1ca7e9c');
  vein.addColorStop(.43,'#dfdf9ac9');
  vein.addColorStop(1,'#8ba0528c');
  ctx.fillStyle=vein;
  ctx.beginPath();
  ctx.moveTo(w*.5-3,h);
  ctx.quadraticCurveTo(w*.5-1,80,w*.5,0);
  ctx.quadraticCurveTo(w*.5+3,85,w*.5+4,h);
  ctx.fill();
  for(let i=0;i<42;i++) {
    const radius=.2+random()*1.3;
    ctx.beginPath();
    ctx.arc(random()*w,random()*h,radius,0,Math.PI*2);
    ctx.fillStyle=i%4===0?'#59453479':'#4b5b333c';
    ctx.fill();
  }
  return canvasTexture(canvas,anisotropy);
}

export function stoneTexture(random,anisotropy) {
  const canvas=document.createElement('canvas');
  const side=512;
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(side,side);
  for(let y=0;y<side;y++) for(let x=0;x<side;x++){
    const strata=Math.sin(y*.045+x*.021+Math.sin(x*.028)*1.8+Math.cos(y*.023)*.85);
    const fissure=Math.pow(Math.max(0,strata),12)*14;
    const cloud=Math.sin(x*.091+y*.037)*Math.cos(y*.072-x*.031)*10;
    const grit=(random()-.5)*31+Math.sin(y*.39-x*.68)*Math.sin(x*.55+y*.41)*5;
    const i=(y*side+x)*4;
    image.data[i]=198+cloud+grit-fissure;
    image.data[i+1]=198+cloud+grit-fissure;
    image.data[i+2]=190+cloud+grit-fissure;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  return canvasTexture(canvas,anisotropy);
}

export function leafSprig(random, detail) {
  const verts=[],uvs=[],indices=[],colors=[];
  const steps=detail?5:2;
  const leafCount=detail?15:12;
  for(let leaf=0;leaf<leafCount;leaf++){
    const twig=leaf%3;
    const node=Math.floor(leaf/3)+.42;
    const angle=twig*2.094+(leaf%2===0?.75:-.75)+(random()-.5)*.55;
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const nodeDistance=node/(leafCount/3)*.92;
    const x=Math.cos(twig*2.094)*nodeDistance+(random()-.5)*.22;
    const z=Math.sin(twig*2.094)*nodeDistance+(random()-.5)*.22;
    const y=(random()-.5)*.58+(1-nodeDistance)*.14;
    const length=.26+random()*.32,width=length*(.20+random()*.12);
    const droop=(random()-.60)*.34, shade=.67+random()*.32;
    const base=verts.length/3;
    for(let step=0;step<=steps;step++){
      const t=step/steps;
      const profile=Math.max(.008,Math.pow(Math.sin(t*Math.PI),.84))*width;
      for(let i=-1;i<=1;i++){
        const edge=profile*i*(1+.07*Math.sin(leaf+t*10));
        const curl=Math.abs(i)*profile*.25;
        verts.push(x+dx*t*length-dz*edge,y+Math.sin(t*Math.PI)*.05+t*t*droop-curl,z+dz*t*length+dx*edge);
        uvs.push(i*.5+.5,t);
        const brightness=shade*(i===0?1:.94);
        colors.push(brightness,brightness,brightness*.97);
      }
    }
    for(let step=0;step<steps;step++) for(let i=0;i<2;i++){
      const j=base+step*3+i;
      indices.push(j,j+4,j+3,j,j+1,j+4);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function simplifySprig(geometry,sections) {
  const shape=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(geometry.attributes)) shape.setAttribute(name,attribute);
  const stride=(sections+1)*3, middle=Math.round(sections*.5)*3;
  const indices=[];
  for(let start=0;start<geometry.attributes.position.count;start+=stride){
    const base=start+1, left=start+middle, ridge=left+1, right=left+2, tip=start+sections*3+1;
    indices.push(base,ridge,left,base,right,ridge,left,ridge,tip,ridge,right,tip);
  }
  shape.setIndex(indices);
  return shape;
}
