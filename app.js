import {firebaseConfig} from './firebase-config.js';
const $=id=>document.getElementById(id);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd=m=>crypto.getRandomValues(new Uint32Array(1))[0]%m;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const seq=k=>Array.from({length:k},(_,i)=>i);
const clone=o=>JSON.parse(JSON.stringify(o));
const MIN=6,MAX=14;
const fresh=(n,names,name,owner)=>({name,owner,n,names,freePos:seq(n).map(i=>i+1),freeTeams:seq(n),result:{},last:null,created:Date.now()});
// Firebase non conserva array/oggetti vuoti: si normalizza ad ogni lettura.
const norm=d=>({...d,names:Array.from({length:MAX},(_,i)=>(d.names&&d.names[i])||''),
  freePos:Object.values(d.freePos||{}),freeTeams:Object.values(d.freeTeams||{}),
  result:Object.fromEntries(Object.entries(d.result||{}).filter(([,v])=>v!=null)),last:d.last||null});
const cnt=s=>Object.keys(s.result).length;

/* ---------- Archivio dati: Firebase (condiviso) oppure localStorage (solo questo browser) ---------- */
function makeLocal(){
  const K='fanta-draws',subs=new Set();
  const read=()=>{try{return JSON.parse(localStorage.getItem(K))||{}}catch(e){return{}}};
  const emit=()=>subs.forEach(f=>f());
  addEventListener('storage',e=>{if(e.key===K)emit()});
  const on=f=>{subs.add(f);f();return()=>subs.delete(f)};
  return{cloud:false,uid:'locale',list:cb=>on(()=>cb(read())),watch:(id,cb)=>on(()=>cb(read()[id]||null)),
    async set(id,d){const a=read();a[id]=clone(d);localStorage.setItem(K,JSON.stringify(a));emit()},
    async remove(id){const a=read();delete a[id];localStorage.setItem(K,JSON.stringify(a));emit()}};
}
async function makeStore(){
  if(!firebaseConfig)return makeLocal();
  const B='https://www.gstatic.com/firebasejs/10.12.2/';
  const [A,Au,D]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-database.js')]);
  const app=A.initializeApp(firebaseConfig),auth=Au.getAuth(app),db=D.getDatabase(app);
  await auth.authStateReady();
  if(!auth.currentUser)await Au.signInAnonymously(auth);
  return{cloud:true,uid:auth.currentUser.uid,
    list:cb=>D.onValue(D.ref(db,'draws'),s=>cb(s.val()||{})),
    watch:(id,cb)=>D.onValue(D.ref(db,'draws/'+id),s=>cb(s.val())),
    set:(id,d)=>D.set(D.ref(db,'draws/'+id),clone(d)),
    remove:id=>D.remove(D.ref(db,'draws/'+id)),
    // Spettatori connessi: ogni spettatore scrive un nodo in presence/{id}, rimosso alla disconnessione.
    // join=false per l'organizzatore (ascolta soltanto). cb(null) se le regole non permettono la lettura.
    presence:(id,join,cb)=>{
      const pr=D.ref(db,'presence/'+id),subs=[];let me=null;
      if(join){
        me=D.push(pr);
        subs.push(D.onValue(D.ref(db,'.info/connected'),s=>{
          if(s.val()){D.onDisconnect(me).remove().catch(()=>{});D.set(me,true).catch(()=>{})}
        }));
      }
      subs.push(D.onValue(pr,s=>cb(s.size),e=>cb(null,e)));
      return()=>{subs.forEach(f=>f());if(me)D.remove(me).catch(()=>{})};
    }};
}

/* ---------- Stato ---------- */
let store,S=null,curId=null,org=false,unsub=null,unP=null,seen=false,booted=false,draws={},pending=null,
busy=false,playing=false,incoming=null,lastId=null,waiter=null,saveT=null,delArm=false;
const tname=i=>(S.names[i]&&S.names[i].trim())||('Squadra '+(i+1));
const started=()=>S&&(cnt(S)>0||pending!==null);
const say=t=>{$('msg').textContent=t};
function setView(v){document.body.dataset.v=v;$('home').hidden=v==='home';$('proj').hidden=v!=='draw';if(v!=='draw')$('asta').hidden=true;
  if(v!=='draw'){document.body.classList.remove('org','proj');$('proj').setAttribute('aria-pressed','false');$('proj').textContent='Modalità proiettore'}}
function resetStage(){['pos','team'].forEach(k=>{$(k).textContent='?';$(k).classList.remove('done','spin')});say('')}
function stopAll(){if(unsub){unsub();unsub=null}if(unP){unP();unP=null}$('viewers').hidden=true}

/* ---------- Coriandoli a sorteggio completo ---------- */
function confetti(){
  if(reduce)return;
  const fx=document.createElement('div'),cols=['#38bdf8','#f5c542','#2dd4a4','#ffffff','#f87171'];
  fx.className='fx';fx.setAttribute('aria-hidden','true');
  for(let i=0;i<70;i++){
    const s=document.createElement('i');
    s.style.cssText='left:'+rnd(100)+'%;background:'+cols[rnd(cols.length)]+';animation-delay:'+(rnd(600)/1000)+'s;animation-duration:'+(2200+rnd(1600))+'ms;--dx:'+(rnd(160)-80)+'px;--r:'+rnd(720)+'deg';
    fx.appendChild(s);
  }
  document.body.appendChild(fx);setTimeout(()=>fx.remove(),4500);
}

/* ---------- Elenchi (home e "guarda") ---------- */
function renderLists(){
  const arr=Object.entries(draws).map(([id,d])=>({id,...norm(d)})).sort((a,b)=>(b.created||0)-(a.created||0));
  const btn=(d,href,label)=>{const b=document.createElement('button');b.className='pick';
    const k=cnt(d),st=k>=d.n?['ok','completata']:k?['wip','in corso']:['','da iniziare'];
    const h=document.createElement('div');h.className='ph';
    const t=document.createElement('b');t.textContent=d.name||'Senza nome';
    const c=document.createElement('em');c.className='chip '+st[0];c.textContent=st[1];h.append(t,c);
    const s=document.createElement('span');
    s.textContent=d.n+' squadre · '+k+' di '+d.n+' posizioni estratte'+(label?' · '+label:'');
    b.append(h,s);b.onclick=()=>{location.hash=href+d.id};return b};
  const pl=$('pickList');pl.innerHTML='';
  if(!arr.length)pl.textContent='Nessuna estrazione disponibile.';
  arr.forEach(d=>pl.appendChild(btn(d,'#/guarda/')));
  const mine=arr.filter(d=>d.owner===store.uid),m=$('mine');m.innerHTML='';
  if(mine.length){const h=document.createElement('h2');h.textContent='Le tue estrazioni';m.appendChild(h);
    mine.forEach(d=>m.appendChild(btn(d,'#/gestisci/','gestisci')))}
}

/* ---------- Vista estrazione ---------- */
function render(){
  if(!S)return;
  document.body.classList.toggle('org',org);
  $('curName').textContent=S.name||'';$('n').textContent=S.n;
  $('sumn').textContent=S.n;$('cn').textContent=cnt(S)+' di '+S.n;$('bar').style.width=(cnt(S)/S.n*100)+'%';
  const box=$('teams');box.innerHTML='';
  for(let i=0;i<S.n;i++){
    const inp=document.createElement('input');inp.placeholder='Squadra '+(i+1);inp.value=S.names[i]||'';inp.maxLength=24;
    inp.setAttribute('aria-label','Nome squadra '+(i+1));inp.disabled=started()||busy;
    inp.oninput=()=>{S.names[i]=inp.value;queueSave()};box.appendChild(inp);
  }
  const fin=S.freePos.length===0&&!pending,lastPos=S.last&&S.last.pos;
  const l=$('list');l.innerHTML='';l.classList.toggle('fin',fin);
  for(let p=1;p<=S.n;p++){
    const li=document.createElement('li'),b=document.createElement('b'),s=document.createElement('span');b.textContent=p;
    if(S.result[p]!==undefined){li.className='on'+(p===lastPos&&!busy&&!fin?' new':'');s.textContent=tname(S.result[p])}
    else if(pending===p){li.className='wait';s.textContent='Estrazione in corso…'}
    else{s.textContent='—';s.style.opacity='.5'}
    li.append(b,s);l.appendChild(li);
  }
  $('asta').hidden=!(org&&fin);$('asta').href='asta.html#/nuova/'+curId;
  $('draw').disabled=busy||fin;$('auto').disabled=busy||fin;$('reset').disabled=busy;$('del').disabled=busy;$('copy').disabled=!fin;
  $('minus').disabled=busy||started()||S.n<=MIN;$('plus').disabled=busy||started()||S.n>=MAX;
  $('draw').textContent=fin?'Sorteggio completo':(started()?'Estrai prossima posizione':'Estrai posizione');
}
function queueSave(){clearTimeout(saveT);saveT=setTimeout(()=>{if(org)store.set(curId,S).catch(()=>say('Salvataggio non riuscito.'))},600)}
// Il ciclo parte veloce e rallenta verso la fine, per più suspense.
async function cycle(el,pool,fmt){
  el.classList.remove('done');el.classList.add('spin');
  const t=reduce?150:1500;let e=0,step=reduce?80:40;
  while(e<t){el.textContent=fmt(pool[rnd(pool.length)]);await sleep(step);e+=step;if(!reduce)step=Math.min(200,Math.round(step*1.12))}
  el.classList.remove('spin');
}
async function show(d){
  if(!booted){booted=true;lastId=d.last?d.last.id:null;S=d;render();
    if(!cnt(d))say(org?'':'Il sorteggio non è ancora iniziato.');return}
  const grows=d.last&&d.last.id!==lastId&&cnt(d)>cnt(S);
  if(!grows){if(org)return;S=d;lastId=d.last?d.last.id:lastId;if(!cnt(d))resetStage();render();return}
  lastId=d.last.id;const p=d.last.pos,t=d.last.team;
  S={...S,names:d.names,n:d.n};busy=true;resetStage();render();
  say('Estrazione della posizione…');
  await cycle($('pos'),S.freePos,x=>x);
  $('pos').textContent=p;$('pos').classList.add('done');pending=p;render();
  say('Posizione '+p+': quale squadra?');
  await sleep(reduce?100:1000);
  await cycle($('team'),S.freeTeams,tname);
  S=d;pending=null;busy=false;
  $('team').textContent=tname(t);$('team').classList.add('done');
  say(tname(t)+' chiama in posizione '+p+'.'+(d.freePos.length?'':' Sorteggio completo!'));
  render();if(!d.freePos.length)confetti();
  if(waiter){waiter();waiter=null}
}
async function pump(){if(playing)return;playing=true;while(incoming){const d=incoming;incoming=null;await show(d)}playing=false}
const receive=d=>{incoming=d;pump()};

function openDraw(id,wantOrg){
  stopAll();
  curId=id;S=null;seen=false;booted=false;org=false;pending=null;busy=false;incoming=null;lastId=null;
  setView('draw');resetStage();say('Caricamento…');
  unsub=store.watch(id,d=>{
    if(!d){if(seen){location.hash='#/guarda'}else say('Estrazione non trovata.');return}
    seen=true;org=wantOrg&&d.owner===store.uid;receive(norm(d));
  });
  if(store.presence)unP=store.presence(id,!wantOrg,(n,e)=>{
    $('vn').textContent=n===null?'non disponibile'+(e&&e.code?' ('+e.code+')':''):n;
    $('viewers').hidden=false;
  });
}
async function drawOne(){
  if(!org||busy||!S.freePos.length)return;
  busy=true;render();
  const pi=rnd(S.freePos.length),ti=rnd(S.freeTeams.length),p=S.freePos[pi],t=S.freeTeams[ti];
  const nx=clone(S);nx.freePos.splice(pi,1);nx.freeTeams.splice(ti,1);nx.result[p]=t;
  nx.last={id:Date.now()+'-'+rnd(1e6),pos:p,team:t};
  const done=new Promise(r=>{waiter=r});
  try{await store.set(curId,nx)}catch(e){busy=false;waiter=null;say('Scrittura non riuscita: riprova.');render();return}
  await done;
}
async function drawAll(){while(org&&S.freePos.length){await drawOne();await sleep(reduce?50:1200)}}
const copyText=async(txt,ok)=>{try{await navigator.clipboard.writeText(txt);say(ok)}catch(e){say('Copia non disponibile: '+txt)}};

/* ---------- Eventi ---------- */
$('draw').onclick=drawOne;$('auto').onclick=drawAll;
$('minus').onclick=()=>setN(-1);$('plus').onclick=()=>setN(1);
function setN(k){if(!org||started()||busy)return;const n=S.n+k;if(n<MIN||n>MAX)return;
  S={...fresh(n,S.names,S.name,S.owner),created:S.created};render();queueSave()}
$('reset').onclick=()=>{if(!org||busy)return;S={...fresh(S.n,S.names,S.name,S.owner),created:S.created};lastId=null;resetStage();render();store.set(curId,S).catch(()=>say('Salvataggio non riuscito.'))};
$('copy').onclick=()=>copyText(Object.keys(S.result).map(Number).sort((a,b)=>a-b).map(p=>p+'. '+tname(S.result[p])).join('\n'),'Ordine copiato negli appunti.');
$('link').onclick=()=>copyText(location.href.split('#')[0]+'#/guarda/'+curId,'Link spettatori copiato.');
$('del').onclick=async()=>{
  if(!org||busy)return;
  if(!delArm){delArm=true;$('del').textContent='Conferma eliminazione';setTimeout(()=>{delArm=false;$('del').textContent='Elimina estrazione'},4000);return}
  delArm=false;$('del').textContent='Elimina estrazione';
  try{await store.remove(curId);location.hash='#/'}catch(e){say('Eliminazione non riuscita.')}
};
$('create').onclick=async()=>{
  const name=$('newName').value.trim();if(!name){$('newName').focus();return}
  const id='e'+Date.now().toString(36)+rnd(1296).toString(36);
  try{await store.set(id,fresh(10,Array(MAX).fill(''),name,store.uid));$('newName').value='';location.hash='#/gestisci/'+id}
  catch(e){alert('Creazione non riuscita: '+e.message)}
};
$('watch').onclick=()=>{location.hash='#/guarda'};
$('home').onclick=()=>{location.hash='#/'};
$('proj').onclick=()=>{
  const on=document.body.classList.toggle('proj');
  $('proj').setAttribute('aria-pressed',on);$('proj').textContent=on?'Esci dal proiettore':'Modalità proiettore';
};

function route(){
  const [,a,id]=location.hash.split('/');
  stopAll();
  if(a==='gestisci'&&id)openDraw(id,true);
  else if(a==='guarda'&&id)openDraw(id,false);
  else if(a==='guarda')setView('list');
  else setView('home');
}
(async()=>{
  try{store=await makeStore()}
  catch(e){console.error(e);store=makeLocal();$('banner').textContent='Connessione a Firebase non riuscita ('+e.message+'): modalità locale.'}
  if(!store.cloud&&!$('banner').textContent)$('banner').textContent='Modalità locale: i dati restano in questo browser. Configura Firebase per condividere (vedi README).';
  store.list(o=>{draws=o;renderLists()});
  addEventListener('hashchange',route);route();
})();
