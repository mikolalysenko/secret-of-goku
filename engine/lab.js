import {snapshot,restore,hash,checkpointStore} from './state.js';
import {createBatteryStore} from './battery.js';
import {createNativeEffects} from './native-effects.js';
import {impactParts,drawImpact} from './impact-art.js';
import {drawKiAura} from './ki-aura.js';
import {createTitleLayer} from './title-layer.js';
import {createArrival} from './arrival.js';
import {GameInput,keymap} from './input.js';
import {GamepadInput} from './gamepad.js';
import {mountTouchControls} from './touch-controls.js';
import {mountPlayerShell} from './player-shell.js';
import {createKiSound} from './ki-sound.js';
import {createAudioOutput} from './audio-output.js';
import {createNativeCombatSound} from './native-combat-sound.js';
import {createNativePlants} from './native-plants.js';
import {demolitionEffects,drawDemolitionEffects} from './dungeon-demolition.js';
import {createNativeFeedback} from './native-feedback.js';
import {installFlightDialogue} from './flight-dialogue.js';
import {installNativeOamOwnership} from './native-oam.js';
import {createNativeFlight} from './native-flight.js';
import {createNativeLocalFlight} from './native-local-flight.js';
import {createNativeTeleport} from './native-teleport.js';
import {createNativeGapFlight} from './native-gap-flight.js';
import {createChargeLightning} from './charge-lightning.js';
import {createNativeOrbs} from './native-orbs.js';
import {createNativeStory} from './native-story.js';
import {createWorldKi} from './world-ki.js';
import {createNativeBarriers} from './native-barriers.js';
import {createNativeInteraction} from './native-interaction.js';
import {createNativeHitRecovery} from './native-hit-recovery.js';
import {createNativeSenzu} from './native-senzu.js';
import {nativeItemIcon} from './native-item-icons.js';
import {createNativeEquipment} from './native-equipment.js';
import {createNativeRadio} from './native-radio.js';
import {createNativeModSave} from './native-mod-save.js';
import {createFrieza} from './frieza.js';
import {createDragonQuest} from './dragon-quest.js';
import {createCeilingEscape} from './ceiling-escape.js';
import {createBeastChallenge} from './beast-challenge.js';
import {createJochTrial} from './joch-trial.js';
import {createPowerIntro} from './power-intro.js';
import {createShenronEnding} from './shenron-ending.js';
import {buildQuickStart,buildFromBase,quickStartBase,quickStartLabels,quickStartRevision,isQuickStart,isLateStart} from './quick-start.js';
import {createWorldScars} from './world-scars.js';
import {createPlanetView} from './planet-view.js';
import {createKiArt} from './ki-art.js';
import {createKaiArt} from './kai-planet.js';
import {createSceneFastForward,sceneFastForwardRate} from './scene-fast-forward.js';
import {fetchDefaultRom,validateRom,cacheRom,cachedRom,forgetRom} from './rom-loader.js';
import {createDragonRadar} from './dragon-radar.js';
import {createScouter} from './scouter.js';
import {createNativeStatus} from './native-status.js';
import {createNativeNames,crownGoku} from './native-names.js';
import {createPotosGatekeeper} from './potos-story.js';
import {createSandship} from './sandship.js';
import {createWindowPlacement} from './window-placement.js';
import {createBattleRetry} from './battle-retry.js';
const effectsManifest=fetch(new URL('./native-effects.json',import.meta.url)).then(response=>{if(!response.ok)throw Error('Native effect descriptors could not be loaded.');return response.json();});
const $=id=>document.getElementById(id),snes=new window.Snes(),canvas=$('screen'),context=canvas.getContext('2d'),pixels=context.createImageData(512,480);
const message=text=>{$('lab-message').textContent=text;$('lab-message').hidden=!text;};
const battery=createBatteryStore({onError:()=>message('Browser storage is unavailable. Keep this page open to retain in-game saves.')});
const originalMode=document.body.dataset.mode==='original';
const player=document.querySelector('.player'),params=new URLSearchParams(location.search);
let debugMode=!originalMode||params.get('debug')==='true'||!!params.get('scene')||isQuickStart(params.get('start'));
function showDebug(){debugMode=true;document.querySelectorAll('[data-debug]').forEach(node=>node.hidden=false);}
if(debugMode)showDebug();
const logs=[];
const mod=new window.ManaMod(snes,{gokuUrl:'assets/sprites/goku.png',ssjUrl:'assets/sprites/ssj.png',onLog:text=>{logs.push(text);if(logs.length>100)logs.shift();if(!originalMode&&!text.startsWith('Mod:'))message(text);}});
mod.spriteLayer.drawKiAura=drawKiAura;
const title=createTitleLayer(snes.ppu);
const arrival=createArrival(snes,mod);
const sound=createKiSound(mod);
const audioOutput=createAudioOutput(snes,sound);
function stopAudio(){audioOutput.clear();sound.clear();}
mod.combatSound=createNativeCombatSound(snes,mod);
mod.gapFlight=createNativeGapFlight(snes,mod);
mod.feedback=createNativeFeedback(snes,mod);
mod.ownership=installNativeOamOwnership(snes);
mod.drawDemolitionEffects=layer=>drawDemolitionEffects(mod,layer);
mod.plants=createNativePlants(snes,{canCut:()=>mod.options.enabled&&mod.canAttack,sceneryReplacement:tile=>mod.localFlightHook?.breakScenery(tile),demolitionPlan:(tiles,attack)=>mod.localFlightHook?.dungeon.demolish(tiles,attack)??[],
  // Aboard the Sandship any punch or wave tears through bulkheads.
  demolishes:policy=>policy==='super-beam'||!!mod.sandship?.breakable&&['beam','objects'].includes(policy),onCut:result=>{
  mod.localFlightHook?.dungeon.invalidate();
  demolitionEffects(mod,result);
  mod.sandship?.onDemolish(result);
  // Watts's stalagmites keep his shortcut open from now on (native-story.js).
  for(const tile of result.tiles)if(typeof tile.stalagmite==='string')mod.barriers?.latch(tile.stalagmite);
  for(const tile of result.tiles)if(!tile.brazier)mod.effects.push({kind:'impact',x:tile.tx*16+8,y:tile.ty*16+8,dx:1,dy:0,life:8,max:8,super:false});
  if(result.tiles.length)mod.playSound('impact');
}});
mod.flight=createNativeFlight(snes,{enabled:()=>mod.options.enabled&&mod.gokuActive,canTakeOff:()=>mod.canAttack,onStart:()=>{
  mod.localFlight=false;mod.localLift=0;mod.flightTransition={kind:'takeoff',age:0};if(!mod.ceiling?.busy)mod.playSound('flight');
},onLand:({fortress})=>{mod.flightTransition={kind:'landing',age:0,fortress};},onDock:()=>mod.playSound('flight')});
mod.localFlightHook=createNativeLocalFlight(snes,{
  enabled:()=>mod.options.enabled&&mod.gokuActive,
  active:()=>mod.options.enabled&&mod.gokuActive&&(mod.localFlight||mod.charging)&&mod.canAttack,
  phase:()=>mod.localFlight,
  missingFloor:(x,y,l)=>!!(mod.frieza?.floorHole(x,y,l)||mod.sandship?.floorHole(x,y)),
  openAir:()=>!!mod.sandship?.openAir,
  onCross:({map,from,to})=>{
    mod.teleport?.gather(to);
    // Only a full crossing between Karon's piers before his ferry is
    // available is a sequence break. Routine gaps/ledges stay quiet.
    if(map===32&&!snes.ram[0xcf94]&&Math.min(from.y,to.y)<18*16&&Math.max(from.y,to.y)>=44*16)mod.radio?.defeatedBarrier('moon-ferry',{map});
  },
  onCarry:position=>mod.teleport?.gather(position),
  speed:()=>{
    const speed=mod.localFlight&&(mod.input&0x100)?(mod.options.superSaiyan?8:6):2;
    return mod.charging?speed/2:speed;
  },
});
mod.lightning=createChargeLightning(mod);
mod.teleport=createNativeTeleport(snes,mod,mod.localFlightHook);
mod.orbs=createNativeOrbs(snes,mod);
mod.story=createNativeStory(snes,mod);
mod.potosGatekeeper=createPotosGatekeeper(mod);
mod.sandship=createSandship(mod);
mod.windowPlacement=createWindowPlacement(snes,mod);
mod.worldKi=createWorldKi(snes,mod);
mod.barriers=createNativeBarriers(mod);
mod.interaction=createNativeInteraction(snes,mod);
mod.hitRecovery=createNativeHitRecovery(snes,mod);
mod.senzu=createNativeSenzu(snes,mod);
mod.itemIconKind=nativeItemIcon;
mod.equipment=createNativeEquipment(snes,mod);
mod.radio=createNativeRadio(snes,mod);
mod.quest=createDragonQuest(mod);
mod.ceiling=createCeilingEscape(mod);
mod.challenge=createBeastChallenge(snes,mod);
mod.trial=createJochTrial(snes,mod);
mod.powerIntro=createPowerIntro(mod);
mod.worldScars=createWorldScars(snes,mod);
mod.ending=createShenronEnding(snes,mod);
mod.frieza=createFrieza(snes,mod);
mod.nativeSave=createNativeModSave(snes,mod,battery);
const fastForward=createSceneFastForward(mod);
mod.radar=createDragonRadar(snes,mod);
mod.scouter=createScouter(snes,mod);
mod.statPage=createNativeStatus(snes,mod);
mod.names=createNativeNames(snes);
mod.planetView=createPlanetView(snes,mod);
mod.kiArt=createKiArt(snes);
mod.kaiArt=createKaiArt();
let loaded=false,running=false,busy=false,lastTime=0,accumulator=0,checkpoint=null,frameCount=0,fpsTime=performance.now();
let nameSeeded=false,originalBoot=false;
const battleRetry=createBattleRetry(mod,{
  onDefeat:()=>{clearInput();message('Goku has fallen. The planet is out of time.');},
  onGameOver:()=>{running=false;clearInput();stopAudio();pauseCard(true);message('Game over. The planet is gone. Start returns to the title; your saved files are unchanged.');},
});
let originalRom=null;
const quickCache=new Map();
let flightDialogue=null;
const controls=new GameInput();
const gamepads=new GamepadInput(controls,{
  fly,pause:()=>running?pause():play(),start:()=>{if(loaded&&!busy&&!running){play();return true;}return false;},
  disconnect:()=>mod.cancelInput(),
  status:label=>{const node=$('gamepad-status');if(node)node.textContent=label||'Connect a controller, then press a button.';},
});
const touch=mountTouchControls(document.querySelector('.touch-pad'),controls,{
  ready:()=>loaded&&!busy,resume:()=>{if(!running){play();return true;}return false;},fly,pause:()=>running?pause():play(),cancel:()=>mod.cancelInput(),
});
let audioContext=null,audioEnabled=false;
const nextPaint=()=>new Promise(resolve=>setTimeout(resolve,0));

function configure(){mod.configure({enabled:$('goku-enabled').checked,power:$('power-enabled').checked,superSaiyan:$('super-enabled').checked});}
function clearInput(){controls.clear();touch.clear();gamepads.suspend();snes.joypad1State=0;mod.cancelInput();}
mountPlayerShell(player,{clearInput});
function prefillName(){
  // Use the original editable name field and native redraw flag. A one-shot
  // signature prevents overwriting a name the player edits or clears later.
  if(!originalBoot||nameSeeded||mod.read8(0xe4)!==0||mod.read8(0xe5)!==0||mod.read8(0xa156)!==3||mod.read8(0xa157)!==0x12||mod.read8(0xa1cc)!==0||mod.read16(0x90d0)!==0x2022||mod.read16(0x9306)!==0x2058||mod.read16(0x9308)!==0x205c)return;
  [0x205c,0x2090,0x20b8].forEach((tile,i)=>{mod.write16(0x90d2+i*2,tile);mod.write16(0x9112+i*2,tile+2);});
  mod.write8(0xa1cc,3);mod.write8(0xa157,0x18);mod.write8(0xa20a,mod.read8(0xa20a)|2);nameSeeded=true;mod.nameEditor=true;
}
function step(mask=0,audible=false,skipPicture=false){
  if(!busy&&battleRetry.check())battleRetry.tick(()=>{
    // Only the native collapse/reaper animation runs here. No controls,
    // battery writes, retry snapshot or death-event warp can run beneath it.
    snes.joypad1State=0;mod.beforeFrame(0);snes.runFrame(skipPicture);mod.afterFrame();
  });
  else{
    mask=fastForward.input(mask);
    snes.joypad1State=mask;arrival.beforeFrame();mod.beforeFrame(mask);snes.runFrame(skipPicture);mod.afterFrame();prefillName();battery.tick();
    if(!busy)battleRetry.check();
  }
  if(audible&&audioEnabled&&audioContext?.state==='running'){
    audioOutput.frame(audioContext);
  }else {audioOutput.clear();snes.apu.dsp.sampleOffset=0;sound.update(null,false);}
}
// Every rendered frame updates these; write only changed values, since each
// DOM write can cost phones a style pass.
const optionBoxes=[['goku-enabled','enabled'],['power-enabled','power'],['super-enabled','superSaiyan']].map(([id,key])=>[$(id),key]);
const chargeBox=$('native-charge'),chargeBar=chargeBox.querySelector('i'),chargeText=chargeBox.querySelector('span');
let chargeWidth=null,chargeLabel=null;
function render(){
  snes.setPixels(pixels.data);context.putImageData(pixels,0,0);mod.draw(context);
  if(!loaded)return;
  const ratio=mod.charge/(mod.options.superSaiyan?45:90);
  if(!busy)for(const [box,key]of optionBoxes)if(box.checked!==!!mod.options[key])box.checked=mod.options[key];
  if(chargeBox.hidden!==!mod.charging)chargeBox.hidden=!mod.charging;
  const width=`${Math.min(1,ratio)*100}%`,label=ratio>=1?'HA!!!':'KA… ME… HA… ME…';
  if(width!==chargeWidth){chargeWidth=width;chargeBar.style.width=width;}
  if(label!==chargeLabel){chargeLabel=label;chargeText.textContent=label;}
  if(debugMode){
    const r=mod.status;
    $('engine-state').textContent=busy?'RUNNING EVENT':running?(r.worldFlight?'WORLD FLIGHT':'ORIGINAL ENGINE LIVE'):'PAUSED';
    const values=[['Map $00DC',r.map],['World position',`${r.x}, ${r.y}`],['Camera',`${r.cameraX}, ${r.cameraY}`],['HP $E182',r.hp],['Saiyan attack',r.attack],['Stamina $E1ED',r.staminaRemaining],['Hidden OAM',r.hiddenOamSlots.join(', ')||'—']];
    $('memory-readout').replaceChildren(...values.flatMap(([k,v])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;return[dt,dd];}));
  }
}
function pauseCard(gameOver=false){const card=$('native-pause');card.querySelector('strong').textContent=gameOver?'GAME OVER':'PAUSED';const label=gameOver?'Return to title':'Resume game';$('native-resume').setAttribute('aria-label',label);$('native-resume').title=label;card.querySelector('.pause-card>span')?.replaceChildren(gameOver?'Return to title · Space / Start':'Tap to resume · Space / Esc');}
function play(){if(!loaded||busy)return;if(battleRetry.gameOver){bootOriginal(originalRom,{testScenes:false});return;}pauseCard();running=true;lastTime=performance.now();fpsTime=lastTime;frameCount=0;accumulator=0;$('native-pause').hidden=true;$('native-toggle').querySelector('span').textContent='Pause';}
function pause(){running=false;clearInput();stopAudio();pauseCard(battleRetry.gameOver);if(loaded&&!busy)$('native-pause').hidden=false;$('native-toggle').querySelector('span').textContent='Resume';render();}
function tick(now){
  try{gamepads.poll(navigator.getGamepads?.()||[],{enabled:loaded&&!busy,focused:!document.hidden&&document.hasFocus()});}catch{/* The browser may disable controller access. Keyboard and touch remain available. */}
  if(running&&!busy){
    accumulator+=Math.min(.1,(now-lastTime)/1000);let steps=0;
    while(running&&accumulator>=1/60&&steps<4){
      const mask=controls.sample(),fast=fastForward.state(mask).active;
      if(fast){
        audioOutput.clear();
        // CPU, audio processor, DMA and events keep running; render only the
        // last frame. Bound each batch so touch release/pause stays responsive.
        const deadline=performance.now()+18;
        for(let i=1;i<sceneFastForwardRate&&fastForward.state(mask).active&&performance.now()<deadline;i++){step(mask,false,true);frameCount++;}
      }
      step(mask,!fast);frameCount++;
      accumulator-=1/60;steps++;if(fast){accumulator=0;break;}
    }
    if(steps)render();
    if(now-fpsTime>=1000){if(debugMode)$('fps').textContent=`${Math.round(frameCount*1000/(now-fpsTime))} FPS`;frameCount=0;fpsTime=now;}
  }
  lastTime=now;requestAnimationFrame(tick);
}

async function loadROM(source,{potos=false}={}){
  stopAudio();
  battleRetry.clear();pauseCard();
  const bytes=await validateRom(source);
  battery.flush();
  originalRom=bytes.slice();
  await Promise.all([mod.ready,mod.frieza.ready,mod.trial.ready,mod.kiArt.ready,mod.kaiArt.ready,mod.planetView.ready]);mod.spriteLayer.effects=createNativeEffects(bytes,await effectsManifest);mod.spriteLayer.impactArt={impactParts,drawImpact};mod.worldScars.load(bytes);mod.planetView.load(bytes);running=false;clearInput();mod.configure({enabled:false});
  const patched=window.gokuDialoguePatch(potos?window.potosPatch(bytes):window.originalGamePatch(bytes));
  if(!snes.loadRom(patched,true))throw Error('The SNES core rejected this ROM.');
  snes.reset(true);battery.attach(snes.cart,hash(bytes));mod.reset();arrival.load(bytes,{potos});flightDialogue?.dispose();flightDialogue=installFlightDialogue(snes.cart,()=>mod.options.enabled&&mod.gokuActive);mod.gapFlight.load();mod.senzu.load();mod.equipment.load();mod.scouter.load();mod.trial.load();mod.story.load();mod.names.load(bytes);nameSeeded=false;originalBoot=!potos;loaded=true;render();return patched;
}
async function pump(frames,buttons=[],{fast=false}={}){
  const mask=buttons.reduce((a,b)=>a|(1<<b),0);
  for(let i=0;i<frames;i+=20){
    const count=Math.min(20,frames-i);
    for(let j=0;j<count;j++)step(mask,false,fast&&j<count-1);
    if(!fast)render();await nextPaint();
  }
}
async function enableGameControls(){
  $('boot-screen').hidden=true;
  player?.classList.add('is-ready');
  for(const id of ['native-fly','native-toggle','native-save','native-start',...Object.keys(quickStartLabels).map(k=>`quick-${k}`)])if($(id))$(id).disabled=false;
  try{checkpoint=await checkpointStore();if(checkpoint?.state.romHash!==hash(snes.cart.data))checkpoint=null;}catch{checkpoint=null;}
  $('native-restore').disabled=!checkpoint;
}
async function bootOriginal(source,{testScenes=true}={}){
  if(busy)return;busy=true;$('boot-local').disabled=true;$('rom-file').disabled=true;
  $('boot-status').textContent='Starting game…';
  try{
    await loadROM(source);configure();await enableGameControls();
    message('');
  }catch(error){loaded=false;player?.classList.remove('is-ready');$('boot-screen').hidden=false;$('boot-status').textContent=error.message;throw error;}
  finally{busy=false;$('boot-local').disabled=false;$('rom-file').disabled=false;if(loaded){play();render();}}
  if(!testScenes)return;
  const requested=new URLSearchParams(location.search).get('start'),scene=new URLSearchParams(location.search).get('scene');
  if(loaded&&scene)await scenes.launch(scene).catch(error=>message(`Scene launch failed: ${error.message}`));
  else if(loaded&&isQuickStart(requested))await quickStart(requested);
  else if(loaded&&requested)message('Unknown test scene. Starting the normal game; available links are under Test scenes.');
}
async function bootPotos(source){
  if(busy)return;busy=true;$('boot-local').disabled=true;$('boot-track').hidden=false;$('rom-file').disabled=true;
  $('boot-status').textContent='Running the original startup and entering Potos…';
  try{
    await loadROM(source,{potos:true});
    const sequence=[[960],[2,[3]],[180],[2,[0]],[180],[2,[0]],[2],[2,[3]],[1600]],total=sequence.reduce((s,[f])=>s+f,0);let done=0;
    for(const[frames,buttons=[]]of sequence){
      for(let i=0;i<frames;i+=20){const count=Math.min(20,frames-i);await pump(count,buttons);done+=count;$('boot-progress').style.width=`${done/total*100}%`;}
    }
    if(mod.read16(0xdc)!==131)throw Error('Startup did not reach Potos. Reload the page and try again.');
    // Original six-byte name field, using the game's own character encoding.
    crownGoku(snes.ram);configure();step(0);render();
    await enableGameControls();
    message('Potos is live. X punches; Shift+C charges Kamehameha. Shift+D takes off; D fast-forwards dialogue.');
  }catch(error){loaded=false;$('boot-status').textContent=error.message;message(error.message);throw error;}
  finally{busy=false;$('boot-local').disabled=false;$('rom-file').disabled=false;if(loaded){play();render();}}
}

async function fly(){
  if(!loaded||busy)return;
  if(!arrival.arrived){message('Goku has not arrived yet. Keep following the original opening.');return;}
  if(mod.ceiling.busy)return;
  if(!mod.worldFlight&&mod.ceiling.bossActive){message('Finish the boss fight before taking flight.');return;}
  if(!mod.worldFlight&&!mod.canAttack){message('Finish the current dialogue or close the ring before taking flight.');return;}
  if(mod.worldFlight){message('Flight: Z (SNES A) ascends; X (SNES B) descends to land. Shift+C / L+Y charges Kamehameha.');return mod.status;}
  clearInput();
  if(mod.requestFlight())message('Taking flight! Z (SNES A) ascends; X (SNES B) descends to land. Shift+C / L+Y charges Kamehameha.');
  else{message('Finish this scene before taking flight, or move to the next room.');return mod.status;}
  if(!running)play();render();
  return mod.status;
}
async function saveCheckpoint(){
  if(!loaded||busy)return;
  checkpoint={state:{...snapshot(snes),arrival:arrival.snapshot(),goku:mod.snapshot()},form:mod.options.superSaiyan,facing:mod.facing,nameEditor:mod.nameEditor,nameSeeded,originalBoot,time:Date.now()};
  $('native-restore').disabled=false;
  try{await checkpointStore(checkpoint);message('Checkpoint saved in this browser. Load your ROM next time, then Restore checkpoint.');}
  catch{message('Checkpoint saved for this session. Browser storage is unavailable.');}
}
function restoreCheckpoint(){
  if(!loaded||!checkpoint||busy)return;clearInput();
  stopAudio();battleRetry.clear();pauseCard();
  try{restore(snes,checkpoint.state);mod.restore(checkpoint.state.goku);arrival.restore(checkpoint.state.arrival);if(!checkpoint.state.goku){mod.options.superSaiyan=!!checkpoint.form;mod.facing=checkpoint.facing||0;}mod.nameEditor=!!checkpoint.nameEditor;nameSeeded=checkpoint.nameSeeded??(mod.nameEditor||nameSeeded);originalBoot=checkpoint.originalBoot??originalBoot;clearInput();render();message('Checkpoint restored.');}
  catch(error){message(error.message);}
}

const captureQuick=()=>({state:{...snapshot(snes),arrival:arrival.snapshot(),goku:mod.snapshot()},nameSeeded,nameEditor:mod.nameEditor,originalBoot});
function applyQuick(saved){battleRetry.clear();pauseCard();const saves=snes.cart.sram.slice();restore(snes,saved.state);snes.cart.sram.set(saves);mod.restore(saved.state.goku);arrival.restore(saved.state.arrival);nameSeeded=!!saved.nameSeeded;mod.nameEditor=!!saved.nameEditor;originalBoot=!!saved.originalBoot;clearInput();render();}
async function quickStart(kind){
  if(!loaded||busy||!isQuickStart(kind))return false;
  showDebug();
  const backup=captureQuick(),wasRunning=running,source=originalRom;
  busy=true;running=false;clearInput();stopAudio();$('native-pause').hidden=true;
  if($('test-loading'))$('test-loading').hidden=false;
  $('boot-local').disabled=true;$('rom-file').disabled=true;
  for(const id of Object.keys(quickStartLabels).map(k=>`quick-${k}`))if($(id))$(id).disabled=true;
  const key=slot=>`${quickStartRevision}:${hash(snes.cart.data)}:${mod.story.layout}:${slot}`;
  const compatible=saved=>saved?.state?.goku?.story?.layout===mod.story.layout;
  const cache=async(slot,value)=>{quickCache.set(key(slot),value);try{await checkpointStore(value,key(slot));}catch{/* Session cache still works without IndexedDB. */}};
  let success=false;
  try{
    let saved=quickCache.get(key(kind));
    if(!saved)try{saved=await checkpointStore(undefined,key(kind));}catch{/* Build locally. */}
    if(compatible(saved)){applyQuick(saved);quickCache.set(key(kind),saved);}
    else {
     const base=quickStartBase(kind);
     let late=base?quickCache.get(key(base)):null;
     if(!late&&base)try{late=await checkpointStore(undefined,key(base));}catch{}
     const callbacks={pump:(frames,buttons)=>pump(frames,buttons,{fast:true}),mod,arrival,capture:captureQuick,cache,progress:text=>{message(text);if($('test-loading'))$('test-loading').textContent=text;}};
     if(compatible(late)){applyQuick(late);await buildFromBase(kind,callbacks);}
     else await buildQuickStart(kind,{
      fresh:async()=>{await loadROM(source);mod.configure({enabled:true,power:true,superSaiyan:false});},
      ...callbacks,
    });
    }
    success=true;message(`${quickStartLabels[kind]} ready — ?start=${kind}. Your manual checkpoint is unchanged.`);
  }catch(error){
    // Rebuild the original cartridge/adapters if the user came from the Potos
    // test entry. Restore the complete state instead of abandoning their run.
    await loadROM(source,{potos:!backup.originalBoot});applyQuick(backup);message(`Quick start failed: ${error.message} Your game was restored.`);
  }finally{
    busy=false;$('boot-local').disabled=false;$('rom-file').disabled=false;
    if($('test-loading'))$('test-loading').hidden=true;
    for(const id of Object.keys(quickStartLabels).map(k=>`quick-${k}`))if($(id))$(id).disabled=false;
    if(success||wasRunning)play();else pause();render();
  }
  return success;
}

const boot=originalMode?bootOriginal:bootPotos;
let rememberedRom=null;
async function loadDefault(){
  $('boot-local').disabled=true;$('rom-file').disabled=true;
  if($('boot-forget'))$('boot-forget').hidden=true;
  $('boot-status').textContent='Loading game…';
  const found=await fetchDefaultRom();
  if(found){try{await boot(found.bytes);return;}catch{/* The boot status explains the error. */}}
  const cached=await cachedRom();
  if(cached){
    rememberedRom=cached;
    $('boot-status').textContent='Your Secret of Mana (USA) ROM is remembered on this device.';
    $('boot-local').textContent='Play';
    if($('boot-forget'))$('boot-forget').hidden=false;
  }else{
    rememberedRom=null;
    $('boot-status').textContent='Choose your Secret of Mana (USA) ROM to play. It stays in this browser.';
    $('boot-local').textContent='Choose ROM';
  }
  $('boot-local').disabled=false;$('rom-file').disabled=false;
}
// The main player checks automatically; the developer Potos entry checks
// when Start is pressed because building its shortcut takes several seconds.
let defaultChecked=originalMode;
$('boot-local').addEventListener('click',()=>{
  if(rememberedRom){boot(rememberedRom).catch(()=>{});return;}
  if(defaultChecked)$('rom-file').click();else{defaultChecked=true;loadDefault();}
});
$('boot-forget')?.addEventListener('click',async()=>{
  await forgetRom();rememberedRom=null;
  $('boot-forget').hidden=true;
  $('boot-local').textContent='Choose ROM';
  $('boot-status').textContent='Choose your Secret of Mana (USA) ROM to play. Your in-game saves are kept.';
});
$('rom-file').addEventListener('change',async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    await boot(new Uint8Array(await file.arrayBuffer()));
    if(originalRom){rememberedRom=originalRom;await cacheRom(originalRom);}
  }catch{}
  e.target.value='';
});
for(const id of ['goku-enabled','power-enabled','super-enabled'])$(id).addEventListener('change',configure);
$('native-fly').addEventListener('click',fly);$('native-toggle').addEventListener('click',()=>running?pause():play());$('native-resume').addEventListener('click',play);
$('native-save').addEventListener('click',saveCheckpoint);$('native-restore').addEventListener('click',restoreCheckpoint);
for(const[kind,label]of Object.entries(quickStartLabels)){
  if($('quick-checkpoints')){
    const item=document.createElement('div'),button=document.createElement('button'),link=document.createElement('a');
    button.id=`quick-${kind}`;button.disabled=true;button.textContent=label;
    link.href=`?start=${kind}`;link.textContent=`?start=${kind}`;link.setAttribute('aria-label',`${label}: direct link`);
    item.append(button,link);$('quick-checkpoints').append(item);
  }
  $(`quick-${kind}`)?.addEventListener('click',()=>quickStart(kind));
}
const soundButton=document.createElement('button');soundButton.innerHTML='<span>Sound on</span>';$('native-save').before(soundButton);
// Touch-first browsers (iOS Safari especially) glitch with the smallest
// hardware buffer; the streaming worklet keeps effects in sync either way.
const touchFirst=matchMedia?.('(pointer: coarse)').matches||navigator.maxTouchPoints>1;
async function activateAudio(){
  try{
    if(!audioContext){
      audioContext=new AudioContext({latencyHint:touchFirst?'balanced':'interactive'});
      // iOS suspends or interrupts the context after calls, Siri or app
      // switches. Re-prime the stream when it returns instead of replaying
      // a stale queue.
      audioContext.addEventListener('statechange',()=>{audioOutput.clear();});
    }
    const ready=audioOutput.prepare(audioContext);await audioContext.resume();await ready;
    audioEnabled=true;audioOutput.clear();soundButton.querySelector('span').textContent='Mute';
  }
  catch{message('Audio is unavailable in this browser.');}
}
// A context that iOS interrupted only resumes from a user gesture.
function resumeAudio(){if(audioEnabled&&audioContext&&audioContext.state!=='running')audioContext.resume().catch(()=>{});}
for(const type of ['pointerdown','touchend','keydown'])window.addEventListener(type,resumeAudio,{passive:true});
soundButton.addEventListener('click',()=>{if(audioEnabled){audioEnabled=false;stopAudio();soundButton.querySelector('span').textContent='Sound on';}else activateAudio();});
if(originalMode){
  // The desktop shell permits audio without a pointer gesture, so a controller
  // can start the self-contained game with sound in Steam Gaming Mode.
  if(location.protocol==='goku:')activateAudio();
  window.addEventListener('pointerdown',e=>{if(!audioContext&&!soundButton.contains(e.target))activateAudio();},{once:true});
  window.addEventListener('keydown',e=>{if(!audioContext&&!soundButton.contains(e.target))activateAudio();},{once:true});
}
$('native-start')?.addEventListener('click',()=>{if(loaded&&!busy){if(!running)play();else controls.pulse(3);canvas.focus();}});
$('show-touch')?.addEventListener('change',e=>{document.querySelector('.player').classList.toggle('show-touch',e.target.checked);touch.clear();});
window.addEventListener('keydown',e=>{
  if(!loaded||busy||e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement)return;
  if(location.protocol==='goku:'&&(e.code==='F5'||e.code==='F9')){
    e.preventDefault();if(!e.repeat){if(e.code==='F5')saveCheckpoint();else restoreCheckpoint();}return;
  }
  if(keymap[e.code]!==undefined){e.preventDefault();if(e.repeat)return;const bit=keymap[e.code];if(!running&&bit===3)play();else if(running)controls.press(e.code,bit);return;}
  if(e.code==='Escape'){e.preventDefault();if(e.repeat)return;
    if(e.code==='Escape')running?pause():play();
  }
});
window.addEventListener('keyup',e=>controls.release(e.code));
window.addEventListener('blur',()=>{clearInput();if(!busy&&loaded)pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){battery.flush();clearInput();if(!busy&&loaded)pause();}else resumeAudio();});
window.addEventListener('pagehide',()=>battery.flush());
window.addEventListener('mana-log',e=>{logs.push(e.detail);if(logs.length>100)logs.shift();});

// Scene debugger (testing only): ?scene=<id> or mana.scenes.launch(id).
// The graph is crawled from the pristine ROM on first use; see
// engine/scene-graph.js, engine/scene-catalog.json and scenes.html.
const scenes={
  status:null,graphPromise:null,
  async graph(){
    this.graphPromise??=(async()=>{
      const [{buildSceneGraph},catalog]=await Promise.all([import('./scene-graph.js'),fetch(new URL('./scene-catalog.json',import.meta.url)).then(r=>r.json())]);
      return{catalog,graph:buildSceneGraph(originalRom,{catalog})};
    })();
    return this.graphPromise;
  },
  async launch(id,{base=null,play:resume=true}={}){
    if(!loaded)throw Error('Load the ROM first.');
    const [{launchScene},{catalog,graph}]=await Promise.all([import('./scene-launcher.js'),this.graph()]);
    const scene=catalog.scenes.find(s=>s.id===id);if(!scene)throw Error(`Unknown scene ${id}`);
    showDebug();
    this.status={scene:id,running:true,steps:[]};
    const launch=base==='current'?{...scene,launch:{...scene.launch,start:undefined,base:'current'}}:scene;
    try{
      this.status=await launchScene(window.mana,launch,{graph,quickStart,log:text=>{this.status.steps.push(text);message(`Scene ${id}: ${text}`);}});
      message(`Scene ${scene.title} ready — ?scene=${id}`);if(resume)play();
    }catch(error){this.status={scene:id,ok:false,error:error.message,steps:this.status.steps};throw error;}
    finally{this.status.running=false;render();}
    return this.status;
  },
};
window.mana={snes,mod,scenes,title,arrival,battery,battleRetry,bootOriginal,bootPotos,fly,play,pause,render,configure,logs,controls,gamepads,fastForward,audioOutput,sound,
  run(frames=1,buttons=[]){running=false;const mask=buttons.reduce((a,b)=>a|1<<b,0);for(let i=0;i<frames;i++)step(mask);render();return mod.status;},
  snapshot:()=>({...snapshot(snes),arrival:arrival.snapshot(),goku:mod.snapshot(),opening:{nameSeeded,originalBoot}}),restore:state=>{stopAudio();battleRetry.clear();pauseCard();controls.clear();restore(snes,state);mod.restore(state.goku);arrival.restore(state.arrival);nameSeeded=state.opening?.nameSeeded??nameSeeded;originalBoot=state.opening?.originalBoot??originalBoot;render();},
  saveCheckpoint,restoreCheckpoint,quickStart,hash,
  read8:addr=>mod.read8(addr),read16:addr=>mod.read16(addr),write8:(addr,v)=>mod.write8(addr,v),write16:(addr,v)=>mod.write16(addr,v),
  get ready(){return loaded&&!busy;},get running(){return running;},get pixels(){return pixels.data;}
};
requestAnimationFrame(tick);

if(originalMode)loadDefault();
