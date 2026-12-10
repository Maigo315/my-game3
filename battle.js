/* Pure battle engine. Browser and Node.js compatible; no DOM dependency. */
(function(root){
'use strict';
const D=root.GameData||(typeof require==='function'?require('./data.js'):null);
const copy=x=>JSON.parse(JSON.stringify(x));
const rnd=x=>Math.round(x);
const damaging=new Set(['slimePunch','tackle','mana','claw','strike','head','slimeUlt','dragonUlt','excite']);
class Battle{
 constructor({seed=20261210,allies=D.allies,boss=D.boss,upgrades={},pattern=D.pattern}={}){
  this.gaugeStopped=false;this.ultCount=0;this.skillCount=0;this.seed=Number(seed)>>>0;this.rng=this.seed;this.turn=1;this.gauge=0;this.logs=[];this.result=null;this.reservation={ult:null,order:null};this.upgrades=copy(upgrades);this.pattern=[...pattern];this.resolved={ult:false,order:false};this.totals={ultFailures:0,orderFailures:0,ultUnreached:0,orderUnreached:0};
  this.allies=allies.map(a=>this.make(a));this.boss=this.make(boss);this.units=[...this.allies,this.boss];this.orders=2+this.allies.filter(a=>a.love===100).length;
  this.log('戦闘開始', 'system');this.start();
 }
 make(d){return {...copy(d),maxHP:d.hp,hp:d.hp,fx:{},poisonSources:{},skillStats:{},sturdyMult:1,ct:Object.fromEntries(d.skills.map(k=>[k,0])),usedPassive:false,saved:false,hitTurn:0,prevDamage:false,thisDamage:false,stats:{damage:0,healing:0,skills:0,ults:0,skips:0,barrierGranted:0,barrierSupplied:0,selfDamage:0,ctReduced:0,barrierAbsorbed:0,barrierRemoved:0,gaugeGranted:0,buffsRemoved:0,debuffsRemoved:0,hpDamageTaken:0,damageMitigated:0,statusSkips:0,ultFailures:0,orderFailures:0}};}
 random(){this.rng=(this.rng+0x6D2B79F5)>>>0;let t=this.rng;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
 pick(a){return a.length?a[Math.floor(this.random()*a.length)]:undefined;}
 shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(this.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
 log(text,type='normal'){this.logs.push({turn:this.turn,text,type});}
 living(){return this.allies.filter(a=>a.hp>0);}
 get(id){return this.units.find(a=>a.id===id);}
 fx(a,k){return a.fx[k]||0;}
 has(a,k){return this.fx(a,k)>0;}
 isPlus(a,k){return !!this.upgrades[a.id]?.[k];}
 speed(a){return a.spd*Math.max(0,1+(this.has(a,'swift')?.3:0)-(this.has(a,'slow')?.5:0));}
 resist(a,i){const prop=['guts','int','cur'][i],pos=['physRes','magRes','pleasRes'][i],neg=['physWeak','magWeak','pleasWeak'][i];return a.res[i]+Math.max(0,a[prop]-30)*(i===2?.45:.3)+(this.has(a,pos)?30:0)-(this.has(a,neg)?30:0);}
 start(){this.bossStopped=false;for(const a of this.units)a.sturdyMult=1;let k=this.pattern[(this.turn-1)%this.pattern.length];this.intent=k==='random'?this.pick(['sweep','grand','dark']):k;this.reservation={ult:null,order:null};this.log('第'+this.turn+'ターン　予兆：'+D.bossMoves[this.intent].name,'system');}
 addGauge(a,n){if(a.id==='boss'||this.gaugeStopped)return;let v=Math.round(n*(a.love>=60?1.3:1)*10)/10;let old=this.gauge;this.gauge=Math.min(100,Math.round((old+v)*10)/10);a.stats.gaugeGranted=Math.round((a.stats.gaugeGranted+this.gauge-old)*10)/10;if(this.gauge>old)this.log('ゲージ +'+(Math.round((this.gauge-old)*10)/10)+'（'+this.gauge+'）','gauge');}
 apply(a,k,n,source=this.actor){if(a.hp<=0||n<=0)return;if(D.effects[k]?.[1]==='debuff'&&this.consume(a,'shield'))return;this.applyRaw(a,k,n,source);}
 applyRaw(a,k,n,source=this.actor){if(a.hp<=0||n<=0)return;let def=D.effects[k];if(!def)throw Error('unknown effect '+k);if(k==='barrier'){n=rnd(n+this.fx(a,'aura'));a.stats.barrierGranted+=n;if(source)source.stats.barrierSupplied+=n;}if(k==='poison'){let id=source?.id||'unknown';a.poisonSources[id]=(a.poisonSources[id]||0)+n;}a.fx[k]=def[2]==='duration'?Math.max(this.fx(a,k),n):this.fx(a,k)+n;this.log(a.name+'：'+def[0]+' '+a.fx[k],'effect');}
 remove(a,k,source){if(this.has(a,k)&&D.effects[k][1]==='buff'&&this.consume(a,'shieldAura'))return;this.removeRaw(a,k,source);}
 removeRaw(a,k,source){if(this.has(a,k)){if(k==='poison')a.poisonSources={};if(source){if(k==='barrier')source.stats.barrierRemoved+=this.fx(a,k);else if(D.effects[k][1]==='buff')source.stats.buffsRemoved++;else source.stats.debuffsRemoved++;}delete a.fx[k];this.log(a.name+'：'+D.effects[k][0]+'解除','effect');}}
 heal(a,n,source){if(a.hp<=0)return 0;n=this.has(a,'curse')?0:Math.max(0,rnd(n));let actual=Math.min(a.maxHP-a.hp,n);a.hp+=actual;if(source)source.stats.healing+=actual;this.log(a.name+' HP +'+actual+'（'+a.hp+'/'+a.maxHP+'）','heal');return actual;}
 death(a){a.hp=0;a.fx={};a.poisonSources={};this.log(a.name+' 戦闘不能','danger');}
 damage(source,a,kind,power,ref){if(a.hp<=0)return 0;let amount;
  if(kind==='pure')amount=Math.max(0,rnd(power));else{
   let i=['physical','magic','pleasure'].indexOf(kind);
   let base=(ref==='fixed'||kind==='neutral'||(kind==='pleasure'&&source.id==='boss'))?power:ref==='mag'||i===1?this.magic(source)*power:i===0?this.attack(source)*power:this.pleasure(source)*power;
   let out=1+(this.has(source,'fury')?.3:0)-(this.has(source,'weak')?.5:0)+(this.has(source,'tempt')?.2:0)+(i===2?((this.has(source,'heartBoost')?.5:0)+(this.has(source,'nightmareBoost')?1:0)):0);
   let inc=1-(this.has(a,'sturdy')?.3*a.sturdyMult:0)+(this.has(a,'fragile')?.5:0)-(a.id==='slime'&&this.turn===1?.5:0)+(i===2?((this.has(a,'charm')?.2:0)+(this.has(a,'sensitive')?.5:0)):0);
   let crit=this.has(source,'crit')&&this.random()<.2?1.5:1;if(crit>1)this.log(source.name+'：会心！','effect');
   amount=Math.max(1,rnd(base*Math.max(0,out)*Math.max(0,inc)*(i<0?1:Math.max(.01,1-this.resist(a,i)/100))*crit));a.stats.damageMitigated+=Math.max(0,Math.max(1,rnd(base*Math.max(0,out)*crit))-amount);
  }
  let barrier=kind==='pure'?0:Math.min(amount,this.fx(a,'barrier'));if(barrier){a.stats.barrierAbsorbed+=barrier;a.fx.barrier-=barrier;if(!a.fx.barrier)delete a.fx.barrier;}
  let before=a.hp,loss=amount-barrier;a.hp=Math.max(0,before-loss);if(a.hp===0&&a.love>=80&&!a.saved){a.saved=true;a.hp=1;this.log(a.name+'：親愛度の恩恵でHP1で耐えた！','effect');}
  let actual=Math.max(0,before-a.hp);a.stats.hpDamageTaken+=actual;if(source===a)a.stats.selfDamage+=actual;else if(source)source.stats.damage+=actual;this.log(a.name+' に '+amount+' '+({physical:'物理',magic:'魔法',pleasure:'快楽',pure:'ピュア',neutral:'無属性'}[kind])+(barrier?'（バリア '+barrier+'）':'')+' / HP '+a.hp,'damage');
  if(a.hp<=0)this.death(a);else{
   if(a.id==='dragon'&&kind==='physical'&&a.hitTurn!==this.turn){a.hitTurn=this.turn;if(this.random()<.2){this.log(a.name+'：熱い闘い','effect');this.addGauge(a,10);}}
   if(a.id==='myco'&&!a.usedPassive&&loss>0&&a.hp<=a.maxHP*.15){a.usedPassive=true;this.log(a.name+'：菌糸の活性','effect');this.heal(a,a.maxHP*.3,a);if('seed' in a.ct)a.ct.seed=0;}
  }return actual;
 }
 check(){if(this.result)return true;if(!this.living().length)this.result='defeat';else if(this.boss.hp<=0)this.result='victory';if(this.result){for(const kind of ['ult','order'])if(this.reservation[kind]&&!this.resolved[kind]){const a=this.get(kind==='ult'?this.reservation.ult:this.reservation.order.id);if(a.hp<=0)this.failReservation(a);else{this.totals[kind+'Unreached']++;this.resolved[kind]=true;}}this.log(this.result==='victory'?'勝利！':'敗北…','system');}return !!this.result;}
 attack(a){return a.atk*(1+(this.has(a,'power')?.3:0)+(this.has(a,'charge')?.5:0)+(this.has(a,'fullPower')?1:0));}
 magic(a){return a.mag*(1+(this.has(a,'focus')?.3:0)+(this.has(a,'manaCharge')?.5:0)+(this.has(a,'ultraCharge')?1:0));}
 pleasure(a){return 50+Math.max(0,a.cur-30);}
 effectKeys(a,type){return Object.keys(a.fx).filter(k=>D.effects[k][1]===type);}
 consume(a,k){if(!this.has(a,k))return false;if(--a.fx[k]===0)delete a.fx[k];this.log(a.name+'：'+D.effects[k][0]+'で無効化','effect');return true;}
 applyGroup(a,pairs,source){if(a.hp<=0)return;if(pairs.some(([k])=>D.effects[k][1]==='debuff')&&this.consume(a,'shield'))pairs=pairs.filter(([k])=>D.effects[k][1]!=='debuff');for(const [k,v] of pairs)this.applyRaw(a,k,v,source);}
 removeGroup(a,keys,source){keys=keys.filter(k=>this.has(a,k));if(keys.some(k=>D.effects[k][1]==='buff')&&this.consume(a,'shieldAura'))keys=keys.filter(k=>D.effects[k][1]!=='buff');for(const k of keys)this.removeRaw(a,k,source);}
 randomRemove(a,type,source){const k=this.pick(this.effectKeys(a,type));if(k)this.remove(a,k,source);}
 reduceCT(a,k){for(const x of a.skills)if(x!==k&&a.ct[x]>0){a.ct[x]--;a.stats.ctReduced++;this.log(D.skills[x].name+' CT−1','effect');}}
 recordSkill(a,k,fn){const before={...a.stats};fn();let r=a.skillStats[k]??={uses:0,damage:0,healing:0,barrierSupplied:0,gaugeGranted:0,ctReduced:0};r.uses++;for(const key of ['damage','healing','barrierSupplied','gaugeGranted','ctReduced'])r[key]+=a.stats[key]-before[key];}
 generic(a,k,p){let b=this.boss,l=this.living(),n=Number(k.slice(1)),v=(x,y)=>p?y:x,hit=(kind,x,ref)=>this.damage(a,b,kind,x,ref),buff=(t,e,x)=>this.apply(t,e,x,a),group=(t,es)=>this.applyGroup(t,es,a),all=(e,x)=>l.forEach(t=>buff(t,e,x)),bar=(t,x)=>buff(t,'barrier',x),heal=(t,x)=>this.heal(t,t.maxHP*x,a),low=()=>{let min=Math.min(...l.map(t=>t.hp/t.maxHP));return this.pick(l.filter(t=>t.hp/t.maxHP===min));};
 switch(n){
 case 1:buff(b,'poison',v(40,50));break;case 2:buff(b,'poison',v(60,70));break;case 3:hit('physical',v(.9,1.1));buff(b,'poison',v(30,40));break;case 4:heal(a,v(.5,.7));buff(a,'poison',30);break;
 case 5:case 6:case 7:case 8:case 9:case 10:hit(['physical','magic','pleasure'][Math.floor((n-5)/2)],n%2?v(1.3,1.8):v(2,2.5));break;
 case 11:case 12:hit(n===11?'physical':'pleasure',v(1.2,1.7),'mag');break;
 case 13:case 14:case 15:case 16:case 17:case 18:buff(a,['charge','fullPower','manaCharge','ultraCharge','heartBoost','nightmareBoost'][n-13],2);break;
 case 19:bar(a,a.hp*v(.2,.3));break;case 20:l.forEach(t=>bar(t,a.hp*v(.15,.2)));break;case 21:for(let i=0;i<v(2,3);i++)bar(a,a.hp*.15);break;case 22:bar(a,a.hp*.05);buff(a,'barrierRegen',v(2,3));break;
 case 23:this.damage(a,a,'pure',a.maxHP*.1);if(a.hp>0){let amount=this.fx(a,'barrier');this.removeRaw(a,'barrier');hit('neutral',amount*v(4,5));}break;
 case 24:buff(a,'aura',rnd(a.maxHP*v(.10,.16)));break;case 25:a.fx.aura=rnd(this.fx(a,'aura')*v(2,2.5));this.log(a.name+'：オーラ '+a.fx.aura,'effect');break;
 case 26:l.forEach(t=>heal(t,v(.25,.35)));break;case 27:heal(low(),v(.5,.7));break;case 28:heal(a,v(.5,.7));break;
 case 29:all('shield',1);break;case 30:all('shield',1);all('shieldAura',1);break;
 case 31:case 32:all('sturdy',1);l.forEach(t=>t.sturdyMult=Math.max(t.sturdyMult,n===31?2:3));break;
 case 33:group(b,[['weak',2],['fragile',2]]);break;case 34:buff(b,'slow',4);break;case 35:this.bossStopped=true;if(p)l.forEach(t=>bar(t,a.hp*.15));break;
 case 36:case 37:case 38:case 39:all(['power','focus','swift','crit'][n-36],3);break;case 40:group(b,[['physWeak',3],['magWeak',3],['pleasWeak',3]]);group(a,[['physRes',3],['magRes',3],['pleasRes',3]]);break;
 case 41:this.addGauge(a,30);if(p)this.randomRemove(a,'debuff',a);break;case 42:this.reduceCT(a,k);break;case 43:hit('physical',v(1,1.5));this.randomRemove(b,'buff',a);break;case 44:hit('magic',v(1,1.5));l.forEach(t=>this.randomRemove(t,'debuff',a));break;
 case 45: this.heal(a,hit('pleasure',1),a);if(p)buff(a,'fury',2);break;case 46:hit('physical',v(1.7,2.2));break;case 47:hit('magic',v(1.3,1.8));buff(b,'magWeak',2);break;case 48:hit('pleasure',v(1.5,2));group(b,[['weak',3],['slow',3]]);break;case 49:hit('physical',v(1.5,2));for(const x of this.effectKeys(a,'buff'))if(D.effects[x][2]==='duration')a.fx[x]++;break;case 50:hit('magic',v(1.5,2));buff(a,'sturdy',3);break;case 51:hit('pleasure',v(2,2.5));this.reduceCT(a,k);break;
 case 52:a.finale=true;a.ult='グランドフィナーレ';a.ultDesc='敵味方全バフ解除後、通常スキル成功回数×200の無属性ダメージ。ゲージ獲得停止。';this.addGauge(a,v(50,100));break;default:throw Error('未実装 '+k);
 }}
 condition(a,k){let l=this.living(),b=this.boss;switch(k){case 'heal':return l.some(u=>u.hp<u.maxHP);case 'G004':return a.hp<=a.maxHP*.5;case 'G025':return this.fx(a,'aura')>=a.maxHP*.2;case 'G026':return l.filter(u=>u.hp<u.maxHP).length>=2;case 'G027':return l.some(u=>u.hp<=u.maxHP*.7);case 'G028':return a.hp<=a.maxHP*.7;case 'G031':case 'G032':return ['sweep','roll','grand','dark'].includes(this.intent);case 'G042':return a.skills.some(x=>x!==k&&a.ct[x]>0);case 'G043':return this.effectKeys(b,'buff').length>0;case 'G044':return l.some(u=>this.effectKeys(u,'debuff').length);case 'G045':return a.hp<a.maxHP;case 'G046':return this.effectKeys(b,'debuff').length>0;case 'G048':return !this.effectKeys(b,'debuff').length;case 'G049':return this.effectKeys(a,'buff').length>0;case 'G050':return a.hp>=a.maxHP*.75;case 'G051':return a.hp<=a.maxHP*.3;case 'G052':return !this.gaugeStopped&&this.ultCount>=5;default:return true;}}
 available(a,includeFirst=true){return a.skills.filter(k=>!D.skills[k].orderOnly&&(includeFirst||!D.skills[k].first)&&a.ct[k]===0&&this.condition(a,k));}
 validateOrder(id,k){const a=this.get(id);return !!(a&&a.id!=='boss'&&a.hp>0&&a.love>=25&&a.skills.includes(k)&&a.ct[k]===0&&this.orders>0);}
 validateUlt(id){const a=this.get(id);return !!(a&&a.id!=='boss'&&a.hp>0&&this.gauge>=100&&!this.gaugeStopped);}
 orderPreview(){return this.units.filter(a=>a.hp>0).sort((a,b)=>this.speed(b)-this.speed(a));}
 skip(a,why){a.stats.skips++;this.log(a.name+'：様子を見る（'+why+'）','action');}
 failReservation(a){for(const k of ['ult','order'])if(!this.resolved[k]&&(k==='ult'?this.reservation.ult===a.id:this.reservation.order?.id===a.id)){this.resolved[k]=true;this.totals[k+'Failures']++;a.stats[k+'Failures']++;}}
 act(a,firstSkill=null){this.actor=a;if(a.hp<=0){this.failReservation(a);return;}let reserved=a.id===this.reservation.ult||a.id===this.reservation.order?.id;
  if(a.id==='boss'&&this.bossStopped){this.skip(a,'ストップ');return;}
  if(this.has(a,'bind')||((this.has(a,'sleep')||this.has(a,'charm'))&&this.random()<.5)){a.stats.skips++;a.stats.statusSkips++;this.failReservation(a);this.log(a.name+'：行動不能','danger');return;}
  if(this.has(a,'tempt')){this.failReservation(a);this.log(a.name+'：興奮（強制行動）','action');let t=a.id==='boss'?this.pick(this.living()):this.boss;if(t)this.damage(a,t,'physical',1);a.thisDamage=true;if(a.id!=='boss'){a.stats.skills++;this.skillCount++;this.addGauge(a,8);}return;}
  if(a.id==='boss'){this.bossAct();return;}
  if(a.id===this.reservation.ult){if(this.has(a,'seal')||this.gauge<100){this.failReservation(a);this.skip(a,'必殺技予約失敗');return;}this.resolved.ult=true;this.ultimate(a);return;}
  let k;if(a.id===this.reservation.order?.id){k=this.reservation.order.skill;if(a.ct[k]>0||!this.condition(a,k)){this.failReservation(a);this.skip(a,'オーダー予約失敗');return;}this.resolved.order=true;}else if(firstSkill){if(a.ct[firstSkill]>0||!this.condition(a,firstSkill)){this.skip(a,'先制条件未達');return;}k=firstSkill;}else k=this.pick(this.available(a,false));
  if(!k){this.skip(a,reserved?'予約失敗':'使用可能スキルなし');return;}this.recordSkill(a,k,()=>this.skill(a,k));
 }
 skill(a,k){let p=this.isPlus(a,k),d=D.skills[k],b=this.boss,v=D.values[k],ix=p?1:0;this.log(a.name+'：'+d.name+(p?'＋':'')+(this.reservation.order?.id===a.id?'［オーダー］':''),'action');a.ct[k]=p?(d.ctPlus??d.ct):d.ct;a.stats.skills++;this.skillCount++;a.thisDamage=damaging.has(k)||!!d.damaging;
  if(k.startsWith('G')){this.generic(a,k,p);this.addGauge(a,8);return;}
  switch(k){
   case 'slimePunch':this.damage(a,b,'physical',v.power[ix]);this.apply(b,'slimy',v.slimy);break;
   case 'tackle':case 'claw':case 'head':this.damage(a,b,'physical',v.power[ix]);break;
   case 'mana':this.damage(a,b,'magic',v.power[ix]);break;
   case 'strike':this.damage(a,b,'physical',v.power[ix]);break;
   case 'guard':this.apply(a,'barrier',v.barrier[ix]);break;
   case 'spirit':this.apply(a,'power',v.duration[ix]);this.apply(a,'sturdy',v.duration[ix]);this.addGauge(a,v.gauge);break;
   case 'flower':{this.apply(a,'focus',v.duration[ix]);let target=this.pick(a.skills.filter(x=>x!==k&&a.ct[x]>0));if(target){a.stats.ctReduced+=Math.min(a.ct[target],v.ctReduction);a.ct[target]=Math.max(0,a.ct[target]-v.ctReduction);this.log(D.skills[target].name+' CT−1','effect');}break;}
   case 'heal':{let arr=this.living(),min=Math.min(...arr.map(x=>x.hp/x.maxHP));let t=this.pick(arr.filter(x=>x.hp/x.maxHP===min));this.heal(t,t.maxHP*v.ratio[ix],a);break;}
   case 'seed':this.apply(b,'seed',v.stacks[ix]);break;
   case 'weaken':this.applyGroup(b,['physWeak','magWeak','pleasWeak'].map(x=>[x,v.duration]),a);break;
  }this.addGauge(a,8);
 }
 ultimate(a){this.gauge=0;a.stats.ults++;this.ultCount++;this.log(a.name+'：必殺技 '+a.ult,'ultimate');let b=this.boss,v=D.ultValues[a.id];if(a.finale){a.thisDamage=true;for(const u of this.units.filter(x=>x.hp>0))this.removeGroup(u,this.effectKeys(u,'buff'),a);this.damage(a,b,'neutral',this.skillCount*200);this.gauge=0;this.gaugeStopped=true;return;}
  switch(a.id){case 'slime':{a.thisDamage=true;const combo=this.has(b,'slimy');const buffs=Object.keys(b.fx).filter(k=>k!=='barrier'&&D.effects[k][1]==='buff');const buff=buffs.length===1?buffs[0]:this.pick(buffs);this.removeGroup(b,['barrier',buff].filter(Boolean),a);this.damage(a,b,'physical',combo?v.combo:v.base);this.remove(b,'slimy',a);break;}
  case 'dragon':a.thisDamage=true;this.damage(a,b,'physical',v.power);this.apply(b,'burn',v.burn);break;
  case 'fairy':this.living().forEach(x=>{this.heal(x,x.maxHP*v.heal,a);this.apply(x,'magRes',v.magRes);});break;
  case 'myco':this.applyGroup(b,[['weak',v.weak],['slow',v.slow],['seed',v.seed]],a);break;}
 }
 bossAct(){let b=this.boss,k=this.intent,v=D.bossValues[k];this.log(b.name+'：'+D.bossMoves[k].name,'boss');let alive=this.living();switch(k){
 case 'sweep':alive.forEach(a=>this.damage(b,a,'physical',v.power));break;
 case 'grand':alive.forEach(a=>this.damage(b,a,'magic',v.power));break;
 case 'dark':this.shuffle(alive).sort((a,c)=>c.hp/c.maxHP-a.hp/a.maxHP).slice(0,v.count).forEach(a=>this.damage(b,a,'pleasure',v.power));break;
 case 'roll':{let candidates=alive.filter(a=>a.prevDamage),t=this.pick(candidates.length?candidates:alive);if(t){this.damage(b,t,'physical',v.power);this.apply(t,'bind',v.bind);}break;}
 case 'fort':this.apply(b,'sturdy',v.sturdy);this.apply(b,'barrier',v.barrier);break;
 case 'curse':alive.forEach(a=>{this.applyGroup(a,[['poison',v.poison],...['physWeak','magWeak','pleasWeak'].map(x=>[x,v.weakness])],b);});break;
 }}
 end(){this.actor=null;let fairy=this.get('fairy');if(fairy?.hp>0&&!fairy.usedPassive){let list=Object.keys(fairy.fx).filter(k=>D.effects[k][1]==='debuff');if(list.length){fairy.usedPassive=true;this.log(fairy.name+'：浄化の魔力','effect');this.remove(fairy,this.pick(list),fairy);}}
  // Snapshot before damage: death clears effects; all periodic damage resolves before victory check.
  let ticks=this.units.filter(a=>a.hp>0).map(a=>({a,poison:this.fx(a,'poison'),sources:{...a.poisonSources},burn:this.fx(a,'burn'),seed:this.fx(a,'seed')}));let myco=this.get('myco');
  for(let {a,poison,burn,seed,sources} of ticks){for(let [k,n,source] of [['poison',poison,a.id==='boss'?null:this.boss],['burn',burn,a.id==='boss'?this.get('dragon'):null],['seed',a.maxHP*seed*.01,myco]]){if(n>0&&a.hp>0){this.log(D.effects[k][0]+'の継続ダメージ','effect');if(k==='poison'){let actual=this.damage(null,a,'pure',n),entries=Object.entries(sources),total=entries.reduce((z,[,v])=>z+v,0),left=actual;for(let j=0;j<entries.length;j++){let [id,v]=entries[j],u=this.get(id),part=j===entries.length-1?left:Math.min(left,rnd(actual*v/total));left-=part;if(u===a)u.stats.selfDamage+=part;else if(u)u.stats.damage+=part;}}else this.damage(source,a,'pure',n);}}}
  if(this.check())return;
  if(myco?.hp>0){for(let {seed} of ticks)if(seed>0)this.heal(myco,myco.maxHP*seed*.01,myco);}
  for(let a of this.units){if(a.hp>0&&this.has(a,'regen'))this.heal(a,a.maxHP*.1,a);if(a.hp>0&&this.has(a,'barrierRegen'))this.apply(a,'barrier',a.hp*.05,a);for(let k of a.skills)a.ct[k]=Math.max(0,a.ct[k]-1);for(let k of Object.keys(a.fx)){let v=a.fx[k];if(D.effects[k][2]==='duration')v--;else if(k==='poison'||k==='burn')v=Math.floor(v*.9);else if(k==='seed')v--;if(k==='poison'){if(v<=0)a.poisonSources={};else {const total=Object.values(a.poisonSources).reduce((z,x)=>z+x,0);if(total>0)for(const id of Object.keys(a.poisonSources))a.poisonSources[id]*=v/total;}}if(v<=0)delete a.fx[k];else a.fx[k]=v;}a.prevDamage=a.thisDamage;a.thisDamage=false;}
 }
 step({ult=null,order=null}={}){if(this.result)return false;if(ult&&!this.validateUlt(ult))throw Error('必殺技を予約できません');if(order&&!this.validateOrder(order.id,order.skill))throw Error('オーダーを予約できません');if(ult&&order?.id===ult)throw Error('同じ魔物娘への二重予約は不可');this.reservation={ult,order};this.resolved={ult:false,order:false};if(order){this.orders--;this.log('オーダー予約：'+this.get(order.id).name+' / '+D.skills[order.skill].name,'system');}if(ult)this.log('必殺技予約：'+this.get(ult).name,'system');let seq=this.shuffle(this.units.filter(a=>a.hp>0)).sort((a,b)=>this.speed(b)-this.speed(a));this.log('行動順：'+seq.map(a=>a.name).join(' → '),'system');const first=new Map();for(const a of seq){if(a.id==='boss'||a.id===ult)continue;if(order?.id===a.id){if(D.skills[order.skill].first)first.set(a,order.skill);continue;}if(a.skills.some(k=>D.skills[k].first&&!D.skills[k].orderOnly)){const pool=this.available(a);if(pool.some(k=>D.skills[k].first)){const k=this.pick(pool);if(D.skills[k]?.first)first.set(a,k);}}}if(first.size)this.log('先制行動：'+[...first].map(([a,k])=>a.name+' / '+D.skills[k].name).join(' → '),'system');for(const [a,k] of first){this.act(a,k);if(this.check())return true;}for(let a of seq){if(first.has(a))continue;this.act(a);if(this.check())return true;}this.end();if(!this.result){this.turn++;this.start();}return true;}
}
root.Battle=Battle;if(typeof module!=='undefined')module.exports=Battle;
})(typeof globalThis!=='undefined'?globalThis:this);
