
(function(){
"use strict";
var canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
var stage=document.getElementById('stage');
var W=0,H=0,DPR=1;
var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var synImg=new Image();synImg.src=window.SYN_IMG;
var tataImg=new Image();tataImg.src=window.TATA_IMG;
function faceReady(img){return img&&img.complete&&img.naturalWidth>0;}
function resize(){
  DPR=Math.min(window.devicePixelRatio||1,2);
  W=stage.clientWidth;H=stage.clientHeight;
  canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);
  ctx.setTransform(DPR,0,0,DPR,0,0);
  layoutPlants();
  if(S&&S.mode==='idle'){S.px=W/2;S.py=H*0.58;if(S.dad){S.dad.x=W*0.15;S.dad.y=H*0.68;}}
}
window.addEventListener('resize',resize);

/* ---------------- audio (synth, no files) ---------------- */
var AC=null,soundOn=true;
function audio(){ if(!AC){ try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){} } if(AC&&AC.state==='suspended')AC.resume(); return AC; }
function tone(f,dur,type,vol,slide){
  if(!soundOn)return; var ac=audio(); if(!ac)return;
  var o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
  o.type=type||'sine';o.frequency.setValueAtTime(f,t);
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,slide),t+dur);
  g.gain.setValueAtTime(vol||.12,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+dur+.02);
}
var sfx={
  orb:function(c){tone(620+Math.min(c,24)*28,.12,'sine',.09,980+Math.min(c,24)*36);},
  hurt:function(){tone(220,.22,'sawtooth',.14,70);},
  dash:function(){tone(300,.18,'triangle',.1,900);},
  bloom:function(){[523,659,784,1046].forEach(function(f,i){setTimeout(function(){tone(f,.3,'sine',.11);},i*70);});},
  nova:function(){tone(160,.7,'sawtooth',.12,1400);tone(80,.8,'sine',.16,420);},
  pop:function(){tone(420,.1,'square',.05,140);},
  wave:function(){[392,523,659].forEach(function(f,i){setTimeout(function(){tone(f,.25,'triangle',.1);},i*90);});},
  over:function(){[440,349,262,196].forEach(function(f,i){setTimeout(function(){tone(f,.4,'triangle',.12);},i*180);});}
};

/* ---------------- state ---------------- */
var S=null,best=0,raf=0,lastT=0,time=0;
var keys={},joyVec={x:0,y:0,active:false};
function rnd(a,b){return a+Math.random()*(b-a);}
function dist2(ax,ay,bx,by){var dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;}
function clamp(v,a,b){return v<a?a:v>b?b:v;}

var PLANT_SPOTS=[[.14,.24],[.5,.16],[.86,.24],[.12,.62],[.88,.62],[.32,.82],[.68,.82]];
var FLOWER_COLORS=['#f472b6','#e879f9','#fbbf24','#22d3ee','#a78bfa','#fb7185','#bef264'];
function layoutPlants(){
  if(!S)return;
  S.plants.forEach(function(p,i){p.x=PLANT_SPOTS[i][0]*W;p.y=PLANT_SPOTS[i][1]*H;});
}
function newPlant(i){
  return {x:PLANT_SPOTS[i][0]*(W||800),y:PLANT_SPOTS[i][1]*(H||600),water:rnd(45,70),growth:rnd(5,30),
    color:FLOWER_COLORS[i%FLOWER_COLORS.length],phase:rnd(0,6.28),bloomT:0,dead:false,shake:0};
}
function newGame(){
  S={mode:'playing',score:0,wave:0,combo:0,comboT:0,comboMax:3.2,blooms:0,kills:0,
     hp:100,maxHp:100,energy:35,shake:0,flash:0,slow:0,
     px:W/2,py:H*0.55,vx:0,vy:0,face:1,invuln:0,dashT:0,dashCd:0,dashCdMax:1.6,
     speed:265,magnet:95,aura:105,novaR:230,
     enemies:[],orbs:[],parts:[],texts:[],rings:[],trail:[],
     dad:{x:66,y:Math.max(170,H*0.32),vx:0,vy:0,r:36,stun:1.2,talkT:2.5,phrase:0,trail:[]},
     plants:PLANT_SPOTS.map(function(_,i){return newPlant(i);}),
     spawnQueue:0,spawnT:0,waveState:'banner',waveT:0,orbT:0};
  for(var i=0;i<10;i++)spawnOrb();
  nextWave();
  updateHUD();
}
function nextWave(){
  S.wave++;S.waveState='fighting';
  S.spawnQueue=4+S.wave*3;S.spawnT=0.6;
  if(S.dad)S.dad.stun=Math.max(S.dad.stun,1.0);
  S.plants.forEach(function(p){if(p.dead){p.dead=false;p.water=55;p.growth=10;}});
  banner('FALA '+S.wave, S.wave===1?'ucieka przed tatą • zbieraj światło':(S.wave%5===0?'⚠ tata przyspiesza!':'tata coraz szybszy…'));
  sfx.wave();updateHUD();
}
var bannerTimer=0;
function banner(main,small){
  var b=document.getElementById('waveBanner');
  b.innerHTML=main+(small?'<small>'+small+'</small>':'');
  b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer=setTimeout(function(){b.classList.remove('show');},1700);
}

/* ---------------- spawning ---------------- */
function spawnOrb(x,y,burst){
  var a=rnd(0,6.28),d=burst?rnd(30,110):0;
  S.orbs.push({x:x!==undefined?x+Math.cos(a)*d:rnd(40,Math.max(60,W-40)),
               y:y!==undefined?y+Math.sin(a)*d:rnd(90,Math.max(120,H-60)),
               vx:burst?Math.cos(a)*rnd(60,170):0,vy:burst?Math.sin(a)*rnd(60,170):0,
               r:rnd(5,8),phase:rnd(0,6.28),life:14});
}
function spawnEnemy(){
  var side=Math.floor(rnd(0,4)),x,y;
  if(side===0){x=rnd(0,W);y=-30;}else if(side===1){x=rnd(0,W);y=H+30;}
  else if(side===2){x=-30;y=rnd(0,H);}else{x=W+30;y=rnd(0,H);}
  var roll=Math.random(),type='shade';
  if(S.wave>=3&&roll<0.22)type='dart';
  if(S.wave>=5&&roll>0.86)type='brute';
  if(S.wave%5===0&&S.spawnQueue===1&&S.wave>=5)type='brute';
  var base={shade:{r:19,hp:2,sp:62,dmg:12,pts:60},dart:{r:13,hp:1,sp:128,dmg:9,pts:80},brute:{r:34,hp:9,sp:40,dmg:24,pts:300}}[type];
  var hpScale=1+(S.wave-1)*0.14;
  S.enemies.push({x:x,y:y,vx:0,vy:0,type:type,r:base.r,hp:base.hp*hpScale,maxHp:base.hp*hpScale,
    sp:base.sp*rnd(.85,1.15)*(1+S.wave*0.02),dmg:base.dmg,pts:base.pts,phase:rnd(0,6.28),
    targetPlant:Math.random()<0.45,hitT:0,wob:rnd(2,4)});
}
function burst(x,y,color,n,power,size){
  if(reduced)n=Math.ceil(n/2);
  for(var i=0;i<n;i++){
    if(S.parts.length>420)break;
    var a=rnd(0,6.28),v=rnd(power*0.25,power);
    S.parts.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-30,life:rnd(.35,.9),max:.9,r:rnd(1.5,size||4),color:color});
  }
}
function floatText(x,y,txt,color,big){
  S.texts.push({x:x,y:y,txt:txt,color:color||'#ecfccb',life:1.15,big:!!big});
}
function addScore(n,x,y,label){
  var mult=1+Math.floor(S.combo/8);
  var gained=Math.round(n*mult);
  S.score+=gained;
  if(x!==undefined)floatText(x,y,(label||('+'+gained)),mult>1?'#f0abfc':'#d9f99d',gained>=250);
  updateHUD();
}

/* ---------------- actions ---------------- */
function doDash(){
  if(!S||S.mode!=='playing'||S.dashCd>0)return;
  var dx=joyVec.x,dy=joyVec.y;
  if(keys.left)dx-=1;if(keys.right)dx+=1;if(keys.up)dy-=1;if(keys.down)dy+=1;
  var m=Math.hypot(dx,dy);
  if(m<0.1){dx=S.face;dy=0;m=1;}
  S.vx=dx/m*760;S.vy=dy/m*760;
  S.dashT=0.22;S.dashCd=S.dashCdMax;S.invuln=Math.max(S.invuln,0.3);
  burst(S.px,S.py,'#fde68a',14,180,3.5);sfx.dash();
}
function doNova(){
  if(!S||S.mode!=='playing'||S.energy<100)return;
  S.energy=0;S.flash=0.5;S.shake=reduced?0:14;
  S.rings.push({x:S.px,y:S.py,r:10,max:S.novaR,life:0.55,color:'#e879f9'});
  S.rings.push({x:S.px,y:S.py,r:4,max:S.novaR*0.7,life:0.7,color:'#a3e635'});
  burst(S.px,S.py,'#f0abfc',60,420,5);burst(S.px,S.py,'#bef264',40,300,4);
  var killed=0;
  S.enemies.forEach(function(e){
    if(dist2(e.x,e.y,S.px,S.py)<S.novaR*S.novaR){e.hp=0;killed++;}
  });
  S.plants.forEach(function(p){if(!p.dead)p.water=clamp(p.water+38,0,100);});
  if(S.dad&&dist2(S.dad.x,S.dad.y,S.px,S.py)<(S.novaR+90)*(S.novaR+90)){
    var na=Math.atan2(S.dad.y-S.py,S.dad.x-S.px);
    S.dad.vx=Math.cos(na)*640;S.dad.vy=Math.sin(na)*640;S.dad.stun=1.7;
    floatText(S.dad.x,S.dad.y-52,'Tata odrzucony! 💨','#fdba74',true);
  }
  floatText(S.px,S.py-56,'🌸 NOVA ROZKWITU!','#f0abfc',true);
  sfx.nova();updateHUD();
}
function hurtPlayer(dmg,x,y){
  if(S.invuln>0||S.dashT>0)return;
  S.hp-=dmg;S.invuln=0.9;S.combo=0;S.comboT=0;
  S.shake=reduced?0:10;S.flash=Math.max(S.flash,0.25);
  burst(S.px,S.py,'#fb7185',22,260,4);
  floatText(S.px,S.py-40,'-'+dmg+' ❤️','#fda4af',true);
  var a=Math.atan2(S.py-y,S.px-x);S.vx+=Math.cos(a)*340;S.vy+=Math.sin(a)*340;
  sfx.hurt();updateHUD();
  if(S.hp<=0){S.hp=0;gameOver();}
}
function gameOver(){
  S.mode='over';best=Math.max(best,S.score);
  burst(S.px,S.py,'#bef264',70,380,5);
  document.body.classList.remove('playing');
  document.getElementById('finalScore').textContent=S.score.toLocaleString('pl-PL');
  document.getElementById('finalWave').textContent=S.wave;
  document.getElementById('finalBlooms').textContent=S.blooms;
  document.getElementById('finalBest').textContent=best.toLocaleString('pl-PL');
  document.getElementById('overTitle').textContent=S.wave>=8?'Legenda ucieczki! 🌟':S.wave>=5?'Tata Cię złapał… ale co to była za ucieczka! 😄':'Tata Cię złapał! 😄';
  setTimeout(function(){document.getElementById('overScreen').hidden=false;},650);
  sfx.over();
}

/* ---------------- upgrades ---------------- */
var UPGRADES=[
 {ic:'❤️',name:'Serce ogrodu',desc:'+25 maks. życia i pełne leczenie',apply:function(){S.maxHp+=25;S.hp=S.maxHp;}},
 {ic:'👟',name:'Wietrzne stopy',desc:'+14% prędkości ruchu',apply:function(){S.speed*=1.14;}},
 {ic:'🧲',name:'Magnes światła',desc:'Krople lecą do Ciebie z dużo dalej',apply:function(){S.magnet+=70;}},
 {ic:'💧',name:'Szersza aura',desc:'Podlewasz rośliny z większej odległości',apply:function(){S.aura+=34;}},
 {ic:'⚡',name:'Szybki ryw',desc:'Ryw odnawia się 35% szybciej',apply:function(){S.dashCdMax*=0.65;}},
 {ic:'🌸',name:'Wielka NOVA',desc:'+45% zasięgu NOVA rozkwitu',apply:function(){S.novaR*=1.45;}},
 {ic:'🔥',name:'Długie combo',desc:'Combo trzyma się znacznie dłużej',apply:function(){S.comboMax+=1.6;}},
 {ic:'🌱',name:'Deszcz życia',desc:'Wszystkie rośliny +60 wody i +20 wzrostu',apply:function(){S.plants.forEach(function(p){if(!p.dead){p.water=clamp(p.water+60,0,100);p.growth=clamp(p.growth+20,0,100);}});}}
];
function showUpgrade(){
  S.mode='upgrade';
  document.getElementById('upgradeTitle').textContent='Fala '+S.wave+' przetrwana! 🎉';
  var pool=UPGRADES.slice(),picks=[];
  for(var i=0;i<3;i++)picks.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
  var grid=document.getElementById('upGrid');grid.innerHTML='';
  picks.forEach(function(u){
    var b=document.createElement('button');b.className='upBtn';
    b.innerHTML='<span class="ic">'+u.ic+'</span><span><b>'+u.name+'</b><span>'+u.desc+'</span></span>';
    b.addEventListener('click',function(){
      u.apply();audio();tone(784,.25,'sine',.12,1175);
      document.getElementById('upgradeScreen').hidden=true;
      S.mode='playing';S.hp=clamp(S.hp+12,0,S.maxHp);
      nextWave();updateHUD();
    });
    grid.appendChild(b);
  });
  document.getElementById('upgradeScreen').hidden=false;
}

/* ---------------- update ---------------- */
function update(dt){
  time+=dt;
  if(!S)return;
  // particles/texts/rings always animate (even on game-over burst)
  S.parts=S.parts.filter(function(p){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=260*dt;p.vx*=0.98;return p.life>0;});
  S.texts=S.texts.filter(function(t){t.life-=dt;t.y-=44*dt;return t.life>0;});
  S.rings=S.rings.filter(function(r){r.life-=dt;r.r+=(r.max-r.r)*dt*7;return r.life>0;});
  S.flash=Math.max(0,S.flash-dt*1.4);
  S.shake=Math.max(0,S.shake-dt*38);
  if(S.mode!=='playing')return;

  // --- movement
  var dx=joyVec.x,dy=joyVec.y;
  if(keys.left)dx-=1;if(keys.right)dx+=1;if(keys.up)dy-=1;if(keys.down)dy+=1;
  var m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;m=1;}
  if(S.dashT>0){S.dashT-=dt;}
  else{
    var accel=2600;
    S.vx+=dx*accel*dt;S.vy+=dy*accel*dt;
    var damp=Math.exp(-7*dt);S.vx*=damp;S.vy*=damp;
    var sp=Math.hypot(S.vx,S.vy),max=S.speed;
    if(sp>max){S.vx*=max/sp;S.vy*=max/sp;}
  }
  S.px=clamp(S.px+S.vx*dt,30,W-30);
  S.py=clamp(S.py+S.vy*dt,70,H-30);
  if(Math.abs(S.vx)>24)S.face=S.vx>0?1:-1;
  S.invuln=Math.max(0,S.invuln-dt);
  S.dashCd=Math.max(0,S.dashCd-dt);
  S.trail.push({x:S.px,y:S.py,life:.34});
  if(S.trail.length>26)S.trail.shift();
  S.trail.forEach(function(t){t.life-=dt;});

  // combo decay
  if(S.comboT>0){S.comboT-=dt;if(S.comboT<=0)S.combo=0;}

  // --- spawning
  if(S.spawnQueue>0){
    S.spawnT-=dt;
    if(S.spawnT<=0){spawnEnemy();S.spawnQueue--;S.spawnT=Math.max(.28,1.15-S.wave*0.07);}
  }else if(S.enemies.length===0&&S.waveState==='fighting'){
    S.waveState='done';
    addScore(150+S.wave*50,S.px,S.py-64,'FALA CZYSTA! +'+(150+S.wave*50));
    burst(S.px,S.py,'#bef264',36,300,4);
    setTimeout(function(){if(S&&S.mode==='playing')showUpgrade();},750);
  }
  S.orbT-=dt;
  if(S.orbT<=0){S.orbT=1.5;if(S.orbs.length<16)spawnOrb();}

  // --- plants: dry out, get watered by aura, bloom
  S.plants.forEach(function(p){
    if(p.dead)return;
    p.bloomT=Math.max(0,p.bloomT-dt);
    p.shake=Math.max(0,p.shake-dt*3);
    var near=dist2(p.x,p.y,S.px,S.py)<S.aura*S.aura;
    if(near){
      p.water=clamp(p.water+30*dt,0,100);
      if(Math.random()<dt*9)S.parts.push({x:S.px+rnd(-16,16),y:S.py-8,vx:(p.x-S.px)*1.4+rnd(-20,20),vy:-70,life:.5,max:.5,r:2.6,color:'#7dd3fc'});
    }else{
      p.water=clamp(p.water-(1.5+S.wave*0.12)*dt,0,100);
    }
    if(p.water>55){
      p.growth+=dt*7.5;
      if(p.growth>=100){
        p.growth=32;p.bloomT=2.4;S.blooms++;
        addScore(500,p.x,p.y-92,'🌸 ROZKWIT +500');
        burst(p.x,p.y-64,p.color,44,300,4.5);burst(p.x,p.y-64,'#fef9c3',22,200,3);
        S.energy=clamp(S.energy+22,0,100);S.hp=clamp(S.hp+6,0,S.maxHp);
        for(var i=0;i<4;i++)spawnOrb(p.x,p.y-50,true);
        sfx.bloom();updateHUD();
      }
    }else if(p.water<=0){
      p.growth-=dt*4;
      if(p.growth<=-25){
        p.dead=true;p.growth=0;
        floatText(p.x,p.y-70,'🥀 roślina uschła','#fda4af',true);
        burst(p.x,p.y-40,'#78716c',26,200,4);sfx.pop();
      }
    }
  });

  // --- enemies
  var alivePlants=S.plants.filter(function(p){return !p.dead;});
  S.enemies.forEach(function(e){
    e.hitT=Math.max(0,e.hitT-dt);
    var tx=S.px,ty=S.py;
    if(e.targetPlant&&alivePlants.length){
      var bp=alivePlants[0],bd=1e18;
      alivePlants.forEach(function(p){var d=dist2(p.x,p.y,e.x,e.y);if(d<bd){bd=d;bp=p;}});
      tx=bp.x;ty=bp.y-26;
      if(bd<(e.r+34)*(e.r+34)){
        bp.water=clamp(bp.water-13*dt,0,100);bp.shake=1;
        if(Math.random()<dt*6)burst(bp.x,bp.y-40,'#a8a29e',2,90,3);
      }
    }
    var a=Math.atan2(ty-e.y,tx-e.x)+Math.sin(time*e.wob+e.phase)*0.35;
    e.vx+=Math.cos(a)*e.sp*2.2*dt;e.vy+=Math.sin(a)*e.sp*2.2*dt;
    var esp=Math.hypot(e.vx,e.vy);
    if(esp>e.sp){e.vx*=e.sp/esp;e.vy*=e.sp/esp;}
    e.x+=e.vx*dt;e.y+=e.vy*dt;
    // dashing through an enemy damages it
    if(S.dashT>0&&dist2(e.x,e.y,S.px,S.py)<(e.r+30)*(e.r+30)&&e.hitT<=0){
      e.hp-=1;e.hitT=0.35;
      var ka=Math.atan2(e.y-S.py,e.x-S.px);e.vx+=Math.cos(ka)*380;e.vy+=Math.sin(ka)*380;
      burst(e.x,e.y,'#fde68a',14,240,3.5);sfx.pop();
    }
    else if(dist2(e.x,e.y,S.px,S.py)<(e.r+25)*(e.r+25)){
      hurtPlayer(e.dmg,e.x,e.y);
      var pa=Math.atan2(e.y-S.py,e.x-S.px);e.vx+=Math.cos(pa)*300;e.vy+=Math.sin(pa)*300;
    }
  });
  // enemy deaths
  S.enemies=S.enemies.filter(function(e){
    if(e.hp>0)return true;
    S.kills++;S.combo++;S.comboT=S.comboMax;
    addScore(e.pts,e.x,e.y-24);
    S.energy=clamp(S.energy+(e.type==='brute'?26:9),0,100);
    burst(e.x,e.y,e.type==='brute'?'#e879f9':'#a78bfa',e.type==='brute'?46:22,300,4);
    for(var i=0;i<(e.type==='brute'?6:2);i++)spawnOrb(e.x,e.y,true);
    sfx.pop();updateHUD();
    return false;
  });

  // --- TATA-kulka goni syna
  var dad=S.dad;
  if(dad){
    dad.stun=Math.max(0,dad.stun-dt);
    dad.talkT-=dt;
    var ddx=S.px-dad.x,ddy=S.py-dad.y,ddist=Math.hypot(ddx,ddy)||1;
    if(dad.stun>0){
      var ddamp=Math.exp(-2.6*dt);dad.vx*=ddamp;dad.vy*=ddamp;
    }else{
      var dspd=Math.min(216,136+S.wave*7);
      if(ddist>430)dspd*=1.28; // dogania z daleka, żeby zawsze był w grze
      dad.vx+=(ddx/ddist)*540*dt;dad.vy+=(ddy/ddist)*540*dt;
      var dcur=Math.hypot(dad.vx,dad.vy);
      if(dcur>dspd){dad.vx*=dspd/dcur;dad.vy*=dspd/dcur;}
      if(ddist<200&&dad.talkT<=0){
        var phrases=['Chodź tu! 😄','Mam Cię prawie!','Nie uciekniesz! 🏃','Stój! 😂','Już Cię mam!'];
        floatText(dad.x,dad.y-dad.r-20,phrases[dad.phrase%phrases.length],'#fdba74',true);
        dad.phrase++;dad.talkT=rnd(3.6,6);
      }
    }
    dad.x=clamp(dad.x+dad.vx*dt,dad.r,W-dad.r);
    dad.y=clamp(dad.y+dad.vy*dt,72,H-dad.r);
    dad.trail.push({x:dad.x,y:dad.y,life:.3});
    if(dad.trail.length>18)dad.trail.shift();
    dad.trail.forEach(function(t){t.life-=dt;});
    ddx=S.px-dad.x;ddy=S.py-dad.y;ddist=Math.hypot(ddx,ddy)||1;
    if(ddist<dad.r+27){
      if(S.dashT>0&&dad.stun<=0){
        // ryw prosto przez tatę = BOING
        dad.vx=-(ddx/ddist)*560;dad.vy=-(ddy/ddist)*560;dad.stun=1.15;
        S.combo++;S.comboT=S.comboMax;
        addScore(100,dad.x,dad.y-56,'BOING! +100');
        burst(dad.x,dad.y,'#fdba74',26,320,4.5);
        floatText(dad.x,dad.y-dad.r-24,'AUĆ! 😂','#fdba74',true);
        sfx.pop();updateHUD();
      }else if(S.dashT<=0&&S.invuln<=0){
        floatText(dad.x,dad.y-dad.r-24,'MAM CIĘ! 😄','#fdba74',true);
        dad.vx=-(ddx/ddist)*280;dad.vy=-(ddy/ddist)*280;dad.stun=1.0;dad.talkT=3;
        hurtPlayer(14,dad.x,dad.y);
      }
    }
  }

  // --- orbs
  S.orbs=S.orbs.filter(function(o){
    o.life-=dt;if(o.life<=0)return false;
    var d2=dist2(o.x,o.y,S.px,S.py);
    if(d2<S.magnet*S.magnet){
      var a=Math.atan2(S.py-o.y,S.px-o.x),pull=1500;
      o.vx+=Math.cos(a)*pull*dt;o.vy+=Math.sin(a)*pull*dt;
    }
    o.vx*=Math.exp(-2.4*dt);o.vy*=Math.exp(-2.4*dt);
    o.x+=o.vx*dt;o.y+=o.vy*dt;
    if(d2<34*34){
      S.combo++;S.comboT=S.comboMax;
      addScore(25,o.x,o.y-14);
      S.energy=clamp(S.energy+4.5,0,100);
      burst(o.x,o.y,'#fde68a',7,140,2.6);
      sfx.orb(S.combo);updateHUD();
      return false;
    }
    return true;
  });

  // cooldown veils on touch buttons
  document.getElementById('dashCd').style.height=(S.dashCdMax?S.dashCd/S.dashCdMax*100:0)+'%';
  document.getElementById('novaCd').style.height=(100-S.energy)+'%';
  document.getElementById('novaBtn').classList.toggle('ready',S.energy>=100);
  updateHUDLight();
}

/* ---------------- drawing ---------------- */
var fireflies=[];
for(var fi=0;fi<42;fi++)fireflies.push({x:Math.random(),y:Math.random(),p:rnd(0,6.28),s:rnd(.4,1.2)});
var stars=[];
for(var si=0;si<90;si++)stars.push({x:Math.random(),y:Math.random()*0.55,r:rnd(.6,1.9),p:rnd(0,6.28)});

function drawBackground(){
  var g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#1c0f52');g.addColorStop(.45,'#0d0740');g.addColorStop(1,'#061a12');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // stars
  stars.forEach(function(s){
    ctx.globalAlpha=.35+.55*Math.abs(Math.sin(time*.8+s.p));
    ctx.fillStyle='#e0e7ff';ctx.beginPath();ctx.arc(s.x*W,s.y*H,s.r,0,6.29);ctx.fill();
  });
  ctx.globalAlpha=1;
  // moon
  var mx=W*0.85,my=H*0.13;
  var mg=ctx.createRadialGradient(mx,my,6,mx,my,90);
  mg.addColorStop(0,'rgba(254,249,195,.9)');mg.addColorStop(.25,'rgba(254,240,138,.35)');mg.addColorStop(1,'rgba(254,240,138,0)');
  ctx.fillStyle=mg;ctx.beginPath();ctx.arc(mx,my,90,0,6.29);ctx.fill();
  ctx.fillStyle='#fef9c3';ctx.beginPath();ctx.arc(mx,my,24,0,6.29);ctx.fill();
  ctx.fillStyle='rgba(202,180,90,.5)';
  [[-7,-4,5],[8,6,4],[2,-11,3]].forEach(function(c){ctx.beginPath();ctx.arc(mx+c[0],my+c[1],c[2],0,6.29);ctx.fill();});
  // distant hills / silhouettes
  ctx.fillStyle='rgba(10,40,30,.55)';
  ctx.beginPath();ctx.moveTo(0,H);
  for(var x=0;x<=W;x+=24)ctx.lineTo(x,H*0.86+Math.sin(x*0.008+2)*22+Math.sin(x*0.02)*7);
  ctx.lineTo(W,H);ctx.closePath();ctx.fill();
  // ground glow pool
  var gg=ctx.createRadialGradient(W/2,H*0.62,40,W/2,H*0.62,Math.max(W,H)*0.62);
  gg.addColorStop(0,'rgba(52,211,153,.14)');gg.addColorStop(.6,'rgba(34,197,94,.05)');gg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=gg;ctx.fillRect(0,0,W,H);
  // dotted garden grid
  ctx.fillStyle='rgba(163,230,53,.13)';
  var step=46,off=(time*6)%step;
  for(var gx=step/2;gx<W;gx+=step)for(var gy=86;gy<H-8;gy+=step){
    ctx.beginPath();ctx.arc(gx,gy+((gx/step)%2?off*0.15:-off*0.15),1.6,0,6.29);ctx.fill();
  }
  // fireflies
  fireflies.forEach(function(f){
    var fx=(f.x+Math.sin(time*.14*f.s+f.p)*.03)*W;
    var fy=(f.y+Math.cos(time*.11*f.s+f.p*2)*.035)*H;
    var a=.25+.75*Math.abs(Math.sin(time*1.3*f.s+f.p));
    ctx.globalAlpha=a;
    ctx.shadowColor='#bef264';ctx.shadowBlur=12;
    ctx.fillStyle='#d9f99d';ctx.beginPath();ctx.arc(fx,fy,2.1,0,6.29);ctx.fill();
    ctx.shadowBlur=0;
  });
  ctx.globalAlpha=1;
  // vignette
  var vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.42,W/2,H/2,Math.max(W,H)*.78);
  vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(2,0,16,.55)');
  ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
}
function drawPlant(p){
  var sway=Math.sin(time*1.6+p.phase)*(p.dead?0:3)+ (p.shake?rnd(-2.5,2.5):0);
  var hgt=26+p.growth*0.62;
  var dry=p.water<28;
  // glow under pot when thirsty / blooming
  if(!p.dead&&(dry||p.bloomT>0)){
    ctx.save();
    ctx.globalAlpha=dry?(.35+.3*Math.sin(time*6)):0.7;
    ctx.shadowColor=dry?'#38bdf8':p.color;ctx.shadowBlur=26;
    ctx.fillStyle=dry?'#0ea5e9':p.color;
    ctx.beginPath();ctx.ellipse(p.x,p.y+8,34,10,0,0,6.29);ctx.fill();
    ctx.restore();
  }
  // shadow
  ctx.fillStyle='rgba(0,0,0,.4)';
  ctx.beginPath();ctx.ellipse(p.x,p.y+12,30,8,0,0,6.29);ctx.fill();
  // stem
  ctx.strokeStyle=p.dead?'#57534e':(dry?'#65a30d':'#22c55e');
  ctx.lineWidth=5;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(p.x,p.y-8);
  ctx.quadraticCurveTo(p.x+sway*.4,p.y-8-hgt*.55,p.x+sway,p.y-8-hgt);ctx.stroke();
  // leaves
  var leafCol=p.dead?'#78716c':(dry?'#84cc16':'#4ade80');
  for(var i=0;i<4;i++){
    var t=.3+i*.2,lx=p.x+sway*t,ly=p.y-8-hgt*t,dir=i%2?1:-1;
    var ls=(10+p.growth*.14)*(p.dead?.6:1);
    ctx.save();ctx.translate(lx,ly);ctx.rotate(dir*(-.55+Math.sin(time*2+p.phase+i)*.12)+(p.dead?.8*dir:0));
    ctx.fillStyle=leafCol;ctx.shadowColor=leafCol;ctx.shadowBlur=p.dead?0:8;
    ctx.beginPath();ctx.ellipse(dir*ls*.75,0,ls*.85,ls*.38,0,0,6.29);ctx.fill();
    ctx.strokeStyle='rgba(20,83,45,.55)';ctx.lineWidth=1.4;ctx.shadowBlur=0;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(dir*ls*1.45,0);ctx.stroke();
    ctx.restore();
  }
  // bud / flower
  var fx=p.x+sway,fy=p.y-12-hgt;
  if(p.dead){
    ctx.font='20px serif';ctx.textAlign='center';ctx.fillText('🥀',fx,fy+6);
  }else if(p.growth>62||p.bloomT>0){
    var open=clamp((p.growth-55)/45,0.25,1)+(p.bloomT>0?.35:0);
    ctx.save();ctx.translate(fx,fy);
    ctx.shadowColor=p.color;ctx.shadowBlur=22;
    for(var k=0;k<6;k++){
      ctx.save();ctx.rotate(k*Math.PI/3+time*.25);
      ctx.fillStyle=p.color;
      ctx.beginPath();ctx.ellipse(11*open,0,11*open,5.5*open,0,0,6.29);ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur=14;ctx.shadowColor='#fde68a';ctx.fillStyle='#fef08a';
    ctx.beginPath();ctx.arc(0,0,6.5,0,6.29);ctx.fill();
    ctx.restore();
  }else{
    ctx.save();ctx.shadowColor='#a3e635';ctx.shadowBlur=12;ctx.fillStyle='#bef264';
    ctx.beginPath();ctx.ellipse(fx,fy,6,8.5,sway*.02,0,6.29);ctx.fill();ctx.restore();
  }
  // pot
  var pg=ctx.createLinearGradient(p.x-24,p.y,p.x+24,p.y);
  pg.addColorStop(0,'#7c2d12');pg.addColorStop(.5,'#c2410c');pg.addColorStop(1,'#7c2d12');
  ctx.fillStyle=pg;
  ctx.beginPath();
  ctx.moveTo(p.x-23,p.y-10);ctx.lineTo(p.x+23,p.y-10);ctx.lineTo(p.x+17,p.y+13);ctx.lineTo(p.x-17,p.y+13);
  ctx.closePath();ctx.fill();
  ctx.fillStyle='#9a3412';
  ctx.beginPath();ctx.roundRect(p.x-26,p.y-16,52,10,4);ctx.fill();
  ctx.fillStyle='rgba(254,215,170,.85)';
  ctx.font='700 10px Outfit,sans-serif';ctx.textAlign='center';
  ctx.fillText('PUFFO',p.x,p.y+6);
  // water meter
  if(!p.dead){
    var mw=46;
    ctx.fillStyle='rgba(0,0,0,.5)';
    ctx.beginPath();ctx.roundRect(p.x-mw/2,p.y+18,mw,6,3);ctx.fill();
    ctx.fillStyle=dry?'#38bdf8':'#22d3ee';
    ctx.shadowColor='#22d3ee';ctx.shadowBlur=dry?10:4;
    ctx.beginPath();ctx.roundRect(p.x-mw/2,p.y+18,mw*clamp(p.water,0,100)/100,6,3);ctx.fill();
    ctx.shadowBlur=0;
    if(dry){ctx.font='15px serif';ctx.fillText('💧',p.x+32,p.y-14+Math.sin(time*5+p.phase)*3);}
  }
}
function drawOrb(o){
  var bob=Math.sin(time*3.4+o.phase)*3;
  var fade=o.life<2?(Math.sin(time*14)>0?1:.25):1;
  ctx.save();ctx.globalAlpha=fade;
  ctx.shadowColor='#fbbf24';ctx.shadowBlur=18;
  var g=ctx.createRadialGradient(o.x-2,o.y+bob-2,1,o.x,o.y+bob,o.r+3);
  g.addColorStop(0,'#fffbeb');g.addColorStop(.45,'#fde68a');g.addColorStop(1,'rgba(245,158,11,.15)');
  ctx.fillStyle=g;
  ctx.beginPath();
  ctx.moveTo(o.x,o.y+bob-o.r-4);
  ctx.quadraticCurveTo(o.x+o.r,o.y+bob+o.r*.4,o.x,o.y+bob+o.r);
  ctx.quadraticCurveTo(o.x-o.r,o.y+bob+o.r*.4,o.x,o.y+bob-o.r-4);
  ctx.fill();ctx.restore();
}
function drawEnemy(e){
  var wob=Math.sin(time*e.wob*2+e.phase)*2.2;
  ctx.save();ctx.translate(e.x,e.y+wob*.4);
  // shadow
  ctx.fillStyle='rgba(0,0,0,.45)';
  ctx.beginPath();ctx.ellipse(0,e.r*.85,e.r*.9,e.r*.3,0,0,6.29);ctx.fill();
  // spikes
  var spikes=e.type==='brute'?12:9;
  ctx.fillStyle=e.hitT>0?'#f5d0fe':(e.type==='dart'?'#312e81':'#1e1b4b');
  ctx.shadowColor='#7c3aed';ctx.shadowBlur=16;
  ctx.beginPath();
  for(var i=0;i<spikes*2;i++){
    var a=i/(spikes*2)*6.283+time*.7;
    var rr=i%2?e.r*.82:e.r*1.18;
    var px=Math.cos(a)*rr,py=Math.sin(a)*rr;
    if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  ctx.closePath();ctx.fill();
  // body
  var g=ctx.createRadialGradient(-e.r*.3,-e.r*.35,2,0,0,e.r);
  if(e.hitT>0){g.addColorStop(0,'#fdf4ff');g.addColorStop(1,'#d946ef');}
  else if(e.type==='brute'){g.addColorStop(0,'#581c87');g.addColorStop(1,'#17082e');}
  else if(e.type==='dart'){g.addColorStop(0,'#4338ca');g.addColorStop(1,'#17113d');}
  else{g.addColorStop(0,'#3b2a6d');g.addColorStop(1,'#120826');}
  ctx.fillStyle=g;
  ctx.beginPath();ctx.arc(0,0,e.r,0,6.29);ctx.fill();
  ctx.shadowBlur=0;
  // eyes (look toward player)
  var la=S?Math.atan2(S.py-e.y,S.px-e.x):0;
  var ex=Math.cos(la)*3,ey=Math.sin(la)*2.4,eo=e.r*.36;
  [-eo,eo].forEach(function(ox){
    ctx.fillStyle='#fef08a';ctx.shadowColor='#facc15';ctx.shadowBlur=10;
    ctx.beginPath();ctx.arc(ox+ex,-e.r*.12+ey,e.r*.17,0,6.29);ctx.fill();
    ctx.shadowBlur=0;ctx.fillStyle='#1c0a00';
    ctx.beginPath();ctx.arc(ox+ex*1.6,-e.r*.12+ey*1.6,e.r*.08,0,6.29);ctx.fill();
  });
  // angry brows + mouth
  ctx.strokeStyle='rgba(240,171,252,.9)';ctx.lineWidth=2.4;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-eo-6,-e.r*.42);ctx.lineTo(-eo+5,-e.r*.28);
  ctx.moveTo(eo+6,-e.r*.42);ctx.lineTo(eo-5,-e.r*.28);ctx.stroke();
  ctx.strokeStyle='#f0abfc';
  ctx.beginPath();ctx.arc(0,e.r*.42,e.r*.3,Math.PI*1.15,Math.PI*1.85);ctx.stroke();
  // fangs
  ctx.fillStyle='#fff';
  [-e.r*.18,e.r*.1].forEach(function(ox){
    ctx.beginPath();ctx.moveTo(ox,e.r*.3);ctx.lineTo(ox+4,e.r*.3);ctx.lineTo(ox+2,e.r*.52);ctx.closePath();ctx.fill();
  });
  ctx.restore();
  // hp for brutes / damaged
  if(e.hp<e.maxHp&&e.type!=='dart'){
    ctx.fillStyle='rgba(0,0,0,.55)';
    ctx.beginPath();ctx.roundRect(e.x-20,e.y-e.r-16,40,5,2.5);ctx.fill();
    ctx.fillStyle='#e879f9';
    ctx.beginPath();ctx.roundRect(e.x-20,e.y-e.r-16,40*clamp(e.hp/e.maxHp,0,1),5,2.5);ctx.fill();
  }
}
function drawNameTag(x,y,txt,color){
  ctx.save();
  ctx.font='700 10px Unbounded,sans-serif';
  var w=ctx.measureText(txt).width+16;
  ctx.fillStyle='rgba(6,3,24,.72)';
  ctx.beginPath();ctx.roundRect(x-w/2,y-9,w,18,9);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.stroke();
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(txt,x,y+0.5);
  ctx.restore();
}
function drawFaceBall(r,img,ring,glow,inner,outer){
  // assumes ctx is translated to the ball centre
  ctx.save();
  ctx.shadowColor=glow;ctx.shadowBlur=28;
  ctx.beginPath();ctx.arc(0,0,r,0,6.29);ctx.clip();
  if(faceReady(img)){
    ctx.drawImage(img,-r,-r,r*2,r*2);
  }else{
    var g=ctx.createRadialGradient(-r*.3,-r*.35,3,0,0,r);
    g.addColorStop(0,inner);g.addColorStop(1,outer);
    ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2);
  }
  ctx.shadowBlur=0;
  // glossy highlight so it reads as a ball
  var hg=ctx.createRadialGradient(-r*.38,-r*.45,2,-r*.38,-r*.45,r*.85);
  hg.addColorStop(0,'rgba(255,255,255,.5)');hg.addColorStop(.5,'rgba(255,255,255,.08)');hg.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=hg;ctx.fillRect(-r,-r,r*2,r*2);
  ctx.restore();
  ctx.save();
  ctx.shadowColor=glow;ctx.shadowBlur=20;
  ctx.strokeStyle=ring;ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(0,0,r-1,0,6.29);ctx.stroke();
  ctx.restore();
}
function drawDad(){
  if(!S||!S.dad)return;
  var dad=S.dad;
  dad.trail.forEach(function(t,i){
    ctx.globalAlpha=Math.max(0,t.life)*.5;
    ctx.fillStyle='#f97316';
    ctx.beginPath();ctx.arc(t.x,t.y,5+i*1.1,0,6.29);ctx.fill();
  });
  ctx.globalAlpha=1;
  var speed=Math.hypot(dad.vx,dad.vy);
  var bob=Math.sin(time*7)*2.2*(speed>30?1:.35);
  ctx.save();ctx.translate(dad.x,dad.y+bob);
  // shadow
  ctx.fillStyle='rgba(0,0,0,.45)';
  ctx.beginPath();ctx.ellipse(0,dad.r+3,26,7,0,0,6.29);ctx.fill();
  var squash=1+Math.sin(time*8)*.028;
  var dir=dad.vx<-25?-1:1;
  if(dad.stun>0&&S.mode==='playing')ctx.rotate(Math.sin(time*9)*.16);
  ctx.scale(dir*squash,(2-squash));
  drawFaceBall(dad.r,tataImg,'#fb923c','rgba(249,115,22,.9)','#ffedd5','#9a3412');
  ctx.restore();
  if(dad.stun>0&&S.mode==='playing'){
    ctx.save();ctx.font='22px serif';ctx.textAlign='center';
    ctx.fillText('💫',dad.x+Math.sin(time*6)*16,dad.y-dad.r-16);
    ctx.restore();
  }
  drawNameTag(dad.x,dad.y+dad.r+17,'TATA','#fdba74');
}
function drawPlayer(){
  if(!S||S.mode==='over')return;
  // aura
  var pulse=1+Math.sin(time*3)*.04;
  var ag=ctx.createRadialGradient(S.px,S.py,10,S.px,S.py,S.aura*pulse);
  ag.addColorStop(0,'rgba(125,211,252,.16)');ag.addColorStop(.75,'rgba(52,211,153,.07)');ag.addColorStop(1,'rgba(52,211,153,0)');
  ctx.fillStyle=ag;ctx.beginPath();ctx.arc(S.px,S.py,S.aura*pulse,0,6.29);ctx.fill();
  ctx.strokeStyle='rgba(125,211,252,.35)';ctx.lineWidth=1.6;ctx.setLineDash([7,9]);ctx.lineDashOffset=-time*26;
  ctx.beginPath();ctx.arc(S.px,S.py,S.aura*pulse,0,6.29);ctx.stroke();ctx.setLineDash([]);
  // trail
  S.trail.forEach(function(t,i){
    ctx.globalAlpha=Math.max(0,t.life)*.55;
    ctx.fillStyle='#84cc16';
    ctx.beginPath();ctx.arc(t.x,t.y,4+i*.55,0,6.29);ctx.fill();
  });
  ctx.globalAlpha=1;
  var blink=S.invuln>0&&S.dashT<=0&&Math.sin(time*30)>0;
  ctx.save();ctx.translate(S.px,S.py);
  if(blink)ctx.globalAlpha=.35;
  var squash=1+Math.sin(time*7)*.045,stretch=S.dashT>0?1.22:1;
  ctx.scale(S.face*stretch*squash,(2-squash)/stretch);
  // shadow
  ctx.fillStyle='rgba(0,0,0,.45)';
  ctx.beginPath();ctx.ellipse(0,29,22,6.5,0,0,6.29);ctx.fill();
  // syn-kulka: prawdziwa twarz jako kulka
  drawFaceBall(27,synImg,'#a3e635','rgba(163,230,53,.9)','#f7fee7','#365314');
  // leaf sprout on head
  var sway=Math.sin(time*4.2)*.18;
  ctx.save();ctx.translate(0,-26);ctx.rotate(sway);
  ctx.strokeStyle='#3f6212';ctx.lineWidth=3.4;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(0,2);ctx.quadraticCurveTo(1,-7,0,-12);ctx.stroke();
  [[-1,-.75],[1,.75]].forEach(function(d){
    ctx.save();ctx.translate(0,-11);ctx.rotate(d[1]);
    ctx.fillStyle='#4ade80';ctx.shadowColor='#4ade80';ctx.shadowBlur=10;
    ctx.beginPath();ctx.moveTo(0,0);
    ctx.quadraticCurveTo(9*d[0],-8,17*d[0],-3);
    ctx.quadraticCurveTo(9*d[0],3,0,0);ctx.fill();
    ctx.restore();
  });
  ctx.restore();
  // little feet
  ctx.fillStyle='#3f6212';
  var step=Math.sin(time*11)*4*(Math.hypot(S.vx,S.vy)>30?1:0);
  ctx.beginPath();ctx.ellipse(-10+step,27,6.5,3.8,0,0,6.29);ctx.fill();
  ctx.beginPath();ctx.ellipse(10-step,27,6.5,3.8,0,0,6.29);ctx.fill();
  ctx.restore();
  drawNameTag(S.px,S.py+44,'SYN','#bef264');
}
function draw(){
  ctx.save();
  if(S&&S.shake>0)ctx.translate(rnd(-S.shake,S.shake),rnd(-S.shake,S.shake));
  drawBackground();
  if(S){
    S.plants.slice().sort(function(a,b){return a.y-b.y;}).forEach(drawPlant);
    S.orbs.forEach(drawOrb);
    S.enemies.forEach(drawEnemy);
    drawDad();
    drawPlayer();
    // rings
    S.rings.forEach(function(r){
      ctx.save();ctx.globalAlpha=clamp(r.life*1.8,0,1);
      ctx.strokeStyle=r.color;ctx.lineWidth=7;ctx.shadowColor=r.color;ctx.shadowBlur=26;
      ctx.beginPath();ctx.arc(r.x,r.y,r.r,0,6.29);ctx.stroke();ctx.restore();
    });
    // particles
    S.parts.forEach(function(p){
      ctx.save();ctx.globalAlpha=clamp(p.life/p.max,0,1);
      ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=10;
      ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.29);ctx.fill();ctx.restore();
    });
    // floating texts
    S.texts.forEach(function(t){
      ctx.save();ctx.globalAlpha=clamp(t.life,0,1);
      ctx.font=(t.big?'900 21px Unbounded,sans-serif':'800 15px Outfit,sans-serif');
      ctx.textAlign='center';
      ctx.shadowColor='rgba(0,0,0,.8)';ctx.shadowBlur=6;
      ctx.fillStyle=t.color;ctx.fillText(t.txt,t.x,t.y);
      ctx.restore();
    });
    if(S.flash>0){
      ctx.fillStyle='rgba(240,171,252,'+(S.flash*.4)+')';
      ctx.fillRect(-30,-30,W+60,H+60);
    }
  }
  ctx.restore();
}
function loop(t){
  raf=requestAnimationFrame(loop);
  var dt=Math.min(.033,(t-lastT)/1000||.016);lastT=t;
  if(!document.hidden)update(dt);
  draw();
}

/* ---------------- HUD ---------------- */
var el={};
['scoreVal','waveVal','comboVal','hpBar','enBar','comboBar'].forEach(function(id){el[id]=document.getElementById(id);});
function updateHUD(){
  if(!S)return;
  el.scoreVal.textContent=S.score.toLocaleString('pl-PL');
  el.waveVal.textContent=S.wave;
  updateHUDLight();
}
function updateHUDLight(){
  if(!S)return;
  el.hpBar.style.width=clamp(S.hp/S.maxHp*100,0,100)+'%';
  el.enBar.style.width=clamp(S.energy,0,100)+'%';
  el.comboVal.textContent='×'+(1+Math.floor(S.combo/8))+(S.combo>1?' · '+S.combo:'');
  el.comboBar.style.width=(S.comboT>0?S.comboT/S.comboMax*100:0)+'%';
}

/* ---------------- input ---------------- */
var KEYMAP={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down'};
window.addEventListener('keydown',function(e){
  if(KEYMAP[e.code]){keys[KEYMAP[e.code]]=true;e.preventDefault();}
  if(e.code==='Space'){e.preventDefault();if(S&&S.mode==='playing')doDash();}
  if(e.code==='KeyE'||e.code==='KeyK')doNova();
  if(e.code==='KeyP'||e.code==='Escape')togglePause();
  if(e.code==='Enter'){
    if(!document.getElementById('startScreen').hidden)startGame();
    else if(!document.getElementById('overScreen').hidden)startGame();
  }
});
window.addEventListener('keyup',function(e){if(KEYMAP[e.code])keys[KEYMAP[e.code]]=false;});

// joystick
var joy=document.getElementById('joy'),knob=document.getElementById('joyKnob'),joyId=null;
function joyMove(e){
  var r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  var dx=e.clientX-cx,dy=e.clientY-cy,d=Math.hypot(dx,dy),max=r.width/2-8;
  if(d>max){dx*=max/d;dy*=max/d;}
  knob.style.transform='translate('+dx+'px,'+dy+'px)';
  var dead=7;
  joyVec.x=Math.abs(dx)<dead?0:dx/max;
  joyVec.y=Math.abs(dy)<dead?0:dy/max;
}
joy.addEventListener('pointerdown',function(e){joyId=e.pointerId;joy.setPointerCapture(e.pointerId);joyVec.active=true;joyMove(e);e.preventDefault();});
joy.addEventListener('pointermove',function(e){if(e.pointerId===joyId)joyMove(e);});
function joyEnd(e){
  if(e.pointerId!==joyId)return;
  joyId=null;joyVec.x=0;joyVec.y=0;joyVec.active=false;
  knob.style.transform='translate(0,0)';
}
joy.addEventListener('pointerup',joyEnd);
joy.addEventListener('pointercancel',joyEnd);
// drag anywhere on canvas also steers (mouse players)
var dragId=null,dragStart=null;
canvas.addEventListener('pointerdown',function(e){
  if(!S||S.mode!=='playing')return;
  dragId=e.pointerId;dragStart={x:e.clientX,y:e.clientY};
});
canvas.addEventListener('pointermove',function(e){
  if(e.pointerId!==dragId||!dragStart)return;
  var dx=(e.clientX-dragStart.x)/55,dy=(e.clientY-dragStart.y)/55;
  var m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}
  joyVec.x=dx;joyVec.y=dy;
});
function dragEnd(e){
  if(e.pointerId!==dragId)return;
  dragId=null;dragStart=null;
  if(!joyVec.active){joyVec.x=0;joyVec.y=0;}
}
canvas.addEventListener('pointerup',dragEnd);
canvas.addEventListener('pointercancel',dragEnd);

function bindHold(id,fn){
  var b=document.getElementById(id);
  b.addEventListener('pointerdown',function(e){e.preventDefault();audio();fn();});
  b.addEventListener('click',function(e){e.preventDefault();});
}
bindHold('dashBtn',doDash);
bindHold('novaBtn',doNova);

/* ---------------- flow ---------------- */
function startGame(){
  audio();
  document.getElementById('startScreen').hidden=true;
  document.getElementById('overScreen').hidden=true;
  document.getElementById('pauseScreen').hidden=true;
  document.getElementById('upgradeScreen').hidden=true;
  document.getElementById('hud').hidden=false;
  document.body.classList.add('playing');
  resize();newGame();
}
function togglePause(){
  if(!S)return;
  if(S.mode==='playing'){
    S.mode='paused';
    document.getElementById('pauseScreen').hidden=false;
  }else if(S.mode==='paused'){
    S.mode='playing';
    document.getElementById('pauseScreen').hidden=true;
  }
}
document.getElementById('playBtn').addEventListener('click',startGame);
document.getElementById('againBtn').addEventListener('click',startGame);
document.getElementById('restartBtn1').addEventListener('click',startGame);
document.getElementById('resumeBtn').addEventListener('click',togglePause);
document.getElementById('pauseBtn').addEventListener('click',togglePause);
document.getElementById('soundBtn').addEventListener('click',function(){
  soundOn=!soundOn;
  this.textContent=soundOn?'🔊':'🔇';
  if(soundOn){audio();tone(784,.15,'sine',.1);}
});
document.addEventListener('visibilitychange',function(){
  if(document.hidden&&S&&S.mode==='playing')togglePause();
});

// idle attract-mode garden behind the start card
resize();
S={mode:'idle',score:0,wave:1,combo:0,comboT:0,comboMax:3,hp:100,maxHp:100,energy:0,shake:0,flash:0,
   px:W/2,py:H*0.58,vx:0,vy:0,face:1,invuln:0,dashT:0,dashCd:0,dashCdMax:1.6,speed:265,magnet:95,aura:105,novaR:230,
   enemies:[],orbs:[],parts:[],texts:[],rings:[],trail:[],
   dad:{x:W*0.15,y:H*0.68,vx:0,vy:0,r:36,stun:0,talkT:9,phrase:0,trail:[]},
   plants:PLANT_SPOTS.map(function(_,i){var p=newPlant(i);p.growth=rnd(45,95);p.water=rnd(60,95);return p;}),
   spawnQueue:0,spawnT:0,waveState:'idle',orbT:0,blooms:0,kills:0};
layoutPlants();
for(var oi=0;oi<12;oi++)spawnOrb();
requestAnimationFrame(loop);
})();
