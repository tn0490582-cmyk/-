'use strict';
// オンライン対戦（1対1・2つの島）。勝敗の計算はすべてサーバー側で行う。メモリ上なので再起動すると消える。
const crypto=require('crypto');
const TICK=100,CASTLE=3000,LIMIT=180000,COUNT=3000,GONE=10000,NEED=12,CAP=36,MAXC=15;
// 役割ごとの性能： 体力・攻撃（毎秒）・速さ（毎秒の進み）・射程
const ROLE={
  fighter:{hp:100,atk:22,spd:.075,rng:.05},
  tank:{hp:260,atk:11,spd:.050,rng:.05},
  archer:{hp:60,atk:20,spd:.060,rng:.22},
  bomber:{hp:70,atk:16,spd:.070,rng:.07,splash:true},
  healer:{hp:90,atk:8,spd:.060,rng:.12,heal:14},
  runner:{hp:65,atk:20,spd:.130,rng:.05,siege:1.8},
  curse:{hp:85,atk:14,spd:.065,rng:.16,slow:true},
};
// 属性の相性（炎0 水1 森2 光3 闇4）： 炎→森→水→炎、光⇔闇
const BEATS={0:2,2:1,1:0,3:4,4:3};
const int=(v,a,b)=>Math.min(b,Math.max(a,Math.floor(Number(v))||0));
const name=n=>String(n||'').replace(/[\x00-\x1f]/g,'').trim().slice(0,10)||'ななし';
const rooms=new Map();
setInterval(()=>{const now=Date.now();for(const[c,r]of rooms)if(r.ps.every(p=>now-p.seen>60000))rooms.delete(c)},30000).unref();

function player(pid,body){
  const sq=Array.isArray(body.squad)?body.squad.slice(0,5):[];
  if(sq.length!==5)throw [400,'編成が不正です'];
  return {pid,name:name(body.name),seen:Date.now(),seq:0,hp:CASTLE,units:[],gauge:[0,0,0,0,0],cool:0,
    squad:sq.map(c=>({n:int(c.n,0,189),col:int(c.col,0,4),star:int(c.star,3,5),lv:int(c.lv,1,10),role:Object.hasOwn(ROLE,c.role)?c.role:'fighter'}))};
}
// ブロックの性能：レア度とレベル（差は出るが、腕でひっくり返せる程度）
const grade=c=>({3:1,4:1.15,5:1.3})[c.star]*(1+.03*(c.lv-1));
function spawn(r,p,j,power,start=0){
  const c=p.squad[j],b=ROLE[c.role],k=power*grade(c),hp=b.hp*k,atk=b.atk*k;
  if(p.units.length>=CAP){ // 多すぎるときは一番前の味方に力を足す
    const u=p.units.reduce((a,u)=>u.p>a.p?u:a);u.hp+=hp;u.max+=hp;u.atk+=atk*.5;u.size=Math.min(2.4,u.size+.1);return}
  p.units.push({id:++r.uid,j,p:start,hp,max:hp,atk,size:Math.min(2.4,.75+.25*k),slow:0,freeze:0});
}
const fx=(r,type,side,x)=>{r.fx.push({id:++r.uid,type,side,x,t:r.now});if(r.fx.length>30)r.fx.shift()};
function hurt(r,me,u,def,dmg){
  const a=me.col,d=def.squad[u.j].col;
  u.hp-=dmg*(BEATS[a]===d?1.5:1);
}
// 必殺技（役割ごと）
function special(r,side,j){
  const p=r.ps[side],e=r.ps[1-side],c=p.squad[j];
  if(p.gauge[j]<NEED||p.cool>r.now)return;
  p.gauge[j]=0;p.cool=r.now+1500;
  const g=grade(c);
  const blast=(n,list)=>list.forEach(u=>{hurt(r,c,u,e,n*g)});
  if(c.role==='fighter')for(let i=0;i<3;i++)spawn(r,p,j,1.3,i*.02);
  if(c.role==='tank')spawn(r,p,j,3,.08);
  if(c.role==='archer')blast(90,e.units);
  if(c.role==='bomber'){blast(220,e.units.filter(u=>u.p>.4));e.hp-=150*g}
  if(c.role==='healer'){p.hp=Math.min(CASTLE,p.hp+350*g);for(const u of p.units)u.hp=u.max}
  if(c.role==='runner')for(let i=0;i<4;i++)spawn(r,p,j,.9,i*.015);
  if(c.role==='curse')for(const u of e.units){u.freeze=r.now+3500;hurt(r,c,u,e,35*g)}
  fx(r,c.role,side,0);
}
// プレイヤーの腕：大きい塊ほど強いユニット、コンボが続くほど倍率アップ
function match(r,side,j,size,combo){
  const p=r.ps[side];
  const power=Math.pow(size/3,1.35)*(1+.09*(combo-1));
  p.gauge[j]=Math.min(NEED,p.gauge[j]+size);
  spawn(r,p,j,power);
}
function step(r){
  r.now+=TICK;const dt=TICK/1000,rush=r.now-r.start>LIMIT-60000?1.6:1;
  if(r.now<r.start)return;
  const hits=[];
  for(const side of[0,1]){
    const p=r.ps[side],e=r.ps[1-side];
    for(const u of p.units){
      if(u.freeze>r.now)continue;
      const c=p.squad[u.j],b=ROLE[c.role],slow=u.slow>r.now?.5:1;
      // 敵の位置は自分の道では 1-v.p
      let t=null,best=9;
      for(const v of e.units){const gap=1-v.p-u.p;if(v.hp>0&&gap<=b.rng&&Math.abs(gap)<best){best=Math.abs(gap);t=v}}
      if(b.heal){const f=p.units.find(a=>a!==u&&a.hp<a.max&&Math.abs(a.p-u.p)<.15);if(f)hits.push(()=>f.hp=Math.min(f.max,f.hp+b.heal*u.atk/b.atk*dt))}
      if(t){
        const near=b.splash?e.units.filter(v=>Math.abs(v.p-t.p)<.07):[t];
        hits.push(()=>near.forEach(v=>{hurt(r,c,v,e,u.atk*dt*slow*rush);if(b.slow)v.slow=r.now+1000}));
      }else if(u.p>=.93)hits.push(()=>e.hp-=u.atk*(b.siege||1)*dt*slow*rush);
      else u.p=Math.min(.93,u.p+b.spd*dt*slow);
    }
    // 城の塔：近づいた敵を1体ずつ撃つ
    let t=null;for(const v of e.units)if(v.p>.75&&(!t||v.p>t.p))t=v;
    if(t)hits.push(()=>t.hp-=34*dt);
  }
  hits.forEach(h=>h());
  for(const p of r.ps)p.units=p.units.filter(u=>u.hp>0);
}
function finish(r,winner){r.status='over';r.winner=winner}
function advance(r){
  if(r.status!=='playing')return;
  const now=Date.now();
  while(r.status==='playing'&&r.now+TICK<=now){
    step(r);
    const[a,b]=r.ps;
    if(a.hp<=0||b.hp<=0||r.now-r.start>=LIMIT)finish(r,a.hp===b.hp?-1:a.hp>b.hp?0:1);
  }
  if(r.status==='playing'){const[a,b]=r.ps.map(p=>now-p.seen>GONE);if(a||b)finish(r,a&&b?-1:a?1:0)}
}
function begin(r){const now=Date.now();r.status='playing';r.now=now;r.start=now+COUNT;r.ps.forEach(p=>p.seen=now)}
function view(r,side){
  const pl=(p,i)=>({name:p.name,hp:Math.max(0,Math.round(p.hp)),squad:p.squad,
    units:p.units.map(u=>({id:u.id,j:u.j,p:+u.p.toFixed(3),h:+(u.hp/u.max).toFixed(2),s:+u.size.toFixed(2),f:u.freeze>r.now?1:0})),
    ...(i===side?{gauge:p.gauge,ready:p.cool<=r.now}:{})});
  return {code:r.code,status:r.status,side,wait:Math.max(0,r.start-r.now),left:Math.max(0,Math.min(LIMIT,r.start+LIMIT-r.now)),max:CASTLE,need:NEED,
    players:r.ps.map(pl),fx:r.fx.filter(f=>r.now-f.t<1500),result:r.status==='over'?(r.winner<0?'draw':r.winner===side?'win':'lose'):null};
}
// url: /api/pvp/(quick|create|join|<code>/sync|<code>/leave)
module.exports=function pvp(url,body,pid){
  const what=url.slice('/api/pvp/'.length);
  if(what==='quick'||what==='create'||what==='join'){
    // 同じ人の前の部屋は片づける
    for(const[c,r]of rooms){const i=r.ps.findIndex(p=>p.pid===pid);if(i<0)continue;if(r.status==='playing')finish(r,1-i);if(r.status==='waiting')rooms.delete(c)}
    const me=player(pid,body);
    let r=null;
    if(what==='join'){
      r=rooms.get(String(body.code));
      if(!r)throw [404,'部屋が見つかりません'];
      if(r.status!=='waiting')throw [409,'もう始まっています'];
    }else if(what==='quick')r=[...rooms.values()].find(x=>x.open&&x.status==='waiting'&&Date.now()-x.ps[0].seen<5000)||null;
    if(r){r.ps.push(me);begin(r);return view(r,1)}
    if(rooms.size>=500)throw [503,'部屋がいっぱいです'];
    let code;do code=String(crypto.randomInt(100000,1000000));while(rooms.has(code));
    r={code,open:what==='quick',status:'waiting',ps:[me],uid:0,fx:[],now:Date.now(),start:0,winner:-1};
    rooms.set(code,r);return view(r,0);
  }
  const m=what.match(/^(\d{6})\/(sync|leave)$/);
  if(!m)throw [404,'not found'];
  const r=rooms.get(m[1]),side=r?r.ps.findIndex(p=>p.pid===pid):-1;
  if(side<0)throw [404,'部屋が見つかりません'];
  const p=r.ps[side];p.seen=Date.now();
  if(m[2]==='leave'){
    if(r.status==='waiting')rooms.delete(r.code);else if(r.status==='playing')finish(r,1-side);
    return {ok:true};
  }
  advance(r);
  // 操作は通し番号つき。通信の再送で二重に反映しない
  for(const a of Array.isArray(body.acts)?body.acts.slice(0,60):[]){
    const seq=int(a.seq,0,1e9);if(seq<=p.seq)continue;p.seq=seq;
    if(r.status!=='playing'||r.now<r.start)continue;
    if(a.t==='m')match(r,side,int(a.j,0,4),int(a.n,3,42),int(a.c,1,MAXC));
    if(a.t==='s')special(r,side,int(a.j,0,4));
  }
  return view(r,side);
};
module.exports._test={rooms,step};
