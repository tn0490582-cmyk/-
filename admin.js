/* 管理者の隠しコマンド：ペット画面のいちばん下の空白の左下を3回タップ → パスコード */
(()=>{
const get=(k,v)=>{try{return localStorage.getItem(k)??v}catch(e){return v}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
let code=get('cube-admin',''),taps=0,last=0;
const on=()=>!!code;
spd=on()?+get('cube-spd','1')||1:1;
const check=async c=>{await ready;if(server)await api('admin/check',{code:c});else if(c!=='1013')throw new Error('パスコードが違います')};

// ---- 隠し場所 ----
const oldPet=petTab;
petTab=()=>oldPet()+'<div id="secret" style="height:150px"></div>';
$('home').addEventListener('click',async e=>{
  const s=e.target.closest('#secret');if(!s)return;
  const r=s.getBoundingClientRect();
  if(e.clientX-r.left>r.width*.45||e.clientY-r.top<r.height*.4){taps=0;return}
  taps=Date.now()-last<2000?taps+1:1;last=Date.now();
  if(taps<3)return;taps=0;
  const c=prompt('パスコード');if(c===null)return;
  try{await check(c.trim());code=c.trim();set('cube-admin',code);open()}catch(e){alert(e.message||'通信できませんでした')}
});

// ---- 確定ガチャ：引く直前に、このアカウントの指定を確認する ----
const rigKey=(n,h)=>`${n}|${h}`;
const myKey=()=>{const n=localStorage.getItem('cube-cur'),a=A();return n&&a[n]?rigKey(n,a[n].h):''};
const localRigs=()=>JSON.parse(get('cube-rig','{}'));
async function myRig(){
  const k=myKey();if(!k)return '';
  await ready;
  if(server){try{return (await api('rig',{key:k})).cube}catch(e){return ''}}
  return localRigs()[k]||'';
}
const oldAct=act;let queue=Promise.resolve(),rig='',rigAt=0;
act=(a,i)=>{
  if(a!=='pull'&&a!=='tpull')return oldAct(a,i);
  queue=queue.then(async()=>{
    if(Date.now()-rigAt>5000){rig=await myRig();rigAt=Date.now()}
    if($('home').hidden||curTab!==3)return;
    window.forced=rig&&cube(rig)?rig:null;oldAct(a,i);window.forced=null;
  }).catch(e=>console.error(e));
};

// ---- 管理者画面 ----
const panel=document.createElement('div');panel.id='admin';
panel.style.cssText='position:fixed;inset:0;z-index:80;overflow:auto;background:#120b24;padding:calc(env(safe-area-inset-top,0px) + 14px) 14px 40px;display:none';
document.body.append(panel);
const b=(a,v,t,extra='')=>`<button class="again" data-a="${a}" data-v="${v}" ${extra}>${t}</button>`;
const cubeName=c=>`${'★'.repeat(c.star)} ${c.name}`;
function open(){
  const y=panel.scrollTop;
  panel.innerHTML=`<div style="max-width:400px;margin:auto"><h3>🔧 管理者画面</h3>${b('close','','閉じる')} ${b('off','','管理者モードを終了')}<p id="ad-msg" style="min-height:20px;color:#ffd24a;position:sticky;top:0;background:#120b24;margin:6px 0"></p>
  <h3>バトル速度（今：${spd}倍）</h3>${[1,2,3,4,6,8].map(n=>b('spd',n,n+'倍',n===spd?'disabled':'')).join(' ')}
  <h3>ステージ（解放中：Lv${S.clear+1}）</h3><input id="ad-stage" type="number" inputmode="numeric" min="1" max="5000" placeholder="行きたいLv">${b('stage','','このLvまで解放')} ${b('plus',10,'+10解放')}<p>バトル中の「⏭ 次へ」でもスキップできます</p>
  <h3>コイン（🪙${S.coin}）・スタミナ（${S.stm}）</h3><input id="ad-num" type="number" inputmode="numeric" placeholder="増やす数" value="10000">${b('coin','','コインを増やす')} ${b('stm','','スタミナを増やす')}
  <h3>確定ガチャ</h3><p>アカウント名とパスワードを入れて、出すキューブを選びます。<br>解除するまで、引くたびに必ず出ます（10連は1体）。</p>
  <input id="ad-name" maxlength="10" placeholder="アカウント名（空なら自分）"><input id="ad-pass" type="password" placeholder="そのアカウントのパスワード">
  <select id="ad-cube" style="font:inherit;width:100%;padding:10px;border-radius:12px">${[...CUBES].sort((x,y)=>y.star-x.star||x.n-y.n).map(c=>`<option value="${c.id}">${cubeName(c)}</option>`).join('')}</select>
  ${b('rig','','確定にする')} ${b('unrig','','解除する')}
  <h3>キャラを入手</h3>${b('allc','','全キューブ入手')} ${b('allp','','全ペット入手')}
  <p>タップで1体入手（持っていればLvアップ）</p><div class="dex">${CUBES.map(c=>`<button data-a="cube" data-v="${c.id}" aria-label="${c.name}">${art(c.n,40)}</button>`).join('')}</div>
  <p>ペット</p><div class="dex">${PETS.map(p=>`<button data-a="pet" data-v="${p.id}" aria-label="${p.name}" style="font-size:30px">${p.icon}</button>`).join('')}</div></div>`;
  panel.style.display='block';panel.scrollTop=y;
}
const note=t=>{const e=$('ad-msg');if(e)e.textContent=t};
panel.onclick=async e=>{
  const t=e.target.closest('button');if(!t)return;const{a,v}=t.dataset;let msg='';
  try{
    if(a==='close'){panel.style.display='none';if(!$('home').hidden)home(curTab);return}
    if(a==='off'){code='';set('cube-admin','');spd=1;panel.style.display='none';return home(0)}
    if(a==='spd'){spd=+v;set('cube-spd',v);msg=`速度を${v}倍にしました`}
    if(a==='stage'||a==='plus'){
      const n=a==='plus'?S.clear+10:Math.floor(+$('ad-stage').value)-1;
      if(!(n>=0))return note('Lvを数字で入れてください');
      S.clear=Math.min(QMAX-1,n);fill();questTop=null;save();msg=`Lv${S.clear+1}まで解放しました`;
    }
    if(a==='coin'||a==='stm'){
      const n=Math.floor(+$('ad-num').value);if(!(n>0))return note('増やす数を入れてください');
      if(a==='coin'){S.coin=Math.min(999999999,S.coin+n);save();msg=`コインを${n}増やしました`}
      else{await ready;if(server)sync(await api('admin/stamina',{code,amount:n}));else{S.stm=Math.min(ST_MAX,S.stm+n);save()}msg=`スタミナは${S.stm}になりました`}
    }
    if(a==='rig'||a==='unrig'){
      const n=$('ad-name').value.trim(),p=$('ad-pass').value;
      let k=myKey();
      if(n){if(p.length<4)return note('パスワードを入れてください');k=rigKey(n,hash(n+p))}
      if(!k)return note('先にログインしてください');
      const c=a==='rig'?$('ad-cube').value:'';
      await ready;
      if(server)await api('admin/rig',{code,key:k,cube:c});else{const m=localRigs();c?m[k]=c:delete m[k];set('cube-rig',JSON.stringify(m))}
      rigAt=0;
      return note(c?`${n||'自分'}のガチャは ${cubeName(cube(c))} が確定になりました`:`${n||'自分'}の確定を解除しました`);
    }
    if(a==='cube'){S.cubes[v]=(S.cubes[v]||0)+1;save();return note(`${cube(v).name} を入手（Lv${lv(v)}）`)}
    if(a==='pet'){S.pets[v]=(S.pets[v]||0)+1;if(!S.pet)S.pet=v;save();return note(`${PETS.find(p=>p.id===v).name} を入手`)}
    if(a==='allc'){CUBES.forEach(c=>S.cubes[c.id]=S.cubes[c.id]||1);save();msg='全キューブを入手しました'}
    if(a==='allp'){PETS.forEach(p=>S.pets[p.id]=S.pets[p.id]||1);if(!S.pet)S.pet=PETS[0].id;save();msg='全ペットを入手しました'}
    open();note(msg);
  }catch(e){note(e.message||'通信できませんでした')}
};

// ---- バトル中のボタン（管理者のときだけ・対戦と協力ボスでは出さない） ----
const bar=document.createElement('div');bar.style.cssText='display:none;gap:6px;justify-content:flex-end;margin-bottom:4px';
bar.innerHTML='<button class="again" style="margin:0;padding:3px 12px;font-size:12px"></button><button class="again" style="margin:0;padding:3px 12px;font-size:12px">⏭ 次へ</button>';document.querySelector('main').prepend(bar);
const[sb,next]=bar.children;
sb.onclick=()=>{const list=[1,2,3,4,6,8];spd=list[(list.indexOf(spd)+1)%list.length];set('cube-spd',spd)};
next.onclick=()=>{
  if(stage==='boss'||raid||!$('home').hidden)return;
  const n=Math.min(QMAX-1,stage+1);S.clear=Math.max(S.clear,n);fill();save();setup(n);
};
setInterval(()=>{
  const show=on()&&!document.querySelector('main.pvp');
  bar.style.display=show?'flex':'none';
  if(show){sb.textContent=`速度 ${spd}倍`;next.hidden=stage==='boss'}
},200);
})();
