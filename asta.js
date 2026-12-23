import {firebaseConfig} from './firebase-config.js';
import * as L from './asta-logic.js';

/* ================= Utilità ================= */
const $=id=>document.getElementById(id);
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);
  for(const [k,v] of Object.entries(props)){
    if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e[k]=v;
    else if(v!==false&&v!=null)e.setAttribute(k,v===true?'':v)}
  kids.flat().forEach(c=>c!=null&&c!==false&&e.append(c.nodeType?c:document.createTextNode(c)));return e};
const rnd=m=>crypto.getRandomValues(new Uint32Array(1))[0]%m;
const rndf=()=>rnd(1e9)/1e9;
const clean=o=>JSON.parse(JSON.stringify(o));
const ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rid=n=>Array.from({length:n},()=>ALPHA[rnd(ALPHA.length)]).join('');
const fmtT=ms=>{const s=Math.ceil(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const view=v=>{document.body.dataset.v=v};
const msg=t=>{$('msgText').textContent=t;view('msg')};
let toastT=null;
function toast(t,bad){const e=$('toast');e.textContent=t;e.classList.toggle('bad',!!bad);e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),bad?4200:2600)}
let queue=Promise.resolve();
const exclusive=fn=>{queue=queue.then(fn).catch(e=>{console.error(e);toast('Errore: '+(e.message||e),true)});return queue};

/* ================= Database ================= */
async function makeDb(){
  const B='https://www.gstatic.com/firebasejs/10.12.2/';
  const [A,Au,D]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-database.js')]);
  const app=A.initializeApp(firebaseConfig),auth=Au.getAuth(app),db=D.getDatabase(app);
  await auth.authStateReady();
  if(!auth.currentUser)await Au.signInAnonymously(auth);
  const r=p=>D.ref(db,p);let offset=0;
  D.onValue(D.ref(db,'.info/serverTimeOffset'),s=>{offset=s.val()||0});
  return{uid:auth.currentUser.uid,now:()=>Date.now()+offset,
    get:async p=>(await D.get(r(p))).val(),
    on:(p,cb)=>D.onValue(r(p),s=>cb(s.val())),
    set:(p,v)=>D.set(r(p),clean(v)),update:(p,o)=>D.update(r(p),o),remove:p=>D.remove(r(p)),
    claim:async(p,v)=>(await D.runTransaction(r(p),cur=>cur===null?v:undefined)).committed,
    join:p=>{const me=D.push(r(p));
      const u=D.onValue(D.ref(db,'.info/connected'),s=>{if(s.val()){D.onDisconnect(me).remove().catch(()=>{});D.set(me,true).catch(()=>{})}});
      return()=>{u();D.remove(me).catch(()=>{})}}};
}

/* ================= Stato ================= */
let db=null,id='',cfg=null,players=[],st=null,picks={},teams={},online={},replies={},D=null;
let me=null,isAdmin=false,leaveP=null,joinedTeam=-1,pendingCall=null,armed=null,raf=false,dead=false,deleting=false,tickT=null;
let qtxt='',roleF='',showMax=60,packRole='',lastBeep='',lastEnd='',expKey='',callsInit=false,procN={};
const roseOpen=new Set();let roseInit=false;
const AR=()=>'auctions/'+id,LS=()=>'fanta-asta-'+id;
const tn=t=>((cfg.names[t]||'')+'').trim()||('Squadra '+(t+1));
const posOf=t=>cfg.order.indexOf(t)+1;
const isOn=t=>!!online&&!!online[t]&&Object.keys(online[t]).length>0;
const descr=c=>[c.mode==='mantra'?'Mantra':'Classic',c.kind==='pack'?'PackDraft':'Draft',c.league==='euro'?'Euroleghe':'Serie A',c.n+' squadre'].join(' · ');
const fvName=()=>cfg.mode==='mantra'?'FVM M':'FVM';
const fvOf=p=>L.fvmOf(p,cfg.mode);

/* ================= Avvio ================= */
(async()=>{
  id=(location.hash.split('/')[1]||'').trim();
  view('msg');
  if(!firebaseConfig){msg("Per l'asta serve Firebase: configura firebase-config.js come per il sorteggio.");return}
  try{db=await makeDb()}catch(e){console.error(e);msg('Connessione a Firebase non riuscita: '+e.message);return}
  if(!id){msg("Apri l'asta dal sorteggio completato, con il pulsante AVVIA ASTA.");return}
  addEventListener('hashchange',()=>location.reload());
  $('backLink').href='index.html#/guarda/'+id;
  const c=await db.get(AR()+'/cfg');
  if(c){cfg=L.normCfg(c);await enter();return}
  const dr=await db.get('draws/'+id);
  if(!dr){msg('Sorteggio non trovato.');return}
  if(dr.owner!==db.uid){
    msg("L'asta non è ancora stata creata dall'amministratore. Questa pagina si aggiorna da sola.");
    db.on(AR()+'/cfg',x=>{if(x)location.reload()});return;
  }
  setupCfg(dr);
})();

/* ================= Configurazione ================= */
let listone=null;
const getNum=(i,def)=>{const v=parseInt($(i).value,10);return Number.isFinite(v)?v:def};
async function readListoneFile(file){
  const nm=file.name.toLowerCase();let rows;
  if(/\.(csv|txt)$/.test(nm)){
    const t=(await file.text()).replace(/^\uFEFF/,''),first=t.split(/\r?\n/)[0]||'';
    rows=L.parseCsvRows(t,(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',');
  }else{
    if(typeof XLSX==='undefined')return{players:[],errors:['Libreria Excel non caricata: salva il listone in CSV e riprova.'],warnings:[]};
    const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});
    const ws=wb.Sheets['Tutti']||wb.Sheets[wb.SheetNames[0]];
    rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});
  }
  return L.parseListone(rows);
}
function showListoneInfo(box,res,league){
  box.textContent='';
  const add=(cls,t)=>box.append(el('div',{class:cls,text:t}));
  if(!res)return;
  res.errors.forEach(e=>add('err','✗ '+e));
  if(res.players.length&&!res.errors.length){
    const c={P:0,D:0,C:0,A:0};res.players.forEach(p=>c[p.r]++);
    add('ok','✓ '+res.players.length+' giocatori (P '+c.P+' · D '+c.D+' · C '+c.C+' · A '+c.A+')');
    if(res.hasNation)add('ok','✓ Colonna Nazione presente');
    if(res.pairs)add('ok','✓ '+res.pairs+' coppie di portieri (blocchi porta)');
    if(league==='euro'&&!res.hasNation)add('err','✗ Per le Euroleghe serve la colonna Nazione.');
    if(league==='seriea'&&res.hasNation)add('warn','! Il file ha la colonna Nazione: sembra un listone Euroleghe.');
  }
  res.warnings.forEach(w=>add('warn','! '+w));
}
function setupCfg(dr){
  const n=dr.n,names=Array.from({length:n},(_,i)=>((dr.names&&dr.names[i])||'').trim()||('Squadra '+(i+1)));
  const result=Object.fromEntries(Object.entries(dr.result||{}).filter(([,v])=>v!=null));
  if(Object.keys(result).length<n){
    msg('Il sorteggio non è ancora completo: estrai tutte le posizioni, poi torna qui con AVVIA ASTA.');return}
  const order=Array.from({length:n},(_,i)=>Number(result[i+1]));
  $('aName').textContent=dr.name;$('aSub').textContent='Configurazione asta';
  $('cName').value=dr.name;$('cN').value=n;$('cSize').value=n;$('cSize').min=n;
  const ol=$('cOrder');ol.textContent='';
  order.forEach((t,i)=>ol.append(el('li',{},el('b',{text:(i+1)+'°'}),' '+names[t])));
  const f=$('cfgForm'),sync=()=>{f.dataset.mode=$('cMode').value;f.dataset.kind=$('cKind').value;showListoneInfo($('cFileInfo'),listone,$('cLeague').value)};
  ['cMode','cKind','cLeague'].forEach(i=>$(i).onchange=sync);sync();
  $('cFile').onchange=async()=>{
    const file=$('cFile').files[0];listone=null;if(!file){sync();return}
    $('cFileInfo').textContent='Lettura in corso…';
    try{listone=await readListoneFile(file)}catch(e){listone={players:[],errors:['Impossibile leggere il file: '+e.message],warnings:[]}}
    sync();
  };
  $('cCreate').onclick=async()=>{
    const m=$('cMsg');m.className='msg';m.textContent='';
    const bad=t=>{m.className='msg err';m.textContent=t};
    const mode=$('cMode').value,kind=$('cKind').value,league=$('cLeague').value;
    if(!listone||listone.errors.length||!listone.players.length)return bad('Carica un listone valido.');
    if(league==='euro'&&!listone.hasNation)return bad('Per le Euroleghe il listone deve avere la colonna Nazione.');
    const c={name:dr.name,owner:db.uid,n,names,order,mode,kind,league,callSecs:getNum('cCall',30),skip:$('cSkip').value==='1',
      packFirst:getNum('cFirst',25),packNext:getNum('cNext',15),packSize:getNum('cSize',n),
      quota:{P:getNum('qP',3),D:getNum('qD',8),C:getNum('qC',8),A:getNum('qA',6)},minTot:getNum('mMin',28),maxTot:getNum('mMax',32),
      nPlayers:listone.players.length,created:db.now()};
    for(const k of ['callSecs','packFirst','packNext'])if(c[k]<5||c[k]>600)return bad('I tempi devono essere tra 5 e 600 secondi.');
    if(kind==='pack'&&c.packSize<n)return bad('Il pacchetto deve avere almeno '+n+' giocatori (uno per squadra).');
    if(mode==='classic'){
      const tot=L.ROLES.reduce((s,r)=>s+c.quota[r],0);if(tot<1)return bad('Indica quanti giocatori acquistare per ruolo.');
      for(const r of L.ROLES){const need=c.quota[r]*n,have=listone.players.filter(p=>p.r===r).length;
        if(need>have)return bad('Nel listone ci sono solo '+have+' giocatori di ruolo '+r+' ma ne servono '+need+'.')}
    }else{
      if(c.minTot<1||c.maxTot<c.minTot)return bad('Controlla minimo e massimo giocatori in rosa.');
      if(c.maxTot*n>listone.players.length)return bad('Il listone ha '+listone.players.length+' giocatori: per '+n+' rose da '+c.maxTot+' ne servono '+c.maxTot*n+'.');
    }
    $('cCreate').disabled=true;m.textContent='Creazione in corso…';
    try{
      await db.set(AR()+'/cfg',c);
      await db.set(AR()+'/players',L.packPlayers(listone.players));
      await db.set(AR()+'/state',{v:0,phase:'lobby'});
      cfg=L.normCfg(c);await enter();
    }catch(e){console.error(e);$('cCreate').disabled=false;bad('Creazione non riuscita: '+e.message+'. Controlla le regole Firebase.')}
  };
  view('cfg');
}
function setupFix(){
  let res=null;
  $('fixFile').onchange=async()=>{
    const f=$('fixFile').files[0];res=null;$('fixBtn').disabled=true;if(!f)return;
    try{res=await readListoneFile(f)}catch(e){res={players:[],errors:[e.message],warnings:[]}}
    showListoneInfo($('fixInfo'),res,cfg.league);$('fixBtn').disabled=!!res.errors.length||!res.players.length;
  };
  $('fixBtn').onclick=async()=>{await db.set(AR()+'/players',L.packPlayers(res.players));location.reload()};
  view('fix');
}

/* ================= Ingresso nell'asta ================= */
async function enter(){
  isAdmin=cfg.owner===db.uid;document.body.classList.toggle('admin',isAdmin);
  $('aName').textContent=cfg.name;$('aSub').textContent=descr(cfg);document.title=cfg.name+' – Asta FantaHub';
  $('backLink').href=isAdmin?'index.html#/gestisci/'+id:'index.html#/guarda/'+id;
  const [pl,t0]=await Promise.all([db.get(AR()+'/players'),db.get(AR()+'/teams')]);
  players=L.unpackPlayers(pl);teams=t0||{};
  if(!players.length){
    if(isAdmin){setupFix();return}
    msg("Il listone non è ancora stato caricato dall'amministratore. Questa pagina si aggiorna da sola.");
    db.on(AR()+'/players',p=>{if(p)location.reload()});return;
  }
  await restoreMe();
  db.on(AR()+'/state',s=>{st=L.normState(s);changed()});
  db.on(AR()+'/picks',p=>{picks=L.normPicks(p);changed()});
  db.on(AR()+'/teams',t=>{teams=t||{};changed()});
  db.on(AR()+'/online',o=>{online=o||{};changed()});
  db.on(AR()+'/replies',r=>{replies=r||{};checkReply()});
  if(isAdmin)db.on(AR()+'/calls',onCalls);
  db.on(AR()+'/cfg',c=>{if(!c&&!deleting)gone()});
  tickT=setInterval(tick,250);
  bindUi();
}
// L'asta è stata eliminata dall'admin: si smette di ascoltare e si avvisa
function gone(){
  if(dead)return;dead=true;clearInterval(tickT);
  if(leaveP){leaveP();leaveP=null}
  localStorage.removeItem(LS());
  $('meBox').hidden=true;
  msg("L'asta è stata eliminata dall'amministratore.");
}
const sameK=(t,k)=>teams&&teams[t]&&teams[t].k===k;
async function restoreMe(){
  me=null;const sid=localStorage.getItem(LS());if(!sid)return;
  const s=await db.get(AR()+'/sessions/'+sid);
  if(s&&sameK(s.team,s.k))me={sid,team:s.team,k:s.k};else localStorage.removeItem(LS());
}
function changed(){
  if(dead||!st||!cfg)return;
  D=L.derive(cfg,players,picks);
  if(me&&!sameK(me.team,me.k)){me=null;localStorage.removeItem(LS());toast("L'admin ha disassociato la tua sessione dalla squadra.",true)}
  syncPresence();schedule();
}
function syncPresence(){
  const want=me?me.team:-1;if(want===joinedTeam)return;
  if(leaveP){leaveP();leaveP=null}joinedTeam=want;
  if(want>=0)leaveP=db.join(AR()+'/online/'+want);
}
const schedule=()=>{if(raf)return;raf=true;requestAnimationFrame(()=>{raf=false;render()})};

/* ================= Sessioni e squadre ================= */
async function claimTeam(t){
  if(me)return;const k=rid(6),sid=rid(8);
  let ok=false;try{ok=await db.claim(AR()+'/teams/'+t,{k,ts:Date.now()})}catch(e){toast('Impossibile occupare la squadra: '+e.message,true);return}
  if(!ok){toast('Questa squadra è già stata scelta da un altro partecipante.',true);return}
  await db.set(AR()+'/sessions/'+sid,{team:t,k});
  localStorage.setItem(LS(),sid);me={sid,team:t,k};teams={...teams,[t]:{k}};changed();
  toast('Sei '+tn(t)+'. Conserva l\'ID sessione: '+sid);
}
async function joinWithSid(){
  const sid=$('sidIn').value.trim().toUpperCase();if(!sid)return;
  const s=await db.get(AR()+'/sessions/'+sid);
  if(!s){toast('ID sessione non valido.',true);return}
  if(!sameK(s.team,s.k)){toast("Sessione non più valida: l'admin ha liberato la squadra.",true);return}
  localStorage.setItem(LS(),sid);me={sid,team:s.team,k:s.k};$('sidIn').value='';changed();toast('Bentornato: '+tn(s.team));
}
async function releaseTeam(t){
  if(!isAdmin||!confirm('Disassociare la sessione da '+tn(t)+'? Un altro partecipante potrà collegarsi.'))return;
  await db.remove(AR()+'/teams/'+t);await db.remove(AR()+'/online/'+t);
  if(me&&me.team===t){me=null;localStorage.removeItem(LS())}
  toast(tn(t)+' liberata.');
}

/* ================= Render ================= */
function render(){
  if(dead||!st||!cfg||!D)return;
  renderHeader();
  if(st.phase==='lobby'){view('lobby');renderLobby()}else{view('run');renderRun()}
}
function renderHeader(){
  $('meBox').hidden=!me;
  if(me){$('meTeam').textContent=tn(me.team);$('sessId').textContent=me.sid}
  $('lbJoin').hidden=!!me;
  const free=!me&&st.phase!=='lobby'?cfg.order.filter(t=>!teams[t]):[],jl=$('jpList');
  $('jpTeams').hidden=!free.length;jl.textContent='';
  free.forEach(t=>jl.append(el('button',{class:'btn sm',text:tn(t),onclick:()=>claimTeam(t)})));
}
function renderLobby(){
  const url=location.href.split('#')[0]+'#/'+id;
  $('shLink').value=url;$('shCode').textContent=id;
  const grid=$('lbTeams');grid.textContent='';
  let occ=0,onl=0;
  cfg.order.forEach((t,i)=>{
    const taken=!!teams[t],on=isOn(t);if(taken)occ++;if(taken&&on)onl++;
    const mine=me&&me.team===t;
    grid.append(el('div',{class:'tcard'+(mine?' me':'')},
      el('div',{class:'nm',text:tn(t)}),
      el('div',{class:'pos',text:'Prima chiamata: '+(i+1)+'°'}),
      el('div',{class:'row2'},
        el('span',{class:'chip '+(taken?(on?'ok':'wip'):'')},el('i',{class:'dot'+(on?'':' off')}),taken?(mine?'Tu · ':'')+(on?'online':'offline'):'libera'),
        el('span',{},
          !taken&&!me?el('button',{class:'btn go sm',text:'Sono io',onclick:()=>claimTeam(t)}):null,
          taken&&isAdmin?el('button',{class:'btn red sm',text:'Disassocia',onclick:()=>releaseTeam(t)}):null))));
  });
  $('lbCount').textContent=occ+'/'+cfg.n+' scelte · '+onl+' online';
  $('lbJoin').hidden=!!me;
  const hasPicks=D.list.length>0;
  $('lbSummary').textContent=descr(cfg)+' · listone '+players.length+' giocatori'+(hasPicks?' · situazione caricata: '+D.list.length+' acquisti':'')+
    (me?'':' · scegli anche tu la tua squadra');
}
function renderRun(){renderStatus();renderCall();renderRose();renderHist();updateClock()}
function renderStatus(){
  const run=st.phase==='running',mine=!!(me&&run&&st.cur===me.team);
  $('status').classList.toggle('mine',mine);
  const ph={running:'Asta in corso',paused:'Asta in pausa',done:'Asta conclusa'}[st.phase]||'';
  $('stPhase').textContent=ph+' · Giro '+(st.round||1)+(cfg.kind==='pack'&&st.pack?' · Pacchetto '+st.pack.no:'');
  let who='';
  if(st.phase==='done')who='Asta conclusa';
  else if(st.cur>=0)who=(mine?'Tocca a te · ':'Tocca a ')+tn(st.cur);
  else if(cfg.kind==='pack')who='In attesa del pacchetto';
  $('stWho').textContent=who;
  const row=$('orderRow');row.textContent='';
  (st.order.length?st.order:cfg.order).forEach(t=>{
    const cls=(st.cur===t&&st.phase!=='done'?'cur ':'')+(st.done.includes(t)?'done ':'')+(me&&me.team===t?'me':'');
    row.append(el('li',{class:cls.trim()},el('i',{class:'dot'+(isOn(t)?'':' off')}),tn(t),' ',
      el('small',{text:L.teamValue(cfg,D.rosters[t])})));
  });
  $('bPause').textContent=st.phase==='paused'?'Riprendi':'Pausa';
  $('bPause').disabled=st.phase==='done';
  $('bPass').disabled=!(run&&st.cur>=0);
  $('bEnd').disabled=st.phase==='done';
}
function renderCall(){
  const run=st.phase==='running',mine=!!(me&&run&&st.cur===me.team);
  let info='';
  if(st.phase==='done')info="Asta conclusa. Le rose sono definitive"+(isAdmin?": esporta il riepilogo CSV.":'.');
  else if(st.phase==='paused')info='Asta in pausa.';
  else if(cfg.kind==='pack'&&!st.pack)info=isAdmin?'Estrai il pacchetto per iniziare il giro.':"In attesa che l'admin estragga il pacchetto.";
  else if(mine&&pendingCall)info='Invio della chiamata…';
  else if(mine)info=cfg.kind==='pack'?'Tocca a te: scegli dal pacchetto.':'Tocca a te: cerca e chiama un giocatore.';
  else if(st.cur>=0)info='Tocca a '+tn(st.cur)+'.';
  if(me&&mine&&L.isFull(cfg,D.rosters[me.team]))info='La tua rosa è completa.';
  if(!me&&st.phase!=='done')info+=(info?' ':'')+'Non hai una squadra associata: stai guardando come spettatore.';
  const ci=$('callInfo');ci.textContent=info;ci.className='callinfo'+(mine?' mine':'');
  // controlli estrazione pacchetto (admin)
  const pc=$('packCtl');pc.textContent='';
  if(cfg.kind==='pack'&&isAdmin&&run&&!st.pack){
    const roles=L.packRoles(cfg,D);
    if(!roles.length)pc.append(el('span',{class:'hint',text:'Nessun pacchetto possibile con i limiti attuali: usa "Termina asta".'}));
    else{
      if(cfg.mode==='classic'){
        if(packRole!=='rnd'&&!roles.includes(packRole))packRole=roles[0];
        const sel=el('select',{'aria-label':'Ruolo del pacchetto',style:'width:auto'},
          el('option',{value:'rnd',text:'Ruolo casuale'}),roles.map(r=>el('option',{value:r,text:L.RNAME[r]})));
        sel.value=packRole;sel.onchange=()=>{packRole=sel.value};pc.append(sel);
      }
      pc.append(el('button',{class:'btn go',text:'Estrai pacchetto',onclick:()=>extractPack()}));
    }
  }
  $('drawArea').hidden=cfg.kind!=='draft';$('packArea').hidden=cfg.kind!=='pack';
  if(cfg.kind==='draft')renderDraft(mine);else renderPack(mine);
}
const rtag=p=>el('span',{class:'rt '+p.r,text:cfg.mode==='mantra'&&p.rm?p.rm:p.r});
const psub=p=>[p.t,p.c].filter(Boolean).join(' · ');
const armKey=k=>armed&&armed.k===k&&Date.now()-armed.ts<4000;
function callBtn(key,ids,enabled,label){
  const on=armKey(key);
  return el('button',{class:'btn go sm go',text:pendingCall?'…':(on?'Conferma?':label),disabled:!enabled||!!pendingCall,
    onclick:()=>{if(armKey(key)){armed=null;doCall(ids)}else{armed={k:key,ts:Date.now()};schedule();setTimeout(schedule,4100)}}});
}
function renderDraft(mine){
  const rf=$('roleF');rf.textContent='';
  const chip=(label,val)=>el('button',{type:'button','aria-pressed':String(roleF===val),text:label,onclick:()=>{roleF=roleF===val?'':val;showMax=60;renderCall()}});
  rf.append(chip('Tutti',''),...L.ROLES.map(r=>chip(r,'R:'+r)));
  if(cfg.mode==='mantra')rf.append(...['Dd','Ds','Dc','B','E','M','C','W','T','A','Pc'].map(x=>chip(x,'M:'+x)));
  rf.firstChild.setAttribute('aria-pressed',String(roleF===''));
  const s=qtxt.trim().toLowerCase(),myRo=me?D.rosters[me.team]:null;
  let list=D.free.filter(p=>{
    if(myRo&&!L.fits(cfg,myRo,[p]))return false;
    if(roleF.startsWith('R:')&&p.r!==roleF.slice(2))return false;
    if(roleF.startsWith('M:')&&!(p.rm||'').split(';').includes(roleF.slice(2)))return false;
    return !s||(p.n+' '+p.t+' '+p.c).toLowerCase().includes(s);
  }).sort((a,b)=>fvOf(b)-fvOf(a)||a.n.localeCompare(b.n));
  const box=$('plist');box.textContent='';
  if(!list.length){box.append(el('div',{class:'empty',text:myRo&&L.isFull(cfg,myRo)?'La tua rosa è completa.':'Nessun giocatore libero con questi filtri.'}));return}
  if(myRo)box.append(el('div',{class:'hint',text:'Sono mostrati solo i giocatori che puoi ancora acquistare.'}));
  const ro=me?D.rosters[me.team]:[];
  list.slice(0,showMax).forEach(p=>{
    const can=mine&&L.fits(cfg,ro,[p]);
    box.append(el('div',{class:'prow'},
      el('div',{},el('div',{class:'n',text:p.n}),el('div',{class:'s'},rtag(p),psub(p))),
      el('div',{class:'fv'},fvOf(p),el('small',{text:fvName()})),
      mine?callBtn('p'+p.id,[p.id],can,can?'Chiama':'Ruolo completo'):null));
  });
  if(list.length>showMax)box.append(el('button',{class:'btn sm',text:'Mostra altri ('+(list.length-showMax)+')',onclick:()=>{showMax+=60;renderCall()}}));
}
function renderPack(mine){
  const box=$('packArea');box.textContent='';
  if(!st.pack){return}
  const ro=me?D.rosters[me.team]:[];
  const pickBy=new Map();D.list.forEach(k=>k.ids.forEach(i=>pickBy.set(i,k)));
  if(st.pack.role)box.append(el('div',{class:'hint',style:'grid-column:1/-1',text:'Pacchetto di '+L.RNAME[st.pack.role].toLowerCase()+' · '+st.pack.items.length+' scelte'}));
  st.pack.items.forEach((it,i)=>{
    const pl=it.map(x=>D.byId.get(x)).filter(Boolean),avail=L.itemAvail(it,D.taken);
    const by=!avail?pickBy.get(it[0]):null;
    const can=mine&&avail&&L.fits(cfg,ro,pl);
    box.append(el('div',{class:'pcard'+(avail?'':' taken')+(it.length>1?' pair':'')},
      it.length>1?el('div',{class:'tg',text:'COPPIA PORTIERI · 2 giocatori in un turno'}):null,
      pl.map(p=>el('div',{class:'pl'},el('div',{},el('div',{class:'n',text:p.n}),el('div',{class:'s'},rtag(p),psub(p))),
        el('div',{class:'fv'},fvOf(p),el('small',{text:fvName()})))),
      by?el('div',{class:'by',text:'Preso da '+tn(by.t)}):(mine?callBtn('k'+i,it,can,it.length>1?'Scegli la coppia':'Scegli'):null)));
  });
}
function renderRose(){
  const box=$('roseList');box.textContent='';
  if(!roseInit&&me){roseOpen.add(me.team);roseInit=true}
  (st.order.length?st.order:cfg.order).forEach(t=>{
    const ro=D.rosters[t].slice().sort((a,b)=>L.ROLES.indexOf(a.r)-L.ROLES.indexOf(b.r)||fvOf(b)-fvOf(a));
    const c=L.counts(ro);
    const sum=cfg.mode==='mantra'?ro.length+'/'+cfg.maxTot+' (min '+cfg.minTot+')':L.ROLES.map(r=>r+' '+c[r]+'/'+cfg.quota[r]).join(' · ');
    const body=el('div',{class:'rb'});
    L.ROLES.forEach(r=>{
      const g=ro.filter(p=>p.r===r);if(!g.length)return;
      body.append(el('div',{class:'rg',text:L.RNAME[r].toUpperCase()}));
      g.forEach(p=>body.append(el('div',{class:'pr'},el('span',{},rtag(p),p.n,' ',el('small',{class:'hint',text:p.t})),el('b',{text:fvOf(p)}))));
    });
    if(!ro.length)body.append(el('div',{class:'empty',text:'Nessun acquisto.'}));
    const d=el('details',{class:'rcard'+(me&&me.team===t?' me':'')},
      el('summary',{},el('span',{},el('span',{text:tn(t)}),el('small',{text:sum})),el('b',{text:L.teamValue(cfg,ro)})),body);
    d.open=roseOpen.has(t);d.ontoggle=()=>{d.open?roseOpen.add(t):roseOpen.delete(t)};
    box.append(d);
  });
}
function renderHist(){
  const box=$('histList');box.textContent='';
  if(!D.list.length){box.append(el('div',{class:'empty',text:'Ancora nessun acquisto.'}));return}
  D.list.slice().reverse().slice(0,300).forEach(k=>{
    const names=k.ids.map(i=>{const p=D.byId.get(i);return p?p.n+' ('+p.r+', '+p.t+')':'#'+i}).join(' + ');
    const tag={1:'CASUALE',2:'AUTO',3:'IMPORT'}[k.a];
    box.append(el('div',{class:'hrow'},el('span',{class:'no',text:'#'+k.s}),
      el('div',{},el('div',{},el('b',{text:tn(k.t)}),' → '+names,tag?el('span',{class:'au',text:tag}):null),
        el('div',{class:'t',text:(k.r?'Giro '+k.r+' · ':'')+(k.ts?new Date(k.ts).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):'')})),
      isAdmin?el('button',{class:'btn red sm',text:'Annulla',onclick:()=>undo(k.k)}):null));
  });
}

/* ================= Timer, suoni ================= */
function remaining(){
  if(!st)return 0;
  if(st.phase==='running'&&st.cur>=0)return Math.max(0,st.deadline-db.now());
  if(st.phase==='paused'&&st.cur>=0)return st.remain||0;
  return 0;
}
function updateClock(){
  if(!st||st.phase==='lobby')return;
  const has=st.cur>=0&&(st.phase==='running'||st.phase==='paused'),ms=remaining();
  const txt=has?fmtT(ms):'--',low=st.phase==='running'&&has&&ms<=5000;
  const c=$('clock');c.textContent=txt;c.classList.toggle('low',low);c.classList.toggle('off',st.phase!=='running'||!has);
  const secs=(st.turnSecs||cfg.callSecs||30)*1000;
  $('tbar').style.width=has?Math.min(100,ms/secs*100)+'%':'0';
  const mc=$('miniClock');mc.textContent=has?txt:'';mc.classList.toggle('low',low);mc.classList.toggle('mine',!!(me&&st.cur===me.team&&st.phase==='running'));
}
let ac=null;
const unlock=()=>{try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch(e){}};
['pointerdown','keydown','touchstart'].forEach(e=>addEventListener(e,unlock,{passive:true}));
function beep(n,long){
  try{navigator.vibrate&&navigator.vibrate(long?[400]:[150,80,150,80,150])}catch(e){}
  if(!ac)return;let t=ac.currentTime;
  for(let i=0;i<n;i++){
    const o=ac.createOscillator(),g=ac.createGain();o.type='square';o.frequency.value=long?440:(i%2?880:1175);
    const d=long?.9:.22;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.25,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+d);
    o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d+.05);t+=long?1:.32;
  }
}
function tick(){
  if(dead||!st||!cfg||!D)return;
  updateClock();
  if(st.phase!=='running'||st.cur<0)return;
  const rem=remaining(),key=st.v+'-'+st.cur;
  if(me&&me.team===st.cur){
    if(rem<=5000&&rem>0&&lastBeep!==key){lastBeep=key;beep(3)}
    if(rem<=0&&lastEnd!==key){lastEnd=key;beep(1,true)}
  }
  if(rem<=0&&isAdmin&&expKey!==key){expKey=key;exclusive(()=>expire(key))}
}

/* ================= Motore (solo admin) ================= */
async function writeState(s,extra={}){await db.update(AR(),clean({state:s,...extra}))}
async function commit(t,ids,auto){
  const r=L.commitPick(cfg,st,players,picks,{t,ids,auto},db.now());
  await writeState(r.state,{['picks/'+r.key]:r.pick});
}
async function expire(key){
  if(!st||st.phase!=='running'||key!==st.v+'-'+st.cur)return;
  const t=st.cur;
  if(cfg.kind==='draft'&&!cfg.skip)return;
  const ids=L.autoPick(cfg,st,D,t,rndf);
  if(!ids){await writeState(L.passTurn(cfg,st,players,picks,db.now()));return}
  await commit(t,ids,cfg.kind==='draft'?1:2);
  toast(tn(t)+': tempo scaduto, assegnato '+ids.map(i=>D.byId.get(i)?.n).join(' + ')+'.');
}
async function onCalls(c){
  if(!callsInit){callsInit=true;if(c)db.remove(AR()+'/calls');return}
  if(!c)return;
  for(const [k,v] of Object.entries(c)){
    const t=Number(k);if(!v||procN[t]===v.n)continue;procN[t]=v.n;
    exclusive(()=>processCall(t,v));
  }
}
async function processCall(t,v){
  const s=await db.get(AR()+'/sessions/'+v.sid);
  const ids=L.arr(v.ids).map(Number);let m='';
  if(!s||s.team!==t||!sameK(t,s.k))m='Sessione non valida.';
  else m=L.validateCall(cfg,st,D,t,ids);
  if(m)await db.set(AR()+'/replies/'+t,{n:v.n,ok:false,msg:m});
  else{await commit(t,ids,0);await db.set(AR()+'/replies/'+t,{n:v.n,ok:true})}
  await db.remove(AR()+'/calls/'+t);
}
function checkReply(){
  if(!pendingCall||!me)return;const r=replies[me.team];
  if(!r||r.n!==pendingCall.n)return;
  clearTimeout(pendingCall.t);pendingCall=null;
  toast(r.ok?'Chiamata registrata.':r.msg,!r.ok);schedule();
}
async function doCall(ids){
  if(!me||pendingCall)return;
  const e=L.validateCall(cfg,st,D,me.team,ids);if(e){toast(e,true);return}
  if(isAdmin){
    await exclusive(async()=>{const e2=L.validateCall(cfg,st,D,me.team,ids);if(e2){toast(e2,true);return}await commit(me.team,ids,0)});
    return;
  }
  const n=Date.now()+':'+rnd(1e6);
  pendingCall={n,t:setTimeout(()=>{if(pendingCall&&pendingCall.n===n){pendingCall=null;toast("L'amministratore non risponde: riprova.",true);schedule()}},7000)};
  schedule();
  try{await db.set(AR()+'/calls/'+me.team,{sid:me.sid,ids,n})}catch(e){clearTimeout(pendingCall.t);pendingCall=null;toast('Invio non riuscito: '+e.message,true);schedule()}
}
async function extractPack(){
  await exclusive(async()=>{
    if(st.phase!=='running'||st.pack)return;
    // "Ruolo casuale": il sistema sceglie a sorte tra i ruoli ancora estraibili, provando gli altri se uno non è utilizzabile
    let cand=[packRole];
    if(cfg.mode==='classic'&&packRole==='rnd'){
      cand=L.packRoles(cfg,D);
      for(let i=cand.length-1;i>0;i--){const j=rnd(i+1);[cand[i],cand[j]]=[cand[j],cand[i]]}
    }
    let ns=null,used='';
    for(const r of cand){ns=L.extractPack(cfg,st,D,db.now(),r,rnd);if(ns){used=r;break}}
    if(!ns){toast('Nessuna squadra può scegliere da questo pacchetto: cambia ruolo o termina l\'asta.',true);return}
    await writeState(ns);
    if(packRole==='rnd'&&used)toast('Estratto un pacchetto di '+L.RNAME[used].toLowerCase()+'.');
  });
}
async function startAsta(){
  if(!isAdmin)return;
  const miss=cfg.order.filter(t=>!teams[t]||!isOn(t));
  if(miss.length&&!confirm('Non tutte le squadre sono collegate ('+miss.map(tn).join(', ')+'). Avviare comunque?'))return;
  await exclusive(async()=>{
    const last=D.list.reduce((m,k)=>Math.max(m,k.s||0),0);
    await writeState(L.startState(cfg,D,db.now(),last));
  });
}
async function togglePause(){
  await exclusive(async()=>{
    if(st.phase==='running')await writeState(L.pause(st,db.now()));
    else if(st.phase==='paused')await writeState(L.resume(cfg,st,players,picks,db.now()));
  });
}
async function passTurn(){
  if(!confirm('Passare il turno a '+tn(st.cur)+'? Potrà chiamare nel giro successivo.'))return;
  await exclusive(async()=>{if(st.phase==='running'&&st.cur>=0)await writeState(L.passTurn(cfg,st,players,picks,db.now()))});
}
async function endAsta(){
  if(!confirm("Terminare l'asta? Le rose restano come sono."))return;
  await exclusive(async()=>writeState({...st,v:st.v+1,phase:'done',cur:-1,deadline:0,remain:0,pack:null}));
}
async function undo(key){
  if(!isAdmin)return;const k=picks[key];if(!k)return;
  if(!confirm('Annullare l\'acquisto di '+k.ids.map(i=>D.byId.get(i)?.n).join(' + ')+' ('+tn(k.t)+')?'))return;
  await exclusive(async()=>{
    const r=L.undoPick(cfg,st,players,picks,key);if(!r)return;
    await writeState(r.state,{['picks/'+key]:null});
    toast('Acquisto annullato: asta in pausa, premi Riprendi.');
  });
}
async function deleteAsta(){
  if(!isAdmin)return;
  const n=D?D.list.length:0;
  if(!confirm('Eliminare definitivamente l\'asta "'+cfg.name+'"?\n\nVengono cancellati configurazione, listone, rose ('+n+' acquisti), storico e sessioni dei partecipanti. L\'operazione non si può annullare.\n\nIl sorteggio resta e potrai creare una nuova asta da lì.'))return;
  await exclusive(async()=>{
    deleting=true;
    try{await db.remove(AR())}
    catch(e){deleting=false;toast('Eliminazione non riuscita: '+e.message+'. Le regole Firebase aggiornate sono state pubblicate?',true);return}
    dead=true;clearInterval(tickT);
    location.href='index.html#/gestisci/'+id;
  });
}
function exportCsv(){
  const name=(cfg.name||'asta').replace(/[^\p{L}\p{N} ._-]/gu,'').trim()||'asta';
  const a=el('a',{href:URL.createObjectURL(new Blob([L.buildCsv(cfg,D)],{type:'text/csv;charset=utf-8'})),download:'Asta '+name+'.csv'});
  document.body.append(a);a.click();a.remove();
}
async function importSituation(file){
  const m=$('impMsg');m.textContent='';
  const res=L.parseSituation(await file.text(),cfg,players);
  if(res.errors.length){m.className='hint err';m.textContent='✗ '+res.errors.slice(0,4).join(' · ')+(res.errors.length>4?' …':'');return}
  if(D.list.length&&!confirm('Sostituire la situazione già caricata ('+D.list.length+' acquisti)?'))return;
  if(!confirm('Caricare '+res.picks.length+' acquisti come situazione di partenza?'))return;
  await db.set(AR()+'/picks',L.importPicks(cfg,res.picks,db.now()));
  m.className='hint';m.textContent='✓ Caricati '+res.picks.length+' acquisti.'+(res.warnings.length?' '+res.warnings.length+' avvisi.':'');
}

/* ================= Eventi ================= */
function bindUi(){
  $('sessBtn').onclick=async()=>{try{await navigator.clipboard.writeText(me.sid);toast('ID sessione copiato.')}catch(e){toast('ID sessione: '+me.sid)}};
  $('logout').onclick=()=>{if(!me)return;const s=me.sid;localStorage.removeItem(LS());me=null;changed();toast('Sei uscito. Per rientrare usa l\'ID sessione: '+s)};
  $('shCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('shLink').value);toast('Link copiato.')}catch(e){$('shLink').select()}};
  $('sidBtn').onclick=joinWithSid;$('sidIn').onkeydown=e=>{if(e.key==='Enter')joinWithSid()};
  $('btnStart').onclick=startAsta;
  $('btnImport').onclick=()=>$('impFile').click();
  $('impFile').onchange=async()=>{const f=$('impFile').files[0];$('impFile').value='';if(f)await importSituation(f)};
  $('btnExport0').onclick=exportCsv;$('bExport').onclick=exportCsv;
  $('btnDel').onclick=deleteAsta;$('bDel').onclick=deleteAsta;
  $('bPause').onclick=togglePause;$('bPass').onclick=passTurn;$('bEnd').onclick=endAsta;
  let qt=null;$('q').oninput=()=>{clearTimeout(qt);qt=setTimeout(()=>{qtxt=$('q').value;showMax=60;renderCall()},120)};
  document.querySelectorAll('.tabbar [data-t]').forEach(b=>b.onclick=()=>{
    $('vRun').dataset.tab=b.dataset.t;
    document.querySelectorAll('.tabbar [data-t]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  });
}
