const Q=s=>document.querySelector(s),box=(css,h)=>{const e=document.createElement('div');e.style.cssText='position:fixed;inset:0;z-index:99;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;text-align:center;color:#fff;background:#14182bf2;'+css;e.innerHTML=h;document.body.append(e);return e};
/* 盤面スキル */
window.boardSkill=(k,me)=>{const set=f=>g.flat().forEach(t=>{if(f(t)){t.c=me;paint(t.el,me)}}),x=Math.random()*W|0,y=Math.random()*H|0;
const m={nuke:()=>g.flat().sort(()=>Math.random()-.5).slice(0,4).forEach(t=>{t.b=true;t.el.classList.add('bomb')}),pierce:()=>set(t=>t.x===x),execute:()=>set(t=>t.y>=H-2),drain:()=>set(t=>t.y===y),poison:()=>set(()=>Math.random()<.25),vuln:()=>set(t=>Math.abs(t.x-x)===Math.abs(t.y-y))};
if(!m[k])return false;m[k]();window.moved=true;return true};
/* タワーディフェンス：盤面の周りを敵が回る。城(左下)に近い敵から倒れる */
Q('#foe').style.display='none';
const P=34,wrap=document.createElement('div');wrap.style.cssText=`position:relative;padding:${P}px;margin:4px 0;border-radius:20px;background:#4f8a3c`;
board.before(wrap);wrap.append(board);board.style.width='100%';
const cv=document.createElement('canvas');cv.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:4';wrap.append(cv);
const c=cv.getContext('2d');
let es=[],fxl=[],shot=[],last=-1,max,prev,res,unit,boss,bossHp,kills,banner=0,btext='',tick=0;
/* 道は下→右→上→左の順に一周。t=1で城に到着 */
function pos(t,w,h){const m=P/2,a=w-P,b=h-P;let d=t*2*(a+b);if(d<a)return[m+d,h-m];d-=a;if(d<b)return[w-m,h-m-d];d-=b;if(d<a)return[w-m-d,m];return[m,m+d-a]}
let atkWait=0;
function tdStep(){if(!Q('#home').hidden||!(ehp>0)||!(hp>0)){return}
const w=wrap.clientWidth,h=wrap.clientHeight;if(!w)return;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
if(last!==run){last=run;es=[];fxl=[];shot=[];max=prev=ehp;bossHp=max*.2;res=120;unit=(max-bossHp)/res;boss=null;kills=0;atkWait=0}
tick++;
/* 出現：固まって大量に出る */
for(let i=0;i<2&&res>0&&es.length<60;i++)if(Math.random()<.5){res--;es.push({t:Math.random()*.03,v:.0018+Math.random()*.0009,hp:unit,i:['👾','👻','🦇','🐍','🕷'][Math.random()*5|0],o:Math.random()*14-7})}
if(!boss&&res<=0&&!es.length){boss={t:0,v:.0012,hp:Math.min(ehp,bossHp),i:'🐲',o:0,big:true};es.push(boss);btext='⚠️ ボス出現！';banner=30;say(btext)}
/* パズルのダメージを城に近い敵から順に与える */
let d=prev-ehp,n=0;prev=ehp;
if(d<0&&boss)boss.hp-=d;
if(d>0){const total=d;es.sort((a,b)=>b.t-a.t);
while(d>.01&&es.length){const e=es[0],hit=Math.min(d,e.hp);e.hp-=hit;d-=hit;const[x,y]=pos(e.t,w,h);
if(shot.length<12)shot.push({x,y,l:4});
if(e.hp<=.01){es.shift();n++;if(fxl.length<40)fxl.push({x,y,s:'💥',l:8})}else break}
while(d>=unit&&res>0){res--;d-=unit;n++}
fxl.push({x:w/2+Math.random()*80-40,y:h-P,s:'-'+Math.round(total),l:14});
kills+=n;if(n>=8){btext=n+'体 なぎ倒し！';banner=18;wrap.animate([{transform:'translate(-5px,3px)'},{transform:'translate(5px,-3px)'},{transform:'none'}],160)}}
/* 描画と城への攻撃 */
c.clearRect(0,0,w,h);c.textAlign='center';c.textBaseline='middle';
/* 敵は城まで歩き、着いたらそこに残る。城にいる間だけ約12秒ごとに攻撃される */
const slow=Math.max(.3,1-.2*(turns(stage)-(stage<3?3:2))),stop=fxs.freeze>0;if(stop)fxs.freeze--;
let arrived=0;for(const e of es){if(!stop)e.t=Math.min(1,e.t+e.v*slow*(e.big?1:.6));if(e.t>=1)arrived++}
if(!arrived)atkWait=Math.min(atkWait,15);else if(!stop&&--atkWait<=0){atkWait=200;fxl.push({x:P/2,y:h-P,s:'💢',l:10});castleHit()}
for(const e of es){
const[x,y]=pos(e.t,w,h);c.font=(e.big?44:19)+'px serif';c.fillText(e.i,x+(e.big?0:e.o*.6),y+(e.big?0:e.o)+Math.sin(tick/2+e.o)*2)}
c.font='34px serif';c.fillText('🏰',P/2+2,h-P/2-2);
c.strokeStyle='#ffe36b';c.lineWidth=2;shot=shot.filter(s=>{c.beginPath();c.moveTo(P/2,h-P);c.lineTo(s.x,s.y);c.stroke();return--s.l>0});
c.fillStyle='#fff';c.font='bold 18px sans-serif';fxl=fxl.filter(f=>{c.fillText(f.s,f.x,f.y-=1.5);return--f.l>0});
c.font='bold 13px sans-serif';c.fillText(`撃破 ${kills}　残り ${res+es.length}`,w/2,P/2);
if(banner>0){banner--;c.font='bold 30px sans-serif';c.lineWidth=5;c.strokeStyle='#000';c.strokeText(btext,w/2,h/2);c.fillStyle='#ffe36b';c.fillText(btext,w/2,h/2)}
}
setInterval(()=>{for(let i=0;i<spd;i++)tdStep()},60);
/* ガチャ演出 */
const fxOn=()=>localStorage.getItem('cube-fx')!=='0';
const oroll=roll;let got=[];roll=m=>{const id=oroll(m);if(fxOn()&&!window.noShow){got.push(cube(id));if(got.length===1)setTimeout(show)}return id};
function show(){const list=got,best=Math.max(...list.map(q=>q.star));got=[];
Q('#home').querySelectorAll('.got').forEach(e=>e.parentElement.remove());
const o=box('background:#14182b','<div style="font-size:110px">🎁</div><b></b>');o.id='gfx';const i=o.firstChild,t=o.lastChild;
i.animate([{transform:'rotate(-15deg)'},{transform:'rotate(15deg)'}],{duration:120,iterations:14,direction:'alternate'});tune([262,330,392],'triangle');
if(best===5)setTimeout(()=>{t.textContent='⚡ ★5 確定！ ⚡';t.style.fontSize='34px';o.animate([{background:'#f36'},{background:'#fc0'},{background:'#3cf'},{background:'#000'}],{duration:500,iterations:3})},800);
else if(best===4)setTimeout(()=>{o.style.background='#8a6500';t.textContent='✨ レア確定 ✨';t.style.fontSize='30px'},900);
let k=0;const next=()=>{if(k>=list.length)return o.remove();const q=list[k++],w=Math.min(innerWidth*.92,innerHeight*.6,480)|0;
o.style.background=q.star===5?'#5a3b00':q.star===4?'#2e1a55':'#14182b';
o.innerHTML=`<div>${art(q.n,w)}</div><b style="font-size:28px">★${q.star} ${q.name}</b><small>${stype(q)}</small><small>${k}/${list.length}　タップで${k<list.length?'次へ':'閉じる'}</small>`;
o.firstChild.animate([{transform:'scale(.1) rotate(-30deg)'},{transform:'scale(1.15)'},{transform:'scale(1)'}],450);tune([523,659,784,1047],'triangle')};
setTimeout(()=>{o.onclick=next;next()},best===5?2600:1900)}
/* アカウント */
const KEYS=['ame-save','kyububato-auth','kyububato-name'],A=()=>JSON.parse(localStorage.getItem('cube-acc')||'{}'),put=a=>localStorage.setItem('cube-acc',JSON.stringify(a));
const hash=s=>{let h=5381;for(const ch of s)h=h*33+ch.codePointAt(0)>>>0;return h};
const title='<img src="icon-512.png" width="180" style="border-radius:30px">';
const tap=()=>{const o=box('',title+'<h2>タップスタート</h2>');o.onclick=()=>o.remove()};
function menu(){const o=box('',title+'<input id="an" placeholder="名前" maxlength="10"><input id="ap" type="password" placeholder="パスワード"><button id="ar">新規登録</button><button id="al">ログイン</button><p id="am"></p>');
const go=reg=>{const n=Q('#an').value.trim(),p=Q('#ap').value,a=A(),m=t=>Q('#am').textContent=t;if(!n||p.length<4)return m('名前と4文字以上のパスワードを入れてね');
if(reg&&Object.hasOwn(a,n))return m('その名前は使われています');if(!reg&&!(Object.hasOwn(a,n)&&a[n].h===hash(n+p)))return m('名前かパスワードが違います');
const cur=localStorage.getItem('cube-cur');if(reg)a[n]={h:hash(n+p),d:{}};
if(cur===n||(!cur&&reg)){put(a);localStorage.setItem('cube-cur',n);localStorage.removeItem('cube-out');o.remove();return tap()}
if(cur&&a[cur])a[cur].d=Object.fromEntries(KEYS.map(k=>[k,localStorage.getItem(k)]));
for(const k of KEYS){const v=a[n].d[k];v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}
put(a);localStorage.setItem('cube-cur',n);localStorage.removeItem('cube-out');sessionStorage.setItem('tap','1');location.reload()};
Q('#ar').onclick=()=>go(true);Q('#al').onclick=()=>go(false)}
const cur=localStorage.getItem('cube-cur');
if(cur&&A()[cur]&&!localStorage.getItem('cube-out')){sessionStorage.removeItem('tap');tap()}else menu();
/* ログアウトと演出の切り替え（ホーム画面だけに表示） */
const bar=document.createElement('div');bar.style.cssText='position:fixed;top:calc(env(safe-area-inset-top,0px) + 6px);right:6px;z-index:50;display:flex;gap:6px';
bar.innerHTML='<button class="again" style="margin:0;padding:6px 10px;font-size:12px"></button><button class="again" style="margin:0;padding:6px 10px;font-size:12px">ログアウト</button>';document.body.append(bar);
const[fb,out]=bar.children,label=()=>fb.textContent='ガチャ演出：'+(fxOn()?'オン':'オフ');label();
fb.onclick=()=>{localStorage.setItem('cube-fx',fxOn()?'0':'1');label()};
out.onclick=()=>{save();localStorage.setItem('cube-out','1');location.reload()};
setInterval(()=>bar.style.display=Q('#home').hidden?'none':'flex',200);

/* BGM：戦闘中／それ以外の画面／ガチャを引く時 で切り替える */
const BGM={menu:'bgm-menu.mp3',battle:'bgm-battle.mp3',gacha:'bgm-gacha.mp3'},bufs={};
let bc,gain,src,playing='',pulled=false;
muted=localStorage.getItem('cube-mute')==='1';
const load=k=>bufs[k]||(bufs[k]=fetch(BGM[k]).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>new Promise((ok,ng)=>bc.decodeAudioData(b,ok,ng))).catch(()=>{delete bufs[k];return null}));
function stop(){if(src){src.stop();src=null}playing=''}
async function bgm(){
  if(!bc)return;
  const k=muted||document.hidden?'':Q('#gfx')||pulled?'gacha':Q('#home').hidden?'battle':'menu';
  if(k===playing)return;
  stop();if(!k)return;playing=k;
  const b=await load(k);
  if(playing!==k||src)return;
  if(!b){setTimeout(()=>{if(playing===k&&!src)playing=''},3000);return}
  src=bc.createBufferSource();src.buffer=b;src.loop=true;src.connect(gain);src.start();
}
/* スマホは最初のタップ後でないと音が出せない */
const unlock=()=>{if(!bc){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;bc=new C();gain=bc.createGain();gain.gain.value=.35;gain.connect(bc.destination)}if(bc.state!=='running')bc.resume();bgm()};
for(const t of['pointerup','touchend','click'])addEventListener(t,unlock,true);
/* ガチャ演出オフ・ペットガチャは、次にどこかを押すまでガチャBGM */
addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.act;pulled=['ppull','ptpull'].includes(a)||(!fxOn()&&['pull','tpull'].includes(a))||(a==='pull'&&b.dataset.i==='10');setTimeout(bgm)},true);
const sb=document.createElement('button');sb.className='again';sb.style.cssText=fb.style.cssText;bar.prepend(sb);
const slabel=()=>{sb.textContent=$('snd').textContent=muted?'音：オフ':'音：オン'};slabel();
const toggle=()=>{muted=!muted;localStorage.setItem('cube-mute',muted?'1':'0');slabel();bgm()};
sb.onclick=$('snd').onclick=toggle;
document.addEventListener('visibilitychange',bgm);
setInterval(bgm,200);
