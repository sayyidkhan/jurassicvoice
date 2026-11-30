import {RAGE} from '../dist/core.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {siteUnlocked} from '../dist/campaign.js';
import {Sky} from 'three/addons/objects/Sky.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const S=.06, WORLD=2400*S, UP=new THREE.Vector3(0,1,0), CHASE_PITCH=.42;
const blockSize=18, lampX=5.25, lampZ=7, lampArm=.82, lampHeight=5.21;
const boxGeo=new THREE.BoxGeometry(1,1,1), sphereGeo=new THREE.SphereGeometry(1,14,10);
const wheelGeo=new THREE.CylinderGeometry(.27,.27,.17,12);
function mesh(geometry,material,parent,x=0,y=0,z=0,sx=1,sy=sx,sz=sx){
  const o=new THREE.Mesh(geometry,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
}
function box(parent,material,x,y,z,w,h,d){return mesh(boxGeo,material,parent,x,y,z,w,h,d);}
function cylinderBetween(parent,a,b,radius,material,segments=7){
  const delta=b.clone().sub(a);const o=mesh(new THREE.CylinderGeometry(radius,radius,delta.length(),segments),material,parent);
  o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(UP,delta.normalize());return o;
}
function texture(size,draw,repeat=1){
  const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);return t;
}
function random(seed){let n=seed;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function batchStatic(group){
  group.updateMatrixWorld(true);
  const inverse=group.matrixWorld.clone().invert(),batches=new Map(),original=[];
  group.traverse(o=>{
    if(!o.isMesh||Array.isArray(o.material))return;
    const m=o.material,key=[m.type,m.color?.getHex(),m.emissive?.getHex(),m.emissiveIntensity,m.roughness,m.metalness,m.map?.uuid,m.vertexColors,m.side,m.transparent,m.opacity].join('|');
    if(!batches.has(key))batches.set(key,{material:m,geometries:[]});
    const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    for(const name of Object.keys(geo.attributes))if(!['position','normal','uv','color'].includes(name))geo.deleteAttribute(name);
    if(!geo.attributes.uv)geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
    geo.clearGroups();batches.get(key).geometries.push(geo);original.push(o);
  });
  for(const o of original)o.removeFromParent();
  for(const {material,geometries}of batches.values()){
    const geometry=mergeGeometries(geometries);if(geometry)mesh(geometry,material,group);
    for(const geo of geometries)geo.dispose();
  }
}
function textSign(text,color='#d9f4c4',background='#132b27',width=4,height=.65){
  const c=document.createElement('canvas');c.width=512;c.height=96;const ctx=c.getContext('2d');
  ctx.fillStyle=background;ctx.fillRect(0,0,512,96);ctx.strokeStyle=color;ctx.lineWidth=3;ctx.strokeRect(6,6,500,84);
  ctx.font='600 34px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(text,256,49,475);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  const o=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide}));return o;
}

export function createCityRenderer(canvas){
  let renderer;
  try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}
  catch{const loading=document.querySelector('#worldLoading');loading.textContent='3D graphics are unavailable. Enable hardware acceleration or try Chrome.';loading.classList.add('error');document.querySelector('#start').disabled=true;return {render(){},ready:Promise.resolve(),getYaw:()=>Math.PI/4,getMode:()=>'STREET',rotate(){},zoom(){},toggleCamera:()=>'STREET',resetCamera(){},kick(){},project:()=>({x:0,y:0,visible:false})};}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.84;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#b1a6a0');scene.fog=new THREE.FogExp2('#b5a8a0',.008);
  const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.15,650);
  const hemi=new THREE.HemisphereLight('#b4cde1','#655240',1.3);scene.add(hemi);
  const fill=new THREE.DirectionalLight('#c4dbef',.65);scene.add(fill,fill.target);
  const sun=new THREE.DirectionalLight('#ffc48d',2.5);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:1,far:150});sun.shadow.bias=-.0003;sun.shadow.normalBias=.06;scene.add(sun,sun.target);
  const sky=new Sky();sky.scale.setScalar(400);scene.add(sky);
  const uniforms=sky.material.uniforms;uniforms.turbidity.value=7;uniforms.rayleigh.value=1.6;uniforms.mieCoefficient.value=.005;uniforms.mieDirectionalG.value=.8;
  const sunDirection=uniforms.sunPosition.value;
  sunDirection.set(-30,24,-32).normalize();
  const pmrem=new THREE.PMREMGenerator(renderer);const envScene=new THREE.Scene();envScene.add(sky.clone());
  const environment=pmrem.fromScene(envScene,.04);scene.environment=environment.texture;scene.environmentIntensity=.3;pmrem.dispose();
  const lighting=[
    {height:24,key:'#ffce9c',power:2.55,sky:'#ccdded',ground:'#8a725e',ambient:1.35,fog:'#c8b9ac',density:.0075,reflection:.32,lamps:0},
    {height:3,key:'#ffac75',power:1.5,sky:'#c4cbe8',ground:'#736473',ambient:1.08,fog:'#b9a2a8',density:.009,reflection:.20,lamps:.36},
    {height:-13,key:'#a4c1f1',power:0,sky:'#94abd7',ground:'#665e66',ambient:.86,fog:'#435471',density:.012,reflection:.08,lamps:1}
  ];
  for(const preset of lighting)for(const key of ['key','sky','ground','fog'])preset[key]=new THREE.Color(preset[key]);
  const streetGlow={value:0};

  // The street grid has one downlight per block. Evaluate the nearest fixture
  // in the material so pavement, pedestrians and dinosaurs share its light.
  function lightStreets(material){
    material.onBeforeCompile=shader=>{
      shader.uniforms.streetGlow=streetGlow;
      shader.vertexShader='varying vec3 vStreetPosition;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvStreetPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader='varying vec3 vStreetPosition;\nuniform float streetGlow;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        if (streetGlow > 0.0) {
          vec2 origin = vec2(${lampX-lampArm}, ${lampZ.toFixed(1)});
          vec2 block = clamp(floor((vStreetPosition.xz-origin)/${blockSize.toFixed(1)} + 0.5), 0.0, 7.0);
          vec2 dxz = block * ${blockSize.toFixed(1)} + origin - vStreetPosition.xz;
          vec3 toLamp = vec3(dxz.x, ${lampHeight}-vStreetPosition.y, dxz.y);
          float pool = 1.0 - smoothstep(0.0, 7.0, length(dxz));
          float below = smoothstep(0.0, 1.0, toLamp.y);
          if (block != vec2(3.0) && pool * below > 0.0) {
            vec3 incident = normalize(mat3(viewMatrix) * toLamp);
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.56, 0.24)
              * max(dot(normal, incident), 0.0) * pool * below * streetGlow;
          }
        }`);
    };
    return material;
  }
  function mat(color,roughness=.8,extra={}){return lightStreets(new THREE.MeshStandardMaterial({color,roughness,...extra}));}
  const lampBulb=mat('#e4d4b9',.35,{emissive:'#ffcc88',emissiveIntensity:0});
  const windowPane=texture(64,(ctx,n)=>{
    const shade=ctx.createLinearGradient(0,0,0,n);
    shade.addColorStop(0,'#fff3d6');shade.addColorStop(.6,'#dfbe94');shade.addColorStop(1,'#927c6a');
    ctx.fillStyle=shade;ctx.fillRect(0,0,n,n);
    ctx.fillStyle='#4d4843';ctx.fillRect(29,0,3,n);ctx.fillRect(0,14,n,2);
  });
  const warmWindow=mat('#9b8676',.28,{map:windowPane,emissiveMap:windowPane,emissive:'#ffc180',emissiveIntensity:0});
  let menuSeconds=0,lastLighting=-1;
  function updateLighting(level){
    if(level===lastLighting)return;
    lastLighting=level;
    const segment=Math.min(1,Math.floor(level)),a=lighting[segment],b=lighting[segment+1],t=level-segment;
    const blend=key=>THREE.MathUtils.lerp(a[key],b[key],t);
    sunDirection.set(-30,blend('height'),-32).normalize();
    sun.color.lerpColors(a.key,b.key,t);sun.intensity=blend('power')*THREE.MathUtils.smoothstep(sunDirection.y,0,.065);
    hemi.color.lerpColors(a.sky,b.sky,t);hemi.groundColor.lerpColors(a.ground,b.ground,t);hemi.intensity=blend('ambient');
    scene.fog.color.lerpColors(a.fog,b.fog,t);scene.fog.density=blend('density');scene.background.copy(scene.fog.color);
    scene.environmentIntensity=blend('reflection');
    streetGlow.value=blend('lamps');
    fill.intensity=.65+streetGlow.value*.38;
    lampBulb.emissiveIntensity=.12+streetGlow.value*3;
    warmWindow.emissiveIntensity=.04+streetGlow.value*1.4;
  }
  const rand=random(808);
  const pavement=texture(256,(ctx,n)=>{ctx.fillStyle='#99958d';ctx.fillRect(0,0,n,n);for(let i=0;i<6000;i++){ctx.fillStyle=rand()>.5?'#ada99f':'#898780';ctx.fillRect(rand()*n,rand()*n,1,1);}ctx.strokeStyle='#706e68';ctx.strokeRect(0,0,n,n);ctx.beginPath();ctx.moveTo(128,0);ctx.lineTo(128,256);ctx.moveTo(0,128);ctx.lineTo(256,128);ctx.stroke();},4);
  const scales=texture(256,(ctx,n)=>{ctx.fillStyle='#888';ctx.fillRect(0,0,n,n);for(let y=0;y<n;y+=8)for(let x=0;x<n;x+=9){const v=160+rand()*80;ctx.fillStyle=`rgb(${v},${v},${v})`;ctx.beginPath();ctx.ellipse(x+(y%16?4:0),y,3.8,3.4,0,0,Math.PI*2);ctx.fill();}},2.5);scales.colorSpace=THREE.NoColorSpace;
  const dermis=scales.clone();dermis.colorSpace=THREE.SRGBColorSpace;dermis.needsUpdate=true;
  const textureLoader=new THREE.TextureLoader();
  function photoMap(name,repeat,color=false){const t=textureLoader.load(`/assets/textures/${name}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);if(color)t.colorSpace=THREE.SRGBColorSpace;return t;}
  const roadMaps={map:photoMap('asphalt_02_diff',48,true),normalMap:photoMap('asphalt_02_normal',48),roughnessMap:photoMap('asphalt_02_rough',48),normalScale:new THREE.Vector2(.45,.45)};
  const wallMaps={map:photoMap('concrete_wall_003_diff',2,true),normalMap:photoMap('concrete_wall_003_normal',2),roughnessMap:photoMap('concrete_wall_003_rough',2),normalScale:new THREE.Vector2(.4,.4)};
  const roadMat=mat('#c5c9ca',.95,roadMaps),sidewalkMat=mat('#c0bdb4',.89,{map:pavement}),curbMat=mat('#979991');
  const grassMat=mat('#617051'),markMat=mat('#e4d5a6'),white=mat('#e0dacc'),black=mat('#202627'),steel=mat('#4f5756',.46,{metalness:.6}),glass=mat('#334e59',.18,{metalness:.42});
  const city=new THREE.Group();scene.add(city);
  const dynamics=new THREE.Group();scene.add(dynamics);
  const modelCache={};let modelErrors=[];
  const loading=document.querySelector('#worldLoading');
  document.querySelector('#start').disabled=true;
  const loader=new GLTFLoader();
  const ready=Promise.all(['raptor','trike','rex'].map(async name=>{
    try{
      const gltf=await loader.loadAsync(`/assets/models/${name}.glb`);
      const skinnedMaterials=new Set();
      gltf.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material.isMeshStandardMaterial)lightStreets(o.material);if(o.material.name.includes('skin')&&!skinnedMaterials.has(o.material)){skinnedMaterials.add(o.material);o.material.map=dermis;o.material.color.multiplyScalar(1.3);o.material.bumpMap=scales;o.material.bumpScale=.035;o.material.needsUpdate=true;}}});
      modelCache[name]=gltf.scene;
    }catch(error){modelErrors.push(name);console.error(`Could not load ${name} model`,error);}
  })).then(()=>{
    if(modelErrors.length){loading.textContent='A dinosaur model could not load. Refresh to retry.';loading.classList.add('error');}
    else {loading.classList.add('loaded');loading.setAttribute('aria-hidden','true');}
    document.querySelector('#start').disabled=modelErrors.includes('raptor');
  });
  let currentGame=null,buildingViews=[],carViews=[],baseViews=[],siteViews=[],pickupViews=[],enemyViews=new Map(),player=null,playerSpecies='',phase=0,lastTime=0;
  let cameraMode='chase',cameraReady=false,follow=new THREE.Vector3(),cameraScale=1,yaw=Math.PI/4,viewYaw=yaw,pitch=CHASE_PITCH,trauma=0,gaitPhase=0;
  const transient=new THREE.Group();dynamics.add(transient);
  const particleGeo=new THREE.SphereGeometry(.10,5,4),particleMaterial=mat('#d1d8ae',.5,{emissive:'#778052',emissiveIntensity:.4});
  const particlePool=Array.from({length:160},()=>{const p=mesh(particleGeo,particleMaterial,transient);p.visible=false;return p;});
  const ring=mesh(new THREE.TorusGeometry(1,.018,5,64),new THREE.MeshBasicMaterial({color:'#cfefa6',transparent:true,opacity:.6}),dynamics);ring.rotation.x=Math.PI/2;ring.visible=false;
  const shotGeometry=new THREE.BufferGeometry();const shotPositions=new Float32Array(600);shotGeometry.setAttribute('position',new THREE.BufferAttribute(shotPositions,3));
  const shots=new THREE.LineSegments(shotGeometry,new THREE.LineBasicMaterial({color:'#ffe5a0'}));shots.frustumCulled=false;dynamics.add(shots);

  function palm(parent,x,z,height=5,seed=1){
    const r=random(seed),g=new THREE.Group();g.position.set(x,0,z);parent.add(g);
    const trunk=mat('#716655');const leaf=mat('#3c5943',.9,{side:THREE.DoubleSide});
    const lean=.3+r()*.4;
    cylinderBetween(g,new THREE.Vector3(),new THREE.Vector3(lean,height,0),.11,trunk,7);
    for(let i=0;i<7;i++){
      const angle=i*Math.PI*2/7+r()*.4,verts=[],indices=[];
      for(let j=0;j<=7;j++){
        const t=j/7,len=height*.43*t,w=Math.sin(t*Math.PI)*.26;
        const y=height+.55*Math.sin(t*Math.PI)-t*t*1.1;
        for(const side of [-1,1])verts.push(lean+Math.cos(angle)*len+Math.sin(angle)*w*side,y,Math.sin(angle)*len-Math.cos(angle)*w*side);
        if(j<7){const a=j*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
      }
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();mesh(geo,leaf,g);
    }
    return g;
  }
  function streetLamp(parent,x,z){
    const g=new THREE.Group();g.position.set(x,0,z);parent.add(g);
    box(g,steel,0,2.65,0,.08,5.3,.08);box(g,steel,-.43,5.25,0,.92,.08,.08);
    box(g,lampBulb,-lampArm,lampHeight,0,.45,.07,.22);
  }
  function makeCar(prop){
    const g=new THREE.Group(),color=mat(['#637d83','#a18b65','#35546c','#9b564b'][prop.color],.3,{metalness:.42});
    g.position.set(prop.x*S,0,prop.y*S);city.add(g);
    box(g,black,0,.3,0,1.15,.3,2.5);box(g,color,0,.58,0,1.18,.44,2.5);
    const cabin=box(g,glass,0,.99,-.12,.98,.50,1.22);box(g,color,0,1.25,-.12,1.02,.08,1.16);
    for(const side of [-1,1]){box(g,color,side*.5,1,-.12,.055,.54,.1);for(const end of [-1,1]){const w=mesh(wheelGeo,black,g,side*.60,.31,end*.79);w.rotation.z=Math.PI/2;}}
    for(const side of [-1,1]){box(g,mat('#eee0a2',.25,{emissive:'#eecf96',emissiveIntensity:.3}),side*.39,.63,1.26,.24,.13,.03);box(g,mat('#88342e'),side*.39,.63,-1.26,.24,.11,.03);}
    batchStatic(g);return {object:g,source:prop};
  }
  function makeBuilding(b,index){
    const g=new THREE.Group();g.position.set(b.x*S,0,b.y*S);city.add(g);
    const w=b.w*S,d=b.d*S,h=b.h*.08;
    box(g,sidewalkMat,0,.12,0,w+1.1,.24,d+1.1);
    const structure=new THREE.Group();g.add(structure);
    const m=mat(['#c5b6a1','#d6cbbb','#99a8a2','#bca6a0'][b.color],.9,wallMaps);
    box(structure,m,0,h/2+.25,0,w,h,d);
    box(structure,curbMat,0,h+.35,0,w+.18,.2,d+.18);
    box(structure,mat('#707974'),0,h+.49,0,w-.3,.1,d-.3);
    const floors=Math.max(1,Math.floor(h/2));
    for(let f=0;f<floors;f++){
      const y=1.5+f*2;
      for(let j=0;j<4;j++){
        const xx=-w*.37+j*w*.245,zz=-d*.37+j*d*.245;
        const windowMat=(b.food&&f===0)||(j+f+index)%6===0?warmWindow:glass;
        for(const side of [-1,1]){
          box(structure,white,xx,y,side*(d/2+.025),w*.17,1.22,.07);box(structure,windowMat,xx,y+.03,side*(d/2+.068),w*.145,1.02,.035);
          box(structure,white,side*(w/2+.025),y,zz,.07,1.22,d*.17);box(structure,windowMat,side*(w/2+.068),y+.03,zz,.035,1.02,d*.145);
        }
      }
      if(!b.food)box(structure,curbMat,0,y+.8,0,w+.1,.09,d+.1);
    }
    box(structure,steel,-w*.18,h+.75,0,1.35,.6,1.08);box(structure,steel,w*.28,h+.68,-d*.20,.8,.44,.8);
    for(let k=0;k<6;k++)box(structure,black,-w*.18-.51+k*.20,h+1.06,0,.08,.015,.84);
    if(!b.food){
      for(let f=0;f<floors;f++){box(structure,curbMat,w*.29,1.0+f*2,d/2+.44,w*.29,.13,.95);box(structure,steel,w*.29,1.47+f*2,d/2+.91,w*.29,.05,.04);for(let k=0;k<4;k++)box(structure,steel,w*.16+k*w*.086,1.22+f*2,d/2+.91,.03,.5,.03);}
    }
    let marker=null;
    if(b.food){
      const color=b.type==='BUTCHER'?'#a35e50':b.type==='SUPERMARKET'?'#567769':'#c4a366';
      const awning=box(structure,mat(color),0,2.4,d/2+.44,w*.94,.12,1.1);awning.rotation.x=.1;
      for(let i=0;i<9;i++)box(structure,white,-w*.42+i*w*.105,2.34,d/2+.94,w*.045,.26,.08);
      const sign=textSign(b.type==='RESTAURANT'?'PALM & PINE • KITCHEN':b.type==='SUPERMARKET'?'ISLA FRESH MARKET':'OLD TOWN • BUTCHER','#f0dfb7','#21362f',w*.9,.53);sign.position.set(0,3.05,d/2+.08);structure.add(sign);
      box(structure,glass,0,1.05,d/2+.08,1.0,1.9,.04);
      marker=mesh(new THREE.OctahedronGeometry(.23),mat('#c7f56c',.3,{emissive:'#83a841',emissiveIntensity:.5}),g,0,h+1.5,0);
    }
    const rubble=new THREE.Group();g.add(rubble);rubble.visible=false;
    const rr=random(index+113);
    for(let i=0;i<13;i++){const o=box(rubble,m,(rr()-.5)*w,rr()*.55+.18,(rr()-.5)*d,.4+rr(),.3+rr(),.5+rr());o.rotation.set(rr()*.8,rr()*6,rr()*.5);}
    batchStatic(structure);batchStatic(rubble);
    let litWindows=null;
    structure.traverse(o=>{
      if(!o.isMesh)return;
      const original=o.material;
      o.material=original.clone();
      if(o.material.isMeshStandardMaterial)lightStreets(o.material);
      if(original===warmWindow)litWindows=o.material;
    });
    const bounds=new THREE.Box3(new THREE.Vector3(b.x*S-w/2,0,b.y*S-d/2),new THREE.Vector3(b.x*S+w/2,h+1.1,b.y*S+d/2));
    return {source:b,object:g,structure,rubble,marker,h,w,d,bounds,litWindows,occluded:false};
  }
  const fierceEyeColor=new THREE.Color('#e81808');
  const berserkRed=new THREE.Color('#ef160d');
  function dinosaur(species,playable=false){
    const g=new THREE.Group();
    if(modelCache[species])g.add(modelCache[species].clone(true));
    g.userData.eyes=[];g.traverse(o=>{if(o.isMesh&&o.material?.name?.startsWith('Amber iris')){o.material=o.material.clone();o.userData.eyeScale=o.scale.clone();o.userData.eyeColor=o.material.color.clone();g.userData.eyes.push(o);}});
    if(playable){
      // The cached model and captives share materials. Give only the player
      // a local copy per body material, retaining the original scale textures.
      const body=new Map();
      g.traverse(o=>{
        if(!o.isMesh||!o.material.isMeshStandardMaterial||o.userData.eyeColor)return;
        const original=o.material;
        if(!body.has(original)){const local=original.clone();lightStreets(local);body.set(original,local);}
        o.material=body.get(original);
      });
      g.userData.bodyMaterials=body;
    }
    g.userData.joints={};g.traverse(o=>{for(const name of ['hip_L','hip_R','shin_L','shin_R','arm_L','arm_R','tail','head','jaw'])if(o.name.startsWith(name))g.userData.joints[name]=o;});
    return g;
  }
  function base(b){
    const g=new THREE.Group();g.position.set(b.x*S,0,b.y*S);city.add(g);
    box(g,sidewalkMat,0,.12,0,12,.24,12);
    const cage=new THREE.Group();g.add(cage);
    for(const side of [-1,1]){
      for(let i=0;i<13;i++){
        const v=-3+i*.5;box(cage,steel,v,1.75,side*3,.045,3.5,.045);box(cage,steel,side*3,1.75,v,.045,3.5,.045);
      }
      for(const height of [.5,3.3]){box(cage,steel,0,height,side*3,6,.06,.07);box(cage,steel,side*3,height,0,.07,.06,6);}
      for(let k=0;k<4;k++)box(g,mat('#69705c'),side*5,.4,-4+k*1.5,1.1,.8,1);
    }
    const captive=dinosaur(b.species);captive.scale.setScalar(.65);g.add(captive);
    const sign=textSign('MILITARY • LIVE SPECIMEN','#ecc18c','#332e25',5,.55);sign.position.set(0,3.9,3);g.add(sign);
    const beacon=mesh(new THREE.OctahedronGeometry(.38),mat('#e9a663',.4,{emissive:'#ad6529',emissiveIntensity:.5}),g,0,5,0);
    batchStatic(cage);return {source:b,object:g,cage,captive,beacon};
  }
  function campaignSite(site){
    const object=new THREE.Group();object.position.set(site.x*S,0,site.y*S);city.add(object);
    const headquarters=site.id==='lazarus',structure=new THREE.Group();object.add(structure);
    const concrete=mat('#657174'),unit=mat('#3b494e',.45,{metalness:.5});
    box(object,sidewalkMat,0,.12,0,headquarters?15:10,.24,headquarters?15:10);
    for(const side of [-1,1])for(let i=0;i<3;i++)box(object,concrete,side*5,.42,-3+i*3,1,.85,1.8);
    const glow=mat('#6ac6db',.28,{emissive:'#439cb2',emissiveIntensity:1.2});
    if(headquarters){
      for(const side of [-1,1]){box(structure,unit,side*4,2.2,-1,2,4.4,5);box(structure,glow,side*4,3.8,1.55,1.7,.35,.08);}
      box(structure,steel,0,.7,0,4,1.4,3.5);
      mesh(new THREE.CylinderGeometry(.9,.9,3,16),glow,structure,0,2.8,0);
      for(let i=0;i<3;i++){const ring=mesh(new THREE.TorusGeometry(1.6,.09,6,32),steel,structure,0,1.6+i*1.1,0);ring.rotation.x=Math.PI/2;}
    }else{
      box(structure,unit,0,1.1,0,2.6,2.2,2);box(structure,glow,0,1.2,1.02,1.8,.7,.05);
      cylinderBetween(structure,new THREE.Vector3(0,2,0),new THREE.Vector3(0,6,0),.1,steel);
      const dish=mesh(new THREE.SphereGeometry(.8,12,8,0,Math.PI*2,0,Math.PI/2),concrete,structure,0,5.5,0);dish.rotation.z=.8;
    }
    const label=textSign(site.name,headquarters?'#aee2ef':'#e8c083','#142126',5,.65);label.position.set(0,headquarters?5.6:6.9,0);object.add(label);
    const shield=mesh(new THREE.SphereGeometry(headquarters?3.7:2.3,20,12),new THREE.MeshBasicMaterial({color:'#82c8da',wireframe:true,transparent:true,opacity:.12}),object,0,1.9,0);
    const beacon=mesh(new THREE.OctahedronGeometry(.45),glow,object,0,headquarters?6.7:8,0);
    const rubble=new THREE.Group();object.add(rubble);for(let i=0;i<7;i++){const o=box(rubble,concrete,Math.cos(i*1.4)*1.8,.25,Math.sin(i*1.4)*1.8,.8,.5,1);o.rotation.y=i*.7;}rubble.visible=false;
    batchStatic(structure);batchStatic(rubble);return{source:site,object,structure,rubble,beacon,shield,glow};
  }
  function human(e){
    const g=new THREE.Group(),uniform=mat(e.tier===1?'#354e67':e.tier===2?'#7b7a58':'#434b43'),skin=mat('#b49072');
    const torso=mesh(sphereGeo,uniform,g,0,1.03,0,.22,.37,.14);
    box(g,black,0,1.1,.11,.35,.4,.07);
    mesh(sphereGeo,skin,g,0,1.49,0,.13,.17,.13);mesh(sphereGeo,uniform,g,0,1.61,0,.15,.10,.15);
    const legs=[];for(const side of [-1,1]){const leg=new THREE.Group();leg.position.set(side*.10,.79,0);g.add(leg);box(leg,uniform,0,-.30,0,.14,.6,.14);box(leg,black,0,-.69,.06,.17,.16,.29);legs.push(leg);cylinderBetween(g,new THREE.Vector3(side*.23,1.25,0),new THREE.Vector3(side*.15,.94,.27),.065,uniform);}
    box(g,black,.1,1.02,.33,.07,.10,.5);dynamics.add(g);return {object:g,legs,source:e};
  }
  function makePickup(p){
    const group=new THREE.Group();group.position.set(p.x*S,.65,p.y*S);city.add(group);
    const vial=mesh(new THREE.CylinderGeometry(.14,.14,.52,12),mat('#bda4ef',.2,{emissive:'#7751ba',emissiveIntensity:.65}),group);
    box(group,steel,0,.29,0,.29,.08,.29);
    const glow=mesh(new THREE.TorusGeometry(.38,.016,4,28),new THREE.MeshBasicMaterial({color:'#c4a0ff'}),group,0,-.39,0);glow.rotation.x=Math.PI/2;
    return {source:p,object:group,vial};
  }
  function disposeGenerated(root){
    const keptGeometry=new Set([boxGeo,sphereGeo,wheelGeo]),keptMaterials=new Set([roadMat,sidewalkMat,curbMat,grassMat,markMat,white,black,steel,glass,lampBulb,warmWindow]);
    const keptTextures=new Set([pavement,scales,dermis,windowPane,...Object.values(roadMaps),...Object.values(wallMaps)]);
    for(const model of Object.values(modelCache))model.traverse(o=>{if(o.isMesh){keptGeometry.add(o.geometry);keptMaterials.add(o.material);}});
    const geometries=new Set(),materials=new Set();root.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);materials.add(o.material);}});
    for(const geometry of geometries)if(!keptGeometry.has(geometry))geometry.dispose();
    for(const material of materials)if(!keptMaterials.has(material)){for(const value of Object.values(material))if(value?.isTexture&&!keptTextures.has(value))value.dispose();material.dispose();}
  }
  function build(g){
    disposeGenerated(city);city.clear();
    for(const e of enemyViews.values()){disposeGenerated(e.object);dynamics.remove(e.object);}enemyViews.clear();
    buildingViews=[];carViews=[];baseViews=[];siteViews=[];pickupViews=[];
    mesh(new THREE.PlaneGeometry(600,600),mat('#5c8587',.24,{metalness:.25}),city,72,-.55,72).rotation.x=-Math.PI/2;
    box(city,curbMat,WORLD/2,-.24,WORLD/2,WORLD+3,.5,WORLD+3);
    const ground=mesh(new THREE.PlaneGeometry(WORLD,WORLD),roadMat,city,WORLD/2,.02,WORLD/2);ground.rotation.x=-Math.PI/2;
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      box(city,sidewalkMat,x*18+11.4,.12,y*18+11.4,12.8,.24,12.8);
      if((x+y)%5===0)box(city,grassMat,x*18+11.4,.25,y*18+11.4,11.4,.05,11.4);
      for(let k=0;k<5;k++){
        box(city,markMat,x*18+2.4,.035,y*18+5+k*2.3,.045,.012,1.0);
        box(city,markMat,x*18+5+k*2.3,.035,y*18+2.4,1,.012,.045);
      }
      for(let k=0;k<5;k++){
        box(city,white,x*18+.65+k*.82,.04,y*18+5,.40,.015,1.15);
        box(city,white,x*18+5,.04,y*18+.65+k*.82,1.15,.015,.40);
      }
      if(x!==3||y!==3)streetLamp(city,x*blockSize+lampX,y*blockSize+lampZ);
      box(city,mat('#647b72'),x*18+6,.55,y*18+13,.6,1.0,.6);
    }
    g.trees.forEach((t,i)=>palm(city,t.x*S,t.y*S,3.5+t.size*.05,i));
    buildingViews=g.buildings.map(makeBuilding);carViews=g.props.map(makeCar);baseViews=g.bases.map(base);siteViews=[...g.campaign.relays,g.campaign.hq].map(campaignSite);
    for(const p of g.pickups)pickupViews.push(makePickup(p));
    // A skyline outside the playable grid gives the streets a coastal city horizon.
    const rng=random(109);for(let i=0;i<45;i++){
      const edge=i%2===0,x=edge?-22-rng()*30:rng()*210-30,z=edge?rng()*210-30:-22-rng()*35,h=13+rng()*40;
      const building=box(city,mat(['#788e93','#b1ada3','#8c9290'][i%3],.48,{metalness:.15}),x,h/2,z,5+rng()*8,h,5+rng()*7);
      for(let f=3;f<h;f+=2.3)box(city,glass,x,f,z+building.scale.z/2+.03,building.scale.x*.93,.75,.06);
    }
    const animated=new Set([...buildingViews,...carViews,...baseViews,...siteViews,...pickupViews].map(v=>v.object));
    const fixed=new THREE.Group();city.add(fixed);
    for(const child of [...city.children])if(child!==fixed&&!animated.has(child))fixed.attach(child);
    batchStatic(fixed);
    currentGame=g;cameraReady=false;playerSpecies='';
  }
  function animateDino(object,moving,time,attack=0,roaring=false){
    const j=object.userData.joints,walk=moving?Math.sin(time*12):0;
    if(j.hip_L)j.hip_L.rotation.z=walk*.43;if(j.hip_R)j.hip_R.rotation.z=-walk*.43;
    if(j.shin_L)j.shin_L.rotation.z=Math.max(0,-walk)*.55;if(j.shin_R)j.shin_R.rotation.z=Math.max(0,walk)*.55;
    if(j.arm_L)j.arm_L.rotation.z=-walk*.15;if(j.arm_R)j.arm_R.rotation.z=walk*.15;
    if(j.tail)j.tail.rotation.y=Math.sin(time*2.2)*.07+walk*.05;
    if(j.head)j.head.rotation.z=(attack>0?-.13:0)+Math.sin(time*1.4)*.015;
    if(j.jaw)j.jaw.rotation.z=roaring?-.38:attack>0?-.24:-.035;
  }
  function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
  addEventListener('resize',resize);resize();
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();loading.textContent='3D graphics paused. Refresh to restore the city.';loading.classList.remove('loaded');});
  let modelsReady=false;ready.then(()=>{modelsReady=true;if(currentGame)build(currentGame);});
  function render(g,{started,paused,now,reducedMotion=false}){
    const elapsed=lastTime?Math.min((now-lastTime)/1000,1):0;
    const dt=Math.min(elapsed,.05);lastTime=now;
    if((!started||g.dead)&&!paused&&!document.hidden&&!reducedMotion)menuSeconds+=elapsed;
    updateLighting(reducedMotion?1:1-Math.cos(menuSeconds*Math.PI/40));
    if(g!==currentGame)build(g);
    if(!paused&&!g.dead){phase+=dt;gaitPhase+=dt*(g.player.sprinting?1.45:1);}
    const p=g.player,px=p.x*S,pz=p.y*S;
    if(playerSpecies!==p.species&&modelsReady){if(player){for(const eye of player.userData.eyes)eye.material.dispose();for(const local of player.userData.bodyMaterials.values())local.dispose();dynamics.remove(player);}player=dinosaur(p.species,true);dynamics.add(player);playerSpecies=p.species;}
    if(player){
      const size=(started&&p.species==='raptor'&&g.evolutions===0?.58:1)*(1+Math.min(p.evolution,8)*.045);
      const power=p.berserkTime>0?1:0;player.userData.rageBlend=THREE.MathUtils.lerp(player.userData.rageBlend||0,power,Math.min(1,dt*7));
      const bulk=player.userData.rageBlend;player.scale.set(size*(1+bulk*.09),size*(1+bulk*.17),size*(1+bulk*.34));
      for(const [original,local] of player.userData.bodyMaterials){
        local.color.copy(original.color).lerp(berserkRed,bulk*.5);
        local.emissive.copy(original.emissive).lerp(berserkRed,bulk);
        local.emissiveIntensity=THREE.MathUtils.lerp(original.emissiveIntensity,.85,bulk);
      }
      for(const eye of player.userData.eyes){eye.material.color.copy(eye.userData.eyeColor).lerp(fierceEyeColor,bulk);eye.material.emissive.copy(fierceEyeColor);eye.material.emissiveIntensity=bulk*1.5;eye.scale.copy(eye.userData.eyeScale);eye.scale.y*=1-bulk*.22;}

      const bounce=reducedMotion?0:p.dodgeTime>0?Math.sin(p.dodgeTime/.24*Math.PI)*.26:p.moving?Math.abs(Math.sin(gaitPhase*12))*.06:Math.sin(phase*1.5)*.012;
      player.position.set(px,bounce,pz);
      const angle=started?-p.facing:-.4;
      player.rotation.y+=Math.atan2(Math.sin(angle-player.rotation.y),Math.cos(angle-player.rotation.y))*Math.min(1,dt*12);
      animateDino(player,p.moving&&!paused,gaitPhase,p.attackAnim,p.roarCd>7.3||p.berserkIntro>0);
    }
    const target=new THREE.Vector3(px,1,pz);
    const snap=!cameraReady;if(snap){follow.copy(target);cameraReady=true;}follow.lerp(target,1-Math.exp(-dt*10));
    const intro=!started||g.dead;
    const narrow=innerWidth<700;
    let offset;
    if(intro){offset=new THREE.Vector3(-.6,2.45,8.6);if(!reducedMotion)offset.x+=Math.sin(phase*.12)*.35;if(!narrow)target.x-=1.85;}
    else {const range=(cameraMode==='tactical'?27:11.5)*cameraScale*(narrow?1.1:1),elevation=cameraMode==='tactical'?.87:pitch;offset=new THREE.Vector3(Math.sin(yaw)*range,Math.tan(elevation)*range,Math.cos(yaw)*range);}
    const look=(intro?target:follow).clone();
    const desired=look.clone().add(offset);
    const transformProgress=1-p.berserkIntro/RAGE.cinematicSeconds;
    const smooth=v=>{const t=THREE.MathUtils.clamp(v,0,1);return t*t*(3-2*t);};
    const closeup=player&&p.berserkIntro>0&&!reducedMotion?smooth(transformProgress/.2)*smooth((1-transformProgress)/.2):0;
    if(closeup){
      player.updateMatrixWorld(true);
      const eyes=player.userData.eyes,face=new THREE.Vector3();
      if(eyes.length){for(const eye of eyes)face.add(eye.getWorldPosition(new THREE.Vector3()));face.multiplyScalar(1/eyes.length);}else face.set(px,2.2,pz);
      const front=new THREE.Vector3(Math.cos(p.facing),0,Math.sin(p.facing)),side=new THREE.Vector3(-front.z,0,front.x);
      const portrait=face.clone().addScaledVector(front,1.9).addScaledVector(side,2.3);portrait.y+=.35;
      desired.lerp(portrait,closeup);look.lerp(face,closeup);
    }
if(snap)camera.position.copy(desired);else camera.position.lerp(desired,1-Math.exp(-dt*(intro?3:14)));
    viewYaw=Math.atan2(camera.position.x-look.x,camera.position.z-look.z);
    trauma=Math.max(0,trauma-dt*2.6);
    if(!reducedMotion&&!paused&&trauma>0){camera.position.x+=Math.sin(now*.072)*trauma*.12;camera.position.y+=Math.cos(now*.081)*trauma*.10;}
    const fov=48+(!reducedMotion&&p.sprinting?5:0)-closeup*10;camera.fov+=(fov-camera.fov)*Math.min(1,dt*5);camera.updateProjectionMatrix();camera.lookAt(look);
    fill.position.copy(camera.position).add(new THREE.Vector3(5,8,0));fill.target.position.copy(target);
    sun.target.position.set(px,0,pz);sun.target.updateMatrixWorld();
    sun.position.copy(sun.target.position).addScaledVector(sunDirection,58);
    const playerTarget=new THREE.Vector3(px,1.25,pz),viewRay=new THREE.Ray(camera.position.clone(),playerTarget.clone().sub(camera.position).normalize()),hit=new THREE.Vector3();
    const playerDistance=camera.position.distanceTo(playerTarget);
    for(const b of buildingViews){
      if(b.litWindows)b.litWindows.emissiveIntensity=warmWindow.emissiveIntensity;
      b.structure.visible=!b.source.ruined;b.rubble.visible=b.source.ruined;
      const occluded=Boolean(viewRay.intersectBox(b.bounds,hit)&&camera.position.distanceTo(hit)<playerDistance-.7);
      if(b.occluded!==occluded){b.occluded=occluded;b.structure.traverse(o=>{if(o.isMesh){o.material.transparent=occluded;o.material.opacity=occluded?.10:1;o.material.depthWrite=!occluded;o.material.needsUpdate=true;}});}
      if(b.marker){b.marker.position.y=(b.source.ruined?1.1:b.h+1.5)+Math.sin(phase*2)*.12;b.marker.rotation.y=phase;b.marker.visible=!occluded&&g.time-b.source.raidedAt>25;}
    }
    for(const site of siteViews){
      const cleared=site.source.disabled||site.source.destroyed,unlocked=siteUnlocked(g,site.source),guarded=g.enemies.some(e=>e.hp>0&&e.objectiveId===site.source.id);
      site.structure.visible=!cleared;site.rubble.visible=cleared;site.shield.visible=!cleared&&(!unlocked||guarded);site.beacon.visible=!cleared;
      site.beacon.rotation.y=phase;site.glow.color.set(unlocked?'#e8c083':'#6ac6db');site.glow.emissiveIntensity=unlocked?1.2:.25;
    }
    for(const c of carViews)c.object.scale.y=c.source.ruined?.25:1;
    for(const b of baseViews){b.cage.visible=b.source.cageHp>0;b.captive.visible=!b.source.rescued;b.beacon.visible=!b.source.rescued;b.beacon.rotation.y=phase;}
    for(const p of g.pickups)if(!pickupViews.some(view=>view.source===p))pickupViews.push(makePickup(p));
    for(const d of pickupViews){d.object.visible=!d.source.taken;d.object.position.y=.7+Math.sin(phase*2+d.source.x)*.15;d.vial.rotation.z=Math.sin(phase)*.1;}
    for(const [e,v]of enemyViews)if(!g.enemies.includes(e)||e.hp<=0){disposeGenerated(v.object);dynamics.remove(v.object);enemyViews.delete(e);}
    for(const e of g.enemies){
      if(e.hp<=0)continue;let v=enemyViews.get(e);if(!v){v=human(e);enemyViews.set(e,v);}
      v.object.position.set(e.x*S,0,e.y*S);v.object.rotation.y=Math.atan2(px-e.x*S,pz-e.y*S);
      v.legs[0].rotation.x=Math.sin(phase*9+e.x)*.28;v.legs[1].rotation.x=-v.legs[0].rotation.x;
    }
    let pi=0;ring.visible=false;
    for(const p of g.particles){if(p.ring){ring.visible=true;ring.position.set(p.x*S,.12,p.y*S);ring.scale.setScalar((1-p.life)*16+.3);ring.material.opacity=p.life*.6;continue;}if(pi>=particlePool.length)break;const o=particlePool[pi++];o.visible=true;o.position.set(p.x*S,Math.max(.1,p.z*S),p.y*S);o.scale.setScalar(p.life*.7+.3);}
    for(;pi<particlePool.length;pi++)particlePool[pi].visible=false;
    let si=0;for(const sh of g.shots){if(si+6>shotPositions.length)break;shotPositions.set([sh.x*S,1.1,sh.y*S,sh.tx*S,1.15,sh.ty*S],si);si+=6;}shotGeometry.setDrawRange(0,si/3);shotGeometry.attributes.position.needsUpdate=true;
    renderer.render(scene,camera);
    canvas.dataset.renderer='threejs';canvas.dataset.drawCalls=renderer.info.render.calls;canvas.dataset.triangles=renderer.info.render.triangles;
  }
  return {render,ready,getYaw:()=>viewYaw,getMode:()=>cameraMode==='chase'?'STREET':'WIDE',
    rotate(dx,dy){yaw-=dx*.005;pitch=THREE.MathUtils.clamp(pitch+dy*.003,.23,1.02);},
    zoom(delta){cameraScale=THREE.MathUtils.clamp(cameraScale+delta*.0005,.65,1.5);},
    toggleCamera(){cameraMode=cameraMode==='chase'?'tactical':'chase';return cameraMode==='chase'?'STREET':'WIDE';},
    resetCamera(){yaw=Math.PI/4;pitch=CHASE_PITCH;cameraScale=1;cameraMode='chase';trauma=0;},
    kick(amount){trauma=Math.min(.8,trauma+amount);},
    project(x,y,height=1){const pos=new THREE.Vector3(x*S,height,y*S).project(camera);return {x:(pos.x*.5+.5)*innerWidth,y:(-.5*pos.y+.5)*innerHeight,visible:pos.z>-1&&pos.z<1};},
  };
}
