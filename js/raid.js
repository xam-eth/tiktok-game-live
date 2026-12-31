/* MONSTER RAID LIVE — logika raid v0.3 (port setia dari versi Canvas).
   Murni tanpa DOM/WebGL: renderer mengonsumsi antrean fx.
   Gift membeli momen/spektakel, bukan kemenangan instan (cap 2,5% HP maks).
   Payload TikFinity UNVERIFIED sampai capture asli di PC LIVE. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MRLRaid = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const CFG = {
    phases: [["SUMMONING",20],["BATTLE",120],["RAGE MODE",45],["FINAL ASSAULT",30],["RESULT",25]],
    cmd: { FIRE:{dmg:30}, ICE:{dmg:20,slow:6}, HEAL:{heal:3}, SHIELD:{sec:10,red:0.7},
           ULTIMATE:{dmg:2000,energy:1000} },
    crystalMax: 1000, cmdCooldown: 3, voteWindow: 15,
    giftDmg: {1:150, 2:700, 3:2000}, giftCapPct: 0.025,
    bossAtkEvery: 6, bossAtkEveryRage: 3.5,
    adapt: { minHp:700, maxHp:160000, lateFactor:1.25, hpFactor:0.76,
             levelGrowth:0.06, ultCapPct:0.05, voteCapPct:0.02 },
  };
  const NAMES = ["bima_guardian","sari.plays","dimas_live","putri.astralia","rizkyy","nabila.h","fajar_raid","dewi.k","agus.t","rina.moon","yoga.pratama","intan.s","bagus_99","lia.cantik","eko.w","tania.r","hendra.g","maya.lestari","dodi.f","sinta.ayu"];
  const fmt = n => Math.round(n).toLocaleString("id-ID");
  const rand = (a,b)=>a+Math.random()*(b-a);
  const pick = a=>a[Math.floor(Math.random()*a.length)];

  function createRaid(opts) {
    opts = opts || {};
    const R = {
      speed: opts.speed != null ? opts.speed : 4,
      dmgScale: opts.dmgScale != null ? opts.dmgScale : 10,
      simOn: opts.simOn != null ? opts.simOn : true,
      paused: false, emergency: false,
      raidNo: 1, sessionRaids: 0, sessionWins: 0,
      fx: [], logLines: [],
    };
    let lastRaidDamage = 0, simTimer = 0, lastTotalLikes = null;
    const giftQueue = [], normalQueue = []; let giftHead = 0, normalHead = 0;
    const QUEUE_CAP = { gift: 3000, normal: 6000 };
    let pendingLikes = 0; const pendingLikeUsers = new Set();
    const queueLen = () => (giftQueue.length-giftHead)+(normalQueue.length-normalHead);

    function newRaid(level) {
      const est = lastRaidDamage>0 ? lastRaidDamage*CFG.adapt.hpFactor : 20000;
      const maxHp = Math.round(Math.min(CFG.adapt.maxHp,Math.max(CFG.adapt.minHp,est)));
      return { level, phaseIdx:0, phaseTime:CFG.phases[0][1], time:0,
        bossHp:maxHp, bossMaxHp:maxHp, villageHp:100, crystal:0, crystalMax:CFG.crystalMax, guardians:0,
        shieldUntil:0, shieldFatigueUntil:0, slowUntil:0, slowImmuneUntil:0, healReadyAt:0, atkScale:1,
        adapted:false, bossAtkTimer:5, hitFlash:0, bossLunge:0, shake:0,
        thresholds:{w70:false,w40:false,w20:false}, minions:0, result:null,
        users:new Map(), cmdLast:new Map(),
        votes:{FIRE:new Set(),ICE:new Set(),HEAL:new Set(),SHIELD:new Set()},
        voteTimer:CFG.voteWindow, giftCombo:{user:"",count:0,until:0},
        stats:{likes:0,comments:0,gifts:0,follows:0,shares:0,processed:0,dropped:0,damage:0} };
    }
    let S = newRaid(1);
    Object.defineProperty(R, "state", { get: () => S });

    const emit = (kind, data) => { if (R.fx.length < 400) R.fx.push(Object.assign({kind}, data||{})); };
    function log(msg){ R.logLines.unshift(msg); R.logLines = R.logLines.slice(0,3); emit("log",{msg}); }
    const banner = (main,sub) => emit("banner",{main,sub:sub||""});

    function enqueueEvent(ev){
      if(R.emergency){ S.stats.dropped++; return; }
      if(ev.type==="LIKE"){ pendingLikes+=ev.count||1; if(ev.user)pendingLikeUsers.add(ev.user); return; }
      if(ev.type==="GIFT"){ if(giftQueue.length-giftHead>=QUEUE_CAP.gift){S.stats.dropped++;return;} giftQueue.push(ev); }
      else { if(normalQueue.length-normalHead>=QUEUE_CAP.normal){S.stats.dropped++;return;} normalQueue.push(ev); }
    }
    function dequeue(queue,isGift){
      const head = isGift?giftHead:normalHead;
      const ev = queue[head]; queue[head]=undefined;
      const next = head+1;
      if(next>1024 && next*2>=queue.length){ queue.splice(0,next); if(isGift)giftHead=0; else normalHead=0; }
      else if(isGift) giftHead=next; else normalHead=next;
      return ev;
    }
    function userRec(name){ if(!S.users.has(name))S.users.set(name,{total:0,gift:0,free:0}); return S.users.get(name); }
    function addScore(name,pts,kind){ const u=userRec(name); u.total+=pts; if(kind==="gift")u.gift+=pts; else u.free+=pts; }

    function processQueues(){
      if(pendingLikes>0){ const n=pendingLikes; pendingLikes=0;
        const wasFull = S.crystal>=S.crystalMax;
        S.crystal=Math.min(S.crystalMax,S.crystal+n); S.stats.likes+=n; S.stats.processed++;
        if(S.crystal>=S.crystalMax && !wasFull){ log("💎 GUARDIANS UNITED — ULTIMATE READY! Ketik ULTIMATE"); emit("crystal_full"); }
        pendingLikeUsers.clear(); }
      let budget=80, giftBudget=60;
      while(budget>0 && queueLen()>0){
        const hasGift=giftQueue.length>giftHead, hasNormal=normalQueue.length>normalHead;
        let ev;
        if(hasGift && (giftBudget>0 || !hasNormal)){ ev=dequeue(giftQueue,true); giftBudget--; }
        else ev=dequeue(normalQueue,false);
        budget--; S.stats.processed++; applyEvent(ev);
      }
    }
    function applyEvent(ev){
      if(S.phaseIdx===4) return;
      if(ev.type==="FOLLOW"){ S.guardians++; S.stats.follows++; addScore(ev.user,50,"free");
        log("🛡️ @"+ev.user+" bergabung jadi Guardian!"); emit("follow",{user:ev.user}); }
      else if(ev.type==="SHARE"){ S.stats.shares++; addScore(ev.user,30,"free");
        S.crystal=Math.min(S.crystalMax,S.crystal+25); log("↗ @"+ev.user+" membagikan LIVE (+25 energi)");
        emit("share",{user:ev.user}); }
      else if(ev.type==="COMMAND") applyCommand(ev.user,ev.cmd);
      else if(ev.type==="GIFT") applyGift(ev);
    }
    function applyCommand(user,cmd){
      const now=S.time, last=S.cmdLast.get(user)||-99;
      if(now-last<CFG.cmdCooldown){ S.stats.dropped++; return; }
      S.cmdLast.set(user,now); S.stats.comments++;
      if(S.votes[cmd]) S.votes[cmd].add(user);
      if(cmd==="FIRE"){ emit("cmd",{cmd,user}); damage(CFG.cmd.FIRE.dmg*R.dmgScale,user,"free","🔥","#ff8500"); }
      else if(cmd==="ICE"){ if(now>=S.slowImmuneUntil){ S.slowUntil=now+CFG.cmd.ICE.slow;
          S.slowImmuneUntil=S.slowUntil+12; }
        emit("cmd",{cmd,user}); damage(CFG.cmd.ICE.dmg*R.dmgScale,user,"free","❄️","#90e0ef"); }
      else if(cmd==="HEAL"){
        const full=now>=S.healReadyAt, amt=full?CFG.cmd.HEAL.heal:0.1;
        if(full)S.healReadyAt=now+6;
        S.villageHp=Math.min(100,S.villageHp+amt); addScore(user,full?120:30,"free");
        if(full){ log("💚 @"+user+" Healing Wave — desa +"+amt+"%"); emit("cmd",{cmd,user,full:true}); } }
      else if(cmd==="SHIELD"){
        if(now<S.shieldFatigueUntil){ addScore(user,30,"free"); }
        else { S.shieldUntil=now+CFG.cmd.SHIELD.sec; S.shieldFatigueUntil=S.shieldUntil+8;
          addScore(user,120,"free"); log("🛡️ @"+user+" Guardian Shield aktif!"); emit("cmd",{cmd,user}); } }
      else if(cmd==="ULTIMATE"){
        if(S.crystal>=S.crystalMax){ S.crystal=0; banner("GUARDIANS UNITED!","ELEMENTAL BURST");
          const ultDmg=Math.min(CFG.cmd.ULTIMATE.dmg*R.dmgScale,S.bossMaxHp*CFG.adapt.ultCapPct*R.dmgScale);
          emit("ultimate",{user}); damage(ultDmg,user,"free","💎","#caf0f8",true); }
        else log("💎 @"+user+" Ultimate belum siap ("+fmt(S.crystal)+"/"+fmt(S.crystalMax)+" energi)");
      }
    }
    function applyGift(ev){
      S.stats.gifts+=ev.repeat||1;
      if(S.giftCombo.user===ev.user && S.time<S.giftCombo.until) S.giftCombo.count+=ev.repeat||1;
      else S.giftCombo={user:ev.user,count:ev.repeat||1,until:S.time+3};
      S.giftCombo.until=S.time+3;
      const base=CFG.giftDmg[ev.tier]||CFG.giftDmg[1];
      const raw=base*Math.sqrt(ev.repeat||1)*R.dmgScale;
      const cap=S.bossMaxHp*CFG.giftCapPct;
      const dmg=Math.min(raw,cap);
      const label={1:"🎁 Magic Attack",2:"⚡ Hero Skill",3:"☄️ LEGENDARY ULTIMATE"}[ev.tier];
      log(label+" dari @"+ev.user+(S.giftCombo.count>1?" · "+S.giftCombo.count+"× COMBO":""));
      if(ev.tier===3) banner("☄️ METEOR SHOWER","@"+ev.user);
      emit("gift",{user:ev.user,tier:ev.tier,combo:S.giftCombo.count});
      damage(dmg,ev.user,"gift","🎁","#ffc107",ev.tier>=2);
    }
    function damage(amount,user,kind,icon,color,big){
      if(S.bossHp<=0) return;
      const finalMult = S.phaseIdx===3?1.5:1;
      let dmg=Math.round(amount*finalMult);
      if(kind==="gift")dmg=Math.min(dmg,Math.floor(S.bossMaxHp*CFG.giftCapPct));
      S.bossHp=Math.max(0,S.bossHp-dmg); S.stats.damage+=dmg; S.hitFlash=0.15;
      addScore(user,dmg,kind);
      emit("damage",{dmg,user,kind,icon,color,big:!!big});
      checkThresholds();
      if(S.bossHp<=0) endRaid(true);
    }
    function checkThresholds(){
      const pct=S.bossHp/S.bossMaxHp*100;
      if(pct<=70&&!S.thresholds.w70){S.thresholds.w70=true;bossAttack(true);log("🌑 Shadow Wave! Boss menyerang desa!");emit("wave");}
      if(pct<=40&&!S.thresholds.w40){S.thresholds.w40=true;S.minions=4;banner("MINIONS!","Shadow Dragon memanggil pasukan bayangan");log("👹 Minion bayangan muncul — desa terancam!");emit("minions");}
      if(pct<=20&&!S.thresholds.w20){S.thresholds.w20=true;banner("🔥 RAGE!","HP Boss di bawah 20%");emit("rage");}
    }
    function bossAttack(wave){
      S.bossLunge=0.45; S.shake=wave?7:4;
      let dmg=(rand(2,4)*(wave?1.8:1)*(S.phaseIdx>=2?1.35:1)+S.minions*0.35)*S.atkScale;
      if(S.time<S.shieldUntil) dmg*=(1-CFG.cmd.SHIELD.red);
      if(S.time<S.slowUntil) dmg*=0.6;
      S.villageHp=Math.max(0,S.villageHp-dmg);
      emit("boss_attack",{wave:!!wave,dmg});
      if(S.villageHp<=0) endRaid(false);
    }
    function adaptBossHp(){
      if(S.adapted||S.phaseIdx!==0) return;
      S.adapted=true;
      const summonSec=CFG.phases[0][1], raidSec=215;
      const projLikes=S.stats.likes/summonSec*raidSec;
      S.crystalMax=Math.min(6000,Math.max(CFG.crystalMax,
        Math.round(S.stats.likes/summonSec*45/100)*100));
      S.crystal=Math.min(S.crystal,S.crystalMax);
      const projUltDmg=Math.floor(projLikes/S.crystalMax)*1500*R.dmgScale;
      const score=S.stats.damage + projUltDmg/raidSec*summonSec;
      let projected=score/summonSec*raidSec*CFG.adapt.lateFactor;
      if(lastRaidDamage>0) projected=Math.min(1.8*lastRaidDamage,Math.max(0.55*lastRaidDamage,projected));
      const lg=Math.log10(Math.max(100,projected)), sigma=lg<4.6?0.7:0.32;
      const sizeBonus=0.18*Math.exp(-Math.pow(lg-4.6,2)/(2*sigma*sigma));
      const hp=projected*(CFG.adapt.hpFactor+sizeBonus)*(1+CFG.adapt.levelGrowth*(S.level-1));
      S.bossMaxHp=Math.round(Math.min(CFG.adapt.maxHp,Math.max(CFG.adapt.minHp,hp)));
      const credit=Math.min(S.stats.damage,S.bossMaxHp*0.2);
      S.bossHp=Math.max(1,Math.round(S.bossMaxHp-credit));
      S.atkScale=Math.min(1.7,Math.max(0.7,0.7+0.9*Math.sqrt(S.bossMaxHp/100000)));
      log("🐉 Shadow Dragon menyesuaikan kekuatan dengan Guardians — HP "+fmt(S.bossMaxHp));
    }
    function endRaid(win){
      if(S.phaseIdx===4) return;
      lastRaidDamage=S.stats.damage;
      S.phaseIdx=4; S.phaseTime=CFG.phases[4][1]; R.sessionRaids++; if(win)R.sessionWins++;
      const arr=[...S.users.entries()].map(([name,u])=>({name,...u}));
      const top=k=>arr.slice().sort((a,b)=>b[k]-a[k])[0];
      S.result={win,mvp:top("total"),legendary:top("gift"),hero:top("free")};
      banner(win?"🏆 VICTORY!":"🌑 DESA JATUH", win?"Treasure Gate terbuka":"Raid berikutnya disiapkan");
      log(win?"🏆 Shadow Dragon kalah! Guardians menang!":"🌑 Desa jatuh… Guardians bangkit di raid berikutnya.");
      emit("result",{win});
    }
    function nextRaid(){
      const lvl=S.result&&S.result.win?S.level+1:Math.max(1,S.level);
      R.raidNo++; S=newRaid(lvl); R.logLines=[];
      log("🌀 Portal terbuka… Shadow Dragon Lv"+lvl+" datang!");
      banner("SUMMONING","Ketik FIRE / ICE / HEAL / SHIELD · Follow = jadi Guardian");
      emit("next_raid",{level:lvl});
    }
    function resolveVote(){
      const counts=Object.entries(S.votes).map(([k,v])=>[k,v.size]).sort((a,b)=>b[1]-a[1]);
      const [winner,n]=counts[0];
      if(n>=3){ log("🗳️ Mayoritas elemen: "+winner+" ("+n+" Guardian) — serangan komunitas!");
        emit("vote",{winner,n});
        const voteCap=S.bossMaxHp*CFG.adapt.voteCapPct*R.dmgScale;
        if(winner==="FIRE") damage(Math.min(300*R.dmgScale,voteCap),"komunitas","free","🗳️🔥","#ff8500",true);
        else if(winner==="ICE"){ if(S.time>=S.slowImmuneUntil){S.slowUntil=S.time+10;S.slowImmuneUntil=S.slowUntil+12;}
          damage(Math.min(200*R.dmgScale,voteCap),"komunitas","free","🗳️❄️","#90e0ef",true);}
        else if(winner==="HEAL"){S.villageHp=Math.min(100,S.villageHp+6);}
        else if(winner==="SHIELD"){S.shieldUntil=S.time+15;}
      }
      for(const k in S.votes)S.votes[k].clear(); S.voteTimer=CFG.voteWindow;
    }
    function simulate(dt){
      if(!R.simOn||R.emergency||S.phaseIdx===4)return;
      simTimer-=dt;
      if(simTimer>0)return;
      simTimer=rand(0.12,0.5);
      const user=pick(NAMES), r=Math.random();
      if(r<0.42) enqueueEvent({type:"LIKE",user,count:Math.floor(rand(5,60))});
      else if(r<0.82) enqueueEvent({type:"COMMAND",user,cmd:pick(["FIRE","FIRE","ICE","HEAL","SHIELD","FIRE","ICE"])});
      else if(r<0.88) enqueueEvent({type:"FOLLOW",user:pick(NAMES)+Math.floor(rand(10,99))});
      else if(r<0.97) enqueueEvent({type:"GIFT",user,tier:Math.random()<0.7?1:2,repeat:1});
      else enqueueEvent({type:"GIFT",user,tier:3,repeat:1});
      if(S.crystal>=S.crystalMax&&Math.random()<0.5) enqueueEvent({type:"COMMAND",user:pick(NAMES),cmd:"ULTIMATE"});
    }
    /* Normalizer TikFinity defensif — payload UNVERIFIED. */
    function normalizeTikFinity(raw, map){
      map = map || { t1: 9, t2: 99 };
      let m; try{m=typeof raw==="string"?JSON.parse(raw):raw;}catch(e){return null;}
      if(!m||typeof m!=="object")return null;
      const d=m.data||m; const ev=String(m.event||m.type||d.event||"").toLowerCase();
      const user=String(d.uniqueId||d.nickname||(d.user&&(d.user.uniqueId||d.user.nickname))||"penonton");
      if(ev.includes("chat")||d.comment){ const txt=String(d.comment||"").trim().toUpperCase();
        const cmd=["FIRE","ICE","HEAL","SHIELD","ULTIMATE"].find(c=>txt===c||txt.startsWith(c+" "));
        return cmd?{type:"COMMAND",user,cmd}:null; }
      if(ev.includes("gift")){ if(d.repeatEnd===false)return null;
        const value=Number(d.diamondCount||d.coins||d.value||1);
        return {type:"GIFT",user,tier:value<=map.t1?1:value<=map.t2?2:3,repeat:Number(d.repeatCount||1)}; }
      if(ev.includes("like")){ const total=Number(d.totalLikeCount||d.likeCount||0);
        if(total>0&&lastTotalLikes!==null){ const delta=total-lastTotalLikes; lastTotalLikes=total;
          return delta>0?{type:"LIKE",user,count:delta}:null; }
        if(total>0)lastTotalLikes=total;
        return {type:"LIKE",user,count:Number(d.count||1)}; }
      if(ev.includes("follow"))return{type:"FOLLOW",user};
      if(ev.includes("share"))return{type:"SHARE",user};
      return null;
    }
    /* EulerStream (wss://ws.eulerstream.com): jalur event TANPA aplikasi
       desktop — Browser Source connect langsung ke cloud dengan uniqueId +
       API key. Frame = bundle {messages:[{type,data}]}; tiap event dipetakan
       ke bentuk TikFinity lalu lewat normalizer yang sama, jadi aturan game
       (tier gift, delta like, command) tidak bercabang. Skema field mengikuti
       dokumentasi EulerStream; payload asli tetap UNVERIFIED sampai LIVE
       pertama dengan key Raka. */
    function normalizeEuler(raw, map){
      let m; try{m=typeof raw==="string"?JSON.parse(raw):raw;}catch(e){return [];}
      if(!m||typeof m!=="object")return [];
      const list=Array.isArray(m.messages)?m.messages:[m];
      const out=[];
      for(const item of list){
        if(!item||typeof item!=="object")continue;
        const type=String(item.type||""), d=item.data||{};
        const user=String((d.user&&(d.user.uniqueId||d.user.nickname))||d.uniqueId||"penonton");
        let shaped=null;
        if(type==="WebcastChatMessage")
          shaped={event:"chat",data:{uniqueId:user,comment:d.comment||""}};
        else if(type==="WebcastGiftMessage"){
          const gd=d.giftDetails||d.gift||{};
          shaped={event:"gift",data:{uniqueId:user,
            diamondCount:Number(gd.diamondCount||d.diamondCount||1),
            repeatCount:Number(d.repeatCount||1),
            repeatEnd:d.repeatEnd}};
        }
        else if(type==="WebcastLikeMessage")
          shaped={event:"like",data:{uniqueId:user,
            count:Number(d.likeCount||d.count||1),
            totalLikeCount:Number(d.totalLikeCount||0)}};
        else if(type==="WebcastSocialMessage"){
          const hint=String(d.displayType||d.action||(d.common&&d.common.displayText&&d.common.displayText.key)||"").toLowerCase();
          if(hint.includes("follow"))shaped={event:"follow",data:{uniqueId:user}};
          else if(hint.includes("share"))shaped={event:"share",data:{uniqueId:user}};
        }
        if(shaped){ const ev=normalizeTikFinity(shaped,map); if(ev)out.push(ev); }
      }
      return out;
    }
    function tick(rawDt){
      const dt=R.paused?0:Math.min(0.05,rawDt)*R.speed;
      if(dt<=0)return;
      S.time+=dt; S.phaseTime-=dt;
      S.hitFlash=Math.max(0,S.hitFlash-rawDt); S.bossLunge=Math.max(0,S.bossLunge-rawDt);
      S.shake=Math.max(0,S.shake-rawDt*22);
      simulate(dt); processQueues();
      if(S.phaseIdx>=1&&S.phaseIdx<=3){
        S.voteTimer-=dt; if(S.voteTimer<=0)resolveVote();
        S.bossAtkTimer-=dt;
        if(S.bossAtkTimer<=0){bossAttack(false);
          S.bossAtkTimer=(S.phaseIdx>=2?CFG.bossAtkEveryRage:CFG.bossAtkEvery)*(S.time<S.slowUntil?1.7:1);}
      }
      if(S.phaseTime<=0){
        if(S.phaseIdx<3){ if(S.phaseIdx===0)adaptBossHp();
          S.phaseIdx++;S.phaseTime=CFG.phases[S.phaseIdx][1];
          banner(CFG.phases[S.phaseIdx][0],S.phaseIdx===2?"Boss berubah — serangan lebih intens!":S.phaseIdx===3?"Serangan terakhir, Guardians!":"");
          log("⚔️ Fase "+CFG.phases[S.phaseIdx][0]+" dimulai!"); emit("phase",{phaseIdx:S.phaseIdx}); }
        else if(S.phaseIdx===3) endRaid(false);
        else if(S.phaseIdx===4) nextRaid();
      }
    }
    R.enqueueEvent = enqueueEvent;
    R.normalizeTikFinity = normalizeTikFinity;
    R.normalizeEuler = normalizeEuler;
    R.tick = tick;
    R.nextRaid = nextRaid;
    R.reset = () => { S = newRaid(S.level); R.logLines=[]; log("↺ Raid di-reset admin."); };
    R.drainFx = () => { const f=R.fx; R.fx=[]; return f; };
    R.debug = () => ({ queue: queueLen(), users: S.users.size });
    log("🌀 Portal terbuka… Shadow Dragon datang ke Astralia!");
    return R;
  }
  return { CFG, NAMES, fmt, createRaid };
});
