import {firebaseConfig} from './firebase-config.js';
import * as L from './asta-logic.js';

/* ================= Utilità ================= */
const $=id=>document.getElementById(id);
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);
  for(const [k,v] of Object.entries(props)){
    if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e[k]=v;
    else if(v!==false&&v!=null)e.setAttribute(k,v===true?'':v)}
  kids.flat().forEach(c=>c!=null&&c!==false&&e.append(c.nodeType?c:document.createTextNode(c)));return e};
const guestStored=()=>{try{return (localStorage.getItem('astaGuestName')||'').trim().slice(0,24)}catch(e){return ''}};
const rnd=m=>crypto.getRandomValues(new Uint32Array(1))[0]%m;
const rndf=()=>rnd(1e9)/1e9;
const clean=o=>JSON.parse(JSON.stringify(o));
const ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rid=n=>Array.from({length:n},()=>ALPHA[rnd(ALPHA.length)]).join('');
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const fmtT=ms=>{const s=Math.ceil(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const view=v=>{document.body.dataset.v=v};
const msg=(t,back)=>{$('msgText').textContent=t;$('msgBack').hidden=!back;view('msg')};
let toastT=null;
function toast(t,bad){const e=$('toast');e.textContent=t;e.classList.toggle('bad',!!bad);e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),bad?4200:2600)}
/* Conferma con doppio click (i popup del browser non funzionano dentro le app): il primo click arma il pulsante, il secondo entro 4 s esegue */
let armC=null;
const isArmC=k=>!!armC&&armC.k===k&&Date.now()-armC.ts<4000;
function dbl(key,msg,fn){
  return ev=>{
    const b=ev&&ev.currentTarget;
    if(isArmC(key)){armC=null;if(b){b.classList.remove('armed');if(b._t0!=null){b.textContent=b._t0;b._t0=null}}fn();return}
    armC={k:key,ts:Date.now()};
    if(b){b.classList.add('armed');if(b.textContent.trim()&&b._t0==null){b._t0=b.textContent;b.textContent='Conferma?'}
      setTimeout(()=>{if(b.isConnected&&b.classList.contains('armed')&&!isArmC(key)){b.classList.remove('armed');if(b._t0!=null){b.textContent=b._t0;b._t0=null}}},4100)}
    toast((msg?msg+' ':'')+'Clicca di nuovo per confermare.');
  };
}
let queue=Promise.resolve();
const exclusive=fn=>{queue=queue.then(fn).catch(e=>{console.error(e);toast('Errore: '+(e.message||e),true)});return queue};

/* ---- Icone ---- */
const ICONS={
  link:'<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  play:'<path d="M7 5l12 7-12 7z"/>',
  skip:'<path d="M5 5l10 7-10 7z"/><path d="M19 5v14"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  sliders:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  close:'<path d="M6 6l12 12M18 6L6 18"/>',
  download:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload:'<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  reset:'<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4.5h4.5"/>',
  bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
  bellOff:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4M4 4l16 16"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'
};
function setIco(b,name,title){
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[name]+'</svg>';
  if(title){b.title=title;b.setAttribute('aria-label',title)}
}
const initIcons=()=>document.querySelectorAll('[data-ico]').forEach(b=>setIco(b,b.dataset.ico));

/* ---- Stemma squadra: logo in logos/<campionato>/<squadra>.png se esiste, altrimenti sigla colorata ---- */
const slug=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const LOGO_DIR={'Serie A':'serie-a','Premier League':'premier-league','Bundesliga':'bundesliga','Liga':'laliga','Ligue 1':'ligue-1'};
// nome della squadra nel listone -> nome del file (quando differisce)
const LOGO_ALIAS={'milan':'ac-milan','fiorentina':'acf-fiorentina','roma':'as-roma','como':'como-1907',
  'eintracht':'eintracht-francoforte','lipsia':'rb-leipzig','stoccarda':'stuttgart','colonia':'koln','magonza':'mainz-05','friburgo':'freiburg','amburgo':'hamburger-sv',
  'hoffenheim':['hoffenheim','hoffenheimer'],'paderborn':'paderborn-07','schalke':'schalke-04','mainz':'mainz-05','bayern-monaco':'bayern-monaco','bayern-munich':'bayern-monaco',
  'athletic-bilbao':'athletic-club','barcellona':'barcelona','betis':'real-betis','siviglia':'sevilla','valencia':'valencia',
  'olympique-marsiglia':'marseille','marsiglia':'marseille','paris-saint-germain':'psg','racing-strasburgo':'strasbourg','strasburgo':'strasbourg','lione':'lyon','olympique-lione':'lyon',
  'newcastle':'newcastle-united','tottenham':'tottenham-hotspur','leeds':'leeds-united','nottingham':'nottingham-forest','ipswich':'ipswich-town','hull':'hull-city','coventry':'coventry-city'};
const logoBad=new Set();
function logoCands(name,lg){
  const s=slug(name),names=[].concat(LOGO_ALIAS[s]||[],s);
  const dir=LOGO_DIR[lg]||(cfg&&cfg.league==='seriea'?'serie-a':'');
  const out=[];names.forEach(n=>{if(dir)out.push('logos/'+dir+'/'+n+'.png');out.push('logos/'+n+'.png')});
  return[...new Set(out)];
}
function crest(name,size,lg){
  const nm=String(name||'').trim(),words=nm.replace(/[^\p{L}\p{N} ]/gu,'').split(/\s+/).filter(Boolean);
  const ini=(words.length>1?words.slice(0,3).map(w=>w[0]).join(''):(words[0]||'?').slice(0,3)).toUpperCase();
  let h=0;for(const ch of nm)h=(h*31+ch.charCodeAt(0))%360;
  const c=el('span',{class:'crest'+(size?' '+size:''),style:'--h:'+h,title:nm},el('i',{text:ini}));
  const cands=slug(nm)?logoCands(nm,lg):[];let i=0;
  if(cands.some(u=>!logoBad.has(u))){
    const im=el('img',{alt:'',loading:'lazy'});
    const next=()=>{while(i<cands.length&&logoBad.has(cands[i]))i++;if(i>=cands.length){im.remove();return}im.src=cands[i]};
    im.onerror=()=>{logoBad.add(cands[i]);i++;next()};next();c.append(im);
  }
  return c;
}

/* ================= Database + accesso Google ================= */
// App Firebase dedicata ("asta"): l'accesso Google qui non tocca la sessione anonima del sorteggio.
async function makeDb(){
  const B='https://www.gstatic.com/firebasejs/10.12.2/';
  const [A,Au,D]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-database.js')]);
  const app=A.initializeApp(firebaseConfig,'asta'),auth=Au.getAuth(app),db=D.getDatabase(app);
  try{await Au.getRedirectResult(auth)}catch(e){console.warn('redirect',e)}
  await auth.authStateReady();
  const r=p=>D.ref(db,p);let offset=0;
  D.onValue(D.ref(db,'.info/serverTimeOffset'),s=>{offset=s.val()||0});
  const api={uid:'',user:null,now:()=>Date.now()+offset,
    get:async p=>(await D.get(r(p))).val(),
    on:(p,cb)=>D.onValue(r(p),s=>cb(s.val())),
    set:(p,v)=>D.set(r(p),clean(v)),update:(p,o)=>D.update(r(p),o),remove:p=>D.remove(r(p)),
    claim:async(p,v)=>(await D.runTransaction(r(p),cur=>cur===null?v:undefined)).committed,
    join:p=>{const me=D.push(r(p));
      const u=D.onValue(D.ref(db,'.info/connected'),s=>{if(s.val()){D.onDisconnect(me).remove().catch(()=>{});D.set(me,true).catch(()=>{})}});
      return()=>{u();D.remove(me).catch(()=>{})}}};
  const setUser=u=>{api.uid=u?u.uid:'';api.anon=!!(u&&u.isAnonymous);api.user=u?{name:u.isAnonymous?(guestStored()||'Ospite'):(u.displayName||u.email||'Utente'),photo:u.photoURL||'',email:u.email||''}:null};
  setUser(auth.currentUser);
  api.login=async()=>{
    const pr=new Au.GoogleAuthProvider();pr.setCustomParameters({prompt:'select_account'});
    try{setUser((await Au.signInWithPopup(auth,pr)).user)}
    catch(e){
      if(['auth/popup-blocked','auth/operation-not-supported-in-this-environment'].includes(e.code)){await Au.signInWithRedirect(auth,pr);return}
      throw e;
    }
  };
  api.guest=async()=>{setUser((await Au.signInAnonymously(auth)).user)};
  api.guestDrop=async()=>{try{await auth.currentUser.delete()}catch(e){try{await Au.signOut(auth)}catch(_){}}setUser(null)};  // ospite creato per un codice non valido: si elimina
  api.logout=()=>Au.signOut(auth);
  return api;
}

/* ================= Stato ================= */
let plvSeen=0,db=null,id='',cfg=null,players=[],st=null,picks={},teams={},online={},replies={},D=null,isSuper=false;
let onlineLoaded=false,connOff=0,admOffSince=0,admShown=false,offSince={},offShown={},alertT=0,wl=null,wlWarned=false,wlNext=0,leaveAdm=null,lastTurnKey='',turnInit=false,titleT=null,notifOn=(()=>{try{return localStorage.getItem('astaNotif')!=='0'}catch(e){return true}})(),
  ext={},me=null,isAdmin=false,leaveP=null,joinedTeam=-1,pendingCall=null,armed=null,raf=false,dead=false,deleting=false,tickT=null;
let lastPackNo=null,revealNo=0,revealAt=0,lastPickS=null,fxT=null,autoKey=-1,autoKey2=-1,fq='',fRoleF='',fSort='fvm',fMax=40,mtTeam=null,qtxt='',roleF='',showMax=60,packRole='rnd',lastBeep='',lastEnd='',expKey='',callsInit=false,procN={};
const roseOpen=new Set();let roseInit=false;
const AR=()=>'auctions/'+id,UA=()=>'users/'+db.uid+'/aste/';
const tn=t=>((((teams[t]&&teams[t].label)||cfg.names[t])||'')+'').trim()||('Squadra '+(t+1));
const isOn=t=>!!online&&!!online[t]&&Object.keys(online[t]).length>0;
const descr=c=>[c.mode==='mantra'?'Mantra':'Classic',c.kind==='pack'?'PackDraft':'Draft',c.league==='euro'?'Euroleghe':'Serie A',c.n+' squadre'].join(' · ');
const fvName=()=>cfg.mode==='mantra'?'FVM M':'FVM';
const fvOf=p=>L.fvmOf(p,cfg.mode);
const PH={lobby:'In attesa',running:'In corso',paused:'In pausa',done:'Conclusa'};
const fmtDate=ts=>ts?new Date(ts).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'}):'—';

/* ================= Avvio ================= */
(async()=>{
  view('msg');initIcons();
  if(!firebaseConfig){msg("Per l'asta serve Firebase: configura firebase-config.js come per il sorteggio.");return}
  try{db=await makeDb()}catch(e){console.error(e);msg('Connessione a Firebase non riuscita: '+e.message);return}
  addEventListener('hashchange',()=>location.reload());
  bindStatic();
  if(!db.uid){showLogin();return}
  renderUser();
  if(db.anon&&/^#\/(nuova|admin)/.test(location.hash)){showLogin('Per creare e gestire le aste serve l\'accesso con account Google. Come ospite puoi solo partecipare alle aste aprendo il loro link.');return}
  try{isSuper=(await db.get('admins/'+db.uid))===true}catch(e){isSuper=false}
  await route();
})();

function showLogin(note){
  $('aName').textContent='Asta';$('aSub').textContent='';
  $('loginNote').textContent=note||'';
  const code=(location.hash.match(/^#\/([A-Za-z0-9]{4,})$/)||[])[1];
  const adm=/^(nuova|admin)$/i.test(code||'');
  $('guestBox').hidden=adm;$('guestLink').hidden=!code;$('guestCode').hidden=!!code;
  $('loginWarn').hidden=!/FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\/|MicroMessenger|; wv\)/i.test(navigator.userAgent);
  view('login');
}
$('uEdit').onclick=()=>{guestPopOpen=!guestPopOpen;$('guestPop').dataset.k='';guestPopRender()};
function renderUser(){
  $('userBox').hidden=false;$('uName').textContent=db.user.name;$('logout').hidden=!!db.anon;$('uEdit').hidden=!db.anon;$('uName').dataset.tip=db.anon?'':(db.user.email||'');document.body.classList.toggle('guest',!!db.anon);
  const av=$('uAv');av.textContent='';
  if(db.user.photo)av.append(el('img',{src:db.user.photo,alt:'',referrerpolicy:'no-referrer'}));else av.textContent=(db.user.name||'?').trim().charAt(0).toUpperCase();
}
async function route(){
  {const rb=$('recBox');if(rb){rb.hidden=true;rb.dataset.k=''}}
  const parts=location.hash.replace(/^#\/?/,'').split('/').filter(Boolean);
  if(!parts.length)return home();
  if(parts[0]==='nuova')return setupCfg(parts[1]||'');
  if(parts[0]==='admin')return isSuper?adminView():msg('Sezione riservata agli amministratori del sito.',true);
  id=parts[0].toUpperCase();
  let c=null;
  try{c=await db.get(AR()+'/cfg')}catch(e){console.error(e);msg("Impossibile aprire l'asta: "+e.message+'. Controlla le regole Firebase.',true);return}
  if(!c){msg("Asta non trovata: controlla il link o il codice, oppure l'asta è stata eliminata.",true);return}
  cfg=L.normCfg(c);await enter();
}

/* ================= Le mie aste ================= */
async function home(){
  $('aName').textContent='Le mie aste';$('aSub').textContent=db.anon?'Ospite · solo su questo browser':db.user.name;
  $('superBox').hidden=!isSuper;view('home');
  const box=$('myList');box.textContent='';box.append(el('div',{class:'empty',text:'Caricamento…'}));
  let mine={};
  try{mine=(await db.get(UA().slice(0,-1)))||{}}catch(e){box.textContent='';box.append(el('div',{class:'empty',text:'Impossibile leggere le tue aste: '+e.message+'. Controlla le regole Firebase.'}));return}
  const rows=await Promise.all(Object.keys(mine).map(async i=>{
    try{const [c,s,t]=await Promise.all([db.get('auctions/'+i+'/cfg'),db.get('auctions/'+i+'/state'),db.get('auctions/'+i+'/teams')]);return{i,c,s,t,e:mine[i]}}
    catch(e){return{i,err:1,e:mine[i]}}}));
  rows.filter(r=>!r.c&&!r.err).forEach(r=>db.remove(UA()+r.i).catch(()=>{}));
  const ok=rows.filter(r=>r.c).sort((a,b)=>(b.e&&b.e.ts||0)-(a.e&&a.e.ts||0));
  box.textContent='';
  if(!ok.length)box.append(el('div',{class:'empty',text:db.anon?"Non hai ancora partecipato ad aste con questo browser: apri il link che ti ha mandato l'admin.":"Non hai ancora aste. Creane una, oppure apri il link che ti ha mandato l'admin."}));
  ok.forEach(r=>{
    const c=L.normCfg(r.c),mt=Object.entries(r.t||{}).find(([,v])=>v&&v.uid===db.uid);
    const chips=[];
    if(c.owner===db.uid)chips.push(el('i',{class:'chip ok',text:'Admin'}));
    if(mt)chips.push(el('i',{class:'chip',text:((c.names[Number(mt[0])]||'').trim()||'Squadra '+(Number(mt[0])+1))}));
    chips.push(el('i',{class:'chip wip',text:PH[(r.s&&r.s.phase)||'lobby']||''}));
    box.append(el('a',{class:'pick',href:'#/'+r.i},el('div',{class:'ph'},el('b',{text:c.name}),el('div',{class:'chips-r'},chips)),el('span',{text:descr(c)})));
  });
}

/* ================= Listoni predefiniti ================= */
const defaults={};
async function loadDefault(lg){
  let o=null;try{o=await db.get('listoni/'+lg)}catch(e){console.warn(e)}
  if(o&&o.players)return{players:L.unpackPlayers(o.players),ts:o.ts||0,src:'admin'};
  const r=await fetch('listoni/'+lg+'.json',{cache:'no-cache'});
  if(!r.ok)throw new Error('listone predefinito non disponibile');
  const j=await r.json();return{players:L.unpackPlayers(j.players),ts:j.ts||0,src:'sito'};
}
const roleCounts=pl=>{const c={P:0,D:0,C:0,A:0};pl.forEach(p=>c[p.r]++);return c};
const countsTxt=pl=>{const c=roleCounts(pl);return pl.length+' giocatori (P '+c.P+' · D '+c.D+' · C '+c.C+' · A '+c.A+')'};

const LG=[['seriea','Serie A'],['euro','Euroleghe']];
async function adminView(){
  $('aName').textContent='Listoni predefiniti';$('aSub').textContent='Amministratore';view('admin');
  const box=$('lgBoxes');box.textContent='';
  for(const [lg,label] of LG){const p=el('div',{class:'panel lgbox'});box.append(p);await renderLg(p,lg,label)}
}
async function renderLg(p,lg,label){
  p.textContent='';p.append(el('h2',{text:label}));
  const info=el('div',{class:'info'},'Caricamento…');p.append(info);
  let cur=null;delete defaults[lg];
  try{cur=await loadDefault(lg)}catch(e){}
  info.textContent='';
  if(cur){
    info.append(el('div',{class:'ok',text:'✓ Attuale: '+countsTxt(cur.players)}),
      el('div',{text:'Aggiornato il '+fmtDate(cur.ts)+' · '+(cur.src==='admin'?'caricato da un amministratore':'listone iniziale del sito')}));
  }else info.append(el('div',{class:'err',text:'✗ Nessun listone disponibile.'}));
  const file=el('input',{type:'file',accept:'.xlsx,.xls,.csv','aria-label':'Nuovo listone '+label});
  const fi=el('div',{class:'info'}),save=el('button',{class:'btn go',type:'button',text:'Salva come listone predefinito',disabled:true});
  const reset=el('button',{class:'btn red',type:'button',text:'Ripristina il listone iniziale',hidden:!(cur&&cur.src==='admin')});
  let res=null;
  file.onchange=async()=>{
    res=null;save.disabled=true;fi.textContent='';const f=file.files[0];if(!f)return;
    fi.textContent='Lettura in corso…';
    try{res=await readListoneFile(f)}catch(e){res={players:[],errors:['Impossibile leggere il file: '+e.message],warnings:[]}}
    showListoneInfo(fi,res,lg);
    save.disabled=!!res.errors.length||!res.players.length||(lg==='euro'&&!res.hasNation);
  };
  save.onclick=dbl('lgsave'+lg,'Sostituire il listone predefinito '+label+' con questo file?',async()=>{
    if(!res)return;
    save.disabled=true;
    try{
      await db.set('listoni/'+lg,{ts:db.now(),n:res.players.length,by:db.user.email,hasNation:!!res.hasNation,players:L.packPlayers(res.players)});
      toast('Listone '+label+' aggiornato.');await renderLg(p,lg,label);
    }catch(e){save.disabled=false;toast('Salvataggio non riuscito: '+e.message+'. Sei nell\'elenco admins e hai pubblicato le regole?',true)}
  });
  reset.onclick=dbl('lgreset'+lg,'Tornare al listone iniziale incluso nel sito per '+label+'?',async()=>{
    try{await db.remove('listoni/'+lg);toast('Ripristinato il listone iniziale.');await renderLg(p,lg,label)}catch(e){toast('Operazione non riuscita: '+e.message,true)}
  });
  p.append(el('p',{class:'hint',text:'Nuovo listone: file Excel (.xlsx) o CSV con colonne Id, R, RM, Nome, Squadra, FVM, FVM M'+(lg==='euro'?', Nazione':'')+'. Facoltative: Pv (presenze, usate dai tagli automatici) e Coppia (blocchi porta).'}),
    file,fi,el('div',{class:'actions'},save,reset));
}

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
    add('ok','✓ '+countsTxt(res.players));
    if(res.hasNation)add('ok','✓ Colonna Nazione presente');
    if(res.pairs)add('ok','✓ '+res.pairs+' coppie di portieri (blocchi porta)');
    if(league==='euro'&&!res.hasNation)add('err','✗ Per le Euroleghe serve la colonna Nazione.');
    if(league==='seriea'&&res.hasNation)add('warn','! Il file ha la colonna Nazione: sembra un listone Euroleghe.');
  }
  res.warnings.forEach(w=>add('warn','! '+w));
}
const rulesHtml=p=>`
<div class="grid3 only-draft">
  <label>Tempo di chiamata (secondi)<input id="${p}Call" type="number" min="5" max="600" value="30"></label>
  <label>Allo scadere del tempo<select id="${p}Tmo"><option value="none">Nessuna azione (si attende)</option><option value="assign">Assegna un giocatore a caso</option><option value="pass">Salta il turno</option></select></label>
  <p class="hint">«Assegna»: viene scelto a caso uno dei primi 20 giocatori liberi per FVM e si passa al successivo. «Salta il turno»: nessun giocatore assegnato, tocca alla squadra successiva e la squadra potrà chiamare nel giro dopo.</p>
</div>
<div class="grid3 only-pack">
  <label>Tempo primo giro (s)<input id="${p}First" type="number" min="5" max="600" value="25"></label>
  <label>Tempo giri successivi (s)<input id="${p}Next" type="number" min="5" max="600" value="15"></label>
  <label>Giocatori per pacchetto<input id="${p}Size" type="number" min="2" max="60" value="8"></label>
  <label title="1 = pacchetti con FVM vicini. Più alto = pacchetti più variegati (finestra di estrazione V volte più ampia)">Varianza pacchetti (V)<input id="${p}Var" type="number" min="1" max="10" value="1"></label>
  <label class="chk only-mantra" title="Nel Mantra il pacchetto dei giocatori di movimento viene pescato prima di tutto da un solo ruolo classic (D, C o A)"><input type="checkbox" id="${p}Uni"> Pacchetti uniformi per ruolo classic</label>
  <p class="hint">Alla scadenza viene assegnato il giocatore con FVM più alto del pacchetto. Minimo: numero di partecipanti. Il valore proposto fa sì che ogni giocatore del listone venga estratto almeno una volta.</p>
</div>
<div class="only-pack"><p class="hint warn" id="${p}PackWarn" hidden></p></div>
<div class="grid3">
  <label>Blocca l'ordine iniziale<select id="${p}Lock"><option value="0">No: ordine ricalcolato ogni giro</option><option value="1">Sì: sempre l'ordine iniziale</option></select></label>
  <p class="hint">Per le aste di riparazione: con "Sì" l'ordine di chiamata resta quello iniziale anche dopo il primo giro. Con "No" viene ricalcolato per FVM totale crescente.</p>
</div>
<div class="only-classic">
  <p class="hint">Giocatori da acquistare per ruolo</p>
  <div class="grid4">
    <label>P<input id="${p}qP" type="number" min="0" max="10" value="3"></label>
    <label>D<input id="${p}qD" type="number" min="0" max="20" value="8"></label>
    <label>C<input id="${p}qC" type="number" min="0" max="20" value="8"></label>
    <label>A<input id="${p}qA" type="number" min="0" max="20" value="6"></label>
  </div>
</div>
<div class="only-mantra">
  <p class="hint">Portieri e giocatori di movimento in rosa (minimo – massimo)</p>
  <div class="grid4"><label>Portieri minimo<input id="${p}GkMin" type="number" min="0" max="10" value="3"></label>
    <label>Portieri massimo<input id="${p}GkMax" type="number" min="0" max="20" value="3"></label>
    <label>Movimento minimo<input id="${p}MvMin" type="number" min="0" max="60" value="30"></label>
    <label>Movimento massimo<input id="${p}MvMax" type="number" min="0" max="60" value="30"></label></div>
  <p class="hint">Il <b>minimo</b> è il numero da raggiungere per completare la rosa (e dimensiona il listone nei tagli automatici); il <b>massimo</b> è il blocco: oltre quel numero non si possono più acquistare giocatori di quel tipo. Con minimo = massimo la rosa ha esattamente quei giocatori.</p>
</div>`;
function readRules(p){
  return{callSecs:getNum(p+'Call',30),tmo:$(p+'Tmo').value,skip:$(p+'Tmo').value==='assign',packFirst:getNum(p+'First',25),packNext:getNum(p+'Next',15),packSize:getNum(p+'Size',8),packUniform:!!$(p+'Uni').checked,packVar:Math.max(1,Math.min(10,Math.round(getNum(p+'Var',1))||1)),
    quota:{P:getNum(p+'qP',3),D:getNum(p+'qD',8),C:getNum(p+'qC',8),A:getNum(p+'qA',6)},minTot:getNum(p+'GkMin',3)+getNum(p+'MvMin',30),maxTot:getNum(p+'GkMax',3)+getNum(p+'MvMax',30),gkMin:getNum(p+'GkMin',3),gkMax:getNum(p+'GkMax',3),mvMin:getNum(p+'MvMin',30),mvMax:getNum(p+'MvMax',30),lockOrder:$(p+'Lock').value==='1'};
}
function fillRules(p,c){
  $(p+'Call').value=c.callSecs;$(p+'Tmo').value=c.tmo||(c.skip?'assign':'none');$(p+'First').value=c.packFirst;$(p+'Next').value=c.packNext;$(p+'Size').value=c.packSize;$(p+'Var').value=c.packVar||1;$(p+'Uni').checked=!!c.packUniform;
  L.ROLES.forEach(r=>$(p+'q'+r).value=c.quota[r]);$(p+'GkMin').value=c.gkMin==null?3:c.gkMin;$(p+'MvMin').value=c.mvMin!=null?c.mvMin:Math.max(0,c.minTot-(c.gkMin==null?3:c.gkMin));$(p+'MvMax').value=c.mvMax!=null?c.mvMax:Math.max(0,c.maxTot-(c.gkMin==null?3:c.gkMin));$(p+'GkMax').value=c.gkMax==null||c.gkMax>=c.maxTot?Math.max(c.gkMin||0,4):c.gkMax;$(p+'Lock').value=c.lockOrder?'1':'0';
}
// Controlla coerenza delle regole con il listone (e, a asta avviata, con le rose già formate)
function checkRules(c,pl,ro){
  const n=c.n;
  for(const k of ['callSecs','packFirst','packNext'])if(!(c[k]>=5&&c[k]<=600))return 'I tempi devono essere tra 5 e 600 secondi.';
  if(c.kind==='pack'&&!(c.packSize>=n))return 'Il pacchetto deve avere almeno '+n+' giocatori (uno per squadra).';
  if(c.mode==='classic'){
    if(L.ROLES.reduce((s,r)=>s+c.quota[r],0)<1)return 'Indica quanti giocatori acquistare per ruolo.';
    for(const r of L.ROLES){
      const need=c.quota[r]*n,have=pl.filter(p=>p.r===r).length;
      if(need>have)return 'Nel listone ci sono solo '+have+' giocatori di ruolo '+r+' ma ne servono '+need+'.';
      if(ro){const mx=Math.max(0,...ro.map(x=>x.filter(p=>p.r===r).length));if(c.quota[r]<mx)return 'Una squadra ha già '+mx+' giocatori di ruolo '+r+': la quota non può scendere sotto.'}
    }
  }else{
    if(!(c.gkMin>=0)||c.gkMax<c.gkMin)return 'Controlla minimo e massimo portieri (il massimo non può essere sotto il minimo).';
    if(!(c.mvMin>=0)||c.mvMax<c.mvMin)return 'Controlla minimo e massimo giocatori di movimento (il massimo non può essere sotto il minimo).';
    if(c.gkMax+c.mvMax<1)return 'Indica quanti giocatori acquistare.';
    if(ro){
      const mg=Math.max(0,...ro.map(x=>x.filter(p=>p.r==='P').length));if(c.gkMax<mg)return 'Una squadra ha già '+mg+' portieri: il massimo non può scendere sotto.';
      const mm=Math.max(0,...ro.map(x=>x.filter(p=>p.r!=='P').length));if(c.mvMax<mm)return 'Una squadra ha già '+mm+' giocatori di movimento: il massimo non può scendere sotto.';
    }
    const gp=pl.filter(p=>p.r==='P').length,mp=pl.length-gp;
    if(c.gkMin*n>gp)return 'Nel listone ci sono solo '+gp+' portieri ma ne servono '+c.gkMin*n+'.';
    if(c.mvMin*n>mp)return 'Nel listone ci sono solo '+mp+' giocatori di movimento ma ne servono '+c.mvMin*n+'.';
  }
  return '';
}
// Tagli automatici dei portieri: percentuale / solo titolari / titolari + N riserve (con coppie facoltative)
function gkBoxInit(box,p){
  box.className='gkbox';
  box.innerHTML='<label class="inl"><span>Portieri</span><select id="'+p+'GkMode" aria-label="Tagli dei portieri"><option value="pct">Come gli altri ruoli (percentuale)</option><option value="starters">Solo titolari: 1 per squadra reale</option><option value="plus">Titolari + N riserve</option></select></label>'+
    '<label class="inl" id="'+p+'GkNW" hidden><span>Riserve (N)</span><input id="'+p+'GkN" type="number" min="0" value="5" aria-label="Numero di riserve"></label>'+
    '<label class="chk" id="'+p+'GkPW" hidden><input type="checkbox" id="'+p+'GkPair"> Abbina le riserve ai titolari (coppie)</label>'+
    '<p class="hint" id="'+p+'GkHint"></p>';
}
const readGk=p=>{const m=$(p+'GkMode');return m?{gk:m.value,n:Math.max(0,parseInt($(p+'GkN').value,10)||0),pair:$(p+'GkPair').checked}:null};
function gkSync(p,pl,kind){
  const mo=$(p+'GkMode');if(!mo)return;
  const m=mo.value,teams=pl?L.gkTeams(pl):0;
  $(p+'GkNW').hidden=m!=='plus';$(p+'GkPW').hidden=!(m==='plus'&&kind==='pack');
  const nI=$(p+'GkN');if(teams){nI.max=teams;if(+nI.value>teams)nI.value=teams}
  $(p+'GkHint').textContent=m==='pct'?'':(teams?'Squadre reali nel listone: '+teams+'. Titolare = il portiere con FVM (FVM M nel Mantra) più alto di ogni squadra'+
    (m==='plus'?'; riserva = il secondo portiere delle N squadre con la somma FVM dei portieri più alta (al massimo '+teams+').':'.')+
    (m==='plus'&&$(p+'GkPair').checked&&kind==='pack'?' Le coppie presenti nel file vengono sostituite da quelle titolare + riserva.':''):'');
}
// avviso (non bloccante) se con questo pacchetto non tutti i giocatori verranno estratti almeno una volta
function showPackWarn(box,chk){
  if(!box)return;
  if(!chk||!chk.warn.length){box.hidden=true;box.textContent='';return}
  box.hidden=false;
  box.textContent='⚠ Con questo numero di giocatori nel pacchetto non tutti i giocatori verranno estratti almeno una volta ('+
    chk.warn.map(w=>w.label+': servono pacchetti da '+w.need+' per '+w.units+' '+(w.units===w.players?'giocatori':'unità')).join(' · ')+
    '). Aumenta i giocatori nel pacchetto (consigliato: '+chk.suggested+') o riduci i giocatori nel listone.';
}
function trimReport(box,plan,note,opt){
  const wasOpen=!!(box.querySelector('details')||{}).open,oldXl=box.querySelector('.xl'),oldTop=oldXl?oldXl.scrollTop:0;
  box.textContent='';
  if(!plan){return}
  const t=el('table',{class:'trimtab'},el('tr',{},el('th',{text:'Ruolo'}),el('th',{class:'num',text:'Nel listone'}),el('th',{class:'num',text:'Da comprare'}),el('th',{class:'num',text:'Restano'})));
  for(const r of plan.rows)t.append(el('tr',{},el('td',{text:r.label}),el('td',{class:'num',text:r.have}),el('td',{class:'num',text:r.need==null?'':r.need}),el('td',{class:'num',text:r.keep})));
  box.append(t);
  if(plan.removed.length)box.append(el('div',{class:'ok',text:'✓ '+plan.removed.length+' giocatori esclusi, '+plan.kept.length+' nel listone.'+(note||'')}));
  if(plan.gk)box.append(el('div',{class:'hint',text:'Portieri: '+plan.gk.starters+' titolari'+(plan.gk.reserves?' + '+plan.gk.reserves+' riserve':'')+(plan.pairs?' ('+plan.pairs+' coppie titolare + riserva)':'')+'.'}));
  (plan.warn||[]).forEach(w=>box.append(el('div',{class:'hint warn',text:'⚠ '+w})));
  const cand=plan.cand||plan.removed;
  if(cand.length){
    const mt=plan.mode==='mantra',fv=p=>mt?p.fm:p.f,fl=mt?'FVM M':'FVM';
    const keep=(opt&&opt.keep)||new Set(),fin=new Set(plan.removed.map(p=>p.id));
    const forced=cand.filter(p=>!fin.has(p.id)).length;
    const d=el('details',{open:wasOpen||undefined},el('summary',{text:'Giocatori esclusi'+(forced?' · '+forced+' da tenere':'')+' — spunta "Tieni" per lasciarli nel listone'}),
      el('div',{class:'xl'},cand.slice().sort((a,b)=>fv(b)-fv(a)||b.g-a.g||a.n.localeCompare(b.n)).map(p=>{
        const kept=!fin.has(p.id);
        const cb=el('input',{type:'checkbox',checked:kept||undefined,disabled:(opt&&opt.onChange)?undefined:true,'aria-label':'Tieni '+p.n,
          onchange:()=>{const ids=[p.id];if(p.r==='P'&&p.p)cand.forEach(q=>{if(q.r==='P'&&q.p===p.p&&q.id!==p.id)ids.push(q.id)});ids.forEach(i=>cb.checked?keep.add(i):keep.delete(i));opt.onChange()}});
        return el('label',{class:'xr'+(kept?' kp':'')},cb,el('span',{text:' '+p.r+' · '+p.n+' ('+p.t+') · Pv '+p.g+' · '+fl+' '+fv(p)}))})));
    box.append(d);
    if(oldTop){const xl=d.querySelector('.xl');if(xl)xl.scrollTop=oldTop}
  }else box.append(el('div',{class:'hint',text:'Nessun giocatore da escludere con questi parametri.'}));
}
const trimKeep=new Set();
async function setupCfg(drawId){
  let dr=null,order=null;
  $('aName').textContent='Nuova asta';$('aSub').textContent=drawId?'Dal sorteggio':'';
  $('cRules').innerHTML=rulesHtml('c');
  if(drawId){
    try{dr=await db.get('draws/'+drawId)}catch(e){}
    if(!dr){msg('Sorteggio non trovato.',true);return}
    const result=Object.fromEntries(Object.entries(dr.result||{}).filter(([,v])=>v!=null));
    if(Object.keys(result).length<dr.n){msg('Il sorteggio non è ancora completo: estrai tutte le posizioni, poi torna qui con AVVIA ASTA.',true);return}
    order=Array.from({length:dr.n},(_,i)=>Number(result[i+1]));
  }
  const nI=$('cN'),namesBox=$('cNames');
  let ord=dr?order.slice():[];
  const curNames=()=>[...namesBox.querySelectorAll('input')].map((x,i)=>x.value.trim()||('Squadra '+(i+1)));
  const renderOrd=()=>{
    const ol=$('cOrder'),nm=curNames();ol.textContent='';
    ord.forEach((t,i)=>ol.append(el('li',{},el('b',{text:(i+1)+'°'}),el('span',{class:'nm',text:nm[t]}),
      el('button',{class:'ob',type:'button',text:'↑',disabled:i===0,title:'Sposta su '+nm[t],'aria-label':'Sposta su '+nm[t],onclick:()=>{[ord[i-1],ord[i]]=[ord[i],ord[i-1]];renderOrd()}}),
      el('button',{class:'ob',type:'button',text:'↓',disabled:i===ord.length-1,title:'Sposta giù '+nm[t],'aria-label':'Sposta giù '+nm[t],onclick:()=>{[ord[i+1],ord[i]]=[ord[i],ord[i+1]];renderOrd()}}))));
  };
  $('cShuffle').onclick=()=>{ord=shuffle(ord);renderOrd()};
  const buildNames=n=>{
    const old=[...namesBox.querySelectorAll('input')].map(i=>i.value);namesBox.textContent='';
    for(let i=0;i<n;i++)namesBox.append(el('input',{value:old[i]||(dr&&dr.names&&dr.names[i])||'',placeholder:'Squadra '+(i+1),maxlength:'24',readonly:!!dr,'aria-label':'Nome squadra '+(i+1)}));
    $('cSize').min=n;if(getNum('cSize',0)<n)$('cSize').value=n;
    if(ord.length!==n)ord=shuffle(Array.from({length:n},(_,i)=>i));
    renderOrd();
  };
  namesBox.addEventListener('input',renderOrd);
  if(dr){
    $('cfgTitle').textContent='Nuova asta dal sorteggio';$('cName').value=dr.name||'';$('cName').readOnly=true;
    nI.value=dr.n;nI.readOnly=true;
    dr.names=Array.from({length:dr.n},(_,i)=>((dr.names&&dr.names[i])||'').trim()||('Squadra '+(i+1)));
    buildNames(dr.n);
    $('cOrderH').textContent="Ordine di prima chiamata (dal sorteggio): puoi modificarlo con le frecce";$('cNamesH').textContent='Squadre (dal sorteggio)';
  }else{
    // mentre si scrive non si forza il minimo (altrimenti «1» diventa «2» e non si arriva a «10»): il controllo avviene all'uscita dal campo
    nI.oninput=()=>{let v=parseInt(nI.value,10);if(!(v>=2))return;if(v>20){v=20;nI.value=20}buildNames(v)};
    nI.onchange=()=>{const x=parseInt(nI.value,10),v=Math.max(2,Math.min(20,x||2));if(x!==v){nI.value=v;buildNames(v)}};
    buildNames(getNum('cN',8));
  }
  const f=$('cfgForm');
  const refreshDef=async()=>{
    const lg=$('cLeague').value,box=$('cDefInfo');box.textContent='Caricamento del listone predefinito…';
    if(!defaults[lg]){try{defaults[lg]=await loadDefault(lg)}catch(e){defaults[lg]={err:e.message}}}
    const d=defaults[lg];box.textContent='';
    if(d.err)box.append(el('div',{class:'err',text:'✗ Listone predefinito non disponibile: carica un file.'}));
    else box.append(el('div',{class:'ok',text:'✓ Listone predefinito '+(lg==='euro'?'Euroleghe':'Serie A')+': '+countsTxt(d.players)}),
      el('div',{class:'hint',text:'Aggiornato il '+fmtDate(d.ts)+(listone&&listone.players.length&&!listone.errors.length?' · verrà usato il file caricato qui sotto':'')}));
  };
  const curList=()=>{
    if(listone&&listone.players.length&&!listone.errors.length)return listone.players;
    const d=defaults[$('cLeague').value];return d&&!d.err?d.players:null;
  };
  const trimCfg=()=>({n:dr?dr.n:getNum('cN',8),mode:$('cMode').value,kind:$('cKind').value,...readRules('c')});
  const keepSet=new Set();let sizeManual=false;
  gkBoxInit($('cGkBox'),'c');
  const gkOpt=()=>$('cTrim').checked?readGk('c'):null;
  const refreshPack=()=>{
    const w=$('cPackWarn');w.hidden=true;
    if($('cKind').value!=='pack')return;
    const pl=curList();if(!pl)return;
    const base=trimCfg();let use=pl;
    if($('cTrim').checked&&getNum('cTrimPct',30)>=0)use=L.trimPlan(pl,base,getNum('cTrimPct',30),undefined,keepSet,gkOpt()).kept;
    const c=L.normCfg({...base});
    if(!sizeManual){const s=Math.max(2,Math.min(60,L.packCheck(c,use).suggested));$('cSize').value=s}
    showPackWarn(w,L.packCheck({...c,packSize:getNum('cSize',8)},use));
  };
  const refreshTrim=()=>{
    {const pl0=curList(),on=$('cTrim').checked;gkSync('c',pl0,$('cKind').value);['GkMode','GkN','GkPair'].forEach(k=>$('c'+k).disabled=!on)}
    refreshPack();
    const box=$('cTrimInfo'),pl=curList();$('cTrimPct').disabled=!$('cTrim').checked;
    if(!$('cTrim').checked||!pl){box.textContent='';return}
    trimReport(box,L.trimPlan(pl,trimCfg(),getNum('cTrimPct',30),undefined,keepSet,gkOpt()),'',{keep:keepSet,onChange:refreshTrim});
  };
  $('cGkBox').addEventListener('input',()=>{keepSet.clear();refreshTrim()});
  $('cTrim').onchange=refreshTrim;$('cTrimPct').oninput=refreshTrim;
  f.addEventListener('input',e=>{if(e.target.id==='cSize')sizeManual=true;if(e.target.closest('#cRules')||e.target.id==='cN')refreshTrim()});
  const sync=()=>{f.dataset.mode=$('cMode').value;f.dataset.kind=$('cKind').value;showListoneInfo($('cFileInfo'),listone,$('cLeague').value);refreshDef().then(refreshTrim)};
  ['cMode','cLeague'].forEach(i=>$(i).onchange=sync);
  $('cKind').onchange=()=>{$('cTrim').checked=$('cKind').value==='pack';sync()};
  $('cTrim').checked=$('cKind').value==='pack';listone=null;sync();
  $('cFile').onchange=async()=>{
    const file=$('cFile').files[0];listone=null;if(!file){sync();return}
    $('cFileInfo').textContent='Lettura in corso…';
    try{listone=await readListoneFile(file)}catch(e){listone={players:[],errors:['Impossibile leggere il file: '+e.message],warnings:[]}}
    sync();
  };
  let rose=null;
  const roseInfo=(txt,cls)=>{const b=$('cRoseInfo');b.textContent='';if(txt)b.append(el('div',{class:cls||'ok',text:txt}))};
  $('cRoseBtn').onclick=()=>$('cRose').click();
  $('cRoseDel').onclick=()=>{rose=null;$('cRoseDel').hidden=true;roseInfo('');if(!dr){nI.readOnly=false}};
  $('cRose').onchange=async()=>{
    const file=$('cRose').files[0];$('cRose').value='';if(!file)return;
    const text=await file.text(),r=L.roseTeams(text);
    if(!r.names.length){roseInfo('✗ Nessuna squadra trovata nel file.','err');return}
    if(r.names.length<2||r.names.length>20){roseInfo('✗ Le squadre nel file sono '+r.names.length+': devono essere tra 2 e 20.','err');return}
    rose={text,names:r.names,rows:r.rows};
    if(!dr){
      nI.value=r.names.length;buildNames(r.names.length);
      [...namesBox.querySelectorAll('input')].forEach((x,i)=>x.value=r.names[i]);renderOrd();refreshTrim();
    }
    $('cRoseDel').hidden=false;
    roseInfo('✓ Rose lette: '+r.names.length+' squadre, '+r.rows+' giocatori già acquistati'+(dr?' (i nomi devono coincidere con quelli del sorteggio)':'. Nomi e numero squadre impostati dal file.'));
  };
  $('cCreate').onclick=async()=>{
    const m=$('cMsg');m.className='msg';m.textContent='';
    const bad=t=>{m.className='msg err';m.textContent=t};
    const name=$('cName').value.trim();if(!name)return bad("Dai un nome all'asta.");
    const n=dr?dr.n:getNum('cN',0);if(!(n>=2&&n<=20))return bad('Le squadre devono essere tra 2 e 20.');
    const names=[...namesBox.querySelectorAll('input')].map((x,i)=>x.value.trim()||('Squadra '+(i+1)));
    if(new Set(names.map(x=>x.toLowerCase())).size!==names.length)return bad('I nomi delle squadre devono essere tutti diversi.');
    const mode=$('cMode').value,kind=$('cKind').value,league=$('cLeague').value;
    let pl;
    if(listone){
      if(listone.errors.length||!listone.players.length)return bad('Il file caricato non è valido.');
      pl=listone.players;
    }else{const d=defaults[league];if(!d||d.err)return bad('Listone predefinito non disponibile: carica un file.');pl=d.players}
    if(league==='euro'&&!pl.some(p=>p.c))return bad('Per le Euroleghe il listone deve avere la colonna Nazione.');
    const c={name,owner:db.uid,ownerName:db.user.name,n,names,order:ord.slice(),mode,kind,league,...readRules('c'),nPlayers:pl.length,created:db.now()};
    if(drawId)c.draw=drawId;
    let e=checkRules(c,pl,null);if(e)return bad(e);
    let roseRes=null;
    if(rose){
      roseRes=L.parseSituation(rose.text,c,pl);
      if(roseRes.errors.length)return bad('Rose non valide: '+roseRes.errors.slice(0,3).join(' · ')+(roseRes.errors.length>3?' …':''));
    }
    if($('cTrim').checked){
      const pct=getNum('cTrimPct',30);
      if(!(pct>=0&&pct<=300))return bad('La percentuale dei tagli deve essere tra 0 e 300.');
      const tk=roseRes?new Set(roseRes.picks.flatMap(x=>x.ids)):undefined;
      pl=L.trimPlan(pl,c,pct,tk,keepSet,readGk('c')).kept;c.nPlayers=pl.length;c.trim=pct;
      e=checkRules(c,pl,null);if(e)return bad(e);
    }
    $('cCreate').disabled=true;m.textContent='Creazione in corso…';
    id=rid(10);
    try{
      await db.update(AR(),{cfg:clean(c),players:L.packPlayers(pl),state:{v:0,phase:'lobby'},...(roseRes&&roseRes.picks.length?{picks:L.importPicks(c,roseRes.picks,db.now())}:{})});
      await db.set(UA()+id,{a:1,ts:db.now()});
      location.hash='#/'+id;
    }catch(err){console.error(err);$('cCreate').disabled=false;bad('Creazione non riuscita: '+err.message+'. Controlla le regole Firebase.')}
  };
  view('cfg');
}

/* ================= Ingresso nell'asta ================= */
async function enter(){
  isAdmin=cfg.owner===db.uid;document.body.classList.toggle('admin',isAdmin);
  ext={};
  $('aName').textContent=cfg.name;$('aSub').textContent=descr(cfg);document.title='FANTAHUB - ASTA';
  if(cfg.draw)$('drawLink').href='index.html#/guarda/'+cfg.draw;
  {const lg=$('lgLogo'),src=cfg.league==='euro'?'logo-asta-euro.png':'logo-asta-seriea.png';if(lg.getAttribute('src')!==src)lg.src=src;lg.alt='Asta FantaHub '+(cfg.league==='euro'?'Euroleghe':'Serie A');lg.hidden=false}
  let pl,t0;
  try{[pl,t0]=await Promise.all([db.get(AR()+'/players'),db.get(AR()+'/teams')])}catch(e){msg("Impossibile leggere l'asta: "+e.message,true);return}
  players=L.unpackPlayers(pl);teams=t0||{};plvSeen=cfg.plv||0;
  if(!players.length){msg("Il listone di quest'asta non è disponibile.",true);return}
  db.update(UA().slice(0,-1),{[id]:{a:isAdmin?1:0,ts:db.now()}}).catch(()=>{});
  me=deriveMe();
  db.on(AR()+'/state',s=>{st=L.normState(s);changed()});
  db.on(AR()+'/picks',p=>{picks=L.normPicks(p);changed()});
  db.on(AR()+'/teams',t=>{teams=t||{};changed()});
  db.on(AR()+'/online',o=>{online=o||{};onlineLoaded=true;changed()});
  if(isAdmin)leaveAdm=db.join(AR()+'/online/adm');   // l'admin risulta collegato finché la pagina è aperta
  db.on('.info/connected',v=>{if(v===false){if(!connOff)connOff=Date.now()}else connOff=0});
  db.on(AR()+'/replies',r=>{replies=r||{};checkReply()});
  if(cfg.kind==='pack')db.on(AR()+'/ext',e=>{const o={};if(Array.isArray(e))e.forEach((v,i)=>{if(v)o[i]=v});else Object.entries(e||{}).forEach(([k,v])=>{o[k]=v});ext=o;changed()});
  if(isAdmin)db.on(AR()+'/calls',onCalls);
  db.on(AR()+'/cfg',c=>{if(!c){if(!deleting)gone();return}cfg=L.normCfg(c);$('aSub').textContent=descr(cfg);
    if(!isAdmin&&((cfg.nPlayers&&players.length&&cfg.nPlayers!==players.length)||(cfg.plv&&cfg.plv!==plvSeen))){plvSeen=cfg.plv||0;db.get(AR()+'/players').then(pl=>{players=L.unpackPlayers(pl);changed()}).catch(()=>{})}
    changed()});
  tickT=setInterval(tick,250);
  bindUi();
}
// L'asta è stata eliminata dall'admin: si smette di ascoltare e si avvisa
function gone(){
  if(dead)return;dead=true;clearInterval(tickT);
  if(leaveP){leaveP();leaveP=null}
  if(leaveAdm){leaveAdm();leaveAdm=null}
  releaseWake();
  db.remove(UA()+id).catch(()=>{});
  $('tools').style.display='none';
  msg("L'asta è stata eliminata dall'amministratore.",true);
}
const deriveMe=()=>{for(const [t,v] of Object.entries(teams||{}))if(v&&v.uid===db.uid)return{team:Number(t)};return null};
function changed(){
  if(dead||!st||!cfg)return;
  D=L.derive(cfg,players,picks);
  fxCheck();
  const prev=me;me=deriveMe();
  if(prev&&!me)toast("L'admin ha liberato la tua squadra.",true);
  syncPresence();turnCheck();
  {const nb=$('bNotif');nb.hidden=!me;setIco(nb,notifOn?'bell':'bellOff',notifOn?'Avvisi «tocca a te»: attivi':'Avvisi «tocca a te»: disattivati')}
  schedule();
}
const REV_STEP=n=>Math.min(0.3,2.4/n),REV_N=n=>1.5+n*REV_STEP(n)+0.5;
function fxCheck(){
  // nuovo pacchetto: carte coperte, poi girate una alla volta (solo se compare mentre si guarda, non al caricamento)
  const pn=st&&st.pack?st.pack.no:0;
  if(lastPackNo===null)lastPackNo=pn;
  else if(pn&&pn!==lastPackNo){lastPackNo=pn;revealNo=pn;revealAt=Date.now();setTimeout(schedule,REV_N(st.pack.items.length)*1000+100)}
  else if(!pn)lastPackNo=pn;
  // draft: scelta fatta -> evidenza grafica per tutti
  if(cfg.kind==='draft'){
    const ls=D.list,last=ls[ls.length-1],s=last?(last.s||ls.length):0;
    if(lastPickS===null)lastPickS=s;
    else if(s>lastPickS){lastPickS=s;if(last&&db.now()-(last.ts||0)<20000)showPickFx(last)}
    else lastPickS=s;
  }
}
function showPickFx(k){
  const pl=k.ids.map(i=>D.byId.get(i)).filter(Boolean);if(!pl.length)return;
  const box=$('fxPick'),mineP=me&&me.team===k.t;
  box.textContent='';
  const conf=el('div',{class:'conf'});for(let i=0;i<18;i++)conf.append(el('i',{style:'--a:'+Math.round(i*20+Math.random()*14)+'deg;--d:'+(90+Math.round(Math.random()*70))+'px;--h:'+Math.round(Math.random()*360)}));
  box.append(el('div',{class:'fxc'+(mineP?' mine':'')},conf,
    el('div',{class:'fxwho',text:(mineP?'Hai scelto · ':'')+tn(k.t)+(k.a?' · assegnazione automatica':'')}),
    pl.map(p=>el('div',{class:'fxpl'},roleBadge(p),crest(p.t,'md',p.c),
      el('div',{class:'fxnb'},el('div',{class:'fxn',text:p.n}),el('div',{class:'fxs',text:p.t+(p.c?' · '+p.c:'')})),
      el('div',{class:'fxv'},fvOf(p),el('small',{text:fvName()}))))));
  box.hidden=false;box.classList.remove('go');void box.offsetWidth;box.classList.add('go');
  clearTimeout(fxT);fxT=setTimeout(()=>{box.hidden=true},2800);
  box.onclick=()=>{box.hidden=true};
}
function updateNextFx(){
  const nx=$('fxNext'),on=st&&cfg&&cfg.kind==='pack'&&st.phase==='running'&&!st.pack&&st.nextAt;
  if(!on){nx.hidden=true;return}
  if(db.now()>st.nextAt+2500){nx.hidden=true;return}
  const n=Math.max(1,Math.ceil((st.nextAt-db.now())/1000)),b=$('fxNum');
  if(b.textContent!==String(n)||nx.hidden){b.textContent=n;b.classList.remove('pulse');void b.offsetWidth;b.classList.add('pulse')}
  nx.hidden=false;
}
function syncPresence(){
  const want=me?me.team:-1;if(want===joinedTeam)return;
  if(leaveP){leaveP();leaveP=null}joinedTeam=want;
  if(want>=0)leaveP=db.join(AR()+'/online/'+want);
}
const schedule=()=>{if(raf)return;raf=true;requestAnimationFrame(()=>{raf=false;render()})};


/* ================= Avvisi: collegamento, schermo acceso, «tocca a te» ================= */
const BASE_TITLE='FANTAHUB - ASTA';
async function wakeOn(){
  if(!isAdmin||dead||wl)return;
  if(!('wakeLock' in navigator)){
    if(!wlWarned){wlWarned=true;toast("Questo browser non può tenere lo schermo acceso: non bloccare il dispositivo finché l'asta è in corso.",true)}
    return;
  }
  try{wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}catch(e){wl=null}
}
function releaseWake(){try{wl&&wl.release()}catch(e){}wl=null}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'){wlNext=0;stopTitle()}
});
function stopTitle(){if(titleT){clearInterval(titleT);titleT=null}document.title=BASE_TITLE}
function flashTitle(){
  stopTitle();let on=false;
  titleT=setInterval(()=>{if(!document.hidden){stopTitle();return}on=!on;document.title=on?'🔔 TOCCA A TE!':BASE_TITLE},900);
}
function turnCheck(){
  if(me&&st&&st.phase==='running'&&st.cur===me.team){
    const key=[st.packNo||0,st.round,st.tn,st.cur].join(':');
    if(key!==lastTurnKey){
      lastTurnKey=key;
      if(turnInit)notifyTurn();
    }
    turnInit=true;
  }else{
    turnInit=true;
    if(titleT&&(!me||!st||st.cur!==me.team))stopTitle();
  }
}
function notifyTurn(){
  if(matchMedia('(max-width:999px)').matches){const pc=$('pCall');if(pc)pc.scrollIntoView({behavior:'smooth',block:'start'})}   // mobile: porta in vista la Chiamata
  const secs=Math.max(1,Math.round(remaining()/1000));
  toast('Tocca a te! Hai '+secs+' secondi.');
  if(!notifOn)return;
  beep(2);
  if(document.hidden){
    flashTitle();
    try{
      if('Notification' in window&&Notification.permission==='granted'){
        const n=new Notification('Tocca a te!',{body:cfg.name+' · '+tn(me.team)+': hai '+secs+' secondi per chiamare.',tag:'asta-turn',icon:'favicon.png'});
        n.onclick=()=>{try{window.focus();n.close()}catch(e){}};
      }
    }catch(e){}
  }
}
async function toggleNotif(){
  notifOn=!notifOn;
  try{localStorage.setItem('astaNotif',notifOn?'1':'0')}catch(e){}
  if(notifOn){
    unlock();
    try{if('Notification' in window&&Notification.permission==='default')await Notification.requestPermission()}catch(e){}
    const p='Notification' in window?Notification.permission:'unsupported';
    toast(p==='granted'?'Avvisi «tocca a te» attivi (anche con la scheda in background).':'Avvisi «tocca a te» attivi: suono, vibrazione e titolo della scheda'+(p==='denied'?' (notifiche di sistema bloccate dal browser).':'.'));
  }else{stopTitle();toast('Avvisi «tocca a te» disattivati.')}
  changed();
}
// barra con collegamenti mancanti: admin offline, squadre scollegate, connessione propria

/* ================= Nome ospite, codice di recupero, tooltip ================= */
const acct=t=>teams[t]&&teams[t].name?'Account: '+teams[t].name:'';
(function(){
  let tip=null,tm=0,cur=null;
  const hide=()=>{clearTimeout(tm);if(tip)tip.classList.remove('on');cur=null};
  const show=x=>{
    const s=x.dataset.tip;if(!s)return;
    if(!tip){tip=el('div',{class:'tipbox',role:'tooltip'});document.body.append(tip)}
    tip.textContent=s;tip.classList.add('on');cur=x;
    const r=x.getBoundingClientRect(),w=tip.offsetWidth;
    tip.style.left=Math.max(6,Math.min(innerWidth-w-6,r.left+r.width/2-w/2))+'px';
    tip.style.top=(r.bottom+6+tip.offsetHeight>innerHeight?Math.max(6,r.top-tip.offsetHeight-6):r.bottom+6)+'px';
    clearTimeout(tm);tm=setTimeout(hide,4000);
  };
  document.addEventListener('mouseover',e=>{const x=e.target.closest&&e.target.closest('[data-tip]');if(x&&e.pointerType!=='touch')show(x)});
  document.addEventListener('mouseout',e=>{const x=e.target.closest&&e.target.closest('[data-tip]');if(x&&x===cur)hide()});
  document.addEventListener('click',e=>{const x=e.target.closest&&e.target.closest('[data-tip]');if(x&&x.dataset.tip&&x!==cur)show(x);else hide()},true);
})();
let guestPopOpen=false;
async function guestPopRender(){
  const b=$('guestPop');b.hidden=!(guestPopOpen&&db&&db.anon);if(b.hidden)return;
  if(b.contains(document.activeElement)&&b.dataset.k==='1')return;
  b.dataset.k='1';b.textContent='';
  const inp=el('input',{type:'text',maxlength:'24',value:db.user.name==='Ospite'&&!guestStored()?'':db.user.name,placeholder:'Ospite','aria-label':'Nome ospite',
    onkeydown:e=>{if(e.key==='Enter')save();if(e.key==='Escape'){guestPopOpen=false;guestPopRender()}}});
  const save=()=>{const v=inp.value.trim().slice(0,24);try{if(v)localStorage.setItem('astaGuestName',v);else localStorage.removeItem('astaGuestName')}catch(e){}
    db.user.name=v||'Ospite';renderUser();
    if(me&&teams[me.team])db.update(AR()+'/teams/'+me.team,{name:db.user.name}).catch(()=>{});
    toast('Nome aggiornato.');guestPopOpen=false;guestPopRender()};
  b.append(el('b',{text:'Nome ospite'}),el('p',{class:'hint',text:"Facoltativo: è il nome con cui gli altri ti riconoscono (passando sopra il nome della squadra). Resta salvato su questo browser."}),
    el('div',{class:'row'},inp,el('button',{class:'btn go sm',type:'button',text:'Salva',onclick:save}),el('button',{class:'btn sm',type:'button',text:'Chiudi',onclick:()=>{guestPopOpen=false;guestPopRender()}})));
  if(typeof me!=='undefined'&&me&&cfg){
    const cd=el('b',{class:'rcode',text:'…'});
    b.append(el('b',{text:'Codice di recupero della tua squadra'}),
      el('p',{class:'hint',text:'La sessione ospite non si sposta tra browser. Per rientrare in '+tn(me.team)+' da un altro browser o dispositivo, apri il link dell\'asta, scegli "Recupera squadra" e inserisci questo codice di 4 cifre.'}),cd);
    db.get(AR()+'/rec/'+me.team).then(v=>{
      if(v){cd.textContent=v;return}
      cd.replaceWith(el('button',{class:'btn sm',type:'button',text:'Genera il codice',onclick:async()=>{const n=String(1000+rnd(9000));try{await db.set(AR()+'/rec/'+me.team,n);b.dataset.k='';guestPopRender()}catch(e){toast('Non riuscito: '+e.message,true)}}}));
    }).catch(()=>{cd.textContent='non disponibile'});
  }
  setTimeout(()=>inp.focus(),0);
}
function recoverRender(){
  const b=$('recBox');if(!b)return;
  const el0=(db&&db.anon&&cfg&&!me&&teams)?cfg.order.filter(t=>teams[t]&&teams[t].g&&teams[t].uid!==db.uid):[];
  if(!el0.length||st&&st.phase==='done'){b.hidden=true;b.dataset.k='';return}
  const k=el0.join(',');b.hidden=false;if(b.dataset.k===k)return;b.dataset.k=k;b.textContent='';
  const sel=el('select',{'aria-label':'Squadra da recuperare'},el0.map(t=>el('option',{value:t,text:tn(t)})));
  const code=el('input',{type:'text',inputmode:'numeric',maxlength:'4',placeholder:'Codice 4 cifre','aria-label':'Codice di recupero',onkeydown:e=>{if(e.key==='Enter')go()}});
  const go=async()=>{
    const t=+sel.value,cv=code.value.trim();if(!/^\d{4}$/.test(cv)){toast('Inserisci il codice di 4 cifre.',true);return}
    const cur=teams[t];if(!cur)return;
    try{await db.set(AR()+'/teams/'+t,{...cur,uid:db.uid,name:db.user.name,g:true,rc:cv,ts:Date.now()})}
    catch(e){toast('Codice errato o squadra non recuperabile.',true);return}
    db.update(AR()+'/teams/'+t,{rc:null}).catch(()=>{});toast('Squadra '+tn(t)+' recuperata.');
  };
  b.append(el('b',{text:'Eri già in questa asta come ospite?'}),el('span',{class:'hint',text:' Recupera la tua squadra con il codice di 4 cifre (lo trovi toccando ✎ accanto al tuo nome, sull\'altro browser).'}),el('div',{class:'row'},sel,code,el('button',{class:'btn go sm',type:'button',text:'Recupera squadra',onclick:go})));
}
function alertCheck(){
  const bar=$('alertBar');if(!bar||!st||!cfg)return;
  const now=Date.now(),lines=[];
  const live=st.phase==='running'&&onlineLoaded;
  if(connOff&&now-connOff>6000)lines.push(['bad','Sei offline: riconnessione in corso…'+(isAdmin?" L'asta è ferma finché non torni online.":'')]);
  let admDown=false;
  if(live&&!isAdmin){
    const on=!!online&&!!online.adm&&Object.keys(online.adm).length>0;
    if(on){if(admShown)toast("L'admin è tornato online.");admOffSince=0;admShown=false}
    else{
      if(!admOffSince)admOffSince=now;
      if(now-admOffSince>8000){admDown=true;if(!admShown){admShown=true;toast("L'admin non è collegato: l'asta è ferma.",true)}lines.push(['bad',"L'admin non è collegato: l'asta resta ferma finché non torna."])}
    }
  }else{admOffSince=0;admShown=false}
  const off=[];
  if(live&&!connOff)for(let t=0;t<cfg.n;t++){
    if(!teams[t]||(me&&me.team===t))continue;
    if(admDown&&teams[t].uid===cfg.owner)continue;   // la squadra dell'admin è già coperta dall'avviso sull'admin
    if(isOn(t)){
      if(offShown[t])toast(tn(t)+' è tornato online.');
      delete offSince[t];delete offShown[t];continue;
    }
    if(!offSince[t])offSince[t]=now;
    if(now-offSince[t]>8000){
      if(!offShown[t]){offShown[t]=true;toast(tn(t)+' si è scollegato.',true)}
      off.push(tn(t)+(teams[t].name?' ('+teams[t].name+')':''));
    }
  }
  else{offSince={};offShown={}}
  if(off.length)lines.push(['warn',(off.length>1?'Squadre scollegate: ':'Squadra scollegata: ')+off.join(', ')+'.']);
  const key=lines.map(l=>l[0]+l[1]).join('|');
  if(bar.dataset.k===key)return;
  bar.dataset.k=key;bar.textContent='';
  lines.forEach(([c,t])=>bar.append(el('div',{class:'al '+c,text:t})));
  bar.hidden=!lines.length;
}

/* ================= Squadre ================= */
async function saveOrder(o){
  try{await db.update(AR()+'/cfg',{order:o})}catch(e){toast("Impossibile cambiare l'ordine: "+e.message,true)}
}
const moveOrder=(i,d)=>{const o=cfg.order.slice(),j=i+d;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];saveOrder(o)};
async function claimTeam(t){
  if(me)return;
  let ok=false;try{ok=await db.claim(AR()+'/teams/'+t,{uid:db.uid,name:db.user.name,ts:Date.now(),g:db.anon?true:null})}catch(e){toast('Impossibile occupare la squadra: '+e.message,true);return}
  if(!ok){toast('Questa squadra è già stata scelta da un altro partecipante.',true);return}
  if(db.anon)db.set(AR()+'/rec/'+t,String(1000+rnd(9000))).catch(()=>{});
  toast('Sei '+tn(t)+'.');
}
async function releaseTeam(t){
  const mine=me&&me.team===t;
  if(!isAdmin&&!mine)return;
  try{if(mine&&db.anon)await db.remove(AR()+'/rec/'+t).catch(()=>{});await db.remove(AR()+'/teams/'+t);await db.remove(AR()+'/online/'+t)}catch(e){toast('Operazione non riuscita: '+e.message,true);return}
  toast(tn(t)+' liberata.');
}

/* ================= Render ================= */
function render(){
  if(dead||!st||!cfg||!D)return;
  renderHeader();
  if(st.phase==='lobby'){view('lobby');renderLobby()}else{view('run');renderRun()}
  updateNextFx();   // il conto alla rovescia sparisce subito all'arrivo del pacchetto, senza aspettare il tick
}
async function adminRename(t,v){
  v=String(v||'').replace(/\s+/g,' ').trim().slice(0,24);if(!v)return;
  try{
    await db.update(AR()+'/cfg/names',{[t]:v});
    if(teams[t]&&teams[t].label)await db.update(AR()+'/teams/'+t,{label:null});
    toast('Nome squadra aggiornato.');
  }catch(e){toast('Non riuscito: '+e.message,true)}
}
let editingName=false;
async function saveName(v){
  if(!me)return;
  v=String(v||'').replace(/\s+/g,' ').trim().slice(0,24);editingName=false;
  try{await db.update(AR()+'/teams/'+me.team,{label:v&&v!==(cfg.names[me.team]||'')?v:null});toast(v?'Nome squadra aggiornato.':'Nome originale ripristinato.')}
  catch(e){toast('Non riuscito: '+e.message,true)}
  renderHeader();
}
function renderHeader(){
  recoverRender();if(guestPopOpen)guestPopRender();
  const t=$('meTeam');t.hidden=!me;
  if(me&&!(editingName&&$('meName'))){
    t.textContent='';
    if(editingName){
      const inp=el('input',{id:'meName',class:'meinp',maxlength:'24',value:tn(me.team),'aria-label':'Nome squadra',
        onkeydown:e=>{if(e.key==='Enter')saveName(inp.value);if(e.key==='Escape'){editingName=false;renderHeader()}}});
      t.append(inp,el('button',{class:'mini ok',type:'button',title:'Salva nome',text:'✓',onclick:()=>saveName(inp.value)}),el('button',{class:'mini',type:'button',title:'Annulla',text:'✕',onclick:()=>{editingName=false;renderHeader()}}));
      setTimeout(()=>{inp.focus();inp.select()},0);
    }else t.append(el('span',{text:tn(me.team),'data-tip':acct(me.team)}),el('button',{class:'mini ed',type:'button',title:'Cambia il nome della tua squadra','aria-label':'Cambia nome squadra',text:'✎',onclick:()=>{editingName=true;renderHeader()}}));
  }
  const free=!me?cfg.order.filter(x=>!teams[x]):[],jl=$('jpList');
  $('lbJoin').hidden=!(st.phase!=='lobby'&&free.length);jl.textContent='';
  free.forEach(x=>jl.append(el('button',{class:'btn sm',text:tn(x),onclick:()=>claimTeam(x)})));
}
function renderLobby(){
  const url=location.href.split('#')[0]+'#/'+id;
  $('shLink').value=url;$('shCode').textContent=id;
  const grid=$('lbTeams');grid.textContent='';
  let occ=0,onl=0;
  cfg.order.forEach((t,i)=>{
    const tv=teams[t],taken=!!tv,on=isOn(t);if(taken)occ++;if(taken&&on)onl++;
    const mine=me&&me.team===t;
    grid.append(el('div',{class:'tcard'+(mine?' me':'')},
      el('div',{class:'nm',text:tn(t),'data-tip':acct(t)}),
      el('div',{class:'pos',text:'Prima chiamata: '+(i+1)+'°'}),
      taken&&tv.name?el('div',{class:'who2',text:'Account: '+tv.name}):null,
      el('div',{class:'row2'},
        el('span',{class:'chip '+(taken?(on?'ok':'wip'):'')},el('i',{class:'dot'+(on?'':' off')}),taken?(mine?'Tu · ':'')+(on?'online':'offline'):'libera'),
        el('span',{},
          isAdmin?el('span',{class:'ords'},
            el('button',{class:'ob',type:'button',text:'↑',disabled:i===0,title:'Anticipa '+tn(t),'aria-label':'Anticipa '+tn(t),onclick:()=>moveOrder(i,-1)}),
            el('button',{class:'ob',type:'button',text:'↓',disabled:i===cfg.order.length-1,title:'Posticipa '+tn(t),'aria-label':'Posticipa '+tn(t),onclick:()=>moveOrder(i,1)})):null,
          !taken&&!me?el('button',{class:'btn go sm',text:'Sono io',onclick:()=>claimTeam(t)}):null,
          taken&&mine?el('button',{class:'btn sm'+(isArmC('rel'+t)?' armed':''),text:isArmC('rel'+t)?'Conferma?':'Lascia',onclick:dbl('rel'+t,'Lasciare '+tn(t)+'? Potrai sceglierne un\'altra libera.',()=>releaseTeam(t))}):null,
          taken&&isAdmin&&!mine?el('button',{class:'btn red sm'+(isArmC('rel'+t)?' armed':''),text:isArmC('rel'+t)?'Conferma?':'Disassocia',onclick:dbl('rel'+t,'Disassociare l\'account da '+tn(t)+'? Un altro partecipante potrà collegarsi.',()=>releaseTeam(t))}):null))));
  });
  $('lbCount').textContent=occ+'/'+cfg.n+' scelte · '+onl+' online';
  const hasPicks=D.list.length>0;
  gkSync('lb',players,cfg.kind);
  {const w=$('lbPackWarn');if(w){const chk=cfg.kind==='pack'&&isAdmin?L.packCheck(cfg,players,D.rosters,D.taken):null;showPackWarn(w,chk);if(!w.hidden)w.textContent=w.textContent.replace('o riduci i giocatori nel listone.','o riduci il listone con i tagli automatici (qui sotto); a asta in pausa puoi cambiare il pacchetto da Opzioni.')}}
  $('lbSummary').textContent=descr(cfg)+' · listone '+players.length+' giocatori'+(hasPicks?' · situazione caricata: '+D.list.length+' acquisti':'')+
    (me?'':' · scegli anche tu la tua squadra');
}
function renderRun(){renderStatus();renderCall();renderRose();renderMine();renderFree();renderHist();updateClock()}
function moveBtns(t,list){
  const i=list.indexOf(t),mk=(txt,dir,ok,tt)=>el('button',{class:'mini mv',type:'button',text:txt,title:tt,'aria-label':tt+' '+tn(t),disabled:!ok,
    onclick:()=>exclusive(async()=>{
      if(st.phase!=='paused')return;
      const nx=L.moveTeam(st,t,dir);if(nx===st)return;
      if(cfg.lockOrder){ // con l'ordine bloccato vale anche per i giri successivi
        const o=cfg.order.slice(),other=nx.order.find((x,k)=>x!==st.order[k]&&x!==t),a=o.indexOf(t),b=o.indexOf(other);
        if(a>=0&&b>=0){[o[a],o[b]]=[o[b],o[a]];await db.update(AR()+'/cfg',{order:o})}
      }
      await writeState(nx);
    })});
  return el('span',{class:'mvs'},mk('↑',-1,i>0,'Sposta su'),mk('↓',1,i<list.length-1,'Sposta giù'));
}
function setTurnBtn(t){
  const k='turn'+t,b=el('button',{class:'ib sm setcur'+(isArmC(k)?' armed':''),type:'button',title:'Dai la chiamata a questa squadra','aria-label':'Chiama ora: '+tn(t),
    onclick:dbl(k,'Dare ora la chiamata a '+tn(t)+'?',()=>exclusive(async()=>{if((st.phase==='running'||st.phase==='paused')&&st.cur>=0&&st.cur!==t)await writeState(L.setTurn(cfg,st,t,db.now()))}))});
  setIco(b,'play');return b;
}
function renderStatus(){
  const run=st.phase==='running',paused=st.phase==='paused',mine=!!(me&&run&&st.cur===me.team);
  $('status').classList.toggle('mine',mine);
  const ph={running:'Asta in corso',paused:'Asta in pausa',done:'Asta conclusa'}[st.phase]||'';
  $('stPhase').textContent=ph+' · Giro '+(st.round||1)+(cfg.kind==='pack'&&st.pack?' · Pacchetto '+st.pack.no:'');
  let who='';
  if(st.phase==='done')who='Asta conclusa';
  else if(st.cur>=0)who=(mine?'Tocca a te · ':'Tocca a ')+tn(st.cur);
  else if(cfg.kind==='pack')who='In attesa del pacchetto';
  $('ttWho').textContent=st.phase==='done'?'Asta conclusa':(st.phase==='paused'?'In pausa · ':'')+(st.cur>=0?(mine?'Tocca a te':'Tocca a '+tn(st.cur)):who);
  $('stWho').textContent=who;$('stWho').dataset.tip=st.cur>=0&&st.phase!=='done'?acct(st.cur):'';
  // ordine di chiamata: colonna verticale; su mobile solo le prime 2 squadre ancora da chiamare, le altre nell'accordion
  // ordine: prima chi deve ancora chiamare in questo giro; in basso chi ha già chiamato, già nell'ordine previsto per il giro successivo
  const cur0=st.order.length?st.order:cfg.order,row=$('orderRow');
  const running=st.phase!=='done'&&st.phase!=='lobby';
  const pend=cur0.filter(t=>!st.done.includes(t));
  const nxt=L.calcOrder(cfg,D.rosters,cur0).filter(t=>st.done.includes(t));
  const list=running?[...pend,...nxt]:L.calcOrder(cfg,D.rosters,cur0);
  const vis=new Set((pend.length&&running?pend:list).slice(0,2));
  { // tra quanti turni tocca a me (barra in alto su mobile)
    let tm='';
    if(me&&running&&me.team!=null){
      const ci=st.cur>=0?list.indexOf(st.cur):-1,mi=list.indexOf(me.team);
      if(st.cur===me.team)tm='È il tuo turno!';
      else if(mi>=0){const d=ci>=0?mi-ci:mi+1;tm=d<=1?'Sei il prossimo':'Il tuo turno tra '+d+' turni'}
    }
    $('ttMe').textContent=tm;$('stMe').textContent=tm;$('stMe').classList.toggle('mine',tm==='È il tuo turno!');$('topTimer').classList.toggle('mine',!!(me&&running&&st.cur===me.team));
  }
  row.textContent='';
  list.forEach((t,i)=>{
    const dn=running&&st.done.includes(t);
    const cls=(st.cur===t&&running?'cur ':'')+(dn?'done ':'')+(me&&me.team===t?'me ':'')+(vis.has(t)?'':'hid');
    row.append(el('li',{class:cls.trim(),title:dn?'Ha già chiamato: posizione prevista nel prossimo giro':''},el('span',{class:'no',text:i+1}),el('i',{class:'dot'+(isOn(t)?'':' off')}),el('span',{class:'nm',text:tn(t),'data-tip':acct(t)}),el('small',{text:L.teamValue(cfg,D.rosters[t])}),
      isAdmin&&paused&&!dn&&st.cur!==t?moveBtns(t,pend.filter(x=>x!==st.cur)):null,
      isAdmin&&running&&st.cur>=0&&st.cur!==t?setTurnBtn(t):null));
    if(running&&nxt.length&&pend.length&&i===pend.length-1)row.append(el('li',{class:'sepn',text:'Già chiamato · ordine del prossimo giro'}));
  });
  const more=$('ordMore');more.hidden=list.length<=2;
  const open=row.classList.contains('open');more.setAttribute('aria-expanded',String(open));
  $('ordMoreT').textContent=open?'Mostra meno':'Mostra tutte ('+list.length+')';
  // strumenti admin
  setIco($('bPause'),paused?'play':'pause',paused?'Riprendi':'Pausa');
  $('bPause').disabled=st.phase==='done';
  $('bPass').disabled=!(run&&st.cur>=0);$('bPass').hidden=paused;   // in pausa le impostazioni prendono il posto di «Passa turno»: sempre lo stesso numero di icone
  {const done=st.phase==='done',b=$('bEnd');
    setIco(b,done?'play':'stop',done?'Riapri asta':'Termina asta');b.classList.toggle('danger',!done);b.disabled=false}
  $('bOpt').hidden=!(isAdmin&&paused);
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
      if(packRole!=='rnd'&&!roles.includes(packRole))packRole=roles[0];
      const sel=el('select',{'aria-label':'Tipo di pacchetto',style:'width:auto'},
        el('option',{value:'rnd',text:cfg.mode==='mantra'?'Tipo casuale (portieri / movimento)':'Ruolo casuale'}),roles.map(r=>el('option',{value:r,text:L.RNAME[r]})));
      sel.value=packRole;sel.onchange=()=>{packRole=sel.value};pc.append(sel);
      pc.append(el('button',{class:'btn go',text:'Estrai pacchetto',onclick:()=>extractPack()}));
      const ac=el('input',{type:'checkbox',id:'autoPack'});ac.checked=!!cfg.autoPack;
      ac.onchange=()=>db.update(AR()+'/cfg',{autoPack:ac.checked}).catch(e=>toast('Non riuscito: '+e.message,true));
      {const cv=L.coverage(cfg,players,ext,D.taken);if(cv.length)pc.append(el('span',{class:'hint',title:'Quanti giocatori del listone sono già comparsi in almeno un pacchetto',text:'Estratti almeno una volta: '+cv.map(x=>(cfg.mode==='mantra'?(x.key==='P'?'Por':'Mov'):x.key)+' '+x.seen+'/'+x.total).join(' · ')}))}
      pc.append(el('label',{class:'chk',title:"Dopo la fine di ogni giro, il pacchetto successivo viene estratto da solo dopo 3 secondi"},ac,' Estrazione automatica dopo 3 s'));
    }
  }
  $('drawArea').hidden=cfg.kind!=='draft';$('packArea').hidden=cfg.kind!=='pack';
  if(cfg.kind==='draft')renderDraft(mine);else renderPack(mine);
}
const rtag=p=>el('span',{class:'rt '+p.r,text:cfg.mode==='mantra'&&p.rm?p.rm:p.r});
// Cerchio del ruolo a dimensione fissa: Classic = P/D/C/A, Mantra = ruoli Mantra del giocatore (anche più di uno, in colonna)
function roleBadge(p){
  const rs=cfg.mode==='mantra'&&p.rm?p.rm.split(';').map(x=>x.trim()).filter(Boolean):[];
  const b=el('span',{class:'rbadge '+p.r+(rs.length?' m m'+Math.min(rs.length,3):''),title:L.RNAME[p.r]+(rs.length?' ('+rs.join(' / ')+')':'')});
  (rs.length?rs:[p.r]).forEach(x=>b.append(el('i',{text:x})));
  return b;
}
const psub=p=>[p.t,p.c].filter(Boolean).join(' · ');
// bandiera (tondo) del campionato di appartenenza, solo per le Euroleghe
const FLAG={'Serie A':'it','Liga':'es','Bundesliga':'de','Premier League':'en','Ligue 1':'fr'};
const flag=c=>FLAG[c]?el('span',{class:'flag fl-'+FLAG[c],title:c,'aria-hidden':'true'}):null;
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
    box.append(el('div',{class:'prow'},crest(p.t,'sm',p.c),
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
  box.append(el('div',{class:'packhead'},el('b',{text:'Pacchetto'+(st.pack.role?' di '+L.PNAME[st.pack.role]:'')}),el('span',{text:st.pack.items.length+' scelte'})));
  const nIt=st.pack.items.length,elapsed=(Date.now()-revealAt)/1000,rv=revealNo===st.pack.no&&elapsed<REV_N(nIt);
  st.pack.items.forEach((it,i)=>{
    const pl=it.map(x=>D.byId.get(x)).filter(Boolean),avail=L.itemAvail(it,D.taken);
    const by=!avail?pickBy.get(it[0]):null;
    const fit=mine&&avail&&L.fits(cfg,ro,pl),blk=fit&&!rv?L.completeErr(cfg,st,D,me.team,it):'',can=fit&&!blk;
    box.append(el('div',{class:'pcard'+(avail?'':' taken')+(it.length>1?' pair':'')+(rv?' rv':''),style:rv?'--dd:'+(i*Math.min(0.06,0.6/nIt)-elapsed).toFixed(2)+'s;--df:'+(1.5+i*REV_STEP(nIt)-elapsed).toFixed(2)+'s':null},
      rv?el('div',{class:'cv'},el('img',{src:'logo.png',alt:''})):null,
      it.length>1?el('div',{class:'tg',text:'COPPIA PORTIERI · 2 giocatori in un turno'}):null,
      el('div',{class:'pls'},pl.map(p=>el('div',{class:'pl'},roleBadge(p),crest(p.t,'md',p.c),
        el('div',{class:'nb'},el('div',{class:'n',text:p.n}),el('div',{class:'s tm'},el('span',{class:'tn',text:p.t}),
          p.c?el('span',{class:'lgn'},flag(p.c),el('span',{text:p.c})):null)),
        el('div',{class:'fv'},fvOf(p),el('small',{text:fvName()}))))),
      by?el('div',{class:'by',text:'Preso da '+tn(by.t)}):(mine&&!rv?el('div',{class:'pkw'},callBtn('k'+i,it,can,it.length>1?'Pick coppia':'Pick'),blk?el('small',{class:'blk',text:'Non disponibile: bloccherebbe le altre squadre (coppie/singoli)'}):null):null)));
  });
}

/* ================= La mia squadra / Giocatori liberi ================= */
const f2=x=>x?(+x).toFixed(2):'–';
const useFm=()=>L.hasFm(players);
const lgBadge=c=>cfg.league==='euro'&&c?[flag(c),' '+c]:[];
function metricLabel(){return useFm()?'Fm':fvName()}
function cntRows(map,max,withFlag){
  const rows=[...map.entries()].sort((a,b)=>b[1].n-a[1].n||String(a[0]).localeCompare(String(b[0])));
  return el('div',{class:'cnt'},rows.map(([k,v])=>el('div',{class:'cr'},withFlag&&v.c?flag(v.c):null,el('span',{class:'cn',text:k}),
    el('span',{class:'bar'},el('i',{style:'width:'+Math.round(100*v.n/Math.max(1,max))+'%'})),el('b',{text:v.n}))));
}
const openLg=new Set();
function renderMine(){
  const sel=$('mtSel');
  if(sel.options.length!==cfg.n){
    sel.textContent='';cfg.order.slice().sort((a,b)=>a-b).forEach(t=>sel.append(el('option',{value:t,text:tn(t)})));
  }
  if(mtTeam==null||mtTeam>=cfg.n)mtTeam=me?me.team:cfg.order[0];
  sel.value=String(mtTeam);
  const box=$('mineBody');box.textContent='';
  const ro=(D.rosters[mtTeam]||[]).slice().sort((a,b)=>L.ROLES.indexOf(a.r)-L.ROLES.indexOf(b.r)||fvOf(b)-fvOf(a));
  const mantra=cfg.mode==='mantra',fm=useFm(),c=L.counts(ro);
  box.append(el('div',{class:'msum'},
    el('span',{class:'chipk'},'Giocatori',el('b',{text:mantra?ro.length+'/'+cfg.maxTot:ro.length})),
    el('span',{class:'chipk'},fvName()+' totale',el('b',{text:L.teamValue(cfg,ro)})),
    fm?el('span',{class:'chipk'},'Fm somma',el('b',{text:f2(ro.reduce((s,p)=>s+(p.mf||0),0))})):null));
  if(!ro.length){box.append(el('div',{class:'empty',text:'Nessun acquisto per ora.'}));return}
  // Top 11 (disposta come su un campo)
  const t=L.top11(cfg,ro,fm);
  let t11=null;
  if(t){
    t11=el('div',{class:'t11'},el('div',{class:'th'},el('h3',{text:'TOP 11 · '+t.module}),el('span',{text:'ottimizzata su '+(fm?'Fm (fantamedia)':fvName())+' · totale '+(fm?f2(t.total):t.total)})));
    const pitch=el('div',{class:'pitch'},el('div',{class:'pl pbox top'}),el('div',{class:'pl pbox bot'}),el('div',{class:'pl mid'}),el('div',{class:'pl circ'}));
    L.top11Layout(cfg,t).slice().reverse().forEach(line=>{
      const ln=el('div',{class:'pline'});
      line.forEach(s=>ln.append(s.p
        ?el('div',{class:'pp',title:s.p.n+' · '+s.p.t},el('span',{class:'ps',text:s.slot}),el('b',{class:'pn',text:s.p.n}),el('small',{text:fm?f2(s.v):s.v}))
        :el('div',{class:'pp empty'},el('span',{class:'ps',text:s.slot}),el('b',{class:'pn',text:'—'}))));
      pitch.append(ln);
    });
    t11.append(pitch);
    if(t.missing>0)t11.append(el('div',{class:'warn',text:'Rosa incompleta: mancano '+t.missing+' giocatori per coprire tutti i ruoli del modulo.'}));
  }
  // conteggi
  const byRole=new Map(),byTeam=new Map(),byLg=new Map();
  ro.forEach(p=>{
    byTeam.set(p.t,{n:(byTeam.get(p.t)?.n||0)+1,c:cfg.league==='euro'?p.c:''});
  });
  const trow=(lab,n,cls,extra)=>el('div',{class:'tr'+(cls?' '+cls:'')+(n?'':' z')},lab,extra||null,el('b',{text:n||'-'}));
  const roleBox=el('div',{class:'mbox mroles'},el('h3',{text:mantra?'Giocatori per ruolo Mantra':'Giocatori per ruolo'}));
  let cells;
  if(!mantra){
    cells=L.ROLES.map(r=>[r,c[r]+'/'+cfg.quota[r],r,c[r]]);
  }else{
    const mr=new Map();ro.forEach(p=>L.mantraRoles(p).forEach(x=>mr.set(x,(mr.get(x)||0)+1)));
    const ord=['Por','Dd','Ds','Dc','B','E','M','C','W','T','A','Pc'];
    cells=[...new Set([...ord,...mr.keys()])].map(k=>[k,String(mr.get(k)||0),'',mr.get(k)||0]);
  }
  const rg=el('div',{class:'rgrid',style:'grid-template-columns:repeat('+(mantra?6:cells.length)+',minmax(0,1fr))'});
  cells.forEach(([k,v,cl,n])=>rg.append(el('div',{class:'rc'+(n?'':' z')},el('span',{class:'tk '+cl,text:k}),el('b',{text:v}))));
  roleBox.append(rg);
  if(mantra)roleBox.append(el('div',{class:'lgh',text:'Un multiruolo conta in ogni suo ruolo.'}));
  const teamBox=el('div',{class:'mbox mteams'},el('h3',{text:'Giocatori per squadra reale'}));
  const tt2=el('div',{class:'ttab'});
  const teamRows=ents=>ents.sort((x,y)=>y[1].n-x[1].n||x[0].localeCompare(y[0])).map(([k,v])=>trow(el('span',{class:'tm'},crest(k,'sm',v.c),el('span',{class:'tmn2',title:k,text:k.slice(0,3).toUpperCase()})),v.n));
  if(cfg.league==='euro'){
    const lgs=new Map();
    byTeam.forEach((v,k)=>{const g=v.c||'Altro';if(!lgs.has(g))lgs.set(g,{n:0,t:[]});const o=lgs.get(g);o.n+=v.n;o.t.push([k,v])});
    [...lgs.entries()].sort((x,y)=>y[1].n-x[1].n||x[0].localeCompare(y[0])).forEach(([g,o])=>{
      const d=el('details',{class:'lgd'},el('summary',{class:'tr'},el('span',{class:'tm'},flag(g)||'',el('span',{class:'tmn2',text:g}),el('i',{class:'chev',text:'▾'})),el('b',{text:o.n})),el('div',{class:'sub'},teamRows(o.t)));
      if(openLg.has(g))d.open=true;
      d.addEventListener('toggle',()=>{d.open?openLg.add(g):openLg.delete(g)});
      tt2.append(d);
    });
  }else teamRows([...byTeam.entries()]).forEach(r=>tt2.append(r));
  teamBox.append(tt2);
  // rosa completa
  const rose=el('div',{class:'mbox mrose rb'},el('h3',{text:'Rosa completa'}));
  L.ROLES.forEach(r=>{
    const g=ro.filter(p=>p.r===r);if(!g.length)return;
    rose.append(el('div',{class:'rg',text:L.RNAME[r].toUpperCase()+' ('+g.length+')'}));
    g.forEach(p=>rose.append(el('div',{class:'pr'},el('span',{},crest(p.t,'xs',p.c),rtag(p),p.n,el('small',{class:'tmn',text:' · '+p.t})),
      el('b',{text:fm?f2(p.mf)+' · '+fvOf(p):fvOf(p)}))));
  });
  box.append(el('div',{class:'mlay'},rose,el('div',{class:'mright'},roleBox,teamBox,t11)));
}
function freeList(){
  const q=fq.trim().toLowerCase(),mant=cfg.mode==='mantra';
  let l=D.free.filter(p=>(!fRoleF||(mant?L.mantraRoles(p).includes(fRoleF):p.r===fRoleF))&&(!q||(p.n+' '+p.t+' '+(p.c||'')).toLowerCase().includes(q)));
  const key={fvm:p=>fvOf(p),fm:p=>p.mf||0,mv:p=>p.mv||0,pv:p=>p.g||0}[fSort];
  l=l.sort(fSort==='n'?(a,b)=>a.n.localeCompare(b.n):fSort==='ext'?(a,b)=>(ext[a.id]||0)-(ext[b.id]||0)||fvOf(b)-fvOf(a)||a.n.localeCompare(b.n):(a,b)=>key(b)-key(a)||fvOf(b)-fvOf(a)||a.n.localeCompare(b.n));
  return l;
}
const packIds=()=>new Set(st&&st.pack&&st.pack.items?[].concat(...st.pack.items):[]);
async function saveListone(list,msg){
  try{
    await db.set(AR()+'/players',L.packPlayers(list));
    await db.update(AR()+'/cfg',{nPlayers:list.length,plv:Date.now()});
    players=list;plvSeen=cfg.plv;changed();toast(msg);
  }catch(e){toast('Operazione non riuscita: '+e.message,true)}
}
function delBtn(p){
  const k='dp'+p.id,b=el('button',{class:'ib sm frdel'+(isArmC(k)?' armed':''),type:'button',title:'Togli dal listone','aria-label':'Togli '+p.n+' dal listone',
    onclick:dbl(k,'Togliere '+p.n+' dal listone?',()=>{
      if(st.phase!=='paused'){toast("Metti in pausa l'asta per modificare il listone.",true);return}
      if(packIds().has(p.id)){toast(p.n+" è nel pacchetto in corso: non si può togliere.",true);return}
      if(D.taken.has(p.id)){toast(p.n+' è già stato acquistato.',true);return}
      saveListone(players.filter(x=>x.id!==p.id),p.n+' tolto dal listone.');
    })});
  setIco(b,'trash');return b;
}
async function reloadListone(file){
  const m=$('fMsg');m.className='hint';m.textContent='Lettura in corso…';
  let r;try{r=await readListoneFile(file)}catch(e){r={players:[],errors:[e.message],warnings:[]}}
  if(r.errors.length||!r.players.length){m.className='hint err';m.textContent='✗ '+(r.errors[0]||'Il file non contiene giocatori.');return}
  if(cfg.league==='euro'&&!r.players.some(p=>p.c)){m.className='hint err';m.textContent='✗ Per le Euroleghe il listone deve avere la colonna Nazione.';return}
  const keep=new Set([...D.taken,...packIds()]),ids=new Set(r.players.map(p=>p.id)),old=new Map(players.map(p=>[p.id,p]));
  const kept=[...keep].filter(i=>!ids.has(i)&&old.has(i)).map(i=>old.get(i));
  const merged=[...r.players,...kept];
  m.textContent='';
  const go=el('button',{class:'btn go sm',type:'button',text:'Conferma: '+merged.length+' giocatori',
    onclick:dbl('rl','Sostituire il listone con il nuovo file ('+merged.length+' giocatori)? Gli acquisti già fatti restano.',()=>{
      if(st.phase!=='paused'){toast("Metti in pausa l'asta per modificare il listone.",true);return}
      m.textContent='';saveListone(merged,'Listone aggiornato: '+merged.length+' giocatori.');
    })});
  m.append('File letto: '+r.players.length+' giocatori'+(kept.length?' (+'+kept.length+' già acquistati/in pacchetto non presenti nel file, mantenuti)':'')+'. ',go);
}
function renderFree(){
  const fm=useFm();
  const so=$('fSort'),opts=[['fvm',fvName()],...(fm?[['fm','Fantamedia (Fm)'],['mv','Media voto (Mv)']]:[]),['pv','Presenze (Pv)'],...(cfg.kind==='pack'?[['ext','Estrazioni (meno prima)']]:[]),['n','Nome']];
  if(so.options.length!==opts.length){so.textContent='';opts.forEach(([v,t])=>so.append(el('option',{value:v,text:t})))}
  if(!opts.some(o=>o[0]===fSort))fSort='fvm';so.value=fSort;
  const rf=$('fRole'),mantF=cfg.mode==='mantra';
  if(rf.dataset.m!==cfg.mode){
    rf.textContent='';rf.dataset.m=cfg.mode;fRoleF='';
    [['Tutti',''],...(mantF?['Por','Dd','Ds','Dc','B','E','M','C','W','T','A','Pc'].map(r=>[r,r]):L.ROLES.map(r=>[r,r]))].forEach(([t,v])=>rf.append(el('button',{type:'button','data-v':v,text:t,onclick:()=>{fRoleF=fRoleF===v?'':v;fMax=40;renderFree()}})));
  }
  [...rf.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===fRoleF)));
  const canEd=isAdmin&&st.phase==='paused';
  $('fAdm').hidden=!isAdmin;$('fReload').disabled=!canEd;
  {const rb=$('fExtReset');rb.hidden=cfg.kind!=='pack';rb.disabled=!(st.phase==='paused'||st.phase==='lobby')||!Object.keys(ext).length}
  if(isAdmin&&!canEd&&!$('fMsg').firstChild)$('fMsg').textContent='Per modificare il listone metti in pausa l\'asta.';
  if(canEd&&$('fMsg').textContent==="Per modificare il listone metti in pausa l'asta.")$('fMsg').textContent='';
  const l=freeList();$('freeCnt').textContent='('+l.length+' su '+D.free.length+')';
  const box=$('freeBody');box.textContent='';
  if(!l.length){box.append(el('div',{class:'empty',text:'Nessun giocatore libero con questi filtri.'}));return}
  l.slice(0,fMax).forEach(p=>{
    const asg=isAdmin&&st.phase==='paused';
    if(asg&&assignId===p.id){box.append(assignPanel(p))}
    box.append(el('div',{class:'frow'+(asg?' asg':''),title:asg?'Clicca per assegnare il giocatore a una squadra':null,onclick:asg?ev=>{if(ev.target.closest('button'))return;assignId=assignId===p.id?null:p.id;assignTeam=null;renderFree()}:null},crest(p.t,'sm',p.c),
      el('div',{class:'nm'},el('div',{class:'n',text:p.n}),el('div',{class:'s'},rtag(p),el('span',{text:p.t}),...(cfg.league==='euro'&&p.c?[flag(p.c),el('span',{text:p.c})]:[]))),
      el('div',{class:'st'},
        fm?el('div',{class:'lo'},el('small',{text:'Mv'}),el('b',{text:f2(p.mv)})):null,
        fm?el('div',{class:'lo'},el('small',{text:'Fm'}),el('b',{text:f2(p.mf)})):null,
        el('div',{class:'lo'},el('small',{text:'Pv'}),el('b',{text:p.g||'–'})),
        cfg.kind==='pack'?el('div',{class:'ex',title:'Quante volte è stato estratto in un pacchetto'},el('small',{text:'Estr.'}),el('b',{text:ext[p.id]||0})):null,
        el('div',{},el('small',{text:fvName()}),el('b',{class:'main',text:fvOf(p)})),
        canEd?delBtn(p):null)));
  });
  if(l.length>fMax)box.append(el('button',{class:'btn sm',text:'Mostra altri ('+(l.length-fMax)+')',onclick:()=>{fMax+=40;renderFree()}}));
}
function syncRoseBtn(){const ds=[...document.querySelectorAll('#roseList details')];$('roseAll').textContent=ds.length&&ds.every(d=>d.open)?'Comprimi tutte':'Espandi tutte'}
function renderRose(){
  const box=$('roseList');box.textContent='';
  (st.order.length?st.order:cfg.order).forEach(t=>{
    const ro=D.rosters[t].slice().sort((a,b)=>L.ROLES.indexOf(a.r)-L.ROLES.indexOf(b.r)||fvOf(b)-fvOf(a));
    const c=L.counts(ro);
    const sum=cfg.mode==='mantra'?ro.length+'/'+cfg.maxTot+' (min '+cfg.minTot+')':L.ROLES.map(r=>r+' '+c[r]+'/'+cfg.quota[r]).join(' · ');
    const body=el('div',{class:'rb'});
    if(isAdmin&&st.phase==='paused'){ // modifica nome (e Disassocia, sotto) solo ad asta in pausa: altrimenti la vista è come quella dei partecipanti
      const inp=el('input',{class:'meinp',maxlength:'24',value:tn(t),'aria-label':'Nome squadra'});
      inp.onchange=()=>adminRename(t,inp.value);
      body.append(el('div',{class:'acct'},el('span',{text:'Nome squadra'}),inp));
    }
    if(isAdmin&&st.phase==='paused'){
      const tv=teams[t],k='rel'+t;
      body.append(el('div',{class:'acct'},el('span',{text:tv?'Account: '+(tv.name||'—'):'Squadra libera: un partecipante può collegarsi'}),
        tv?el('button',{class:'btn red sm'+(isArmC(k)?' armed':''),type:'button',text:isArmC(k)?'Conferma?':'Disassocia',onclick:dbl(k,'Disassociare l\'account da '+tn(t)+'? Un altro partecipante potrà collegarsi.',()=>releaseTeam(t))}):null));
    }
    L.ROLES.forEach(r=>{
      const g=ro.filter(p=>p.r===r);if(!g.length)return;
      body.append(el('div',{class:'rg',text:L.RNAME[r].toUpperCase()}));
      g.forEach(p=>body.append(el('div',{class:'pr'},el('span',{},crest(p.t,'xs',p.c),rtag(p),p.n),el('b',{text:fvOf(p)}))));
    });
    if(!ro.length)body.append(el('div',{class:'empty',text:'Nessun acquisto.'}));
    const d=el('details',{class:'rcard'+(me&&me.team===t?' me':'')},
      el('summary',{},el('span',{},el('span',{text:tn(t),'data-tip':acct(t)}),el('small',{text:sum})),el('b',{text:L.teamValue(cfg,ro)})),body);
    d.open=roseOpen.has(t);d.ontoggle=()=>{d.open?roseOpen.add(t):roseOpen.delete(t);syncRoseBtn()};
    box.append(d);
  });
  syncRoseBtn();
}
function renderHist(){
  const box=$('histList');box.textContent='';
  if(!D.list.length){box.append(el('div',{class:'empty',text:'Ancora nessun acquisto.'}));return}
  const canUndo=isAdmin&&st.phase==='paused';
  if(isAdmin&&!canUndo)box.append(el('div',{class:'hint',text:"Per annullare acquisti o interi pacchetti metti prima in pausa l'asta."}));
  const perRound=new Map();D.list.forEach(k=>perRound.set(k.r,(perRound.get(k.r)||0)+1));
  let lastR=null;
  D.list.slice().reverse().slice(0,300).forEach(k=>{
    if(cfg.kind==='pack'&&k.r>0&&k.r!==lastR){
      box.append(el('div',{class:'hgrp'},el('b',{text:'Pacchetto · giro '+k.r}),el('span',{text:perRound.get(k.r)+' acquisti'}),
        canUndo?el('button',{class:'btn red sm'+(isArmC('upk'+k.r)?' armed':''),text:isArmC('upk'+k.r)?'Conferma?':'Elimina pacchetto',
          onclick:dbl('upk'+k.r,'Eliminare tutti i '+perRound.get(k.r)+' acquisti del pacchetto del giro '+k.r+'?',()=>undoPackRound(k.r))}):null));
    }
    lastR=k.r;
    const names=k.ids.map(i=>{const p=D.byId.get(i);return p?p.n+' ('+p.r+', '+p.t+')':'#'+i}).join(' + ');
    const tag={1:'CASUALE',2:'AUTO',3:'IMPORT',4:'ADMIN'}[k.a];
    box.append(el('div',{class:'hrow'},el('span',{class:'no',text:'#'+k.s}),
      el('div',{},el('div',{},el('b',{text:tn(k.t),'data-tip':acct(k.t)}),' → '+names,tag?el('span',{class:'au',text:tag}):null),
        el('div',{class:'t',text:(k.a===4?'Assegnato dall\'admin · ':k.r?'Giro '+k.r+' · ':'')+(k.ts?new Date(k.ts).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):'')})),
      canUndo?el('button',{class:'btn red sm'+(isArmC('undo'+k.k)?' armed':''),text:isArmC('undo'+k.k)?'Conferma?':'Annulla',onclick:dbl('undo'+k.k,'Annullare l\'acquisto di '+k.ids.map(i=>D.byId.get(i)?.n).join(' + ')+' ('+tn(k.t)+')?',()=>undo(k.k))}):null));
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
  const has=st.cur>=0&&(st.phase==='running'||st.phase==='paused'),secs0=(st.turnSecs||cfg.callSecs||30)*1000,ms=Math.min(remaining(),secs0);
  const txt=has?fmtT(ms):'--',low=st.phase==='running'&&has&&ms<=5000;
  const c=$('clock');c.textContent=txt;c.classList.toggle('low',low);c.classList.toggle('off',st.phase!=='running'||!has);
  const secs=(st.turnSecs||cfg.callSecs||30)*1000;
  $('tbar').style.width=has?Math.min(100,ms/secs*100)+'%':'0';
  const tc=$('ttClk');tc.textContent=txt;$('topTimer').classList.toggle('low',low);
  const mc=$('miniClock');mc.textContent=has?txt:'';mc.classList.toggle('low',low);mc.classList.toggle('mine',!!(me&&st.cur===me.team&&st.phase==='running'));
}
{const sc=()=>document.body.classList.toggle('scrolled',scrollY>150);addEventListener('scroll',sc,{passive:true});sc()}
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
  updateClock();updateNextFx();
  if(++alertT%4===0){alertCheck();if(isAdmin&&(st.phase==='running'||st.phase==='paused')&&!wl&&Date.now()>=wlNext){wlNext=Date.now()+5000;wakeOn()}else if(isAdmin&&st.phase==='done')releaseWake()}
  if(isAdmin&&cfg.kind==='pack'&&st.phase==='running'&&!st.pack){
    if(cfg.autoPack&&(st.packNo||0)>=1){
      if(!st.nextAt&&autoKey!==st.v&&autoBlock!==st.v){autoKey=st.v;exclusive(async()=>{if(st.phase==='running'&&!st.pack&&!st.nextAt)await writeState({...st,v:st.v+1,nextAt:db.now()+3000})})}
      else if(st.nextAt&&db.now()>=st.nextAt&&autoKey2!==st.v){autoKey2=st.v;extractPack()}
    }else if(st.nextAt&&autoKey!==st.v){autoKey=st.v;exclusive(async()=>{const {nextAt,...s}=st;await writeState({...s,v:st.v+1})})}
  }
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
  if(cfg.kind==='draft'&&cfg.tmo==='none')return;
  if(cfg.kind==='draft'&&cfg.tmo==='pass'){
    await writeState(L.passTurn(cfg,st,players,picks,db.now()));
    toast(tn(t)+': tempo scaduto, turno saltato.');return;
  }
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
  const ids=L.arr(v.ids).map(Number);let m='';
  const tv=teams[t];
  if(!tv||tv.uid!==v.u)m='Questa squadra non è associata al tuo account.';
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
  try{await db.set(AR()+'/calls/'+me.team,{u:db.uid,ids,n})}catch(e){clearTimeout(pendingCall.t);pendingCall=null;toast('Invio non riuscito: '+e.message,true);schedule()}
}
const resetMine=()=>{if(mtTeam!=null){mtTeam=null;if(cfg&&D&&st)renderMine()}};
let autoBlock=-1;
async function extractPack(){
  await exclusive(async()=>{
    if(st.phase!=='running'||st.pack)return;
    // "casuale": il sistema sceglie a sorte tra i tipi ancora estraibili, provando gli altri se uno non è utilizzabile
    let cand=[packRole];
    if(packRole==='rnd')cand=shuffle(L.packRoles(cfg,D));
    let ns=null,used='';
    for(const r of cand){ns=L.extractPack(cfg,st,D,db.now(),r,rnd,ext);if(ns){used=r;break}}
    if(!ns){
      if(st.nextAt){const {nextAt,...s0}=st;autoBlock=st.v+1;await writeState({...s0,v:st.v+1})}  // niente più conto alla rovescia bloccato
      toast("Nessuna squadra può scegliere da questo pacchetto: cambia tipo o termina l'asta.",true);return}
    delete ns.nextAt;if(ns.deadline)ns.deadline+=Math.round(REV_N(ns.pack.items.length)*1000); // il tempo di scelta parte a carte scoperte
    await writeState(ns);
    {const e2={...ext},ch=L.bumpExt(e2,ns.pack.items);ext=e2;db.update(AR()+'/ext',ch).catch(()=>{})}
    if(packRole==='rnd'&&used)toast('Estratto un pacchetto di '+L.PNAME[used]+'.');
  });
}
async function startAsta(){
  if(!isAdmin)return;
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
  await exclusive(async()=>{if(st.phase==='running'&&st.cur>=0)await writeState(L.passTurn(cfg,st,players,picks,db.now()))});
}
async function endAsta(){
  await exclusive(async()=>writeState({...st,v:st.v+1,phase:'done',cur:-1,deadline:0,remain:0}));
}
let assignId=null,assignTeam=null;
function assignPanel(p){
  const sel=el('select',{},el('option',{value:'',text:'Scegli la squadra…'}),...Array.from({length:cfg.n},(_,i)=>el('option',{value:i,text:tn(i)})));
  if(assignTeam!=null)sel.value=assignTeam;
  sel.onchange=()=>{assignTeam=sel.value===''?null:+sel.value;renderFree()};
  const ok=el('button',{class:'btn sm'+(isArmC('asg')?' armed':''),text:isArmC('asg')?'Conferma?':'Assegna',
    onclick:ev=>{if(assignTeam==null){toast('Scegli la squadra.',true);return}
      dbl('asg','Assegnare '+p.n+' a '+tn(assignTeam)+'?',()=>assignPlayer(p.id,assignTeam))(ev)}});
  return el('div',{class:'asgp'},el('span',{text:'Vuoi assegnare '+p.n+' a:'}),sel,ok,
    el('button',{class:'btn sm',text:'Annulla',onclick:()=>{assignId=null;assignTeam=null;renderFree()}}));
}
async function assignPlayer(id,t){
  await exclusive(async()=>{
    if(!isAdmin||st.phase!=='paused')return;
    const r=L.adminAssign(cfg,st,players,picks,{t,id},db.now());
    if(r.err){toast(r.err,true);return}
    assignId=null;assignTeam=null;
    await writeState(r.state,{['picks/'+r.key]:r.pick});
    toast('Giocatore assegnato a '+tn(t)+'.');
  });
}
async function reactivateAsta(){
  await exclusive(async()=>{
    if(st.phase!=='done')return;
    const ns=L.reopenPaused(cfg,st,players,picks);if(!ns)return;
    await writeState(ns);toast('Asta riaperta in pausa: puoi annullare un acquisto, assegnare un giocatore o cambiare le regole, poi premi Riprendi.');
  });
}
async function undo(key){
  if(!isAdmin)return;const k=picks[key];if(!k)return;
  if(st.phase!=='paused'){toast('Per annullare un acquisto metti prima in pausa l\'asta.',true);return}
  await exclusive(async()=>{
    const r=L.undoPick(cfg,st,players,picks,key);if(!r)return;
    await writeState(r.state,{['picks/'+key]:null});
    toast('Acquisto annullato, ordine ricalcolato. Asta in pausa: premi Riprendi.');
  });
}
async function undoPackRound(round){
  if(!isAdmin||st.phase!=='paused'){toast('Per eliminare un pacchetto metti prima in pausa l\'asta.',true);return}
  await exclusive(async()=>{
    const r=L.undoPack(cfg,st,players,picks,round);if(!r)return;
    const upd={};r.keys.forEach(k=>upd['picks/'+k]=null);
    await writeState(r.state,upd);
    toast('Pacchetto eliminato ('+r.keys.length+' acquisti), ordine ricalcolato. Asta in pausa.');
  });
}
async function deleteAsta(){
  if(!isAdmin)return;
  await exclusive(async()=>{
    deleting=true;
    try{await db.remove(AR())}
    catch(e){deleting=false;toast('Eliminazione non riuscita: '+e.message+'. Le regole Firebase aggiornate sono state pubblicate?',true);return}
    db.remove(UA()+id).catch(()=>{});
    dead=true;clearInterval(tickT);
    location.hash='#/';
  });
}
function exportHistCsv(){
  const q=s=>{s=String(s==null?'':s);return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const mant=cfg.mode==='mantra',rows=[['Giocatore','Ruolo','Squadra reale','Orario acquisto','Valore ('+(mant?'FVM M':'FVM')+')','Fantasquadra','Pacchetto (giro)','Turno di chiamata'].map(q).join(';')];
  const cnt=new Map(),pad=n=>String(n).padStart(2,'0');
  D.list.forEach(k=>{
    const n=k.r?(cnt.set(k.r,(cnt.get(k.r)||0)+1),cnt.get(k.r)):'';
    const d=k.ts?new Date(k.ts):null,ora=d?pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()+' '+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds()):'';
    k.ids.forEach(i=>{const p=D.byId.get(i);
      rows.push([p?p.n:'#'+i,p?(mant&&p.rm?p.rm:p.r):'',p?p.t:'',ora,p?L.fvmOf(p,cfg.mode):'',tn(k.t),k.r?k.r:'',n].map(q).join(';'))});
  });
  const name=(cfg.name||'asta').replace(/[^\p{L}\p{N} ._-]/gu,'').trim()||'asta';
  const a=el('a',{href:URL.createObjectURL(new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'})),download:'Storico '+name+'.csv'});
  document.body.append(a);a.click();a.remove();
}
function exportCsv(){
  const name=(cfg.name||'asta').replace(/[^\p{L}\p{N} ._-]/gu,'').trim()||'asta';
  const a=el('a',{href:URL.createObjectURL(new Blob([L.buildCsv(cfg,D)],{type:'text/csv;charset=utf-8'})),download:'Asta '+name+'.csv'});
  document.body.append(a);a.click();a.remove();
}
async function copyLink(){
  const url=location.href.split('#')[0]+'#/'+id;
  try{await navigator.clipboard.writeText(url);toast("Link copiato: chi lo apre entra (con account Google o come ospite) e sceglie la squadra.")}
  catch(e){
    const ta=el('textarea',{style:'position:fixed;opacity:0',readonly:true});ta.value=url;document.body.append(ta);ta.select();
    let ok=false;try{ok=document.execCommand('copy')}catch(_){}ta.remove();
    toast(ok?'Link copiato.':'Copia il link dalla sala d\'attesa o dalla barra degli indirizzi.',!ok);
  }
}

/* ---- Opzioni (in pausa) ---- */
function openOptions(){
  if(!isAdmin||!st||st.phase!=='paused')return;
  const dg=$('dlgOpt');dg.dataset.mode=cfg.mode;dg.dataset.kind=cfg.kind;
  fillRules('o',cfg);$('oSize').min=cfg.n;$('oMsg').textContent='';
  const ow=()=>showPackWarn($('oPackWarn'),cfg.kind==='pack'?L.packCheck(L.normCfg({...cfg,...readRules('o')}),players,D.rosters,D.taken):null);
  dg.oninput=ow;ow();
  dg.showModal();
}
async function saveOptions(){
  const m=$('oMsg');m.textContent='';
  const r=readRules('o'),c={...cfg,...r};
  const e=checkRules(c,players,D.rosters);if(e){m.textContent=e;return}
  $('oSave').disabled=true;
  try{await db.update(AR()+'/cfg',clean(r));$('dlgOpt').close();toast('Opzioni aggiornate. Premi Riprendi per continuare.')}
  catch(err){m.textContent='Salvataggio non riuscito: '+err.message}
  $('oSave').disabled=false;
}
const closeHist=()=>document.body.classList.remove('hist-open');

/* ================= Eventi ================= */
function bindStatic(){
  $('btnLogin').onclick=async()=>{
    const e=$('loginErr');e.textContent='';
    try{await db.login();if(db.uid)location.reload()}
    catch(err){e.textContent=({'auth/popup-closed-by-user':'Accesso annullato.','auth/cancelled-popup-request':'Accesso annullato.','auth/unauthorized-domain':'Dominio non autorizzato: aggiungilo in Firebase → Authentication → Impostazioni → Domini autorizzati.','auth/operation-not-allowed':'Accesso Google non abilitato in Firebase → Authentication → Metodo di accesso.'})[err.code]||('Accesso non riuscito: '+(err.message||err))}
  };
  $('btnGuest').onclick=async()=>{
    const e=$('loginErr');e.textContent='';
    try{await db.guest();location.reload()}
    catch(err){e.textContent=err.code==='auth/operation-not-allowed'||err.code==='auth/admin-restricted-operation'?"L'ingresso come ospite non è abilitato: l'amministratore deve attivare l'accesso Anonimo in Firebase → Authentication.":'Accesso non riuscito: '+(err.message||err.code)}
  };
  const guestGo=async()=>{
    const e=$('loginErr');e.textContent='';
    const v=$('guestCodeIn').value.trim(),m=v.match(/#\/([^/\s?]+)/),code=(m?m[1]:v).replace(/[^A-Za-z0-9]/g,'').toUpperCase();
    if(!code||/^(NUOVA|ADMIN)$/.test(code)){e.textContent="Inserisci il codice o il link dell'asta.";return}
    const bt=$('btnGuestCode');bt.disabled=true;
    try{
      try{await db.guest()}catch(err){e.textContent=err.code==='auth/operation-not-allowed'||err.code==='auth/admin-restricted-operation'?"L'ingresso come ospite non è abilitato: l'amministratore deve attivare l'accesso Anonimo in Firebase → Authentication.":'Accesso non riuscito: '+(err.message||err.code);return}
      let ok=false;try{ok=!!(await db.get('auctions/'+code+'/cfg'))}catch(err){}
      if(!ok){await db.guestDrop();e.textContent='Nessuna asta con questo codice: controlla di averlo copiato bene.';return}
      location.hash='#/'+code;location.reload();
    }finally{bt.disabled=false}
  };
  $('btnGuestCode').onclick=guestGo;$('guestCodeIn').onkeydown=ev=>{if(ev.key==='Enter')guestGo()};
  $('bNotif').onclick=toggleNotif;
  $('logout').onclick=async()=>{try{await db.logout()}catch(e){}location.hash='#/';location.reload()};
  const go=()=>{
    const v=$('joinCode').value.trim(),m=v.match(/#\/([^/\s?]+)/),code=(m?m[1]:v).replace(/[^A-Za-z0-9]/g,'').toUpperCase();
    if(code)location.hash='#/'+code;
  };
  $('joinBtn').onclick=go;$('joinCode').onkeydown=e=>{if(e.key==='Enter')go()};
}
function bindUi(){
  $('oRules').innerHTML=rulesHtml('o');
  $('shCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('shLink').value);toast('Link copiato.')}catch(e){$('shLink').select()}};
  $('btnStart').onclick=ev=>{const miss=cfg.order.filter(t=>!teams[t]||!isOn(t));
    if(!miss.length)return startAsta();
    dbl('start','Non tutte le squadre sono collegate ('+miss.map(tn).join(', ')+'). Avviare comunque?',startAsta)(ev)};
  $('btnShuffle').onclick=dbl('shuf','Sorteggiare di nuovo l\'ordine di prima chiamata?',()=>{if(st.phase==='lobby')saveOrder(shuffle(cfg.order))});
  gkBoxInit($('lbGkBox'),'lb');$('lbGkBox').addEventListener('input',()=>{trimKeep.clear();gkSync('lb',players,cfg.kind)});
  $('btnTrim').onclick=ev=>{
    if(!isAdmin||st.phase!=='lobby')return;
    const pct=getNum('trimPct',30);if(!(pct>=0&&pct<=300)){toast('La percentuale deve essere tra 0 e 300.',true);return}
    const gk=readGk('lb'),plan=L.trimPlan(players,cfg,pct,D.taken,trimKeep,gk);
    const show=()=>trimReport($('trimMsg'),L.trimPlan(players,cfg,getNum('trimPct',30),D.taken,trimKeep,readGk('lb')),' Non ancora applicato.',{keep:trimKeep,onChange:show});
    if(!plan.cand.length){trimReport($('trimMsg'),plan);toast('Nessun giocatore da escludere con questi parametri.');return}
    show();
    if(!plan.removed.length){toast('Hai scelto di tenere tutti i giocatori: nessun taglio da applicare.');return}
    dbl('trim','Escludere '+plan.removed.length+' giocatori dal listone dell\'asta?',async()=>{
      try{
        const pl=L.trimPlan(players,cfg,pct,D.taken,trimKeep,readGk('lb'));
        await db.set(AR()+'/players',L.packPlayers(pl.kept));
        await db.update(AR()+'/cfg',{nPlayers:pl.kept.length,trim:pct});
        players=pl.kept;trimKeep.clear();changed();
        $('trimMsg').textContent='';toast('Listone ridotto: '+pl.kept.length+' giocatori ('+pl.removed.length+' esclusi).');
      }catch(e){toast('Operazione non riuscita: '+e.message,true)}
    })(ev);
  };
  $('fExtReset').onclick=dbl('extrst','Azzerare i conteggi delle estrazioni? Da ora tutti i giocatori risulteranno mai estratti.',async()=>{
    if(!isAdmin||!(st.phase==='paused'||st.phase==='lobby'))return toast("Metti in pausa l'asta per azzerare le estrazioni.",true);
    try{await db.remove(AR()+'/ext');ext={};changed();toast('Conteggi delle estrazioni azzerati.')}catch(e){toast('Operazione non riuscita: '+e.message,true)}
  });
  $('fReload').onclick=()=>{if(st.phase!=='paused')return toast("Metti in pausa l'asta per modificare il listone.",true);$('fFile').click()};
  $('fFile').onchange=async()=>{const f=$('fFile').files[0];$('fFile').value='';if(f)await reloadListone(f)};
  $('btnExport0').onclick=exportCsv;$('bExport').onclick=exportCsv;$('histCsv').onclick=exportHistCsv;
  const delMsg=()=>"Eliminare definitivamente l'asta? Vengono cancellati configurazione, listone, rose e storico.";
  $('btnDel').onclick=dbl('del',delMsg(),deleteAsta);$('bDel').onclick=dbl('del',delMsg(),deleteAsta);
  $('bLink').onclick=copyLink;
  $('bPause').onclick=togglePause;
  $('bPass').onclick=ev=>dbl('pass','Passare il turno a '+tn(st.cur)+'? Potrà chiamare nel giro successivo.',passTurn)(ev);
  const endH=dbl('end',"Terminare l'asta? Le rose restano come sono. Potrai riattivarla.",endAsta);
  $('bEnd').onclick=ev=>st&&st.phase==='done'?dbl('reopen','Confermi di voler riaprire l\'asta (andrà in pausa)?',reactivateAsta)(ev):endH(ev);
  $('bOpt').onclick=openOptions;$('oSave').onclick=saveOptions;$('oCancel').onclick=()=>$('dlgOpt').close();
  $('bHist').onclick=()=>{$('secHist').click();setTimeout(()=>{const p=$('pHist');p&&p.scrollIntoView({behavior:'smooth',block:'start'})},30)};
  $('histClose').onclick=()=>{const m=document.querySelector('.tabbar [data-t=hist]');if(m&&m.offsetParent)m.click();else document.querySelector('#secTabs [data-s=rose]').click()};
  $('ordMore').onclick=()=>{$('orderRow').classList.toggle('open');renderStatus()};
  let qt=null;$('q').oninput=()=>{clearTimeout(qt);qt=setTimeout(()=>{qtxt=$('q').value;showMax=60;renderCall()},120)};
  $('roseAll').onclick=()=>{
    const ds=[...document.querySelectorAll('#roseList details')],open=ds.some(d=>!d.open);
    ds.forEach(d=>{d.open=open;});(st.order.length?st.order:cfg.order).forEach(t=>open?roseOpen.add(t):roseOpen.delete(t));
    $('roseAll').textContent=open?'Comprimi tutte':'Espandi tutte';
  };
  $('mtSel').onchange=()=>{mtTeam=Number($('mtSel').value);renderMine()};
  $('fq').oninput=()=>{fq=$('fq').value;fMax=40;renderFree()};
  $('fSort').onchange=()=>{fSort=$('fSort').value;fMax=40;renderFree()};
  document.querySelectorAll('#secTabs [data-s]').forEach(b=>b.onclick=()=>{
    if(b.dataset.s!=='mine')resetMine();
    $('vRun').dataset.sec=b.dataset.s;
    document.querySelectorAll('#secTabs [data-s]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  });
  document.querySelectorAll('.tabbar [data-t]').forEach(b=>b.onclick=()=>{
    // la Chiamata è sempre aperta; le altre sezioni si aprono sotto e si richiudono ritoccando il pulsante
    const on=$('vRun').dataset.tab!==b.dataset.t;
    if(!(on&&b.dataset.t==='mine'))resetMine();
    $('vRun').dataset.tab=on?b.dataset.t:'';
    document.querySelectorAll('.tabbar [data-t]').forEach(x=>x.setAttribute('aria-pressed',String(on&&x===b)));
    if(on){const pn=$({free:'pFree',rose:'pRose',mine:'pMine',hist:'pHist'}[b.dataset.t]);if(pn)setTimeout(()=>pn.scrollIntoView({behavior:'smooth',block:'start'}),30)}
  });
}
