/* オンライン対戦：パズル操作は同じ。攻撃・敵・スキルなどはすべて対戦専用 */
(()=>{
const ROLES={ // [アイコン, 役割, 通常の動き, 必殺技]
  fighter:['⚔️','戦士','バランス型の兵','援軍：兵を3体'],
  tank:['🛡️','盾兵','固くて遅い壁','巨大な盾兵を前線に'],
  archer:['🏹','弓兵','遠くから撃つ','矢の雨：敵の兵すべてに攻撃'],
  bomber:['💣','爆弾兵','周りもまとめて攻撃','大爆撃：攻めてきた兵と城に大ダメージ'],
  healer:['💚','癒し手','近くの味方を回復','城と兵を回復'],
  runner:['💨','突撃兵','とても速い・城に強い','奇襲：速い兵を4体'],
  curse:['❄️','呪術師','敵を遅くする','敵の兵を全部こおらせる']};
const BY={tank:['shield','guard','barrier','maxup'],archer:['pierce','drain','combo','vuln'],bomber:['bomb','nuke','meteor','execute'],healer:['heal','regen','revive'],runner:['time','delay','charge','luck','coin'],curse:['poison','stun','allweak','reflect']};
const roleOf=c=>Object.keys(BY).find(k=>BY[k].includes(c.sk))||'fighter';
const mySquad=()=>squad().map(c=>({n:c.n,col:c.col,star:c.star,lv:lv(c.id),role:roleOf(c)}));
const sheet=new Image();sheet.src='cubes.webp';

const css=document.createElement('style');css.textContent=`
main.pvp>.row,main.pvp>#party,main.pvp>#foe,main.pvp>.bar:not(.ptime),main.pvp>#mult,main.pvp>#fx,main.pvp>#items,main.pvp>#back,main.pvp>#snd,main.pvp>#cards,main.pvp canvas:not(#arena){display:none!important}
#arena,#pcards,#pquit{display:none}
main.pvp #arena{display:block;width:100%;aspect-ratio:2/1;max-height:24vh;border-radius:14px}
main.pvp #pcards{display:flex;gap:4px;margin-top:6px}
main.pvp #pquit{display:inline-block}
main.pvp #board{width:min(100%,42vh);margin:auto}
main.pvp{padding-top:4px}
.pc{flex:1;min-width:0;padding:2px;border:2px solid;border-radius:10px;background:var(--tray);color:var(--ink);font:inherit}
.pc.ready{box-shadow:0 0 12px 3px #ffd24a}`;
document.head.append(css);
const main=document.querySelector('main'),time=$('time').parentNode,msg=$('msg');time.classList.add('ptime');
const arena=document.createElement('canvas');arena.id='arena';arena.width=800;arena.height=400;main.prepend(arena);
const cards=document.createElement('div');cards.id='pcards';
const quit=document.createElement('button');quit.id='pquit';quit.className='again';quit.textContent='降参';
$('cards').after(cards,quit);
const wrap=board.parentElement,wrapCss=wrap.style.cssText;

let P=null; // 対戦中・待機中の状態
const call=(path,body)=>api('pvp/'+path,body);
const normalDrag=dragSec,normalResolve=resolve;

window.pvpTab=()=>{
  if(!server)return '<h3>オンライン対戦</h3><p>サーバーを公開したURLから開くと遊べます。</p>';
  if(P&&!P.playing)return `<h3>対戦相手を待っています…</h3>${P.v.open?'<p>ランダムマッチ中</p>':`<div class="code">${P.v.code}</div><p>この番号を相手に伝えてね</p>`}<button class="again" data-act="pvpcancel" data-i="0">やめる</button>`;
  return `<h3>オンライン対戦（1対1）</h3><p>自分の島から兵を送り、相手の城を壊そう。<br>同じ色を<b>大きくつなぐほど強い兵</b>、<b>コンボ</b>で更にアップ（最大15）。<br>消した数でゲージがたまると、下のキューブを押して必殺技！<br>相性：炎→森→水→炎、光⇔闇（1.5倍）<br>なぞる時間は6秒。3分で城の残りHPが多い方の勝ち。</p>
  <input id="pvpname" maxlength="10" placeholder="なまえ" value="${esc(myName)}">
  <button class="again" data-act="pvpquick" data-i="0">ランダムマッチ</button> <button class="again" data-act="pvpcreate" data-i="0">部屋を作る</button>
  <input id="pvpcode" inputmode="numeric" maxlength="6" placeholder="部屋番号（6けた）"><button class="again" data-act="pvpjoin" data-i="0">番号で参加</button>
  <h3>出撃する5体（編成で変更）</h3>`+squad().map(c=>{const k=roleOf(c),r=ROLES[k];return `<div class="item"><span>${art(c.n,36)} ${r[0]} ${r[1]}　${EL[c.col]}<small>${c.name} ${'★'.repeat(c.star)} Lv${lv(c.id)}<br>${r[2]}／必殺 ${r[3]}</small></span></div>`}).join('');
};

window.pvpAct=async a=>{
  if(a==='pvpcancel'){cancel();return home(8)}
  if(starting||P)return;starting=true;
  try{
    await ready;myName=$('pvpname').value.trim();try{localStorage.setItem('kyububato-name',myName)}catch(e){}
    const body={name:myName,squad:mySquad()};
    if(a==='pvpjoin'){
      body.code=$('pvpcode').value.replace(/[０-９]/g,d=>String.fromCharCode(d.charCodeAt(0)-65248)).trim();
      if(!/^\d{6}$/.test(body.code))throw new Error('部屋番号は6けたです');
    }
    const v=await call(a.slice(3),body);
    P={v,at:performance.now(),acts:[],seq:0,playing:false,fails:0,seen:new Set(),fx:[]};
    v.status==='playing'?begin():(home(8),loop());
  }catch(e){notice(esc(e.message||'通信できませんでした'))}
  starting=false;
};
function cancel(){
  if(!P||P.playing)return;const c=P.v.code;clearTimeout(P.timer);P=null;call(c+'/leave',{}).catch(()=>{});
}
window.pvpCancel=cancel;

function begin(){
  P.playing=true;run++;busy=true;if(d){clearTimeout(d.timer);d=null}
  ehp=0;fxs={};boost=1; // クエスト側の攻撃・演出は止める
  dragSec=()=>6;resolve=pvpResolve;timebar(false);
  main.classList.add('pvp');wrap.style.cssText='';$('home').hidden=true;
  board.innerHTML='';g=Array.from({length:H},()=>Array(W));wave=0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){do{g[y][x]?.el.remove();g[y][x]=null;make(x,y,y,Math.random()*5|0)}while(matches().length)}
  say('準備して！');drawCards();loop();requestAnimationFrame(draw);
}
function restore(){
  main.classList.remove('pvp');wrap.style.cssText=wrapCss;dragSec=normalDrag;resolve=normalResolve;
  run++;busy=true;if(d){clearTimeout(d.timer);d=null}timebar(false);
}
function end(title,sub){
  if(!P)return;clearTimeout(P.timer);P=null;restore();
  result(title,sub);
}
async function loop(){
  const m=P;if(!m)return;
  clearTimeout(m.timer);
  if(m.flying)return;m.flying=true;
  try{
    const sent=m.seq,v=await call(m.v.code+'/sync',{acts:m.acts});
    if(P!==m)return;
    m.v=v;m.at=performance.now();m.fails=0;m.acts=m.acts.filter(a=>a.seq>sent);
    if(!m.playing){if(v.status!=='waiting')begin()}
    else{
      for(const f of v.fx)if(!m.seen.has(f.id)){m.seen.add(f.id);m.fx.push({...f,at:performance.now()});tune(f.side===v.side?[523,784]:[330,220],'triangle')}
      if(v.status==='over'){
        const me=v.players[v.side],en=v.players[1-v.side];
        if(v.result==='win')tune([392,494,587,784],'triangle');
        return end({win:'勝利！',lose:'敗北…',draw:'引き分け'}[v.result],`${esc(me.name)}の城 ${me.hp}　／　${esc(en.name)}の城 ${en.hp}<br><button class="again" data-tab="8">もう一度対戦</button>`);
      }
      if(v.wait<=0&&busy&&!m.resolving){busy=false;say('なぞって兵を出そう！')}
      else if(v.wait>0)say(`開始まで ${Math.ceil(v.wait/1000)}`);
      drawCards();
    }
  }catch(e){
    if(P!==m)return;
    if(e.status===404||++m.fails>20){const playing=m.playing;clearTimeout(m.timer);P=null;if(playing)restore();home(8);return notice('対戦との接続が切れました')}
  }finally{m.flying=false}
  if(P===m)m.timer=setTimeout(loop,m.playing?(m.acts.length?60:250):1000);
}
function push(a){
  if(!P)return;a.seq=++P.seq;P.acts.push(a);
  if(!P.flying){clearTimeout(P.timer);P.timer=setTimeout(loop,30)}
}
// パズルが消えたら、消した塊の大きさとコンボ数をサーバーへ送る
async function pvpResolve(){
  const m=P,me=run;if(!m)return;busy=true;m.resolving=true;
  await wait(200);
  let combo=0,groups;
  while(me===run&&combo<MAXC&&(groups=matches()).length){
    for(const gr of groups){
      if(combo>=MAXC)break;
      const big=gr.length>=4&&gr.find(t=>!t.b);
      for(let j=0;j<gr.length;j++){const t=gr[j];if(!t.b)continue;
        for(let y=-1;y<2;y++)for(let x=-1;x<2;x++){const u=g[t.y+y]?.[t.x+x];if(u&&!gr.includes(u))gr.push(u)}}
      if(big&&gr.includes(big)){gr.splice(gr.indexOf(big),1);big.b=true;big.el.classList.add('bomb')}
      combo++;
      push({t:'m',j:gr[0].c,n:Math.max(3,gr.length),c:combo});
      gr.forEach(t=>t.el.classList.add('pop'));
      tone(262+combo*40,.14,'sine');anim(`${combo}コンボ！`,50,42,Math.min(24+combo*2,48),'#ffe25a');
      say(`${combo===MAXC?'MAX！ ':''}${combo}コンボ！ ${ROLES[roleOf(squad()[gr[0].c])][1]}が出撃`);
      await wait(Math.max(110,210-combo*12));
      if(me!==run)return;
    }
    wave=99; // 偶然の連鎖を減らして、狙ったコンボ（腕）を大事にする
    groups.flat().forEach(t=>{t.el.remove();g[t.y][t.x]=null});
    for(let cx=0;cx<W;cx++){
      let to=H-1;
      for(let cy=H-1;cy>=0;cy--){const t=g[cy][cx];if(t){g[cy][cx]=null;g[to][cx]=t;place(t,cx,to);to--}}
      const n=to+1;for(let cy=to;cy>=0;cy--)make(cx,cy,cy-n,pick(cx,cy));
    }
    await wait(260);
  }
  if(me!==run)return;
  m.resolving=false;busy=false;
}
function drawCards(){
  const v=P.v,me=v.players[v.side],html=squad().map((c,j)=>{const n=me.gauge[j],ok=n>=v.need&&me.ready&&v.wait<=0,r=ROLES[roleOf(c)];
    return `<button class="pc${ok?' ready':''}" data-j="${j}" style="border-color:${ELC[c.col]};background:linear-gradient(to top,#c98a1c88 ${n/v.need*100}%,var(--tray) 0)" ${ok?'':'disabled'}>${art(c.n,36)}<small>${r[0]}${r[1]}<br>${n>=v.need?'必殺！':n+'/'+v.need}</small></button>`}).join('');
  if(cards.dataset.h!==html){cards.innerHTML=html;cards.dataset.h=html}
}
cards.onpointerdown=e=>{
  const b=e.target.closest('button');if(!b||b.disabled||!P)return;
  b.disabled=true;push({t:'s',j:+b.dataset.j});
};
quit.onclick=async()=>{
  if(!P||!confirm('降参しますか？'))return;if(!P)return;
  const c=P.v.code;end('降参しました','<button class="again" data-tab="8">もう一度対戦</button>');call(c+'/leave',{}).catch(()=>{});
};
// ---- 2つの島を描く ----
const SPD={fighter:.075,tank:.05,archer:.06,bomber:.07,healer:.06,runner:.13,curse:.065};
function island(c,cx,color){
  c.fillStyle='#8b5a32';c.beginPath();c.ellipse(cx,285,185,85,0,0,7);c.fill();
  c.fillStyle=color;c.beginPath();c.ellipse(cx,262,185,75,0,0,7);c.fill();
}
function draw(){
  if(!P||!P.playing)return;
  const c=arena.getContext('2d'),v=P.v,s=v.side,now=performance.now(),dt=Math.min(.4,(now-P.at)/1000);
  c.fillStyle='#2b6f9e';c.fillRect(0,0,800,400);
  c.strokeStyle='#ffffff33';c.lineWidth=3;for(let i=0;i<6;i++){const x=(i*170+now/40)%900-50;c.beginPath();c.arc(x,370-i%3*130,22,.3,2.8);c.stroke()}
  island(c,170,'#4f9a5c');island(c,630,'#a2604f');
  c.fillStyle='#c9a06a';c.fillRect(300,240,200,44);c.fillStyle='#8b6a42';for(let x=305;x<500;x+=24)c.fillRect(x,240,4,44);
  c.textAlign='center';c.textBaseline='middle';
  c.font='76px serif';c.fillText('🏰',62,215);c.fillText('🏯',738,215);
  c.font='30px serif';c.fillText('🗼',150,205);c.fillText('🗼',650,205);
  const all=[];
  v.players.forEach((p,i)=>p.units.forEach(u=>all.push({u,p,mine:i===s,y:235+(u.id%5)*17})));
  all.sort((a,b)=>a.y-b.y);
  for(const{u,p,mine,y}of all){
    const q=p.squad[u.j],foe=v.players[mine?1-s:s].units;
    const blocked=u.f||u.p>=.93||foe.some(o=>1-o.p-u.p<=.05);
    const pos=Math.min(.93,u.p+(blocked||v.wait>0?0:SPD[q.role]*dt)),x=90+620*(mine?pos:1-pos),z=44*u.s;
    c.fillStyle=mine?'#3fd0ff99':'#ff4d5e99';c.beginPath();c.ellipse(x,y+z*.45,z*.55,z*.2,0,0,7);c.fill();
    const bob=blocked?Math.sin(now/60+u.id)*3:Math.abs(Math.sin(now/120+u.id))*-6;
    if(sheet.complete&&sheet.naturalWidth)c.drawImage(sheet,q.n%10*96,(q.n/10|0)*96,96,96,x-z/2,y-z/2+bob,z,z);
    c.font='18px serif';c.fillText(u.f?'❄️':ROLES[q.role][0],x+(mine?z*.45:-z*.45),y-z*.35+bob);
    c.fillStyle='#000a';c.fillRect(x-z/2,y-z/2-9,z,5);c.fillStyle=mine?'#3fd0ff':'#ff4d5e';c.fillRect(x-z/2,y-z/2-9,z*Math.max(0,u.h),5);
  }
  P.fx=P.fx.filter(f=>now-f.at<900);
  for(const f of P.fx){
    const mine=f.side===s,k=(now-f.at)/900,self=['healer','tank','fighter','runner'].includes(f.type);
    const x=mine===self?200:600;c.globalAlpha=1-k;c.font='56px serif';
    for(let i=0;i<5;i++)c.fillText(ROLES[f.type][0],x-120+i*60,120+k*120+(i%2)*25);
    c.globalAlpha=1;
  }
  const bar=(p,x,color,right)=>{
    c.fillStyle='#000a';c.fillRect(x,48,300,22);c.fillStyle=color;const w=300*p.hp/v.max;c.fillRect(right?x+300-w:x,48,w,22);
    c.fillStyle='#fff';c.font='bold 28px sans-serif';c.textAlign=right?'right':'left';c.fillText(p.name,right?x+300:x,28);
    c.font='bold 18px sans-serif';c.textAlign='center';c.fillText(p.hp,x+150,60);
  };
  bar(v.players[s],14,'#2b9fd6',false);bar(v.players[1-s],486,'#d6455a',true);
  const left=Math.ceil(Math.max(0,v.left-(v.wait>0?0:dt*1000))/1000);
  c.textAlign='center';c.fillStyle=left<=60?'#ffd24a':'#fff';c.font='bold 30px sans-serif';c.fillText(`${left/60|0}:${String(left%60).padStart(2,'0')}`,400,30);
  if(left<=60){c.font='bold 18px sans-serif';c.fillText('攻撃1.6倍！',400,56)}
  if(v.wait>0){c.font='bold 96px sans-serif';c.lineWidth=8;c.strokeStyle='#000';c.strokeText(Math.ceil(v.wait/1000),400,160);c.fillStyle='#ffe36b';c.fillText(Math.ceil(v.wait/1000),400,160)}
  requestAnimationFrame(draw);
}
})();
