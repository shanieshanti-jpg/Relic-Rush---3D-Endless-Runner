import * as THREE from "three";

const canvas = document.querySelector("#game-canvas");
const startScreen = document.querySelector("#start-screen");
const pauseScreen = document.querySelector("#pause-screen");
const overScreen = document.querySelector("#gameover-screen");
const hud = document.querySelector("#hud");
const hint = document.querySelector("#controls-hint");
const distanceEl = document.querySelector("#distance");
const coinsEl = document.querySelector("#coins");
const toast = document.querySelector("#toast");

let scene, camera, renderer, clock;
let player, roadGroup, decorGroup, objectGroup, guardian;
let running=false, paused=false, ended=false, soundOn=true;
let lane=0, jumpY=0, jumpVelocity=0, sliding=0;
let distance=0, coins=0, speed=19, spawnTimer=0, decorTimer=0;
let currentLevel=0, lastLevelNotice=-1;
let obstacles=[], pickups=[], scenery=[];
const LEVEL_LENGTH=500;
const levels=[
  {name:"LOST JUNGLE", sky:0x91ad83, fog:0x91ad83, ground:0x354b2c, path:0x817452, edge:0x4c5436, speed:19, gap:1.28},
  {name:"BROKEN CANOPY", sky:0x789b78, fog:0x789b78, ground:0x30462c, path:0x76664a, edge:0x46563a, speed:20, gap:1.20},
  {name:"RIVER CROSSING", sky:0x7ea6a0, fog:0x7ea6a0, ground:0x294a43, path:0x77745c, edge:0x385e54, speed:21, gap:1.13},
  {name:"FORGOTTEN RUINS", sky:0x9a9a78, fog:0x9a9a78, ground:0x454532, path:0x8b8064, edge:0x625b40, speed:22, gap:1.07},
  {name:"SUN TEMPLE", sky:0xb89a68, fog:0xb89a68, ground:0x54442d, path:0x9b8255, edge:0x6b5635, speed:23, gap:1.00},
  {name:"CRYSTAL CAVERNS", sky:0x668a91, fog:0x668a91, ground:0x263d43, path:0x596b70, edge:0x34545b, speed:24, gap:.94},
  {name:"ASHEN PASS", sky:0x766b61, fog:0x766b61, ground:0x3d3530, path:0x76624f, edge:0x51433a, speed:25, gap:.89},
  {name:"LAVA CITADEL", sky:0x9b6550, fog:0x9b6550, ground:0x38251f, path:0x6b493b, edge:0x633528, speed:26, gap:.84},
  {name:"SKYBRIDGE", sky:0x8da9bb, fog:0x8da9bb, ground:0x3d4c55, path:0x777d7c, edge:0x56636b, speed:27, gap:.79},
  {name:"THE LOST KINGDOM", sky:0xc0a46f, fog:0xc0a46f, ground:0x51432e, path:0x9b8150, edge:0x70562f, speed:28, gap:.74}
];
const bestKey="jungleRelicBestDistance";
const unlockKey="jungleRelicUnlockedLevel";
let bestDistance=Number(localStorage.getItem(bestKey)||0);
let unlockedLevel=Math.max(1,Number(localStorage.getItem(unlockKey)||1));
const laneX=[-2.35,0,2.35];
const sharedGeo={
  coin:new THREE.TorusGeometry(.34,.12,7,12),
  rock:new THREE.SphereGeometry(.72,8,7),
  log:new THREE.CylinderGeometry(.34,.34,2.1,8),
  gate:new THREE.BoxGeometry(1.7,.35,.45),
  post:new THREE.BoxGeometry(.22,1.8,.4),
  fireBase:new THREE.BoxGeometry(1.5,.16,.5),
  flame:new THREE.ConeGeometry(.42,1.3,6)
};
const mats={};

function material(color, roughness=0.9, metalness=0){return new THREE.MeshStandardMaterial({color,roughness,metalness});}
function box(parent,w,h,d,mat,x=0,y=0,z=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function sphere(parent,r,mat,x=0,y=0,z=0){const m=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
function cylinder(parent,r1,r2,h,mat,x=0,y=0,z=0){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,10),mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}

function init(){
  scene=new THREE.Scene(); scene.background=new THREE.Color(0x91ad83); scene.fog=new THREE.FogExp2(0x91ad83,0.018);
  camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,180); camera.position.set(0,5.2,10.5); camera.lookAt(0,1,-5);
  renderer=new THREE.WebGLRenderer({canvas,antialias:innerWidth>700,alpha:false,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=false;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  clock=new THREE.Clock();
  scene.add(new THREE.HemisphereLight(0xddebd1,0x263b24,2.0));
  const sun=new THREE.DirectionalLight(0xffe2ad,2.4); sun.position.set(-8,15,7); sun.castShadow=false; scene.add(sun);
  mats.ground=material(0x354b2c); mats.path=material(0x817452); mats.edge=material(0x4c5436); mats.gold=new THREE.MeshStandardMaterial({color:0xf6c85f,metalness:.72,roughness:.25,emissive:0x7a4a08,emissiveIntensity:.25});
  mats.stone=material(0x777b60); mats.dark=material(0x26352a); mats.leaf=material(0x285a36); mats.leaf2=material(0x477344); mats.wood=material(0x64452b); mats.fire= new THREE.MeshStandardMaterial({color:0xff782a,emissive:0xff3b08,emissiveIntensity:1.4});
  buildWorld(); buildPlayer(); buildGuardian();
  window.addEventListener("resize",onResize);
  renderer.setAnimationLoop(animate);
}
function buildWorld(){
  const floor=box(scene,80,.3,190,mats.ground,0,-.35,-55); floor.receiveShadow=true;
  roadGroup=new THREE.Group(); scene.add(roadGroup);
  for(let i=0;i<16;i++){const z=-i*12; const seg=box(roadGroup,8,.22,12,mats.path,0,-.12,z); seg.receiveShadow=true;
    box(roadGroup,.25,.32,12,mats.edge,-4.12,-.06,z); box(roadGroup,.25,.32,12,mats.edge,4.12,-.06,z);
    for(let side of [-1,1]){box(roadGroup,.12,.025,11,mats.gold,side*1.18,.01,z);}
  }
  decorGroup=new THREE.Group();scene.add(decorGroup);
  for(let i=0;i<18;i++) addTree((Math.random()<.5?-1:1)*(6+Math.random()*13),-i*6-Math.random()*5);
  // distant temple silhouette
  const temple=new THREE.Group();scene.add(temple);temple.position.set(0,0,-48);
  box(temple,13,1.1,3,mats.stone,0,1,-1);
  for(let x=-5;x<=5;x+=2.5){cylinder(temple,.34,.43,5,mats.stone,x,3.4,-1);cylinder(temple,.48,.48,.35,mats.gold,x,6,-1);}
  const roof= new THREE.Mesh(new THREE.ConeGeometry(8,3,4),mats.stone);roof.rotation.y=Math.PI/4;roof.position.set(0,7.3,-1);temple.add(roof);
}
function applyLevelTheme(index,announce=false){
  const level=levels[Math.min(index,levels.length-1)];
  scene.background.setHex(level.sky); scene.fog.color.setHex(level.fog);
  mats.ground.color.setHex(level.ground); mats.path.color.setHex(level.path); mats.edge.color.setHex(level.edge);
  speed=Math.max(speed,level.speed);
  document.querySelector("#level-number").textContent=String(Math.min(index+1,levels.length));
  document.querySelector("#level-name").textContent=level.name;
  if(announce && index!==lastLevelNotice){
    lastLevelNotice=index;
    showToast(index<levels.length ? `LEVEL ${index+1}: ${level.name}` : "ENDLESS MASTER MODE");
  }
}
function addTree(x,z){
  const g=new THREE.Group();g.position.set(x,0,z);decorGroup.add(g);
  cylinder(g,.18,.32,3,mats.wood,0,1.35,0);
  for(let i=0;i<4;i++){const leaf=sphere(g,1.05-i*.11,i%2?mats.leaf:mats.leaf2,(Math.random()-.5)*.6,2.6+i*.35,(Math.random()-.5)*.5);leaf.scale.set(1.1,.75,1);}
  if(Math.abs(x)<9){const vine=cylinder(g,.035,.025,3,mats.leaf2,.5,2.1,.3);vine.rotation.z=.4;}
}
function buildPlayer(){
  player=new THREE.Group();scene.add(player);player.position.set(0,0,2.2);
  const body=new THREE.Group();player.add(body);player.userData.body=body;
  const skin=material(0x9b6747), shirt=material(0x344b3d), pants=material(0x282d2a), leather=material(0x79502e), scarf=material(0xc18b42);
  box(body,.72,.9,.38,shirt,0,1.55,0);
  sphere(body,.34,skin,0,2.25,0);
  // hair / explorer headband
  sphere(body,.35,material(0x201b17),0,2.48,-.015).scale.set(1,.55,1);
  box(body,.72,.12,.42,scarf,0,2.28,.01);
  box(body,.25,.75,.28,pants,-.22,.72,0);box(body,.25,.75,.28,pants,.22,.72,0);
  box(body,.27,.16,.45,leather,-.22,.28,.08);box(body,.27,.16,.45,leather,.22,.28,.08);
  box(body,.2,.78,.22,skin,-.49,1.58,0);box(body,.2,.78,.22,skin,.49,1.58,0);
  box(body,.27,.18,.27,leather,-.49,1.16,.02);box(body,.27,.18,.27,leather,.49,1.16,.02);
  const pack=box(body,.58,.7,.28,leather,0,1.62,-.31);pack.rotation.x=-.08;
  player.userData.legs=[body.children[4],body.children[5]];
}
function buildGuardian(){
  guardian=new THREE.Group();scene.add(guardian);guardian.position.set(0,1,-8);
  const stone=material(0x4a5146), glow=new THREE.MeshStandardMaterial({color:0xff9b32,emissive:0xff4d08,emissiveIntensity:1.8});
  sphere(guardian,1.15,stone,0,1.3,0).scale.set(1.1,1.35,.8);
  sphere(guardian,.8,stone,0,2.65,0);
  sphere(guardian,.18,glow,-.32,2.72,.68);sphere(guardian,.18,glow,.32,2.72,.68);
  for(let s of [-1,1]){box(guardian,.5,1.8,.55,stone,s*1.15,1.3,0);box(guardian,.6,.3,.65,stone,s*1.15,.45,.1);}
}
function spawnObstacle(){
  const laneIdx=Math.floor(Math.random()*3)-1, kind=Math.random();
  const g=new THREE.Group();g.position.set(laneX[laneIdx],0,-62);objectGroup.add(g);
  let type;
  if(kind<.38){type="rock";const rock=new THREE.Mesh(sharedGeo.rock,mats.stone);rock.position.y=.72;rock.scale.set(1.25,1,1);rock.castShadow=false;g.add(rock);}
  else if(kind<.68){type="log";const log=new THREE.Mesh(sharedGeo.log,mats.wood);log.position.y=1.05;log.rotation.z=Math.PI/2;g.add(log);}
  else if(kind<.86){type="gate";const beam=new THREE.Mesh(sharedGeo.gate,mats.wood);beam.position.y=1.1;g.add(beam);for(const x of [-.78,.78]){const post=new THREE.Mesh(sharedGeo.post,mats.wood);post.position.set(x,.9,0);g.add(post);}}
  else{type="fire";const base=new THREE.Mesh(sharedGeo.fireBase,mats.dark);base.position.y=.08;g.add(base);const f=new THREE.Mesh(sharedGeo.flame,mats.fire);f.position.y=.75;g.add(f);}
  obstacles.push({mesh:g,type,lane:laneIdx,hit:false});
}
function spawnCoins(){
  const laneIdx=Math.floor(Math.random()*3)-1;
  for(let i=0;i<5;i++){const m=new THREE.Mesh(sharedGeo.coin,mats.gold);m.position.set(laneX[laneIdx],1.25,-58-i*1.55);m.rotation.y=Math.PI/2;objectGroup.add(m);pickups.push(m);}
}
function resetWorldObjects(){if(objectGroup)scene.remove(objectGroup);objectGroup=new THREE.Group();scene.add(objectGroup);obstacles=[];pickups=[];}
function startGame(){
  resetWorldObjects();distance=0;coins=0;speed=19;currentLevel=0;lastLevelNotice=-1;lane=0;jumpY=0;jumpVelocity=0;sliding=0;spawnTimer=.5;decorTimer=0;running=true;paused=false;ended=false;
  player.position.set(0,0,2.2);guardian.position.set(0,1,-8);
  applyLevelTheme(0,true);
  startScreen.classList.add("hidden");pauseScreen.classList.add("hidden");overScreen.classList.add("hidden");hud.classList.remove("hidden");hint.classList.remove("hidden");
  updateHud();showToast("THE RELIC HAS AWAKENED");
}
function updateHud(){distanceEl.textContent=Math.floor(distance)+" m";coinsEl.textContent=coins;}
function showToast(msg){toast.textContent=msg;toast.classList.remove("hidden");clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.classList.add("hidden"),1600);}
function move(dir){if(!running||paused||ended)return;lane=Math.max(-1,Math.min(1,lane+dir));}
function jump(){if(!running||paused||ended)return;if(jumpY<=.02){jumpVelocity=9.5;sliding=0;}}
function slide(){if(!running||paused||ended)return;sliding=.72;jumpY=0;jumpVelocity=0;}
function pause(){if(!running||ended)return;paused=true;pauseScreen.classList.remove("hidden");}
function resume(){paused=false;pauseScreen.classList.add("hidden");clock.getDelta();}
function gameOver(){
  running=false;ended=true;
  bestDistance=Math.max(bestDistance,Math.floor(distance));
  const reached=Math.min(levels.length,Math.floor(distance/LEVEL_LENGTH)+1);
  unlockedLevel=Math.max(unlockedLevel,reached);
  try{localStorage.setItem(bestKey,String(bestDistance));localStorage.setItem(unlockKey,String(unlockedLevel));}catch(e){}
  hud.classList.add("hidden");hint.classList.add("hidden");
  document.querySelector("#final-distance").textContent=Math.floor(distance)+" m";
  document.querySelector("#final-coins").textContent=coins;
  overScreen.classList.remove("hidden");
}
let qualitySamples=0, slowFrames=0, qualityReduced=false;
function animate(){
  const frameDelta=clock.getDelta();
  if(running&&!paused&&!qualityReduced){
    qualitySamples++;
    if(frameDelta>.027) slowFrames++;
    if(qualitySamples>=90){
      if(slowFrames>35){
        renderer.setPixelRatio(1);
        renderer.setSize(innerWidth,innerHeight);
        qualityReduced=true;
      }
      qualitySamples=0;slowFrames=0;
    }
  }
  const dt=Math.min(frameDelta,.04);
  if(running&&!paused&&!ended) update(dt);
  // ambient motion even in menus
  if(player){player.position.x=THREE.MathUtils.damp(player.position.x,laneX[lane],12,dt);player.position.y=jumpY;player.userData.body.position.y=Math.sin(performance.now()*.012)*.035;}
  if(guardian){guardian.position.z=-8+Math.sin(performance.now()*.0015)*.4;}
  camera.position.x=THREE.MathUtils.damp(camera.position.x,laneX[lane]*.13,2,dt);camera.lookAt(0,1,-5);
  renderer.render(scene,camera);
}
function update(dt){
  distance+=speed*dt*.42;
  const nextLevel=Math.min(levels.length-1,Math.floor(distance/LEVEL_LENGTH));
  if(nextLevel!==currentLevel){currentLevel=nextLevel;applyLevelTheme(currentLevel,true);}
  const levelData=levels[currentLevel];
  speed=Math.min(34,Math.max(levelData.speed,levelData.speed+(distance%LEVEL_LENGTH)*.003));
  spawnTimer-=dt;
  if(spawnTimer<=0){
    spawnObstacle();if(Math.random()<.82)spawnCoins();
    spawnTimer=Math.max(.62,levelData.gap-(speed-levelData.speed)*.018);
  }
  const travel=speed*dt;
  for(const o of obstacles){o.mesh.position.z+=travel;if(!o.hit&&o.mesh.position.z>-.25&&o.mesh.position.z<2.1&&o.lane===lane){
    const safe=(o.type==="log"&&sliding>0)||(o.type==="rock"&&jumpY>1)||(o.type==="gate"&&sliding>0)||(o.type==="fire"&&jumpY>1.15);
    if(!safe){o.hit=true;gameOver();break;}
  }}
  obstacles=obstacles.filter(o=>{if(o.mesh.position.z>9){objectGroup.remove(o.mesh);return false;}return true;});
  for(const c of pickups){c.position.z+=travel;c.rotation.z+=dt*2.5;if(c.position.z>-.3&&c.position.z<2.3&&Math.abs(c.position.x-player.position.x)<.95){coins++;c.position.z=20;showToast("+1 RELIC COIN");updateHud();}}
  pickups=pickups.filter(c=>{if(c.position.z>9){objectGroup.remove(c);return false;}return true;});
  if(jumpY>0||jumpVelocity>0){jumpY+=jumpVelocity*dt;jumpVelocity-=22*dt;if(jumpY<0){jumpY=0;jumpVelocity=0;}}
  if(sliding>0)sliding-=dt;
  player.userData.body.scale.y=sliding>0?.58:1;
  player.userData.body.position.y=sliding>0?.55:0;
  roadGroup.position.z=(roadGroup.position.z+travel)%12;
  decorGroup.position.z=(decorGroup.position.z+travel*.92)%6;
  guardian.position.z=THREE.MathUtils.damp(guardian.position.z,-3.8-Math.min(currentLevel,9)*.12, .18, dt);
  updateHud();
}
function onResize(){if(!camera||!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));}

document.querySelector("#play-btn").addEventListener("click",startGame);
document.querySelector("#again-btn").addEventListener("click",startGame);
document.querySelector("#restart-pause-btn").addEventListener("click",startGame);
document.querySelector("#pause-btn").addEventListener("click",pause);
document.querySelector("#resume-btn").addEventListener("click",resume);
document.querySelector("#sound-btn").addEventListener("click",e=>{soundOn=!soundOn;e.currentTarget.textContent=soundOn?"♫":"♪";showToast(soundOn?"SOUND ON":"SOUND OFF");});
window.addEventListener("keydown",e=>{
  if(e.key==="ArrowLeft"||e.key.toLowerCase()==="a")move(-1);
  if(e.key==="ArrowRight"||e.key.toLowerCase()==="d")move(1);
  if(e.key==="ArrowUp"||e.key===" "||e.key.toLowerCase()==="w"){e.preventDefault();jump();}
  if(e.key==="ArrowDown"||e.key.toLowerCase()==="s")slide();
  if(e.key==="Escape"&&running&&!paused)pause();else if(e.key==="Escape"&&paused)resume();
});
let touchStart=null;
canvas.addEventListener("touchstart",e=>{if(e.touches.length===1)touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});
canvas.addEventListener("touchend",e=>{
  if(!touchStart)return;const t=e.changedTouches[0],dx=t.clientX-touchStart.x,dy=t.clientY-touchStart.y;
  if(Math.max(Math.abs(dx),Math.abs(dy))>24){if(Math.abs(dx)>Math.abs(dy))move(dx>0?1:-1);else if(dy<0)jump();else slide();}
  touchStart=null;
},{passive:true});
let mouseDown=null;
canvas.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse")mouseDown={x:e.clientX,y:e.clientY};});
canvas.addEventListener("pointerup",e=>{if(!mouseDown)return;const dx=e.clientX-mouseDown.x,dy=e.clientY-mouseDown.y;if(Math.max(Math.abs(dx),Math.abs(dy))>25){if(Math.abs(dx)>Math.abs(dy))move(dx>0?1:-1);else if(dy<0)jump();else slide();}mouseDown=null;});
init();
