const $=id=>document.getElementById(id), clone=x=>JSON.parse(JSON.stringify(x));
let s;const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
function makeRng(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function pick(arr,rng){return arr[Math.floor(rng()*arr.length)];}
function isAbility(k){return ability.includes(k)}function lower(k){return isAbility(k)?1:0}function upper(k){return isAbility(k)?Infinity:100}
function assess(a,effect){let next={},delta={},blocked=[];for(const k of keys){let raw=effect[k]||0;if(raw<0&&a[k]<=lower(k))blocked.push(k);const n=raw>0&&isAbility(k)?Math.round(raw*a.growth[k]):raw;next[k]=Math.min(upper(k),Math.max(lower(k),a[k]+n));delta[k]=next[k]-a[k];}return {next,delta,blocked};}
function effect(c){return DATA.normal[c.id][c.boost?'boost':'normal'];}
function draw(a,exclude=[],rng=s.rng){let general=DATA.normal.filter(x=>x.group==='general'&&!exclude.includes(x.id));let first=pick(general,rng);let second=pick(general.filter(x=>x.id!==first.id),rng);let pools=Object.entries(weights).map(([g,w])=>({g,w,pool:DATA.normal.filter(x=>x.group===g&&!exclude.includes(x.id))})).filter(x=>x.pool.length);let r=rng()*pools.reduce((n,x)=>n+x.w,0),chosen=pools[pools.length-1];for(const p of pools){r-=p.w;if(r<0){chosen=p;break;}}
 let candidates=[first,second,pick(chosen.pool,rng)].map(d=>({id:d.id,boost:!!d.boost&&rng()<.15}));if(candidates.every(c=>assess(a,effect(c)).blocked.length)){candidates[0].boost=false;candidates[0].rescue=true;}return candidates;}
function affection(v){return v>=100?'オーダー+1・致死耐久・ゲージ+30%':v>=80?'致死耐久・ゲージ+30%':v>=60?'ゲージ獲得+30%':v>=25?'オーダー使用可':'オーダー使用不可';}
function evolution(a){if(a.id!=='slime')return '未設定';if(a.love<=35||a.skills.some(k=>['G001','G002','G003'].includes(k)))return 'ポイズンスライム';if(a.guts>=50)return 'スライムベス';if(a.cur>=50)return 'ピンクスライム';return 'メガスライム';}
function phase(){return s.turn>10?'end':s.action==='special'?'special':schedule[s.turn-1]}
function enter(){s.action=null;s.offer=null;s.selected=[null,null,null,null];s.target=null;s.special=null;s.draws=[];if(phase()==='normal'){s.unitRng=s.allies.map((a,i)=>makeRng((s.seed^Math.imul(s.turn,0x9e3779b9)^Math.imul(i+1,0x85ebca6b))>>>0));s.draws=s.allies.map((a,i)=>draw(a,[],s.unitRng[i]));s.events.push({type:'draw',turn:s.turn,candidates:clone(s.draws)});}else if(phase()==='reward')prepareOffers();}
function init(seed){let mode=$('rerollMode').value;s={seed,mode,rng:makeRng(seed),rewardRng:makeRng(seed^0x9e3779b9),turn:1,sp:0,rerolls:mode==='shared3'?3:mode==='shared6'?6:mode==='individual1'?4:8,individual:Array(4).fill(mode==='individual1'?1:2),upgrades:{},researchCount:0,battle:null,allies:clone(DATA.allies),events:[],history:[],normalCount:0,specialCount:0};enter();render();window.scrollTo(0,0);}
function pickCandidate(i,j){if(phase()!=='normal')return;let c=s.draws[i][j];if(assess(s.allies[i],effect(c)).blocked.length)return;s.selected[i]=s.selected[i]===j?null:j;render();}
function reroll(i){if(phase()!=='normal'||remaining(i)<1)return;const old=s.draws[i];s.draws[i]=draw(s.allies[i],old.map(c=>c.id),s.unitRng[i]);s.rerolls--;if(s.mode.startsWith('individual'))s.individual[i]--;s.selected[i]=null;s.events.push({type:'reroll',turn:s.turn,unit:s.allies[i].id,before:clone(old),after:clone(s.draws[i]),remaining:remaining(i)});render();}
function record(text){s.history.push({turn:s.turn,text});}
function apply(a,e){const x=assess(a,e);if(x.blocked.length)throw Error('選択不可');Object.assign(a,x.next);return x.delta;}
function advance(){let p=phase();if(p==='normal'){if(s.selected.some(x=>x===null))return;let choices=s.allies.map((a,i)=>{const c=s.draws[i][s.selected[i]];return {unit:a.id,...c,delta:apply(a,effect(c))};});s.sp+=40;s.normalCount++;s.events.push({type:'normal',turn:s.turn,choices,sp:s.sp});record(choices.map(c=>s.allies.find(a=>a.id===c.unit).name+'：'+DATA.normal[c.id].name+(c.boost?'・ブースト':'')+' '+plainEffects(c.delta)).join(' ／ '));}else if(p==='special'){if(s.target===null||s.special===null)return;let a=s.allies[s.target],d=DATA.special[s.special],delta=apply(a,d.effect);s.specialCount++;s.events.push({type:'special',turn:s.turn,unit:a.id,name:d.name,delta});record(a.name+'：'+d.name+' '+plainEffects(delta));}else if(p==='skip'){skip();return;}else return;next();}
function skip(){if(!['skip','special'].includes(phase()))return;s.events.push({type:'skip',turn:s.turn});record('未実装の特殊行動をスキップ（報酬なし）');next();}
function next(){s.turn++;enter();render();window.scrollTo(0,0);}
const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'±0';
function plainEffects(d){return Object.entries(d).filter(([k,v])=>v!==0).map(([k,v])=>fields[k]+signed(v)).join('、')||'変化なし';}
function battleConfig(){return {seed:s.seed,allies:s.allies.map(({growth,...a})=>a),boss:clone(BOSS),upgrades:clone(s.upgrades)};}
function totalRerolls(){return {individual2:8,individual1:4,shared3:3,shared6:6}[s.mode]}
function remaining(i){return s.mode.startsWith('individual')?s.individual[i]:s.rerolls}
const generic=Object.keys(GameData.skills).filter(k=>/^G\d+$/.test(k));
function pool(a){return generic.filter(k=>a?!a.skills.includes(k):s.allies.some(u=>!u.skills.includes(k)))}
function sample(a,n){let arr=pool(a),out=[];while(arr.length&&out.length<n){let i=Math.floor(s.rewardRng()*arr.length);out.push(arr.splice(i,1)[0])}return out}
function prepareOffers(){s.offer={shop:[],research:[],supply:[],used:[],bought:[],supplyTaken:false};if([4,10].includes(s.turn))s.offer.shop=sample(null,4);if(s.turn===7)s.offer.research=s.allies.map(a=>sample(a,3));s.events.push({type:'offers',turn:s.turn,shop:clone(s.offer.shop),research:clone(s.offer.research)})}
function beginAction(action){if(s.action)return;s.action=action;s.events.push({type:'action',turn:s.turn,action});if(action==='supply'){let gain=150+Math.floor(s.rewardRng()*51);s.sp+=gain;s.offer.supply=sample(null,3);s.events.push({type:'supply',turn:s.turn,gain,candidates:clone(s.offer.supply)});record('支給品 SP+'+gain)}render()}
