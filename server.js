'use strict';
// キュブバト テスト決済サーバー（ダミー）。実際のお金・口座・カード情報は一切扱わない。
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000;
const pvp=require('./pvp-core.js');
const DB=process.env.DB_FILE||path.join(__dirname,'data.json');
const PUB=__dirname;
const SECRET=process.env.WEBHOOK_SECRET||crypto.randomBytes(32).toString('hex');
const ST_BASE=30,ST_MAX=99999,ST_COST=5,ST_MS=5*60*1000,WALLET_MAX=10000000,DEP_MAX=1000000,DEP_TTL=10*60*1000;
const PACKS={p100:100,p500:500,p1000:1000};
const GOODS={c1:1200,c2:3600,c3:9800,c4:29800,t1:480,t10:4400,t5:6000,pt1:600,pt10:5500,i1:300,i2:400,i3:500,i4:800,i5:5000,s1:12000,s2:30000};
const price=st=>Math.ceil(st/100)*1000;          // 100スタミナ=1000円

let db={players:{},events:{}};
const ADMIN=process.env.ADMIN_CODE||'1013';
let adminFails=0;setInterval(()=>adminFails=0,10*60*1000).unref();
try{db=JSON.parse(fs.readFileSync(DB,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const save=()=>{fs.writeFileSync(DB+'.tmp',JSON.stringify(db));fs.renameSync(DB+'.tmp',DB)};
const id=p=>p+'_'+crypto.randomBytes(9).toString('hex');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const sign=(t,body)=>crypto.createHmac('sha256',SECRET).update(t+'.'+body).digest('hex');
class Err extends Error{constructor(code,msg){super(msg);this.code=code}}

function tick(p){
  const now=Date.now();
  if(p.stamina>=ST_BASE)p.stmAt=now;
  else{const n=Math.floor((now-p.stmAt)/ST_MS);
    if(n>0){p.stamina=Math.min(ST_BASE,p.stamina+n);p.stmAt=p.stamina>=ST_BASE?now:p.stmAt+n*ST_MS}}
  for(const d of p.deposits)if(d.status==='pending'&&now>d.expiresAt)d.status='expired';
}
const ledger=(p,type,yen,stamina,ref)=>p.ledger.push({id:id('led'),at:Date.now(),type,yen,stamina,walletAfter:p.wallet,staminaAfter:p.stamina,ref});
const view=p=>({stamina:p.stamina,nextIn:p.stamina>=ST_BASE?0:ST_MS-(Date.now()-p.stmAt),wallet:p.wallet,
  deposits:p.deposits.slice(-5).reverse(),purchases:p.purchases.slice(-10).reverse()});

// 同じ Idempotency-Key の再送は、最初の結果を返す（二重課金防止）
function once(p,key,fp,make){
  if(!/^[\w-]{8,64}$/.test(key||''))throw new Err(400,'Idempotency-Keyが必要です');
  const old=p.idem.find(x=>x.key===key);
  if(old){if(old.fp!==fp)throw new Err(409,'同じキーで内容が違います');return old.res}
  const res=make();p.idem.push({key,fp,res});if(p.idem.length>100)p.idem.shift();return res;
}

// 模擬銀行からの入金通知。署名・時刻・重複を確認してから残高に反映する
function webhook(t,sig,raw){
  const want=sign(t,raw);
  if(typeof sig!=='string'||sig.length!==want.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(want)))throw new Err(401,'署名が不正です');
  if(Math.abs(Date.now()-Number(t))>5*60*1000)throw new Err(401,'通知が古すぎます');
  const e=JSON.parse(raw);
  if(db.events[e.eventId])return {duplicate:true};
  const p=db.players[e.playerId],d=p&&p.deposits.find(x=>x.id===e.depositId);
  if(!d)throw new Err(404,'入金が見つかりません');
  db.events[e.eventId]=Date.now();
  if(d.status==='processing'){
    if(e.result==='success'&&p.wallet+d.amount<=WALLET_MAX){d.status='paid';p.wallet+=d.amount;ledger(p,'deposit',d.amount,0,d.id)}
    else d.status='failed';
  }
  save();return {ok:true};
}
function notify(playerId,d,result){
  const raw=JSON.stringify({eventId:id('evt'),playerId,depositId:d.id,result}),t=String(Date.now());
  try{webhook(t,sign(t,raw),raw)}catch(e){console.error('webhook',e.message)}
}

// ---- 協力ボス戦の部屋（メモリ上。再起動すると消える） ----
const rooms=new Map(),ROOM_MS=3*60*1000,AWAY=8000;
const cleanName=n=>String(n||'').replace(/[\x00-\x1f]/g,'').trim().slice(0,10)||'ななし';
const member=(pid,name)=>({pid,name:cleanName(name),dmg:0,hp:100,seen:Date.now()});
setInterval(()=>{const now=Date.now();for(const[c,r]of rooms)if(r.members.every(m=>now-m.seen>60000))rooms.delete(c)},30000).unref();
function roomView(r,pid){
  const now=Date.now(),total=r.members.reduce((a,m)=>a+m.dmg,0)+r.gone;
  if(r.status==='playing'){
    if(total>=r.max)r.status='won';
    else if(now>r.end||r.members.every(m=>m.hp<=0||now-m.seen>AWAY))r.status='lost';
  }
  return {code:r.code,status:r.status,host:r.members[0]?.pid===pid,max:r.max,hp:Math.max(0,r.max-total),left:Math.max(0,r.end-now),
    members:r.members.map(m=>({name:m.name,me:m.pid===pid,dmg:m.dmg,hp:m.hp,away:now-m.seen>AWAY}))};
}
function roomRoute(url,body,p,pid){
  const needSt=()=>{if(p.stamina<ST_COST)throw new Err(409,'スタミナが足りません')};
  if(url==='/api/rooms'){
    needSt();
    if(rooms.size>=500)throw new Err(503,'部屋がいっぱいです');
    let code;do code=String(crypto.randomInt(100000,1000000));while(rooms.has(code));
    const r={code,status:'waiting',members:[member(pid,body.name)],max:0,end:0,gone:0};
    rooms.set(code,r);return roomView(r,pid);
  }
  const m=url.match(/^\/api\/rooms\/(\d{6})\/(join|start|sync|leave)$/);
  if(!m)throw new Err(404,'not found');
  const r=rooms.get(m[1]);if(!r)throw new Err(404,'部屋が見つかりません');
  const me=r.members.find(x=>x.pid===pid);
  if(m[2]==='join'){
    if(!me){
      needSt();
      if(r.status!=='waiting')throw new Err(409,'もう始まっています');
      if(r.members.length>=4)throw new Err(409,'部屋が満員です');
      r.members.push(member(pid,body.name));
    }
    return roomView(r,pid);
  }
  if(!me)throw new Err(403,'この部屋に参加していません');
  me.seen=Date.now();
  if(m[2]==='leave'){
    r.gone+=me.dmg;r.members.splice(r.members.indexOf(me),1);
    if(!r.members.length)rooms.delete(r.code);return {ok:true};
  }
  if(m[2]==='start'){
    if(r.members[0]!==me)throw new Err(403,'部屋を作った人だけが始められます');
    if(r.status==='waiting'){
      r.status='playing';r.max=8000*r.members.length;r.end=Date.now()+ROOM_MS;
      for(const x of r.members){x.seen=Date.now();const q=db.players[x.pid];if(q){tick(q);q.stamina=Math.max(0,q.stamina-ST_COST)}}
    }
  }else if(r.status==='playing'){
    const dmg=Math.floor(Number(body.damage));
    if(dmg>0)me.dmg+=Math.min(dmg,1e7);
    me.hp=Math.max(0,Math.floor(Number(body.hp))||0);
  }
  return roomView(r,pid);
}
// ---- ランキング ----
const ranking=pid=>Object.entries(db.players).filter(([,q])=>q.rank).sort(([,a],[,b])=>b.rank.clear-a.rank.clear||b.rank.floor-a.rank.floor||b.rank.combo-a.rank.combo)
  .slice(0,20).map(([k,q])=>({...q.rank,me:k===pid}));

function route(method,url,body,p,pid,headers){
  if(method==='GET'&&url==='/api/state')return view(p);
  if(method==='GET'&&url==='/api/rank')return ranking(pid);
  if(method!=='POST')throw new Err(404,'not found');
  if(url==='/api/rank'){
    const num=(v,max)=>Math.min(max,Math.max(0,Math.floor(Number(v))||0));
    p.rank={name:cleanName(body.name),clear:num(body.clear,100000),floor:num(body.floor,1e9),combo:num(body.combo,20)};
    return ranking(pid);
  }
  if(url==='/api/rooms'||url.startsWith('/api/rooms/'))return roomRoute(url,body,p,pid);
  if(url.startsWith('/api/pvp/')){try{return pvp(url,body,pid)}catch(e){if(Array.isArray(e))throw new Err(e[0],e[1]);throw e}}
  if(url==='/api/spend'){
    if(p.stamina<ST_COST)throw new Err(409,'スタミナが足りません');
    p.stamina-=ST_COST;ledger(p,'play',0,-ST_COST,null);return view(p);
  }
  if(url==='/api/rig'){const k=String(body.key||'').slice(0,80);return {cube:db.rigs&&Object.hasOwn(db.rigs,k)?db.rigs[k]:''}}
  if(url.startsWith('/api/admin/')){
    if(adminFails>=20)throw new Err(429,'失敗が多すぎます。10分待ってください');
    if(body.code!==ADMIN){adminFails++;throw new Err(403,'パスコードが違います')}
    if(url==='/api/admin/check')return {ok:true};
    if(url==='/api/admin/stamina'){p.stamina=Math.min(ST_MAX,Math.max(0,p.stamina+(Math.floor(Number(body.amount))||0)));p.stmAt=Date.now();return view(p)}
    if(url==='/api/admin/rig'){
      const k=String(body.key||''),c=String(body.cube||'');
      if(!/^.{1,10}\|\d{1,12}$/.test(k)||!/^(q\d{1,3})?$/.test(c))throw new Err(400,'指定が不正です');
      db.rigs=db.rigs||{};
      if(!c)delete db.rigs[k];
      else{if(!Object.hasOwn(db.rigs,k)&&Object.keys(db.rigs).length>=500)throw new Err(503,'設定がいっぱいです');db.rigs[k]=c}
      return {ok:true};
    }
  }
  const key=headers['idempotency-key'];
  if(url==='/api/deposits')return once(p,key,'dep:'+body.amount+body.method,()=>{
    const amount=body.amount;
    if(!Number.isInteger(amount)||amount<1||amount>DEP_MAX)throw new Err(400,'金額は1〜1,000,000円です');
    if(!['bank','konbini'].includes(body.method))throw new Err(400,'入金方法が不正です');
    if(p.deposits.filter(d=>d.status==='pending').length>=3)throw new Err(429,'未完了の入金が多すぎます');
    const d={id:id('dep'),amount,method:body.method,status:'pending',createdAt:Date.now(),expiresAt:Date.now()+DEP_TTL,
      code:'TEST-'+crypto.randomBytes(4).toString('hex').toUpperCase()};
    p.deposits.push(d);if(p.deposits.length>50)p.deposits.shift();return d;
  });
  let m=url.match(/^\/api\/deposits\/(dep_\w+)\/(pay|cancel)$/);
  if(m){
    const d=p.deposits.find(x=>x.id===m[1]);
    if(!d)throw new Err(404,'入金が見つかりません');
    if(d.status!=='pending')throw new Err(409,'この入金は操作できません');
    if(m[2]==='cancel'){d.status='canceled';return d}
    d.status='processing';
    setTimeout(()=>notify(pid,d,body.fail?'fail':'success'),1500);return d;
  }
  if(url==='/api/purchases')return once(p,key,'buy:'+body.pack,()=>{
    if(Object.hasOwn(GOODS,body.pack)){
      const yen=GOODS[body.pack];
      if(p.wallet<yen)throw new Err(402,'テスト残高が足りません。先に入金してください');
      p.wallet-=yen;
      const r={id:id('buy'),at:Date.now(),item:body.pack,stamina:0,yen,refunded:false,receipt:'TEST-R'+Date.now().toString(36).toUpperCase()};
      p.purchases.push(r);ledger(p,'purchase',-yen,0,r.id);return r;
    }
    const n=body.pack==='max'?ST_MAX-p.stamina:PACKS[body.pack];
    if(!n||n<1||p.stamina+n>ST_MAX)throw new Err(409,'上限を超えるため購入できません');
    const yen=price(n);
    if(p.wallet<yen)throw new Err(402,'テスト残高が足りません。先に入金してください');
    p.wallet-=yen;p.stamina+=n;
    const r={id:id('buy'),at:Date.now(),stamina:n,yen,refunded:false,receipt:'TEST-R'+Date.now().toString(36).toUpperCase()};
    p.purchases.push(r);ledger(p,'purchase',-yen,n,r.id);return r;
  });
  m=url.match(/^\/api\/purchases\/(buy_\w+)\/refund$/);
  if(m){
    const r=p.purchases.find(x=>x.id===m[1]);
    if(!r||r.refunded||r.item)throw new Err(409,'返金できません');
    if(p.stamina<r.stamina)throw new Err(409,'使ったスタミナがあるため返金できません');
    if(p.wallet+r.yen>WALLET_MAX)throw new Err(409,'残高の上限を超えます');
    p.stamina-=r.stamina;p.wallet+=r.yen;r.refunded=true;ledger(p,'refund',r.yen,-r.stamina,r.id);return r;
  }
  throw new Err(404,'not found');
}

const TYPES={'index.html':'text/html; charset=utf-8','manifest.webmanifest':'application/manifest+json','sw.js':'text/javascript',
  'icon-180.png':'image/png','icon-192.png':'image/png','icon-512.png':'image/png','icon-maskable-512.png':'image/png','cubes.webp':'image/webp','x.js':'text/javascript','pvp.js':'text/javascript','admin.js':'text/javascript',
  'bgm-menu.mp3':'audio/mpeg','bgm-battle.mp3':'audio/mpeg','bgm-gacha.mp3':'audio/mpeg'};
const hits=new Map();setInterval(()=>hits.clear(),60000).unref();
const send=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};

const server=http.createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(!url.startsWith('/api/')){
    const f=url==='/'?'index.html':url.slice(1);
    if(!Object.hasOwn(TYPES,f)){res.writeHead(404);return res.end()}
    res.writeHead(200,{'Content-Type':TYPES[f]});return fs.createReadStream(path.join(PUB,f)).on('error',()=>res.destroy()).pipe(res);
  }
  const ip=String(req.headers['x-forwarded-for']||'').split(',').pop().trim()||req.socket.remoteAddress,n=(hits.get(ip)||0)+1;hits.set(ip,n);
  if(n>2400)return send(res,429,{error:'アクセスが多すぎます'});
  let raw='';
  req.on('data',c=>{raw+=c;if(raw.length>4096)req.destroy()});
  req.on('end',()=>{
    try{
      if(url==='/api/ping')return send(res,200,{app:'kyububato',test:true});
      if(url==='/api/webhooks/testbank'&&req.method==='POST')return send(res,200,webhook(req.headers['x-test-timestamp'],req.headers['x-test-signature'],raw));
      if(url==='/api/register'&&req.method==='POST'){
        if(Object.keys(db.players).length>=5000)throw new Err(503,'登録上限です');
        const pid=id('pl'),token=crypto.randomBytes(24).toString('hex');
        db.players[pid]={hash:sha(token),stamina:ST_BASE,stmAt:Date.now(),wallet:0,deposits:[],purchases:[],ledger:[],idem:[]};
        save();return send(res,200,{playerId:pid,token});
      }
      const pid=String(req.headers['x-player-id']||''),p=Object.hasOwn(db.players,pid)?db.players[pid]:null;
      if(!p||p.hash!==sha(String(req.headers.authorization||'').replace('Bearer ','')))throw new Err(401,'認証に失敗しました');
      let body={};if(raw)try{body=JSON.parse(raw)||{}}catch{throw new Err(400,'JSONが不正です')}
      tick(p);
      const out=route(req.method,url,body,p,pid,req.headers);
      if(p.ledger.length>500)p.ledger.splice(0,p.ledger.length-500);
      if(req.method==='POST'&&!url.endsWith('/sync')&&!url.startsWith('/api/pvp/'))save();
      send(res,200,out);
    }catch(e){
      if(!e.code||typeof e.code!=='number')console.error(e);
      send(res,typeof e.code==='number'?e.code:500,{error:typeof e.code==='number'?e.message:'サーバーエラー'});
    }
  });
});
server.listen(PORT,()=>console.log(`キュブバト（テスト決済） http://localhost:${PORT}`));
