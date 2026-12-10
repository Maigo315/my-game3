/* Ver.0.3 / 基本仕様書 Ver.0.3 + 戦闘試作時の合意 */
(function(root){
'use strict';
const skills={
 slimePunch:{name:'スライムパンチ',ct:3,desc:'物理110% → ヌルヌル3。',plus:'物理130% → ヌルヌル3。'},
 tackle:{name:'体当たり',ct:2,desc:'物理100%。',plus:'物理120%。'},
 mana:{name:'マナライト',ct:2,desc:'魔法100%。',plus:'魔法120%。'},
 guard:{name:'ガード',ct:2,desc:'自身にバリア50。',plus:'自身にバリア80。'},
 spirit:{name:'竜の闘志',ct:5,desc:'自身に剛力3・堅守3、ゲージ+20。',plus:'自身に剛力4・堅守4、ゲージ+20。'},
 claw:{name:'ひっかく',ct:2,desc:'物理100%。',plus:'物理120%。'},
 strike:{name:'強撃',ct:4,desc:'物理150%。',plus:'物理200%。'},
 flower:{name:'マナフラワー',ct:4,desc:'自身に集中3。他のCT中の技1つをランダムにCT−1。',plus:'自身に集中4。他のCT中の技1つをランダムにCT−1。'},
 heal:{name:'ヒール',ct:4,condition:'生存味方のHPが減少',desc:'HP割合最低の生存味方を最大HPの25%回復。',plus:'HP割合最低の生存味方を最大HPの40%回復。'},
 seed:{name:'苗床の拡大',ct:10,desc:'敵に苗床6。',plus:'敵に苗床8。'},
 head:{name:'ずつき',ct:2,desc:'物理100%。',plus:'物理120%。'},
 weaken:{name:'弱化の波動',ct:4,ctPlus:3,desc:'敵に物理弱化2・魔法弱化2・快楽弱化2。',plus:'敵に物理弱化2・魔法弱化2・快楽弱化2。'}
};
// 効果量の調整用データ。normal / upgraded の順。説明文も変更時に更新する。
const values={slimePunch:{power:[1.1,1.3],slimy:3},tackle:{power:[1,1.2]},mana:{power:[1,1.2]},guard:{barrier:[50,80]},spirit:{duration:[3,4],gauge:20},claw:{power:[1,1.2]},strike:{power:[1.5,2]},flower:{duration:[3,4],ctReduction:1},heal:{ratio:[.25,.4]},seed:{stacks:[6,8]},head:{power:[1,1.2]},weaken:{duration:2}};
const ultValues={slime:{base:2,combo:4.5},dragon:{power:2,burn:40},fairy:{heal:.3,magRes:3},myco:{weak:2,slow:2,seed:4}};
const bossValues={sweep:{power:.8},roll:{power:1.2,bind:2},grand:{power:.8},dark:{power:100,count:2},fort:{sturdy:3,barrier:150},curse:{poison:30,weakness:3}};
const allies=[
 {id:'slime',name:'スライム娘',image:'slime.webp',role:'耐久・万能',hp:518,atk:70,mag:60,spd:30,guts:54,int:30,cur:36,love:55,res:[0,0,0],skills:['slimePunch','tackle','mana','guard'],passive:'粘液の守り',passiveDesc:'1ターン目の通常被ダメージ−50%。',ult:'スライムウェーブ',ultDesc:'敵のバリア全解除・他のバフ1種をランダム解除 → 物理200%。ヌルヌルなら450%、攻撃後ヌルヌル解除。'},
 {id:'dragon',name:'ドラゴンガール',image:'dragon_girl.webp',role:'物理・ゲージ',hp:484,atk:109,mag:40,spd:60,guts:54,int:30,cur:36,love:55,res:[0,0,-20],skills:['spirit','claw','guard','strike'],passive:'熱い闘い',passiveDesc:'各ターン最初の物理被弾時、20%でゲージ+10。バリア吸収も対象。',ult:'生焼けブレス',ultDesc:'物理200% → 火傷40。'},
 {id:'fairy',name:'フェアリー',image:'fairy.webp',role:'魔法・回復',hp:284,atk:30,mag:112,spd:92,guts:30,int:48,cur:36,love:60,res:[0,10,0],skills:['flower','mana','guard','heal'],passive:'浄化の魔力',passiveDesc:'1戦闘1回、ターン終了時の継続ダメージ前に自身のデバフをランダムに1種解除。',ult:'フェアリーヒール',ultDesc:'生存味方全員を最大HPの30%回復、魔法耐性3。'},
 {id:'myco',name:'マイコニド',image:'myconid.webp',role:'苗床・弱体',hp:440,atk:40,mag:65,spd:49,guts:30,int:42,cur:36,love:65,res:[0,0,0],skills:['seed','head','mana','weaken'],passive:'菌糸の活性',passiveDesc:'1戦闘1回、被弾後HPが1以上15%以下なら最大HP30%回復、苗床の拡大のCT解除。',ult:'ほわほわスポアー',ultDesc:'敵に虚脱2・鈍足2・苗床4。'}
];
const boss={id:'boss',name:'ブラックラミア',image:'black_lamia.webp',hp:3000,atk:90,mag:80,spd:60,guts:30,int:30,cur:30,love:0,res:[0,0,0],skills:[]};
const bossMoves={sweep:{name:'薙ぎ払い',desc:'全員に物理80%。'},roll:{name:'ラミアンロール',desc:'前ターンにダメージ技を使った生存者からランダム1匹（該当なしなら生存者から）。物理120%＋拘束2。'},grand:{name:'グランドマナ',desc:'全員に魔法80%。'},dark:{name:'ダークプレジャー',desc:'HP割合が高い2匹に快楽100。'},fort:{name:'堅牢の構え',desc:'自身に堅守3・バリア150。'},curse:{name:'災いの術式',desc:'全員に毒30・物理弱化3・魔法弱化3・快楽弱化3。'}};
const pattern=['sweep','random','roll','fort','random','curse','roll','random','fort','curse'];
const effects={
 power:['剛力','buff','duration','攻撃力+30%'],focus:['集中','buff','duration','魔法力+30%'],swift:['俊敏','buff','duration','素早さ+30%'],fury:['猛攻','buff','duration','与ダメージ+30%'],sturdy:['堅守','buff','duration','被ダメージ−30%'],regen:['再生','buff','duration','終了時最大HP10%回復'],physRes:['物理耐性','buff','duration','物理耐性+30%'],magRes:['魔法耐性','buff','duration','魔法耐性+30%'],pleasRes:['快楽耐性','buff','duration','快楽耐性+30%'],
 slow:['鈍足','debuff','duration','素早さ−50%'],weak:['虚脱','debuff','duration','与ダメージ−50%'],fragile:['脆弱','debuff','duration','被ダメージ+50%'],physWeak:['物理弱化','debuff','duration','物理耐性−30%'],magWeak:['魔法弱化','debuff','duration','魔法耐性−30%'],pleasWeak:['快楽弱化','debuff','duration','快楽耐性−30%'],sleep:['眠気','debuff','duration','行動不能50%'],curse:['呪い','debuff','duration','HP回復無効'],seal:['封印','debuff','duration','必殺技発動不能'],slimy:['ヌルヌル','debuff','duration','スライムウェーブ強化条件'],charm:['魅了','debuff','duration','行動不能50%・快楽被ダメージ+20%'],tempt:['誘惑','debuff','duration','強制行動・与ダメージ+20%'],sensitive:['過敏','debuff','duration','快楽被ダメージ+50%'],bind:['拘束','debuff','duration','確定行動不能'],poison:['毒','debuff','stack','終了時数値分ピュア、10%減少'],burn:['火傷','debuff','stack','終了時数値分ピュア、10%減少'],seed:['苗床','debuff','stack','終了時最大HP×数値×1%ピュア、マイコニド回復、−1'],barrier:['バリア','buff','stack','通常ダメージを肩代わり'],aura:['オーラ','buff','stack','バリア獲得量に加算']};
root.GameData={skills,values,ultValues,bossValues,allies,boss,bossMoves,pattern,effects};
if(typeof module!=='undefined')module.exports=root.GameData;
})(typeof globalThis!=='undefined'?globalThis:this);
