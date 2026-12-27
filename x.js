const Q=s=>document.querySelector(s),box=(css,h)=>{const e=document.createElement('div');e.style.cssText='position:fixed;inset:0;z-index:99;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;text-align:center;color:#fff;background:#14182bf2;'+css;e.innerHTML=h;document.body.append(e);return e};
/* 盤面スキル */
window.boardSkill=(k,me)=>{const set=f=>g.flat().forEach(t=>{if(f(t)){t.c=me;paint(t.el,me)}}),x=Math.random()*W|0,y=Math.random()*H|0;
const m={nuke:()=>g.flat().sort(()=>Math.random()-.5).slice(0,4).forEach(t=>{t.b=true;t.el.classList.add('bomb')}),pierce:()=>set(t=>t.x===x),execute:()=>set(t=>t.y>=H-2),drain:()=>set(t=>t.y===y),poison:()=>set(()=>Math.random()<.25),vuln:()=>set(t=>Math.abs(t.x-x)===Math.abs(t.y-y))};
if(!m[k])return false;m[k]();window.moved=true;return true};
/* タワーディフェンス */
const cv=document.createElement('canvas');cv.width=360;cv.height=130;cv.style.cssText='width:100%;border-radius:12px';Q('#foe').before(cv);Q('#foe').style.display='none';
const c=cv.getContext('2d');let es=[],last=-1,boss;
setInterval(()=>{if(!Q('#home').hidden||!(ehp>0)){es=[];last=-1;boss=null;return}
if(last!==run){last=run;es=[];boss=null}
const f=FOES[stage],max=f?f.hp:ehp,left=Math.min(1,ehp/max);
if(left<=.3&&!boss){boss={x:360,y:65,s:56,v:.35,i:'🐲'};es.push(boss);say('⚠️ ボス出現！')}
const want=Math.ceil(left*10);let n=es.filter(e=>e!==boss).length;
while(n>want){const i=es.findIndex(e=>e!==boss);c.fillText('💥',es[i].x,es[i].y);es.splice(i,1);n--}
if(n<want&&Math.random()<.24)es.push({x:370,y:25+Math.random()*85,s:24,v:.6+Math.random()*.8,i:['👾','👻','🦇','🐍'][Math.random()*4|0]});
c.fillStyle='#2d4a35';c.fillRect(0,0,360,130);c.textAlign='center';c.textBaseline='middle';c.font='34px serif';c.fillText('🏰',22,65);
for(const e of es){e.x-=e.v*2;c.font=e.s+'px serif';c.fillText(e.i,e.x,e.y+Math.sin(e.x/8)*3);
if(e.x<40){e.x=370;if(!raid&&hp>1){hp=Math.max(1,hp-Math.ceil(maxHp()*(e===boss?.08:.01)));ui()}}}},80);
/* ガチャ演出 */
const oroll=roll;let got=[];roll=m=>{const id=oroll(m);got.push(cube(id));if(got.length===1)setTimeout(show);return id};
function show(){const best=Math.max(...got.map(q=>q.star)),list=got;got=[];
const o=box('','<div style="font-size:90px">🎁</div><b></b>'),i=o.firstChild,t=o.lastChild;
i.animate([{transform:'rotate(-15deg)'},{transform:'rotate(15deg)'}],{duration:120,iterations:14,direction:'alternate'});tune([262,330,392],'triangle');
if(best===5)setTimeout(()=>{o.style.background='#000';t.textContent='⚡ ★5 確定！ ⚡';t.style.fontSize='34px';o.animate([{background:'#f36'},{background:'#fc0'},{background:'#3cf'},{background:'#000'}],{duration:500,iterations:3})},800);
else if(best===4)setTimeout(()=>{o.style.background='#8a6500';t.textContent='✨ レア確定 ✨'},900);
setTimeout(()=>{o.innerHTML='<div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:340px">'+list.map(q=>`<div style="width:62px">${art(q.n,58)}<small>★${q.star}</small></div>`).join('')+'</div><b>タップで閉じる</b>';o.onclick=()=>o.remove();tune([523,659,784,1047],'triangle')},best===5?2600:1900)}
/* アカウント */
const KEYS=['ame-save','kyububato-auth','kyububato-name'],A=()=>JSON.parse(localStorage.getItem('cube-acc')||'{}'),put=a=>localStorage.setItem('cube-acc',JSON.stringify(a));
const hash=s=>{let h=5381;for(const ch of s)h=h*33+ch.codePointAt(0)>>>0;return h};
const title='<img src="icon-512.png" width="180" style="border-radius:30px">';
const tap=()=>{const o=box('',title+'<h2>タップスタート</h2>');o.onclick=()=>o.remove()};
function menu(){const o=box('',title+'<input id="an" placeholder="名前" maxlength="10"><input id="ap" type="password" placeholder="パスワード"><button id="ar">新規登録</button><button id="al">ログイン</button><p id="am"></p>');
const go=reg=>{const n=Q('#an').value.trim(),p=Q('#ap').value,a=A(),m=t=>Q('#am').textContent=t;if(!n||p.length<4)return m('名前と4文字以上のパスワードを入れてね');
if(reg&&Object.hasOwn(a,n))return m('その名前は使われています');if(!reg&&!(Object.hasOwn(a,n)&&a[n].h===hash(n+p)))return m('名前かパスワードが違います');
const cur=localStorage.getItem('cube-cur');if(reg)a[n]={h:hash(n+p),d:{}};
if(cur===n||(!cur&&reg)){put(a);localStorage.setItem('cube-cur',n);o.remove();return tap()}
if(cur&&a[cur])a[cur].d=Object.fromEntries(KEYS.map(k=>[k,localStorage.getItem(k)]));
for(const k of KEYS){const v=a[n].d[k];v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}
put(a);localStorage.setItem('cube-cur',n);sessionStorage.setItem('tap','1');location.reload()};
Q('#ar').onclick=()=>go(true);Q('#al').onclick=()=>go(false)}
sessionStorage.getItem('tap')?(sessionStorage.removeItem('tap'),tap()):menu();
