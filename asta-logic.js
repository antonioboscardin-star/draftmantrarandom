/* Logica pura dell'asta: nessun DOM, nessun Firebase. Testabile in Node. */
export const ROLES=['P','D','C','A'];
export const RNAME={P:'Portieri',D:'Difensori',C:'Centrocampisti',A:'Attaccanti',M:'Giocatori di movimento'};
export const PNAME={P:'portieri',D:'difensori',C:'centrocampisti',A:'attaccanti',M:'giocatori di movimento'};
export const arr=x=>x==null?[]:Array.isArray(x)?x.slice():Object.values(x);
const norm=s=>String(s==null?'':s).trim().toLowerCase().replace(/[\s_.\-]+/g,'');
const num=x=>{const v=Number(String(x).replace(',','.'));return Number.isFinite(v)?v:NaN};

/* ---------- Listone ---------- */
const ALIAS={id:['id','codice','codicegiocatore'],r:['r','ruolo'],rm:['rm','ruolom','ruolomantra'],n:['nome','giocatore'],
  t:['squadra','team'],c:['nazione','paese'],f:['fvm'],fm:['fvmm'],g:['pv','pg','presenze','partitegiocate','giocate'],mf:['fm','fantamedia'],mv:['mv','mediavoto'],
  p:['coppia','blocco','bloccoporta','coppiaportieri','coppieportieri','pair']};
const LABEL={id:'Id',r:'R',n:'Nome',t:'Squadra',f:'FVM'};

export function parseListone(rows){
  const out={players:[],warnings:[],errors:[],hasNation:false,hasPair:false,pairs:0};
  let h=-1;
  for(let i=0;i<Math.min(rows.length,15);i++){const c=(rows[i]||[]).map(norm);if(c.includes('id')&&c.includes('nome')){h=i;break}}
  if(h<0){out.errors.push('Intestazione non trovata: servono almeno le colonne Id e Nome.');return out}
  const head=rows[h].map(norm),col={};
  for(const k in ALIAS){const j=head.findIndex(x=>ALIAS[k].includes(x));if(j>=0)col[k]=j}
  for(const k of Object.keys(LABEL))if(col[k]===undefined)out.errors.push('Colonna mancante: '+LABEL[k]);
  if(out.errors.length)return out;
  if(col.fm===undefined)out.warnings.push('Colonna "FVM M" assente: per il Mantra uso FVM.');
  if(col.rm===undefined)out.warnings.push('Colonna "RM" assente: il ruolo Mantra non sarà mostrato.');
  if(col.g===undefined)out.warnings.push('Colonna "Pv" (presenze) assente: i tagli automatici useranno solo il FVM.');
  out.hasNation=col.c!==undefined;out.hasPair=col.p!==undefined;
  const seen=new Set(),dup=[];let badRole=0,badFvm=0;
  for(let i=h+1;i<rows.length;i++){
    const r=rows[i]||[];if(r[col.id]===''||r[col.id]==null)continue;
    const id=num(r[col.id]);if(!Number.isInteger(id)){out.warnings.push('Riga '+(i+1)+': Id non valido, saltata.');continue}
    const role=String(r[col.r]).trim().toUpperCase().charAt(0);
    if(!ROLES.includes(role)){badRole++;continue}
    let f=num(r[col.f]);if(Number.isNaN(f)){f=0;badFvm++}
    let fm=col.fm===undefined?f:num(r[col.fm]);if(Number.isNaN(fm)){fm=f;badFvm++}
    if(seen.has(id)){dup.push(id);continue}seen.add(id);
    out.players.push({id,r:role,rm:col.rm===undefined?'':String(r[col.rm]).trim(),n:String(r[col.n]).trim(),t:String(r[col.t]).trim(),
      c:col.c===undefined?'':String(r[col.c]).trim(),f,fm,g:col.g===undefined?0:(num(r[col.g])||0),mf:col.mf===undefined?0:(num(r[col.mf])||0),mv:col.mv===undefined?0:(num(r[col.mv])||0),p:col.p===undefined?'':String(r[col.p]).trim()});
  }
  if(dup.length)out.errors.push('Id duplicati nel listone: '+dup.slice(0,5).join(', ')+(dup.length>5?'…':''));
  if(badRole)out.warnings.push(badRole+' righe con ruolo non valido, saltate.');
  if(badFvm)out.warnings.push(badFvm+' valori FVM non numerici sostituiti con 0 (o con FVM).');
  if(!out.players.length&&!out.errors.length)out.errors.push('Nessun giocatore trovato.');
  // coppie/blocchi portiere: valide solo gruppi di esattamente 2 portieri
  const g=new Map();
  for(const p of out.players)if(p.p){(g.get(p.p)||g.set(p.p,[]).get(p.p)).push(p)}
  for(const [k,list] of g){
    if(list.length===2&&list.every(p=>p.r==='P'))out.pairs++;
    else{out.warnings.push('Coppia "'+k+'" ignorata: servono esattamente 2 portieri.');list.forEach(p=>p.p='')}
  }
  return out;
}
export const packPlayers=ps=>ps.map(p=>[p.id,p.r,p.rm||'',p.n,p.t,p.c||'',p.f,p.fm,p.p||'',p.g||0,p.mf||0,p.mv||0]);
export const unpackPlayers=o=>arr(o).map(a=>{a=arr(a);return{id:a[0],r:a[1],rm:a[2]||'',n:a[3],t:a[4],c:a[5]||'',f:a[6],fm:a[7],p:a[8]||'',g:+a[9]||0,mf:+a[10]||0,mv:+a[11]||0}});
export const fvmOf=(p,mode)=>mode==='mantra'?p.fm:p.f;

/* ---------- Normalizzazione dati letti da Firebase (array/oggetti vuoti spariscono) ---------- */
export function normCfg(c){
  const q=c.quota||{};
  const tmo=['none','assign','pass'].includes(c.tmo)?c.tmo:(c.skip?'assign':'none');
  return{...c,tmo,skip:tmo==='assign',lockOrder:!!c.lockOrder,gkMin:c.gkMin!=null?+c.gkMin||0:(c.gk!=null?+c.gk||0:3),gkMax:c.gkMax!=null?+c.gkMax:(+c.maxTot||0),mvMax:c.mvMax!=null?+c.mvMax:Math.max(0,(+c.maxTot||0)-(c.gkMin!=null?+c.gkMin||0:(c.gk!=null?+c.gk||0:3))),mvMin:c.mvMin!=null?+c.mvMin:Math.max(0,(+c.minTot||0)-(c.gkMin!=null?+c.gkMin||0:(c.gk!=null?+c.gk||0:3))),names:arr(c.names).map(String),order:arr(c.order).map(Number),quota:{P:+q.P||0,D:+q.D||0,C:+q.C||0,A:+q.A||0}};
}
export function normState(s){
  const st={v:0,phase:'lobby',round:0,order:[],done:[],tn:0,cur:-1,deadline:0,remain:0,pack:null,sq:0,...(s||{})};
  st.order=arr(s&&s.order).map(Number);st.done=arr(s&&s.done).map(Number);
  st.pack=s&&s.pack?{...s.pack,items:arr(s.pack.items).map(it=>arr(it).map(Number))}:null;
  return st;
}
export function normPicks(o){
  const out={};for(const [k,v] of Object.entries(o||{}))out[k]={...v,ids:arr(v.ids).map(Number)};return out;
}
export const sortedPicks=picks=>Object.entries(picks||{}).map(([k,v])=>({k,...v})).sort((a,b)=>(a.s||0)-(b.s||0)||(a.k<b.k?-1:1));

/* ---------- Stato derivato: rose, giocatori presi, liberi ---------- */
export function derive(cfg,players,picks){
  const byId=new Map(players.map(p=>[p.id,p]));
  const taken=new Set(),rosters=Array.from({length:cfg.n},()=>[]);
  const list=sortedPicks(picks);
  for(const k of list)for(const id of k.ids){taken.add(id);const p=byId.get(id);if(p&&rosters[k.t])rosters[k.t].push(p)}
  return{byId,taken,rosters,list,free:players.filter(p=>!taken.has(p.id))};
}
export const counts=roster=>{const c={P:0,D:0,C:0,A:0};roster.forEach(p=>c[p.r]++);return c};
// Mantra: massimo portieri come blocco; i posti per i portieri minimi restano riservati (movimento <= maxTot - gkMin)
// limiti dei giocatori di movimento (Mantra): se la config non li ha (aste create prima) si ricavano dal totale
const gkMinOf=cfg=>cfg.gkMin!=null?+cfg.gkMin||0:(cfg.gk!=null?+cfg.gk||0:3);
export const mvMaxOf=cfg=>cfg.mvMax!=null?+cfg.mvMax:Math.max(0,(+cfg.maxTot||0)-gkMinOf(cfg));
export const mvMinOf=cfg=>cfg.mvMin!=null?+cfg.mvMin:Math.max(0,(+cfg.minTot||0)-gkMinOf(cfg));
const gkN=r=>r.filter(p=>p.r==='P').length;
export function fits(cfg,roster,add){
  if(cfg.mode==='mantra'){
    const all=roster.concat(add),g=gkN(all);
    return all.length<=cfg.maxTot&&g<=cfg.gkMax&&all.length-g<=mvMaxOf(cfg);
  }
  const c=counts(roster);add.forEach(p=>c[p.r]++);return ROLES.every(r=>c[r]<=cfg.quota[r]);
}
export function isFull(cfg,roster){
  if(cfg.mode==='mantra'){const g=gkN(roster);return roster.length>=cfg.maxTot||(g>=cfg.gkMax&&roster.length-g>=mvMaxOf(cfg))}
  const c=counts(roster);return ROLES.every(r=>c[r]>=cfg.quota[r]);
}
export const metMin=(cfg,roster)=>cfg.mode==='mantra'?gkN(roster)>=cfg.gkMin&&roster.length-gkN(roster)>=mvMinOf(cfg):isFull(cfg,roster);
export const wanted=cfg=>cfg.mode==='mantra'?cfg.maxTot:ROLES.reduce((s,r)=>s+cfg.quota[r],0);
export const teamValue=(cfg,roster)=>roster.reduce((s,p)=>s+fvmOf(p,cfg.mode),0);
// lockOrder (aste di riparazione): l'ordine iniziale non viene mai ricalcolato
export function calcOrder(cfg,rosters,prev){
  if(cfg.lockOrder&&cfg.order&&cfg.order.length===prev.length)return cfg.order.slice();
  const pos=new Map(prev.map((t,i)=>[t,i]));
  return prev.slice().sort((a,b)=>teamValue(cfg,rosters[a])-teamValue(cfg,rosters[b])||pos.get(a)-pos.get(b));
}
const freeCounts=free=>{const c={P:0,D:0,C:0,A:0};free.forEach(p=>c[p.r]++);return c};
function canTakeAny(cfg,roster,fc,nFree){
  if(cfg.mode==='mantra'){const g=gkN(roster);return roster.length<cfg.maxTot&&((g<cfg.gkMax&&fc.P>0)||(roster.length-g<mvMaxOf(cfg)&&nFree-fc.P>0))}
  const c=counts(roster);return ROLES.some(r=>c[r]<cfg.quota[r]&&fc[r]>0);
}
export const itemAvail=(it,taken)=>it.every(id=>!taken.has(id));
const itemPlayers=(it,byId)=>it.map(id=>byId.get(id));
function canActPack(cfg,roster,pack,D){
  return !!pack&&pack.items.some(it=>itemAvail(it,D.taken)&&fits(cfg,roster,itemPlayers(it,D.byId)));
}
const secsFor=(cfg,st)=>cfg.kind==='pack'?((st.tn||0)===0?cfg.packFirst:cfg.packNext):cfg.callSecs;

/* ---------- Avanzamento dei turni ---------- */
// Dato lo stato (done aggiornato) trova la prossima squadra che può chiamare, gestisce fine giro e fine asta.
export function settle(cfg,st0,D,now){
  const st={...st0,done:[...st0.done],order:[...st0.order]};
  const fc=freeCounts(D.free),nf=D.free.length;
  const canAct=t=>cfg.kind==='pack'?canActPack(cfg,D.rosters[t],st.pack,D):(!isFull(cfg,D.rosters[t])&&canTakeAny(cfg,D.rosters[t],fc,nf));
  const anyoneCan=()=>st.order.some(t=>!isFull(cfg,D.rosters[t])&&canTakeAny(cfg,D.rosters[t],fc,nf));
  for(let guard=0;guard<3;guard++){
    for(const t of st.order){
      if(st.done.includes(t))continue;
      if(cfg.kind==='pack'&&!st.pack){st.cur=-1;st.deadline=0;st.remain=0;return st}
      if(canAct(t)){st.cur=t;st.turnSecs=secsFor(cfg,st);st.deadline=now+st.turnSecs*1000;st.remain=0;return st}
      st.done.push(t);
    }
    if(!anyoneCan()){st.phase='done';st.cur=-1;st.deadline=0;st.remain=0;st.pack=null;return st}
    st.round=(st.round||0)+1;st.order=calcOrder(cfg,D.rosters,st.order);st.done=[];st.tn=0;st.pack=null;
    if(cfg.kind==='pack'){st.cur=-1;st.deadline=0;st.remain=0;return st}
  }
  st.phase='done';st.cur=-1;st.deadline=0;return st;
}
export function startState(cfg,D,now,lastSeq=0){
  const has=D.list.length>0;
  const st={v:1,phase:'running',round:1,order:has?calcOrder(cfg,D.rosters,cfg.order):cfg.order.slice(),done:[],tn:0,cur:-1,deadline:0,remain:0,pack:null,packNo:0,sq:lastSeq};
  return settle(cfg,st,D,now);
}

/* ---------- Pacchetti ---------- */
// Unità scegliibili: giocatore singolo, oppure coppia/blocco porta (solo PackDraft, se entrambi i portieri sono liberi)
function buildUnits(cfg,pool){
  const units=[],byPair=new Map();
  for(const p of pool){
    if(cfg.kind==='pack'&&p.r==='P'&&p.p){(byPair.get(p.p)||byPair.set(p.p,[]).get(p.p)).push(p)}
    else units.push({ids:[p.id],v:fvmOf(p,cfg.mode),r:p.r,pl:[p]});
  }
  for(const g of byPair.values()){
    if(g.length===2)units.push({ids:g.map(x=>x.id),v:g.reduce((s,x)=>s+fvmOf(x,cfg.mode),0),r:'P',pl:g});
    else g.forEach(p=>units.push({ids:[p.id],v:fvmOf(p,cfg.mode),r:'P',pl:[p]}));
  }
  return units;
}
// Insieme da cui si estrae il pacchetto. Classic: un ruolo. Mantra: portieri ('P') oppure giocatori di movimento ('M'), mai mischiati.
export function poolFor(cfg,free,role){
  if(cfg.mode==='classic')return free.filter(p=>p.r===role);
  if(role==='P')return free.filter(p=>p.r==='P');
  if(role==='M')return free.filter(p=>p.r!=='P');
  return free.slice();
}
// ---------- Estrazione dei pacchetti (PackDraft) ----------
// Obiettivo: ogni giocatore del listone viene estratto almeno una volta. `ext` = {id: volte estratto}.
//  - normale: si estraggono prima i giocatori mai estratti (poi quelli estratti 1 volta, ecc.); dentro lo stesso "livello"
//    il pacchetto resta a FVM coerente (giocatore di riferimento a sorte + vicini per FVM).
//  - ultimi giri del ruolo (`late`): i mai estratti restano obbligatori, il resto del pacchetto si riempie con i FVM più alti.
// Il confronto del FVM avviene a parità di ruolo classic (anche nel Mantra): si usa la posizione percentile nel proprio ruolo classic.
const unitCnt=(u,ext)=>u.ids.reduce((m,id)=>Math.max(m,(ext&&ext[id])||0),0);
function shuffleIn(a,rnd){for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
// FVM coerente: seme a sorte, `size` unità subito sopra e `size` subito sotto, `size` estratte a sorte tra queste
// varianza V (1..10): la finestra è V volte più larga (V*size unità sopra e V*size sotto il seme), da cui si estraggono `size` unità
export const clampV=v=>Math.max(1,Math.min(10,Math.round(Number(v))||1));
function windowPick(units,size,rnd,val,V){
  units=units.slice().sort((a,b)=>val(b)-val(a));
  size=Math.min(size,units.length);if(size<=0)return[];
  const w=size*clampV(V);
  const s=rnd(units.length),above=s,below=units.length-1-s;
  let na=Math.min(w,above),nb=Math.min(w,below);
  if(na<w)nb=Math.min(below,w+(w-na));
  if(nb<w)na=Math.min(above,w+(w-nb));
  const cand=units.slice(s-na,s).concat([units[s]],units.slice(s+1,s+1+nb));
  shuffleIn(cand,rnd);return cand.slice(0,size);
}
// punteggio FVM "a parità di ruolo classic": 1 = il migliore del proprio ruolo
function pctScore(cfg,pool){
  const m=new Map();
  for(const r of ROLES){
    const g=pool.filter(p=>p.r===r).sort((a,b)=>fvmOf(b,cfg.mode)-fvmOf(a,cfg.mode)||(b.g||0)-(a.g||0));
    g.forEach((p,i)=>m.set(p.id,1-i/g.length));
  }
  return m;
}
export function makePack(cfg,free,size,role,rnd,opt){
  const pool=poolFor(cfg,free,role),units=buildUnits(cfg,pool);
  size=Math.min(size,units.length);
  if(size<=0)return[];
  // Mantra, opzione «pacchetti uniformi per ruolo classic»: il pacchetto di movimento si pesca prima di tutto da un solo ruolo
  // classic (D, C o A; scelto a sorte in proporzione ai giocatori mai estratti, o liberi se sono già tutti estratti) e si completa
  // con gli altri ruoli solo se quel ruolo non ha abbastanza giocatori.
  if(cfg.mode==='mantra'&&role==='M'&&!(opt&&opt.late)&&((opt&&opt.uniform!=null)?opt.uniform:cfg.packUniform)){   // negli ultimi giri vince la copertura (mai estratti prima)
    const ext0=(opt&&opt.ext)||{},rs=['D','C','A'].map(r=>{const g=pool.filter(p=>p.r===r);const un=g.filter(p=>!ext0[p.id]).length;return{r,w:un||g.length,n:g.length}}).filter(x=>x.n>0);
    if(rs.length>1){
      let x=rnd(rs.reduce((s,y)=>s+y.w,0)),cr=rs[rs.length-1].r;for(const y of rs){if(x<y.w){cr=y.r;break}x-=y.w}
      const o2={...(opt||{}),uniform:false},main=makePack(cfg,free.filter(p=>p.r===cr),size,role,rnd,o2);
      if(main.length>=size)return main;
      const used=new Set(main.flat()),rest=makePack(cfg,free.filter(p=>!used.has(p.id)&&p.r!=='P'),size-main.length,role,rnd,o2);
      const v=ids=>ids.reduce((s,id)=>s+(fvmOf(free.find(p=>p.id===id),cfg.mode)||0),0)/ids.length;
      return main.concat(rest).sort((p,q)=>v(q)-v(p));
    }
  }
  shuffleIn(units,rnd);   // a parità l'ordine è casuale
  const V=clampV(opt&&opt.v!=null?opt.v:cfg.packVar);
  const val=u=>u.v/u.ids.length;
  const fin=us=>us.slice().sort((a,b)=>val(b)-val(a)).map(u=>u.ids);
  if(!opt||!opt.ext)return fin(windowPick(units,size,rnd,val,V));
  const ext=opt.ext,pc=pctScore(cfg,pool);
  const sc=u=>u.ids.reduce((s,id)=>s+(pc.get(id)||0),0)/u.ids.length;   // più alto = migliore
  const byScore=us=>us.slice().sort((a,b)=>sc(b)-sc(a)||val(b)-val(a));
  const unseen=units.filter(u=>unitCnt(u,ext)===0);
  if(opt.late){
    // ultimi giri: mai estratti prima (i migliori tra loro se sono troppi), poi i FVM più alti di tutti
    const must=byScore(unseen).slice(0,size),ids=new Set(must.map(u=>u.ids[0]));
    const rest=byScore(units.filter(u=>!ids.has(u.ids[0]))).slice(0,size-must.length);
    return fin(must.concat(rest));
  }
  // livelli per numero di estrazioni
  const tiers=new Map();for(const u of units){const c=unitCnt(u,ext);(tiers.get(c)||tiers.set(c,[]).get(c)).push(u)}
  let chosen=[];
  for(const c of [...tiers.keys()].sort((a,b)=>a-b)){
    const t=tiers.get(c),left=size-chosen.length;if(left<=0)break;
    if(t.length<=left){chosen=chosen.concat(t);continue}
    if(!chosen.length){chosen=windowPick(t,left,rnd,val,V);break}
    const mean=chosen.reduce((s,u)=>s+val(u),0)/chosen.length;   // si completa con i più vicini per FVM
    chosen=chosen.concat(t.slice().sort((a,b)=>Math.abs(val(a)-mean)-Math.abs(val(b)-mean)).slice(0,left));break;
  }
  return fin(chosen);
}
// ---------- Copertura delle estrazioni ----------
// gruppi di estrazione: Classic = un ruolo; Mantra = 'P' (portieri) e 'M' (movimento)
export const packGroups=cfg=>cfg.mode==='mantra'?['P','M']:ROLES;
const inGroup=(cfg,g,p)=>cfg.mode==='classic'?p.r===g:(g==='P'?p.r==='P':p.r!=='P');
// posti da riempire per squadra in un gruppo (Mantra: portieri = minimo portieri, movimento = massimo rosa - minimo portieri)
export function groupSlots(cfg,g){
  if(cfg.mode==='classic')return cfg.quota[g]||0;
  return g==='P'?Math.max(0,cfg.gkMin==null?3:cfg.gkMin):Math.max(0,mvMaxOf(cfg));
}
// giri di pacchetto ancora necessari per il gruppo (la squadra più indietro decide)
export function groupRounds(cfg,rosters,g,avgUnit){
  const slots=groupSlots(cfg,g);
  const rem=Math.max(0,...rosters.map(ro=>slots-ro.filter(p=>inGroup(cfg,g,p)).length));
  return Math.max(1,Math.ceil(rem/Math.max(1,avgUnit||1)));
}
// dimensione massima di un'unità (2 se ci sono blocchi porta): stima prudente dei giri, perché una squadra può prendere una coppia in un solo giro
const avgUnitOf=(units)=>units.some(u=>u.ids.length>1)?2:1;
// Quanti giocatori per pacchetto servono per estrarre tutti almeno una volta, e controllo della dimensione scelta.
// players = listone (o listone ridotto); rosters opzionali (aste in corso / di riparazione); taken = id già assegnati
export function packCheck(cfg,players,rosters,taken){
  const tk=taken||new Set(),free=players.filter(p=>!tk.has(p.id));
  const ros=rosters||Array.from({length:cfg.n},()=>[]);
  const groups=[];
  for(const g of packGroups(cfg)){
    const pool=poolFor(cfg,free,g),units=buildUnits(cfg,pool);
    if(!units.length||!groupSlots(cfg,g))continue;
    const rounds=groupRounds(cfg,ros,g,avgUnitOf(units)),need=Math.ceil(units.length/rounds);
    groups.push({key:g,label:RNAME[g],players:pool.length,units:units.length,rounds,need});
  }
  const suggested=Math.max(cfg.n||2,...groups.map(x=>x.need));
  const warn=groups.filter(x=>x.need>(cfg.packSize||0));
  return{groups,suggested,warn};
}
// quanti giocatori sono stati estratti almeno una volta (per gruppo); gli assegnati mai estratti (rose caricate) non contano
export function coverage(cfg,players,ext,taken){
  const tk=taken||new Set();
  return packGroups(cfg).map(g=>{
    const pl=players.filter(p=>inGroup(cfg,g,p)&&!(tk.has(p.id)&&!(ext&&ext[p.id])));
    return{key:g,label:RNAME[g],total:pl.length,seen:pl.filter(p=>ext&&ext[p.id]).length};
  }).filter(x=>x.total);
}
export function bumpExt(ext,items){const ch={};for(const it of items)for(const id of it){ext[id]=(ext[id]||0)+1;ch[id]=ext[id]}return ch}
// tipi di pacchetto selezionabili: almeno una squadra può ancora sceglierne uno e ci sono giocatori liberi
// Classic: un ruolo. Mantra: 'P' (portieri) e 'M' (movimento).
export function packRoles(cfg,D){
  const rs=cfg.mode==='mantra'?['P','M']:ROLES;
  return rs.filter(r=>buildUnits(cfg,poolFor(cfg,D.free,r)).some(u=>D.rosters.some(ro=>fits(cfg,ro,u.pl))));
}
// Restituisce il nuovo stato, oppure null se nessuna squadra potrebbe scegliere dal pacchetto
export function extractPack(cfg,st,D,now,role,rnd,ext){
  const build=items=>{
    const next={...st,v:st.v+1,pack:{items,role:role||'',no:(st.packNo||0)+1},packNo:(st.packNo||0)+1,done:[],tn:0,cur:-1};
    const out=settle(cfg,next,D,now);return out.pack?out:null;
  };
  // ultimi giri del gruppo: priorità ai FVM più alti
  let late=false;
  if(ext){
    const pool=poolFor(cfg,D.free,role),units=buildUnits(cfg,pool),avg=avgUnitOf(units),slots=groupSlots(cfg,role);
    late=groupRounds(cfg,D.rosters,role,avg)<=Math.max(1,Math.ceil(slots*0.25/Math.max(1,avg)));
  }
  const opt=ext?{ext,late,v:cfg.packVar,uniform:!!cfg.packUniform}:undefined;
  // il pacchetto è a sorte: se capita solo roba che nessuna squadra può prendere (es. coppie di portieri con un solo posto libero) si riestrae
  let items=[];
  for(let i=0;i<30;i++){items=makePack(cfg,D.free,cfg.packSize,role,rnd,opt);if(!items.length)return null;const o=build(items);if(o)return o}
  // ultima risorsa: si inserisce un'unità sicuramente scegliibile al posto di una a caso
  const keys=new Set(items.map(it=>it.join()));
  const ok=buildUnits(cfg,poolFor(cfg,D.free,role)).filter(u=>!keys.has(u.ids.join())&&D.rosters.some(ro=>fits(cfg,ro,u.pl)));
  if(!ok.length)return null;
  const u=ok[rnd(ok.length)],val=ids=>ids.reduce((s,id)=>s+fvmOf(D.byId.get(id),cfg.mode),0)/ids.length;
  const its=items.slice();its[rnd(its.length)]=u.ids;its.sort((x,y)=>val(y)-val(x));
  return build(its);
}

/* ---------- Scelte automatiche, validazione, commit ---------- */

// ---------- Completabilità delle rose ----------
// Dopo ogni scelta deve restare possibile riempire le rose di tutte le squadre con le unità ancora libere
// (coppie = 2 posti, singoli = 1 posto). Esempio: 10 squadre, 3 portieri a testa, 10 coppie + 10 singoli:
// una squadra che prende due singoli lascia le altre senza singolo per completare "coppia + singolo".
// Per ogni gruppo si cerca, con una piccola programmazione dinamica, un modo di assegnare coppie e singoli
// a tutte le squadre rispettando minimo (da completare) e massimo (da non superare) di posti del gruppo.
function groupNeed(cfg,roster,g){
  if(cfg.mode==='classic'){const h=roster.filter(p=>p.r===g).length,q=Math.max(0,(cfg.quota[g]||0)-h);return{lo:q,hi:q}}
  const hp=gkN(roster),len=roster.length;
  if(g==='P'){
    return{lo:Math.max(0,cfg.gkMin-hp),hi:Math.max(0,Math.min(cfg.gkMax-hp,cfg.maxTot-len))};
  }
  const hm=len-hp;
  return{lo:Math.max(0,mvMinOf(cfg)-hm),hi:Math.max(0,Math.min(mvMaxOf(cfg)-hm,cfg.maxTot-len))};
}
export function canComplete(cfg,rosters,free){
  for(const g of packGroups(cfg)){
    const units=buildUnits(cfg,poolFor(cfg,free,g));
    const p=units.filter(u=>u.ids.length>=2).length,s=units.length-p;
    if(!p)continue;   // senza coppie il problema non esiste (nei listoni attuali le coppie ci sono solo tra i portieri)
    let dp=new Array(p+1).fill(Infinity);dp[0]=0;
    for(const ro of rosters){
      const {lo,hi}=groupNeed(cfg,ro,g),nd=new Array(p+1).fill(Infinity);
      for(let A=0;A<=p;A++){
        if(dp[A]===Infinity)continue;
        for(let a=0;a<=Math.min(Math.floor(hi/2),p-A);a++){
          const b=Math.max(0,lo-2*a);if(2*a+b>hi)continue;
          if(dp[A]+b<nd[A+a])nd[A+a]=dp[A]+b;
        }
      }
      dp=nd;
    }
    if(Math.min(...dp)>s)return false;
  }
  return true;
}
// true se, dopo la scelta di `ids` da parte di `team`, le rose restano completabili
export function keepsCompletable(cfg,D,team,ids){
  const idset=new Set(ids),add=D.byId?ids.map(id=>D.byId.get(id)).filter(Boolean):D.free.filter(p=>idset.has(p.id));
  const rosters=D.rosters.map((r,t)=>t===team?r.concat(add):r);
  return canComplete(cfg,rosters,D.free.filter(p=>!idset.has(p.id)));
}
// scelta che blocca le altre squadre? (solo se ne esiste un'altra che non le blocca)
export function completeErr(cfg,st,D,team,ids){
  if(keepsCompletable(cfg,D,team,ids)||!canComplete(cfg,D.rosters,D.free))return '';
  const roster=D.rosters[team];let alt=false;
  if(cfg.kind==='pack'){
    for(const it of st.pack?st.pack.items:[]){
      if(!itemAvail(it,D.taken)||it.join()===ids.join())continue;
      if(fits(cfg,roster,itemPlayers(it,D.byId))&&keepsCompletable(cfg,D,team,it)){alt=true;break}
    }
  }else{
    const c=D.free.filter(p=>fits(cfg,roster,[p])).sort((a,b)=>fvmOf(b,cfg.mode)-fvmOf(a,cfg.mode));
    for(let i=0;i<c.length&&i<150;i++)if(keepsCompletable(cfg,D,team,[c[i].id])){alt=true;break}
  }
  return alt?'Questa scelta impedirebbe ad altre squadre di completare la rosa (restano troppe coppie o troppi singoli). Scegli un\'altra opzione.':'';
}
export function autoPick(cfg,st,D,team,how){
  const roster=D.rosters[team];
  if(cfg.kind==='draft'){
    // assegnazione casuale tra i primi 20 liberi per FVM
    let c=D.free.filter(p=>fits(cfg,roster,[p])).sort((a,b)=>fvmOf(b,cfg.mode)-fvmOf(a,cfg.mode)||(b.g||0)-(a.g||0));
    const cf=c.slice(0,80).filter(p=>keepsCompletable(cfg,D,team,[p.id]));
    c=(cf.length?cf:c).slice(0,20);
    return c.length?[c[Math.floor(how()*c.length)].id]:null;
  }
  let best=null,bv=-1,bestOk=null,bvOk=-1;
  for(const it of st.pack?st.pack.items:[]){
    if(!itemAvail(it,D.taken)||!fits(cfg,roster,itemPlayers(it,D.byId)))continue;
    const v=it.reduce((s,id)=>s+fvmOf(D.byId.get(id),cfg.mode),0);
    if(v>bv){bv=v;best=it}
    if(v>bvOk&&keepsCompletable(cfg,D,team,it)){bvOk=v;bestOk=it}
  }
  return bestOk||best;
}
export function validateCall(cfg,st,D,team,ids){
  if(st.phase!=='running')return "L'asta non è in corso.";
  if(st.cur!==team)return 'Non è il tuo turno.';
  if(!Array.isArray(ids)||!ids.length||ids.length>2||ids.some(x=>!Number.isInteger(x)))return 'Richiesta non valida.';
  if(new Set(ids).size!==ids.length)return 'Giocatore duplicato.';
  const pl=ids.map(id=>D.byId.get(id));
  if(pl.some(x=>!x))return 'Giocatore non presente nel listone.';
  if(ids.some(id=>D.taken.has(id)))return 'Giocatore già assegnato a un’altra squadra.';
  if(cfg.kind==='draft'){if(ids.length!==1)return 'Si sceglie un giocatore alla volta.'}
  else{
    const key=[...ids].sort((a,b)=>a-b).join();
    if(!st.pack||!st.pack.items.some(it=>[...it].sort((a,b)=>a-b).join()===key))return 'La scelta non fa parte del pacchetto.';
  }
  if(!fits(cfg,D.rosters[team],pl)){
    if(cfg.mode==='mantra'){const g=gkN(D.rosters[team].concat(pl));return g>cfg.gkMax?'Portieri al completo: massimo '+cfg.gkMax+'.':(D.rosters[team].concat(pl).length>cfg.maxTot&&g<=cfg.gkMax&&D.rosters[team].concat(pl).length-g<=mvMaxOf(cfg)?'Rosa completa: hai raggiunto il massimo di '+cfg.maxTot+' giocatori.':'Giocatori di movimento al completo: massimo '+mvMaxOf(cfg)+'.')}
    const c=counts(D.rosters[team]);pl.forEach(p=>c[p.r]++);
    const r=ROLES.find(x=>c[x]>cfg.quota[x]);return 'Limite raggiunto per il ruolo '+r+' ('+cfg.quota[r]+').';
  }
  return completeErr(cfg,st,D,team,ids);
}
export function commitPick(cfg,st,players,picks,{t,ids,auto},now){
  const s=(st.sq||0)+1,key=String(s).padStart(5,'0');
  const pick={t,ids,r:st.round,ts:now,a:auto||0,s};
  const np={...picks,[key]:pick},D=derive(cfg,players,np);
  const base={...st,sq:s,v:st.v+1,done:[...st.done,t],tn:(st.tn||0)+1};
  return{key,pick,picks:np,state:settle(cfg,base,D,now)};
}
export function passTurn(cfg,st,players,picks,now){
  const D=derive(cfg,players,picks);
  return settle(cfg,{...st,v:st.v+1,done:[...st.done,st.cur],tn:(st.tn||0)+1},D,now);
}
// l'admin sceglie la squadra che chiama adesso (anche una che aveva già chiamato in questo giro)
export function setTurn(cfg,st,team,now){
  if(st.cur<0||st.cur===team)return st;
  const secs=st.turnSecs||cfg.callSecs,base={...st,v:st.v+1,done:st.done.filter(x=>x!==team),cur:team,turnSecs:secs};
  return st.phase==='paused'?{...base,remain:secs*1000,deadline:0}:{...base,remain:0,deadline:now+secs*1000};
}
// l'admin sposta una squadra ancora da chiamare su/giù nell'ordine del giro in corso (la squadra di turno resta ferma)
export function moveTeam(st,team,dir){
  const o=st.order.slice(),pend=o.filter(t=>!st.done.includes(t)&&t!==st.cur);
  const i=pend.indexOf(team),j=i+dir;
  if(i<0||j<0||j>=pend.length)return st;
  const a=o.indexOf(team),b=o.indexOf(pend[j]);[o[a],o[b]]=[o[b],o[a]];
  return{...st,v:st.v+1,order:o};
}
export const pause=(st,now)=>({...st,v:st.v+1,phase:'paused',remain:Math.max(0,st.deadline-now),deadline:0});
export function resume(cfg,st,players,picks,now){
  if(st.cur>=0)return{...st,v:st.v+1,phase:'running',deadline:now+(st.remain||(st.turnSecs||cfg.callSecs)*1000),remain:0};
  return settle(cfg,{...st,v:st.v+1,phase:'running'},derive(cfg,players,picks),now);
}
// ordine del giro in corso: calcolato sui soli acquisti dei giri precedenti
function roundOrder(cfg,players,picks,round){
  // si ripercorrono i giri dall'inizio: a ogni giro vale il totale FVM degli acquisti dei giri precedenti, a parità l'ordine del giro prima
  let ord=cfg.order.slice();
  for(let r=1;r<=round;r++){
    const before={};for(const k in picks)if((picks[k].r||0)<r)before[k]=picks[k];
    ord=calcOrder(cfg,derive(cfg,players,before).rosters,ord);
  }
  return ord;
}
function afterUndo(cfg,st,players,rest,removed,whole){
  const next={...st,v:st.v+1};
  const active=st.phase==='running'||st.phase==='paused';
  if(active){
    if(removed.some(x=>x.r===st.round)){
      if(whole){next.done=[];next.cur=-1;next.tn=0;next.pack=null;next.remain=0}
      else{
        const ts=new Set(removed.map(x=>x.t));
        next.done=st.done.filter(x=>!ts.has(x));next.cur=removed[0].t;
        next.tn=Math.max(0,(st.tn||removed.length)-removed.length);next.turnSecs=secsFor(cfg,next);next.remain=next.turnSecs*1000;
      }
      next.phase='paused';next.deadline=0;
    }
    next.order=roundOrder(cfg,players,rest,st.round);
  }else if(st.phase==='done'){
    const D=derive(cfg,players,rest);
    next.phase='paused';next.cur=-1;next.deadline=0;next.remain=0;next.done=[];next.tn=0;next.pack=null;
    next.round=(st.round||0)+1;next.order=calcOrder(cfg,D.rosters,st.order);
  }
  return{state:next,picks:rest};
}
export function undoPick(cfg,st,players,picks,key){
  const pk=picks[key];if(!pk)return null;
  const rest={...picks};delete rest[key];
  return afterUndo(cfg,st,players,rest,[pk],false);
}
// PackDraft: elimina tutti gli acquisti di un pacchetto (= un giro)
export function undoPack(cfg,st,players,picks,round){
  const rest={},removed=[],keys=[];
  for(const k in picks){if(picks[k].r===round&&round>0){removed.push(picks[k]);keys.push(k)}else rest[k]=picks[k]}
  if(!removed.length)return null;
  const r=afterUndo(cfg,st,players,rest,removed,true);r.keys=keys;return r;
}
// riattiva un'asta terminata (l'ordine del giro e gli acquisti restano come sono)
export function reopenPaused(cfg,st,players,picks){
  if(st.phase!=='done')return null;
  return afterUndo(cfg,st,players,picks,[],false).state;
}
// assegnazione estemporanea dell'admin (solo in pausa): nessun pacchetto, nessun cambio di turno
export function adminAssign(cfg,st,players,picks,{t,id},now){
  if(st.phase!=='paused')return{err:'Per assegnare un giocatore metti in pausa l\'asta.'};
  const D=derive(cfg,players,picks),p=D.byId.get(id);
  if(!p)return{err:'Giocatore non trovato.'};
  if(D.taken.has(id))return{err:'Giocatore già assegnato.'};
  if(!(t>=0&&t<cfg.n))return{err:'Squadra non valida.'};
  const add=[p];
  if(cfg.kind==='pack'&&p.p)for(const q of D.free)if(q.id!==id&&q.p===p.p)add.push(q);
  if(!fits(cfg,D.rosters[t],add))return{err:'La rosa di questa squadra non ha posto per '+add.map(x=>x.n).join(' + ')+'.'};
  const s=(st.sq||0)+1,key=String(s).padStart(5,'0');
  const pick={t,ids:add.map(x=>x.id),r:0,ts:now,a:4,s};
  return{key,pick,picks:{...picks,[key]:pick},state:{...st,sq:s,v:st.v+1}};
}
export function reactivate(cfg,st,players,picks,now){
  return settle(cfg,{...st,v:st.v+1,phase:'running',cur:-1,deadline:0,remain:0},derive(cfg,players,picks),now);
}

/* ---------- CSV riepilogo / situazione di partenza ---------- */
const q=s=>/[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
export function buildCsv(cfg,D){
  const L=['$,$,$'];
  for(let t=0;t<cfg.n;t++){
    const name=cfg.names[t]||('Squadra '+(t+1));
    for(const k of D.list)if(k.t===t)for(const id of k.ids){const p=D.byId.get(id);L.push([q(name),id,p?fvmOf(p,cfg.mode):''].join(','))}
    if(!D.list.some(k=>k.t===t))L.push([q(name),'',''].join(','));
    L.push('$,$,$');
  }
  return L.join('\n')+'\n';
}
export function parseCsvRows(text,d=','){
  const rows=[];let row=[],cur='',inq=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(inq){if(ch==='"'){if(text[i+1]==='"'){cur+='"';i++}else inq=false}else cur+=ch}
    else if(ch==='"')inq=true;
    else if(ch===d){row.push(cur);cur=''}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cur);rows.push(row);row=[];cur=''}
    else cur+=ch;
  }
  if(cur!==''||row.length){row.push(cur);rows.push(row)}
  return rows.filter(r=>r.some(x=>String(x).trim()!==''));
}
export function parseSituation(text,cfg,players){
  const byId=new Map(players.map(p=>[p.id,p])),idx=new Map(cfg.names.map((n,i)=>[(n||('Squadra '+(i+1))).trim().toLowerCase(),i]));
  const res={picks:[],errors:[],warnings:[]},rosters=Array.from({length:cfg.n},()=>[]),seen=new Set();
  parseCsvRows(text.replace(/^\uFEFF/,'')).forEach((r,i)=>{
    const a=r.map(x=>String(x).trim());
    if(a.length>=3&&a[0]==='$'&&a[1]==='$'&&a[2]==='$')return;
    const ln='Riga '+(i+1)+': ';
    if(a.length<2){res.errors.push(ln+'formato non valido.');return}
    const t=idx.get(a[0].toLowerCase());
    if(t===undefined){res.errors.push(ln+'squadra "'+a[0]+'" non trovata.');return}
    if(a[1]==='')return; // squadra senza giocatori: serve solo a dichiarare il nome
    const id=Number(a[1]);
    if(!Number.isInteger(id)){res.warnings.push(ln+'Id "'+a[1]+'" non numerico, ignorata.');return}
    const p=byId.get(id);
    if(!p){res.errors.push(ln+'Id '+id+' non presente nel listone.');return}
    if(seen.has(id)){res.errors.push(ln+p.n+' assegnato due volte.');return}
    if(!fits(cfg,rosters[t],[p])){res.errors.push(ln+cfg.names[t]+': '+p.n+' supera i limiti della rosa.');return}
    seen.add(id);rosters[t].push(p);res.picks.push({t,ids:[id]});
  });
  if(!res.picks.length&&!res.errors.length)res.errors.push('Il file non contiene acquisti.');
  return res;
}
// Nomi delle squadre presenti in un CSV "Rose" (nell'ordine in cui compaiono) e numero di righe-giocatore
export function roseTeams(text){
  const names=[],seen=new Set();let rows=0;
  parseCsvRows(text.replace(/^\uFEFF/,'')).forEach(r=>{
    const a=r.map(x=>String(x).trim());
    if(a.length<2||a[0]==='$'||!a[0])return;
    const k=a[0].toLowerCase();if(!seen.has(k)){seen.add(k);names.push(a[0])}
    if(a[1]!=='')rows++;
  });
  return{names,rows};
}
export function importPicks(cfg,list,now){
  const out={};list.forEach((x,i)=>{out[String(i+1).padStart(5,'0')]={t:x.t,ids:x.ids,r:0,ts:now,a:3,s:i+1}});return out;
}

/* ---------- Tagli automatici del listone ---------- */
// Tiene al massimo (100+pct)% dei giocatori che serviranno, scartando prima chi ha meno presenze (Pv) e, a parità, FVM più basso.
// Classic: per ruolo. Mantra: portieri a parte; movimento in totale, con i tagli ripartiti tra D/C/A in proporzione al listone.
// taken = id già assegnati (aste di riparazione): non si toccano e riducono i posti ancora da riempire.
// squadre reali del listone (chiave: campionato + squadra)
export const realTeam=p=>(p.c||'')+'|'+p.t;
export const gkTeams=players=>new Set(players.filter(p=>p.r==='P').map(realTeam)).size;
// Portieri: titolari = il portiere con FVM (FVM M nel Mantra) più alto di ogni squadra reale; riserve = il secondo di ogni squadra.
export function gkSelect(players,cfg,opt){
  const f=p=>cfg.mode==='mantra'?p.fm:p.f,by=new Map();
  for(const p of players)if(p.r==='P'){(by.get(realTeam(p))||by.set(realTeam(p),[]).get(realTeam(p))).push(p)}
  const starters=[],reserves=[];
  // le riserve si scelgono per squadra reale: somma FVM (FVM M nel Mantra) di tutti i portieri della squadra,
  // si prendono le N squadre con somma più alta e di ciascuna il secondo portiere per FVM
  for(const g of by.values()){g.sort((a,b)=>f(b)-f(a)||(b.g||0)-(a.g||0)||a.n.localeCompare(b.n));starters.push(g[0]);if(g[1])reserves.push({p:g[1],s:g[0],sum:g.reduce((s,x)=>s+(f(x)||0),0)})}
  reserves.sort((a,b)=>b.sum-a.sum||f(b.p)-f(a.p)||(b.p.g||0)-(a.p.g||0)||a.p.n.localeCompare(b.p.n));
  const n=opt.gk==='plus'?Math.max(0,Math.min(reserves.length,Math.floor(Number(opt.n)||0))):0;
  return{starters,reserves:reserves.slice(0,n),teams:by.size};
}
export function trimPlan(players,cfg,pct,taken,keepIds,gkOpt){
  pct=Math.max(0,Math.min(300,Number(pct)||0));
  const tk=taken||new Set(),mantra=cfg.mode==='mantra',f=p=>mantra?p.fm:p.f;
  const ceil=x=>Math.ceil(+x.toFixed(6)),want=slots=>ceil(slots*(100+pct)/100);
  const free=players.filter(p=>!tk.has(p.id)),takenN=fn=>players.filter(p=>tk.has(p.id)&&fn(p)).length;
  const groups=[]; // {label,key,pool,slots}
  if(!mantra){
    for(const r of ROLES)groups.push({key:r,label:RNAME[r],pool:free.filter(p=>p.r===r),slots:Math.max(0,cfg.n*cfg.quota[r]-takenN(p=>p.r===r))});
  }else{
    const gk=Math.max(0,Math.min(cfg.maxTot,cfg.gkMin==null?3:cfg.gkMin));
    groups.push({key:'P',label:RNAME.P,pool:free.filter(p=>p.r==='P'),slots:Math.max(0,cfg.n*gk-takenN(p=>p.r==='P'))});
    groups.push({key:'M',label:RNAME.M,pool:free.filter(p=>p.r!=='P'),slots:Math.max(0,cfg.n*mvMaxOf(cfg)-takenN(p=>p.r!=='P'))});
  }
  const worse=(a,b)=>a.g-b.g||a.f-b.f; // a prima di b = a da scartare prima
  const unitsOf=pool=>{ // i blocchi porta (coppie) si tengono o si scartano insieme
    const u=[],pr=new Map();
    for(const p of pool){if(p.r==='P'&&p.p&&cfg.kind==='pack'){(pr.get(p.p)||pr.set(p.p,[]).get(p.p)).push(p)}else u.push([p])}
    for(const g of pr.values()){if(g.length===2)u.push(g);else g.forEach(p=>u.push([p]))}
    const m=x=>({g:x.reduce((s,p)=>s+(p.g||0),0)/x.length,f:x.reduce((s,p)=>s+f(p),0)/x.length});
    return u.map(x=>({pl:x,...m(x)})).sort(worse);
  };
  const removed=new Set(),rows=[];
  const cut=(g,keep)=>{
    let left=g.pool.length;const us=unitsOf(g.pool);
    for(const u of us){if(left-u.pl.length<keep)continue;if(left<=keep)break;u.pl.forEach(p=>removed.add(p.id));left-=u.pl.length}
    return left;
  };
  const gkMode=gkOpt&&(gkOpt.gk==='starters'||gkOpt.gk==='plus')?gkOpt:null;
  let gkSel=null;const warn=[],pairOf=new Map();
  const cutP=g=>{ // portieri: titolari (+ riserve) invece della percentuale
    gkSel=gkSelect(players,cfg,gkMode);
    const keepIds2=new Set([...gkSel.starters,...gkSel.reserves.map(x=>x.p)].map(p=>p.id));
    let left=0;for(const p of g.pool){if(keepIds2.has(p.id))left++;else removed.add(p.id)}
    if(gkMode.gk==='plus'&&gkMode.pair&&cfg.kind==='pack'){
      let k=0;for(const r of gkSel.reserves){if(tk.has(r.p.id)||tk.has(r.s.id))continue;const code='G'+(++k);pairOf.set(r.p.id,code);pairOf.set(r.s.id,code)}
    }
    const have=left+takenN(p=>p.r==='P');
    if(have<g.slots+takenN(p=>p.r==='P'))warn.push('Portieri nel listone: '+have+', ma ne servono '+(g.slots+takenN(p=>p.r==='P'))+' per riempire le rose. Con questa opzione non tutte le rose potranno avere i portieri previsti.');
    return left;
  };
  if(!mantra){
    for(const g of groups){const left=(g.key==='P'&&gkMode)?cutP(g):cut(g,Math.min(g.pool.length,want(g.slots)));rows.push({key:g.key,label:g.label,have:g.pool.length,need:g.slots,keep:left})}
  }else{
    const P=groups[0],M=groups[1];
    {const left=gkMode?cutP(P):cut(P,Math.min(P.pool.length,want(P.slots)));rows.push({key:'P',label:P.label,have:P.pool.length,need:P.slots,keep:left})}
    const keepM=Math.min(M.pool.length,want(M.slots));
    const roles=['D','C','A'].map(r=>({r,pool:M.pool.filter(p=>p.r===r)}));
    // ripartizione per ruolo classic (metodo dei resti maggiori)
    let rest=keepM;const quota=roles.map(x=>{const q=M.pool.length?keepM*x.pool.length/M.pool.length:0;return{...x,k:Math.floor(q),fr:q-Math.floor(q)}});
    rest-=quota.reduce((s,x)=>s+x.k,0);quota.slice().sort((a,b)=>b.fr-a.fr).slice(0,rest).forEach(x=>x.k++);
    let tot=0;
    for(const x of quota){const left=cut({pool:x.pool},Math.min(x.pool.length,x.k));tot+=left;rows.push({key:x.r,label:RNAME[{D:'D',C:'C',A:'A'}[x.r]],have:x.pool.length,need:null,keep:left})}
    rows.splice(1,0,{key:'M',label:RNAME.M+' (totale)',have:M.pool.length,need:M.slots,keep:tot,total:true});
  }
  const cand=players.filter(p=>removed.has(p.id));
  if(keepIds&&keepIds.size){ // giocatori scelti dall'admin: restano nel listone anche se rientrano nei tagli (un blocco porta resta intero)
    const pr=new Set(keepIds);
    for(const p of cand)if(keepIds.has(p.id)&&p.r==='P'&&p.p&&cfg.kind==='pack')cand.forEach(q=>{if(q.r==='P'&&q.p===p.p)pr.add(q.id)});
    for(const p of cand)if(pr.has(p.id)){
      removed.delete(p.id);
      const r=rows.find(x=>x.key===p.r&&!x.total);if(r)r.keep++;
      if(mantra&&p.r!=='P'){const t=rows.find(x=>x.total);if(t)t.keep++}
    }
  }
  let kept=players.filter(p=>!removed.has(p.id));
  if(gkMode&&gkMode.gk==='plus'&&gkMode.pair&&cfg.kind==='pack'){ // le coppie caricate vengono sostituite da quelle titolare + riserva
    kept=kept.map(p=>p.r!=='P'?p:(pairOf.has(p.id)?{...p,p:pairOf.get(p.id)}:(p.p?{...p,p:''}:p)));
  }
  return{kept,removed:players.filter(p=>removed.has(p.id)),cand,rows,pct,mode:cfg.mode,warn,pairs:pairOf.size/2,gk:gkMode?{teams:gkSel.teams,starters:gkSel.starters.length,reserves:gkSel.reserves.length}:null};
}

/* ---------- Top 11 ---------- */
// Classic: 1 P + D-C-A secondo il modulo. Mantra: ogni posto accetta solo certi ruoli Mantra (un giocatore multiruolo può coprire un posto se ha quel ruolo).
export const CLASSIC_MODULES=[['3-4-3',3,4,3],['3-5-2',3,5,2],['4-3-3',4,3,3],['4-4-2',4,4,2],['4-5-1',4,5,1],['5-3-2',5,3,2],['5-4-1',5,4,1]];
// Moduli ufficiali Mantra 2026/27 (ogni posto può avere più ruoli ammessi, separati da "/")
const T3=['Dc','Dc','Dc/B'],T4=['Dd','Dc','Dc','Ds'];
export const MANTRA_MODULES=[
  ['3-4-3',['Por',...T3,'E','M/C','C','E','W/A','A/Pc','W/A']],
  ['3-4-1-2',['Por',...T3,'E','M/C','C','E','T','A/Pc','A/Pc']],
  ['3-4-2-1',['Por',...T3,'M','M/C','E','E/W','T','T/A','A/Pc']],
  ['3-5-2',['Por',...T3,'M/C','M','E','E/W','C','A/Pc','A/Pc']],
  ['3-5-1-1',['Por',...T3,'M','M','C','E/W','E/W','T/A','A/Pc']],
  ['4-3-3',['Por',...T4,'M/C','M','C','W/A','A/Pc','W/A']],
  ['4-3-1-2',['Por',...T4,'M/C','M','C','T','T/A/Pc','A/Pc']],
  ['4-4-2',['Por',...T4,'M/C','C','E','E/W','A/Pc','A/Pc']],
  ['4-1-4-1',['Por',...T4,'M','C/T','T','E/W','W','A/Pc']],
  ['4-4-1-1',['Por',...T4,'M','C','E/W','E/W','T/A','A/Pc']],
  ['4-2-3-1',['Por',...T4,'M','M/C','W/T','T','W/A','A/Pc']],
];
// disposizione in campo: righe dal portiere all'attacco, ogni posto con il giocatore o null se scoperto
export function top11Layout(cfg,t){
  if(!t)return[];
  const parts=t.module.split('-').map(Number);
  if(cfg.mode!=='mantra'){
    const [d,c,a]=parts;
    return [['P',1],['D',d],['C',c],['A',a]].map(([r,n])=>{const g=t.rows.filter(x=>x.slot===r);return Array.from({length:n},(_,i)=>g[i]?{slot:r,p:g[i].p,v:g[i].v}:{slot:r,p:null})});
  }
  const m=MANTRA_MODULES.find(x=>x[0]===t.module);if(!m)return[];
  const slots=m[1],byK=new Map(t.rows.map(x=>[x.k,x]));
  const out=[];let k=0;
  for(const n of [1,...parts]){const ln=[];for(let i=0;i<n;i++,k++){const x=byK.get(k);ln.push(x?{slot:slots[k],p:x.p,v:x.v}:{slot:slots[k],p:null})}out.push(ln)}
  return out;
}
export const mantraRoles=p=>String(p.rm||'').split(/[;,\/\s]+/).map(x=>x.trim()).filter(Boolean).map(x=>x.charAt(0).toUpperCase()+x.slice(1).toLowerCase());
const slotOk=(slot,roles)=>slot.split('/').some(x=>roles.includes(x));
export function hasFm(players){return players.some(p=>p.mf>0)}
export const topMetric=(p,useFm,mode)=>useFm?(p.mf||0):fvmOf(p,mode);
// restituisce {module,total,rows:[{slot,p,v}],missing} oppure null se la rosa è vuota
export function top11(cfg,roster,useFm){
  const mode=cfg.mode,val=p=>topMetric(p,useFm,mode),tie=p=>fvmOf(p,mode);
  const better=(a,b)=>!b||a.total>b.total+1e-9||(Math.abs(a.total-b.total)<=1e-9&&a.n>b.n)||(Math.abs(a.total-b.total)<=1e-9&&a.n===b.n&&a.tie>b.tie);
  let best=null;
  if(!roster.length)return null;
  if(mode!=='mantra'){
    const by=r=>roster.filter(p=>p.r===r).sort((a,b)=>val(b)-val(a)||tie(b)-tie(a));
    const G={P:by('P'),D:by('D'),C:by('C'),A:by('A')};
    for(const [name,d,c,a] of CLASSIC_MODULES){
      const need={P:1,D:d,C:c,A:a},rows=[];let total=0,tt=0,n=0;
      for(const r of ROLES)G[r].slice(0,need[r]).forEach(p=>{rows.push({slot:r,p,v:val(p)});total+=val(p);tt+=tie(p);n++});
      const cand={module:name,total,rows,n,tie:tt,missing:11-n};
      if(better(cand,best))best=cand;
    }
    return best;
  }
  const pl=roster.map(p=>({p,roles:mantraRoles(p)}));
  for(const [name,slots] of MANTRA_MODULES){
    const S=slots.length;
    // dp[mask] = miglior totale riempiendo i posti di mask con i primi i giocatori
    let dp=new Map([[0,{t:0,tt:0,as:[]}]]);
    for(let i=0;i<pl.length;i++){
      const nx=new Map(dp);
      for(const [mask,st] of dp){
        for(let k=0;k<S;k++){
          if(mask&(1<<k)||!slotOk(slots[k],pl[i].roles))continue;
          const m2=mask|(1<<k),t=st.t+val(pl[i].p),tt=st.tt+tie(pl[i].p),cur=nx.get(m2);
          if(!cur||t>cur.t+1e-9||(Math.abs(t-cur.t)<=1e-9&&tt>cur.tt))nx.set(m2,{t,tt,as:[...st.as,[k,i]]});
        }
      }
      dp=nx;
    }
    // si preferisce il maggior numero di posti coperti, poi il totale
    let bm=null;
    for(const [mask,st] of dp){const c=popcount(mask);if(!bm||c>bm.c||(c===bm.c&&(st.t>bm.st.t+1e-9||(Math.abs(st.t-bm.st.t)<=1e-9&&st.tt>bm.st.tt))))bm={c,st}}
    if(!bm)continue;
    const rows=bm.st.as.sort((a,b)=>a[0]-b[0]).map(([k,i])=>({slot:slots[k],k,p:pl[i].p,v:val(pl[i].p)}));
    const cand={module:name,total:bm.st.t,rows,n:bm.c,tie:bm.st.tt,missing:S-bm.c};
    if(cand.n>(best?best.n:-1)||(cand.n===(best?best.n:-1)&&better(cand,best)))best=cand;
  }
  return best;
}
const popcount=x=>{let c=0;while(x){c+=x&1;x>>=1}return c};
