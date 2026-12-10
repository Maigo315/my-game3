/* Pure battle engine. Browser and Node.js compatible; no DOM dependency. */
(function(root){
'use strict';
const D=root.GameData||(typeof require==='function'?require('./data.js'):null);
const copy=x=>JSON.parse(JSON.stringify(x));
const rnd=x=>Math.round(x);
const damaging=new Set(['slimePunch','tackle','mana','claw','strike','head','slimeUlt','dragonUlt','excite']);
class Battle{
 constructor({seed=20261210,allies=D.allies,boss=D.boss,upgrades={},pattern=D.pattern}={}){
  this.seed=Number(seed)>>>0;this.rng=this.seed;this.turn=1;this.gauge=0;this.logs=[];this.result=null;this.reservation={ult:null,order:null};this.upgrades=copy(upgrades);this.pattern=[...pattern];this.resolved={ult:false,order:false};this.totals={ultFailures:0,orderFailures:0,ultUnreached:0,orderUnreached:0};
  this.allies=allies.map(a=>this.make(a));this.boss=this.make(boss);this.units=[...this.allies,this.boss];this.orders=2+this.allies.filter(a=>a.love===100).length;
  this.log('戦闘開始', 'system');this.start();
 }
 make(d){return {...copy(d),maxHP:d.hp,hp:d.hp,fx:{},ct:Object.fromEntries(d.skills.map(k=>[k,0])),usedPassive:false,saved:false,hitTurn:0,prevDamage:false,thisDamage:false,stats:{damage:0,healing:0,skills:0,ults:0,skips:0,barrierGranted:0,barrierAbsorbed:0,barrierRemoved:0,gaugeGranted:0,buffsRemoved:0,debuffsRemoved:0,hpDamageTaken:0,damageMitigated:0,statusSkips:0,ultFailures:0,orderFailures:0}};}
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
 start(){let k=this.pattern[(this.turn-1)%this.pattern.length];this.intent=k==='random'?this.pick(['sweep','grand','dark']):k;this.reservation={ult:null,order:null};this.log('第'+this.turn+'ターン　予兆：'+D.bossMoves[this.intent].name,'system');}
 addGauge(a,n){if(a.id==='boss')return;let v=Math.round(n*(a.love>=60?1.3:1)*10)/10;let old=this.gauge;this.gauge=Math.min(100,Math.round((old+v)*10)/10);a.stats.gaugeGranted=Math.round((a.stats.gaugeGranted+this.gauge-old)*10)/10;if(this.gauge>old)this.log('ゲージ +'+(Math.round((this.gauge-old)*10)/10)+'（'+this.gauge+'）','gauge');}
 apply(a,k,n){if(a.hp<=0||n<=0)return;let def=D.effects[k];if(!def)throw Error('unknown effect '+k);if(k==='barrier'){n=rnd(n+this.fx(a,'aura'));a.stats.barrierGranted+=n;}a.fx[k]=def[2]==='duration'?Math.max(this.fx(a,k),n):this.fx(a,k)+n;this.log(a.name+'：'+def[0]+' '+a.fx[k],'effect');}
 remove(a,k,source){if(this.has(a,k)){if(source){if(k==='barrier')source.stats.barrierRemoved+=this.fx(a,k);else if(D.effects[k][1]==='buff')source.stats.buffsRemoved++;else source.stats.debuffsRemoved++;}delete a.fx[k];this.log(a.name+'：'+D.effects[k][0]+'解除','effect');}}
 heal(a,n,source){if(a.hp<=0)return 0;n=this.has(a,'curse')?0:Math.max(0,rnd(n));let actual=Math.min(a.maxHP-a.hp,n);a.hp+=actual;if(source)source.stats.healing+=actual;this.log(a.name+' HP +'+actual+'（'+a.hp+'/'+a.maxHP+'）','heal');return actual;}
 death(a){a.hp=0;a.fx={};this.log(a.name+' 戦闘不能','danger');}
 damage(source,a,kind,power){if(a.hp<=0)return 0;let amount;
  if(kind==='pure')amount=Math.max(0,rnd(power));else{
   let i=['physical','magic','pleasure'].indexOf(kind);let base=i===0?source.atk*(this.has(source,'power')?1.3:1)*power:i===1?source.mag*(this.has(source,'focus')?1.3:1)*power:power*(1+Math.max(0,source.cur-30)*.0045);
   let out=1+(this.has(source,'fury')?.3:0)-(this.has(source,'weak')?.5:0)+(this.has(source,'tempt')?.2:0);
   let inc=1-(this.has(a,'sturdy')?.3:0)+(this.has(a,'fragile')?.5:0)-(a.id==='slime'&&this.turn===1?.5:0)+(i===2?((this.has(a,'charm')?.2:0)+(this.has(a,'sensitive')?.5:0)):0);
   amount=Math.max(1,rnd(base*Math.max(0,out)*Math.max(0,inc)*Math.max(.01,1-this.resist(a,i)/100)));a.stats.damageMitigated+=Math.max(0,Math.max(1,rnd(base*Math.max(0,out)))-amount);
  }
  let barrier=kind==='pure'?0:Math.min(amount,this.fx(a,'barrier'));if(barrier){a.stats.barrierAbsorbed+=barrier;a.fx.barrier-=barrier;if(!a.fx.barrier)delete a.fx.barrier;}
  let before=a.hp,loss=amount-barrier;a.hp=Math.max(0,before-loss);if(a.hp===0&&a.love>=80&&!a.saved){a.saved=true;a.hp=1;this.log(a.name+'：親愛度の恩恵でHP1で耐えた！','effect');}
  let actual=Math.max(0,before-a.hp);a.stats.hpDamageTaken+=actual;if(source)source.stats.damage+=actual;this.log(a.name+' に '+amount+' '+({physical:'物理',magic:'魔法',pleasure:'快楽',pure:'ピュア'}[kind])+(barrier?'（バリア '+barrier+'）':'')+' / HP '+a.hp,'damage');
  if(a.hp<=0)this.death(a);else{
   if(a.id==='dragon'&&kind==='physical'&&a.hitTurn!==this.turn){a.hitTurn=this.turn;if(this.random()<.2){this.log(a.name+'：熱い闘い','effect');this.addGauge(a,10);}}
   if(a.id==='myco'&&!a.usedPassive&&loss>0&&a.hp<=a.maxHP*.15){a.usedPassive=true;this.log(a.name+'：菌糸の活性','effect');this.heal(a,a.maxHP*.3,a);if('seed' in a.ct)a.ct.seed=0;}
  }return actual;
 }
 check(){if(this.result)return true;if(!this.living().length)this.result='defeat';else if(this.boss.hp<=0)this.result='victory';if(this.result){for(const kind of ['ult','order'])if(this.reservation[kind]&&!this.resolved[kind]){const a=this.get(kind==='ult'?this.reservation.ult:this.reservation.order.id);if(a.hp<=0)this.failReservation(a);else{this.totals[kind+'Unreached']++;this.resolved[kind]=true;}}this.log(this.result==='victory'?'勝利！':'敗北…','system');}return !!this.result;}
 condition(a,k){return k!=='heal'||this.living().some(u=>u.hp<u.maxHP);}
 available(a){return a.skills.filter(k=>a.ct[k]===0&&this.condition(a,k));}
 validateOrder(id,k){const a=this.get(id);return !!(a&&a.id!=='boss'&&a.hp>0&&a.love>=25&&a.skills.includes(k)&&a.ct[k]===0&&this.orders>0);}
 validateUlt(id){const a=this.get(id);return !!(a&&a.id!=='boss'&&a.hp>0&&this.gauge>=100);}
 orderPreview(){return this.units.filter(a=>a.hp>0).sort((a,b)=>this.speed(b)-this.speed(a));}
 skip(a,why){a.stats.skips++;this.log(a.name+'：様子を見る（'+why+'）','action');}
 failReservation(a){for(const k of ['ult','order'])if(!this.resolved[k]&&(k==='ult'?this.reservation.ult===a.id:this.reservation.order?.id===a.id)){this.resolved[k]=true;this.totals[k+'Failures']++;a.stats[k+'Failures']++;}}
 act(a){if(a.hp<=0){this.failReservation(a);return;}let reserved=a.id===this.reservation.ult||a.id===this.reservation.order?.id;
  if(this.has(a,'bind')||((this.has(a,'sleep')||this.has(a,'charm'))&&this.random()<.5)){a.stats.skips++;a.stats.statusSkips++;this.failReservation(a);this.log(a.name+'：行動不能','danger');return;}
  if(this.has(a,'tempt')){this.failReservation(a);this.log(a.name+'：興奮（強制行動）','action');let t=a.id==='boss'?this.pick(this.living()):this.boss;if(t)this.damage(a,t,'physical',1);a.thisDamage=true;if(a.id!=='boss'){a.stats.skills++;this.addGauge(a,8);}return;}
  if(a.id==='boss'){this.bossAct();return;}
  if(a.id===this.reservation.ult){if(this.has(a,'seal')||this.gauge<100){this.failReservation(a);this.skip(a,'必殺技予約失敗');return;}this.resolved.ult=true;this.ultimate(a);return;}
  let k;if(a.id===this.reservation.order?.id){k=this.reservation.order.skill;if(a.ct[k]>0||!this.condition(a,k)){this.failReservation(a);this.skip(a,'オーダー予約失敗');return;}this.resolved.order=true;}else k=this.pick(this.available(a));
  if(!k){this.skip(a,reserved?'予約失敗':'使用可能スキルなし');return;}this.skill(a,k);
 }
 skill(a,k){let p=this.isPlus(a,k),d=D.skills[k],b=this.boss,v=D.values[k],ix=p?1:0;this.log(a.name+'：'+d.name+(p?'＋':'')+(this.reservation.order?.id===a.id?'［オーダー］':''),'action');a.ct[k]=p&&d.ctPlus?d.ctPlus:d.ct;a.stats.skills++;a.thisDamage=damaging.has(k);
  switch(k){
   case 'slimePunch':this.damage(a,b,'physical',v.power[ix]);this.apply(b,'slimy',v.slimy);break;
   case 'tackle':case 'claw':case 'head':this.damage(a,b,'physical',v.power[ix]);break;
   case 'mana':this.damage(a,b,'magic',v.power[ix]);break;
   case 'strike':this.damage(a,b,'physical',v.power[ix]);break;
   case 'guard':this.apply(a,'barrier',v.barrier[ix]);break;
   case 'spirit':this.apply(a,'power',v.duration[ix]);this.apply(a,'sturdy',v.duration[ix]);this.addGauge(a,v.gauge);break;
   case 'flower':{this.apply(a,'focus',v.duration[ix]);let target=this.pick(a.skills.filter(x=>x!==k&&a.ct[x]>0));if(target){a.ct[target]=Math.max(0,a.ct[target]-v.ctReduction);this.log(D.skills[target].name+' CT−1','effect');}break;}
   case 'heal':{let arr=this.living(),min=Math.min(...arr.map(x=>x.hp/x.maxHP));let t=this.pick(arr.filter(x=>x.hp/x.maxHP===min));this.heal(t,t.maxHP*v.ratio[ix],a);break;}
   case 'seed':this.apply(b,'seed',v.stacks[ix]);break;
   case 'weaken':['physWeak','magWeak','pleasWeak'].forEach(x=>this.apply(b,x,v.duration));break;
  }this.addGauge(a,8);
 }
 ultimate(a){this.gauge=0;a.stats.ults++;this.log(a.name+'：必殺技 '+a.ult,'ultimate');let b=this.boss,v=D.ultValues[a.id];
  switch(a.id){case 'slime':{a.thisDamage=true;const combo=this.has(b,'slimy');this.remove(b,'barrier',a);const buffs=Object.keys(b.fx).filter(k=>k!=='barrier'&&D.effects[k][1]==='buff');const buff=buffs.length===1?buffs[0]:this.pick(buffs);if(buff)this.remove(b,buff,a);this.damage(a,b,'physical',combo?v.combo:v.base);this.remove(b,'slimy',a);break;}
  case 'dragon':a.thisDamage=true;this.damage(a,b,'physical',v.power);this.apply(b,'burn',v.burn);break;
  case 'fairy':this.living().forEach(x=>{this.heal(x,x.maxHP*v.heal,a);this.apply(x,'magRes',v.magRes);});break;
  case 'myco':['weak','slow'].forEach(k=>this.apply(b,k,v[k]));this.apply(b,'seed',v.seed);break;}
 }
 bossAct(){let b=this.boss,k=this.intent,v=D.bossValues[k];this.log(b.name+'：'+D.bossMoves[k].name,'boss');let alive=this.living();switch(k){
 case 'sweep':alive.forEach(a=>this.damage(b,a,'physical',v.power));break;
 case 'grand':alive.forEach(a=>this.damage(b,a,'magic',v.power));break;
 case 'dark':this.shuffle(alive).sort((a,c)=>c.hp/c.maxHP-a.hp/a.maxHP).slice(0,v.count).forEach(a=>this.damage(b,a,'pleasure',v.power));break;
 case 'roll':{let candidates=alive.filter(a=>a.prevDamage),t=this.pick(candidates.length?candidates:alive);if(t){this.damage(b,t,'physical',v.power);this.apply(t,'bind',v.bind);}break;}
 case 'fort':this.apply(b,'sturdy',v.sturdy);this.apply(b,'barrier',v.barrier);break;
 case 'curse':alive.forEach(a=>{this.apply(a,'poison',v.poison);['physWeak','magWeak','pleasWeak'].forEach(x=>this.apply(a,x,v.weakness));});break;
 }}
 end(){let fairy=this.get('fairy');if(fairy?.hp>0&&!fairy.usedPassive){let list=Object.keys(fairy.fx).filter(k=>D.effects[k][1]==='debuff');if(list.length){fairy.usedPassive=true;this.log(fairy.name+'：浄化の魔力','effect');this.remove(fairy,this.pick(list),fairy);}}
  // Snapshot before damage: death clears effects; all periodic damage resolves before victory check.
  let ticks=this.units.filter(a=>a.hp>0).map(a=>({a,poison:this.fx(a,'poison'),burn:this.fx(a,'burn'),seed:this.fx(a,'seed')}));let myco=this.get('myco');
  for(let {a,poison,burn,seed} of ticks){for(let [k,n,source] of [['poison',poison,a.id==='boss'?null:this.boss],['burn',burn,a.id==='boss'?this.get('dragon'):null],['seed',a.maxHP*seed*.01,myco]]){if(n>0&&a.hp>0){this.log(D.effects[k][0]+'の継続ダメージ','effect');this.damage(source,a,'pure',n);}}}
  if(this.check())return;
  if(myco?.hp>0){for(let {seed} of ticks)if(seed>0)this.heal(myco,myco.maxHP*seed*.01,myco);}
  for(let a of this.units){if(a.hp>0&&this.has(a,'regen'))this.heal(a,a.maxHP*.1,a);for(let k of a.skills)a.ct[k]=Math.max(0,a.ct[k]-1);for(let k of Object.keys(a.fx)){let v=a.fx[k];if(D.effects[k][2]==='duration')v--;else if(k==='poison'||k==='burn')v=Math.floor(v*.9);else if(k==='seed')v--;if(v<=0)delete a.fx[k];else a.fx[k]=v;}a.prevDamage=a.thisDamage;a.thisDamage=false;}
 }
 step({ult=null,order=null}={}){if(this.result)return false;if(ult&&!this.validateUlt(ult))throw Error('必殺技を予約できません');if(order&&!this.validateOrder(order.id,order.skill))throw Error('オーダーを予約できません');if(ult&&order?.id===ult)throw Error('同じ魔物娘への二重予約は不可');this.reservation={ult,order};this.resolved={ult:false,order:false};if(order){this.orders--;this.log('オーダー予約：'+this.get(order.id).name+' / '+D.skills[order.skill].name,'system');}if(ult)this.log('必殺技予約：'+this.get(ult).name,'system');let seq=this.shuffle(this.units.filter(a=>a.hp>0)).sort((a,b)=>this.speed(b)-this.speed(a));this.log('行動順：'+seq.map(a=>a.name).join(' → '),'system');for(let a of seq){this.act(a);if(this.check())return true;}this.end();if(!this.result){this.turn++;this.start();}return true;}
}
root.Battle=Battle;if(typeof module!=='undefined')module.exports=Battle;
})(typeof globalThis!=='undefined'?globalThis:this);
