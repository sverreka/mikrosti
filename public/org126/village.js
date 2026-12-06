// ORG-126 village: earn coins with correct answers, build a village, attack other villages
// (answer questions to train soldiers, then watch the battle), and repair destroyed buildings by answering questions.
// Uses window.OrgCore from index.html and the `villages` table + attack_village() from supabase/update-4.sql.
(function(){
const G=9;                                   // the village is a 9 × 9 grid
const ATTACK_QS=8, TROOPS_PER=3, TIME_PER_Q=20;
const TYPES={
  townhall:{name:'Town hall',cost:0,  hp:520,repair:5,desc:'The heart of your village. Upgrade it to unlock more and better buildings.'},
  house:   {name:'House',    cost:40, hp:150,repair:2,desc:'Homes for your villagers.'},
  wall:    {name:'Wall',     cost:10, hp:280,repair:1,desc:'Cheap and sturdy. Soldiers have to break through.'},
  tree:    {name:'Tree',     cost:15, hp:70, repair:1,desc:'Decoration.'},
  cannon:  {name:'Cannon',   cost:120,hp:220,repair:3,dps:26,range:3.2,desc:'Shoots soldiers that come close.'},
  tower:   {name:'Archer tower',cost:180,hp:180,repair:3,dps:18,range:4.6,desc:'Long range. Hits one soldier at a time.'},
  mortar:  {name:'Mortar',   cost:260,hp:240,repair:4,dps:12,range:5.6,min:1.6,splash:.9,desc:'Hits groups of soldiers, but not those right next to it.'}
};
const ORDER=['house','wall','tree','cannon','tower','mortar'];
const LIMITS={1:{house:3,wall:8,tree:6,cannon:1,tower:0,mortar:0},2:{house:5,wall:16,tree:10,cannon:2,tower:1,mortar:0},
              3:{house:7,wall:24,tree:14,cannon:3,tower:2,mortar:1},4:{house:9,wall:32,tree:18,cannon:4,tower:3,mortar:2}};
const TH_COST={2:300,3:700,4:1500};
const MAXTH=4;
const TUNE={thp:40,tdps:7,lvl:.55};
const C=()=>window.OrgCore;
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ago=t=>{const m=Math.round((Date.now()-new Date(t))/60000);return m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago';};
const until=t=>{const m=Math.round((new Date(t)-Date.now())/60000);return m<60?m+' min':Math.round(m/60)+' h';};

// ---------- art ----------
const ART={
  townhall:'<rect x="7" y="16" width="26" height="18" rx="2" fill="#d6b58c"/><path d="M5 17 20 6l15 11z" fill="#8b5a3c"/><rect x="17" y="24" width="6" height="10" fill="#5b3a26"/><path d="M20 6V1" stroke="#3f3f46" stroke-width="1.5"/><path d="M20 1h7l-2 2 2 2h-7z" fill="#2563eb"/>',
  house:'<rect x="10" y="19" width="20" height="14" rx="1.5" fill="#ecdcbf"/><path d="M7 20 20 9l13 11z" fill="#b5523b"/><rect x="18" y="25" width="5" height="8" fill="#7a4b2e"/>',
  wall:'<rect x="5" y="12" width="30" height="18" rx="2" fill="#a1a1aa"/><path d="M5 21h30M15 12v9M25 12v9M10 21v9M20 21v9M30 21v9" stroke="#71717a" stroke-width="1.2"/>',
  tree:'<rect x="18.5" y="24" width="3" height="10" fill="#7a4b2e"/><circle cx="20" cy="17" r="10" fill="#4d9a4d"/><circle cx="14.5" cy="21" r="6" fill="#3f8a40"/><circle cx="25" cy="21" r="5" fill="#57a457"/>',
  cannon:'<circle cx="20" cy="25" r="10" fill="#71717a"/><rect x="17" y="6" width="9" height="19" rx="3" transform="rotate(32 20 25)" fill="#27272a"/><circle cx="20" cy="25" r="4" fill="#3f3f46"/>',
  tower:'<rect x="12" y="11" width="16" height="23" fill="#b8b2ab"/><path d="M10 11h20V5h-4v3h-3V5h-6v3h-3V5h-4z" fill="#8a837b"/><rect x="18" y="17" width="4" height="7" rx="2" fill="#44403c"/>',
  mortar:'<ellipse cx="20" cy="28" rx="13" ry="6" fill="#78716c"/><path d="M10 26a10 10 0 0 1 20 0z" fill="#44403c"/><ellipse cx="20" cy="17" rx="5" ry="2.5" fill="#1c1917"/><path d="M15 17v8h10v-8" fill="#57534e"/>'
};
const RUBBLE='<path d="M6 34 11 25l5 4 4-8 5 6 4-4 5 11z" fill="#8a8580"/><path d="M9 34l4-5 3 2 3-4 4 3 3-2 4 6z" fill="#6b6661"/><circle cx="13" cy="15" r="3" fill="#a8a29e" opacity=".5"/><circle cx="18" cy="10" r="4" fill="#a8a29e" opacity=".35"/>';
const svg=(t,ruined)=>`<svg viewBox="0 0 40 40" aria-hidden="true">${ruined?RUBBLE:ART[t]}</svg>`;

// ---------- styles ----------
const css=document.createElement('style');
css.textContent=`
.vbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0 4px}
.vpill{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--surface);border-radius:99px;padding:5px 11px;font-weight:600;font-size:.88rem}
.vpill.shield{color:var(--accent)}
.vname{font-weight:700;font-size:1.15rem;margin-right:auto;display:flex;align-items:center;gap:6px}
.vname button{background:none;border:none;color:var(--muted);font-size:.8rem;font-weight:600;padding:2px 4px;text-decoration:underline}
.vgrid{--grass:#dfeccd;display:grid;grid-template-columns:repeat(${G},1fr);grid-template-rows:repeat(${G},1fr);background:var(--grass);border:1px solid var(--line);border-radius:12px;position:relative;overflow:hidden;aspect-ratio:1;width:100%;max-width:540px;margin:10px auto;user-select:none}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .vgrid{--grass:#1e2a1a}}
:root[data-theme="dark"] .vgrid{--grass:#1e2a1a}
.vt{position:relative;border:1px solid rgba(0,0,0,.035);background:none;padding:0;cursor:pointer;min-width:0}
.vt svg{width:100%;height:100%;display:block}
.vt:hover{background:rgba(255,255,255,.18)}
.vt.sel{outline:2px solid var(--ink);outline-offset:-2px;z-index:2}
.vt.target{outline:2px dashed var(--accent);outline-offset:-3px}
.vt .lv{position:absolute;right:2px;bottom:2px;font-size:.6rem;font-weight:700;background:var(--surface);color:var(--ink);border-radius:4px;padding:0 3px;line-height:1.3}
.vt.ruin svg{opacity:.85}
.vgrid.ro .vt{cursor:default}.vgrid.ro .vt:hover{background:none}
.vgrid canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
.vnote{background:var(--bad-bg);border:1px solid var(--bad);border-radius:12px;padding:10px 12px;margin:10px 0;font-size:.92rem}
.vnote b{color:var(--bad)}
.vbtns{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
.vlog{font-size:.88rem;color:var(--muted);margin:6px 0 0;padding-left:18px}
.vshop{display:grid;gap:8px;margin-top:10px}
.vitem{display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:var(--surface);color:var(--ink);text-align:left;font:inherit;width:100%}
.vitem:disabled{opacity:.45;cursor:not-allowed}
.vitem .ic{width:44px;height:44px;background:var(--grass,#dfeccd);border-radius:8px}
.vitem b{display:block;font-weight:600}.vitem small{color:var(--muted);font-size:.8rem}
.vitem .pr{font-weight:700;white-space:nowrap}
.vstats{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.vstats span{border:1px solid var(--line);border-radius:8px;padding:3px 8px;font-size:.82rem;font-weight:600;color:var(--muted)}
.vtroops{display:flex;align-items:center;gap:8px;font-weight:700}
.vtroops i{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--accent)}
.vtarget{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--surface);width:100%;text-align:left;font:inherit;color:var(--ink)}
.vtarget small{display:block;color:var(--muted);font-size:.8rem;font-weight:500}
.vtarget:disabled{opacity:.5}
.vhint{color:var(--muted);font-size:.85rem;text-align:center;margin:4px 0}
`;
document.head.appendChild(css);

// ---------- state ----------
function starter(){ return {name:'',th:1,next:5,tiles:[{id:'th',t:'townhall',x:4,y:4,lv:1},{id:'b1',t:'cannon',x:4,y:2,lv:1},{id:'b2',t:'house',x:2,y:4,lv:1},{id:'b3',t:'house',x:6,y:4,lv:1},{id:'b4',t:'tree',x:1,y:1,lv:1}],damage:[]}; }
const S=()=>C().S;
function V(){ const s=S(); if(!s.village) s.village=starter(); return s.village; }
const sb=()=>window.Okad&&Okad.client&&Okad.client();
const me=()=>window.Okad&&Okad.user();
const R={loaded:false,trophies:0,shield:null,damage:[],log:[]};
const damage=()=>me()?R.damage:(V().damage||[]);
const isRuined=id=>damage().includes(id);
function count(t){ return V().tiles.filter(b=>b.t===t).length; }
function stat(b){ const T=TYPES[b.t],k=b.lv-1; return {hp:Math.round(T.hp*(1+.25*k)),dps:T.dps?+(T.dps*(1+.2*k)).toFixed(1):0,range:T.range||0,min:T.min||0,splash:T.splash||0}; }
function upgradeCost(b){ return b.t==='townhall'?TH_COST[b.lv+1]:Math.round(TYPES[b.t].cost*1.5*b.lv); }
function maxLv(b){ return b.t==='townhall'?MAXTH:V().th; }
function name(){ return V().name||(me()?Okad.displayName():'')||'My village'; }
function persist(){ C().save(); syncRemote(); }

let syncT=null;
function syncRemote(){
  if(!me()||!sb()) return;
  clearTimeout(syncT);
  syncT=setTimeout(async()=>{ const v=V(); try{ await sb().from('villages').upsert({user_id:me().id,name:name().slice(0,24),layout:v.tiles,th:v.th},{onConflict:'user_id'}); }catch(e){ console.warn('village sync',e); } },800);
}
async function loadRemote(){
  if(R.loaded) return; R.loaded=true;
  if(!me()||!sb()) return;
  try{
    const {data,error}=await sb().from('villages').select('trophies,shield_until,damage').eq('user_id',me().id).maybeSingle();
    if(error) throw error;
    if(data){ R.trophies=data.trophies; R.shield=data.shield_until; R.damage=data.damage||[]; }
    syncRemote();
    const {data:log}=await sb().from('attacks').select('attacker_name,percent,destroyed,created_at').eq('target',me().id).order('created_at',{ascending:false}).limit(3);
    R.log=log||[];
  }catch(e){ console.warn('village load',e); R.error=/relation|does not exist|schema cache/i.test(e.message||'')?'missing':'offline'; }
}

// ---------- grid ----------
function gridHtml(tiles,dmg,opts={}){
  const at={}; tiles.forEach(b=>at[b.x+','+b.y]=b);
  let h=`<div class="vgrid ${opts.ro?'ro':''}" id="${opts.id||'vgrid'}">`;
  for(let y=0;y<G;y++) for(let x=0;x<G;x++){
    const b=at[x+','+y], ruined=b&&dmg.includes(b.id);
    h+=`<button class="vt ${b?'b':''} ${ruined?'ruin':''} ${opts.sel&&b&&b.id===opts.sel?'sel':''}" data-x="${x}" data-y="${y}" ${b?`data-id="${b.id}"`:''} aria-label="${b?TYPES[b.t].name+(ruined?' (destroyed)':''):'Empty'}" ${opts.ro?'tabindex="-1"':''}>${b?svg(b.t,ruined)+(b.lv>1&&!ruined?`<span class="lv">${b.lv}</span>`:''):''}</button>`;
  }
  return h+'</div>';
}

// ---------- village view ----------
let moving=null;
async function view(el){
  el.innerHTML='<p class="empty">Loading your village …</p>';
  await loadRemote();
  if(C().current()!=='village') return;
  render(el);
}
function render(el){
  el=el||$('view'); const v=V(), dmg=damage(), s=S();
  const shield=me()&&R.shield&&new Date(R.shield)>Date.now();
  const ruined=v.tiles.filter(b=>dmg.includes(b.id));
  el.innerHTML=`
    <div class="vbar"><span class="vname">${esc(name())}<button id="vRename">rename</button></span>
      <span class="vpill" title="Coins">🪙 ${s.coins||0}</span>${me()?`<span class="vpill" title="Trophies">🏆 ${R.trophies}</span>`:''}${shield?`<span class="vpill shield" title="No one can attack you while the shield lasts">🛡️ ${until(R.shield)}</span>`:''}</div>
    ${R.error==='missing'?'<div class="warn">The village tables are missing in the database. Run supabase/update-4.sql in Supabase.</div>':''}
    ${ruined.length?`<div class="vnote"><b>${ruined.length} building${ruined.length>1?'s are':' is'} destroyed.</b> ${R.log.length?`${esc(R.log[0].attacker_name||'Someone')} attacked ${ago(R.log[0].created_at)}. `:''}Tap a ruin and answer questions to rebuild it.</div>`:''}
    ${moving?'<div class="warn">Tap an empty square to move the building there. <button class="link" id="vCancelMove">Cancel</button></div>':''}
    ${gridHtml(v.tiles,dmg,{sel:moving})}
    <p class="vhint">${moving?'':'Tap an empty square to build, or a building to upgrade, move or repair it.'}</p>
    <div class="vbtns"><button class="btn" id="vAttack">⚔️ Attack</button><button class="btn ghost" id="vRepair" ${ruined.length?'':'disabled'}>🔧 Repair${ruined.length?' ('+ruined.length+')':''}</button></div>
    <p class="hint" style="text-align:center">Earn 🪙 10 coins for every correct answer in quizzes, mistakes and mock exams, and a 20-coin bonus for every 5 in a row.${me()?'':' Log in to attack other players and let them see your village.'}</p>
    ${me()&&R.log.length?`<div class="panel" style="margin-top:10px"><h2 style="font-size:1rem">Recent attacks on your village</h2><ul class="vlog">${R.log.map(a=>`<li>${esc(a.attacker_name||'Someone')} destroyed ${a.percent} % (${a.destroyed} building${a.destroyed===1?'':'s'}) · ${ago(a.created_at)}</li>`).join('')}</ul></div>`:''}`;
  el.querySelectorAll('#vgrid .vt').forEach(t=>t.onclick=()=>tileClick(+t.dataset.x,+t.dataset.y,t.dataset.id));
  $('vAttack').onclick=openTargets;
  $('vRepair').onclick=()=>{ const r=V().tiles.filter(b=>damage().includes(b.id)).sort((a,b)=>TYPES[b.t].repair-TYPES[a.t].repair)[0]; if(r) startRepair(r.id); };
  $('vRename').onclick=rename;
  const cm=$('vCancelMove'); if(cm) cm.onclick=()=>{ moving=null; render(); };
}
function tileClick(x,y,id){
  if(moving){
    if(id){ if(id===moving){ moving=null; render(); } return; }
    const b=V().tiles.find(t=>t.id===moving); b.x=x; b.y=y; moving=null; persist(); render(); return;
  }
  if(id) openBuilding(id); else openShop(x,y);
}
function sheet(html){
  const m=C().modal(); m.innerHTML=`<div class="sheet" role="dialog" aria-modal="true"><div class="card pop">${html}</div></div>`;
  m.querySelector('.sheet').addEventListener('click',e=>{ if(e.target.classList.contains('sheet')) m.innerHTML=''; });
  const x=m.querySelector('.x'); if(x) x.onclick=()=>m.innerHTML='';
  return m;
}
const closeSheet=()=>C().modal().innerHTML='';
const head=(k,t)=>`<div class="row"><div><div class="qtag">${k}</div><h2>${t}</h2></div><button class="x" aria-label="Close">${C().ICON.x}</button></div>`;
function rename(){
  const m=sheet(`${head('Village','Name your village')}<div class="lbjoin" style="margin-top:12px"><input id="vNm" maxlength="24" value="${esc(V().name||'')}" placeholder="${esc(name())}"><button class="btn" id="vNmOk">Save</button></div><p class="hint">Other players see this name when they attack you.</p>`);
  $('vNm').focus(); $('vNmOk').onclick=()=>{ V().name=$('vNm').value.trim().slice(0,24); persist(); closeSheet(); render(); };
}
function openShop(x,y){
  const v=V(), coins=S().coins||0, lim=LIMITS[v.th];
  const m=sheet(`${head('Build','What do you want to build here?')}<p style="margin:6px 0 0">You have 🪙 ${coins}. Town hall level ${v.th}.</p>
    <div class="vshop">${ORDER.map(t=>{const T=TYPES[t],n=count(t),max=lim[t],can=n<max&&coins>=T.cost;
      return `<button class="vitem" data-t="${t}" ${can?'':'disabled'}><span class="ic">${svg(t)}</span><span><b>${T.name}</b><small>${max===0?`Unlocks at town hall level ${Object.keys(LIMITS).find(l=>LIMITS[l][t]>0)}`:`${n}/${max} built · ${T.desc}`}</small></span><span class="pr">🪙 ${T.cost}</span></button>`;}).join('')}</div>`);
  m.querySelectorAll('.vitem').forEach(b=>b.onclick=()=>{
    const t=b.dataset.t; if((S().coins||0)<TYPES[t].cost) return;
    S().coins-=TYPES[t].cost; v.tiles.push({id:'b'+(v.next++),t,x,y,lv:1}); persist(); closeSheet(); render();
  });
}
function openBuilding(id){
  const v=V(), b=v.tiles.find(t=>t.id===id), T=TYPES[b.t], st=stat(b), ruined=isRuined(id), coins=S().coins||0;
  const cost=upgradeCost(b), canUp=b.lv<maxLv(b)&&cost!=null;
  const m=sheet(`${head(ruined?'Destroyed':'Level '+b.lv,T.name)}
    <div class="vstats"><span>❤️ ${st.hp} HP</span>${st.dps?`<span>💥 ${st.dps} damage/s</span><span>📏 range ${st.range}</span>`:''}</div>
    <p style="margin:4px 0 12px">${T.desc}</p>
    ${ruined?`<p style="color:var(--ink);font-weight:600">Answer ${T.repair} question${T.repair>1?'s':''} correctly to rebuild it.</p><button class="btn" id="vbRep">🔧 Repair: ${T.repair} correct answer${T.repair>1?'s':''}</button>`
      :`${canUp?`<button class="btn" id="vbUp" ${coins<cost?'disabled':''}>Upgrade to level ${b.lv+1} · 🪙 ${cost}</button>`:`<p class="hint">${b.t==='townhall'?'Your town hall is at the highest level.':`Upgrade your town hall to raise this ${T.name.toLowerCase()} further.`}</p>`}
       <div class="vbtns" style="margin-top:10px"><button class="btn ghost" id="vbMove">Move</button>${b.t==='townhall'?'<span></span>':`<button class="btn ghost" id="vbSell">Remove (+🪙 ${Math.floor(T.cost/2)})</button>`}</div>`}`);
  const rep=$('vbRep'); if(rep) rep.onclick=()=>{ closeSheet(); startRepair(id); };
  const up=$('vbUp'); if(up) up.onclick=()=>{ if((S().coins||0)<cost) return; S().coins-=cost; b.lv++; if(b.t==='townhall') v.th=b.lv; persist(); closeSheet(); render(); };
  const mv=$('vbMove'); if(mv) mv.onclick=()=>{ moving=id; closeSheet(); render(); };
  const sl=$('vbSell'); if(sl) sl.onclick=()=>{ if(!sl.dataset.sure){ sl.dataset.sure=1; sl.textContent='Tap again to remove'; return; } S().coins=(S().coins||0)+Math.floor(T.cost/2); v.tiles=v.tiles.filter(t=>t.id!==id); persist(); closeSheet(); render(); };
}

// ---------- question rounds (attack and repair) ----------
let Q=null;
function shell(title){
  C().overlay().innerHTML=`<div class="lesson" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="lhead"><button class="x" id="qx" aria-label="Quit">${C().ICON.x}</button><div class="bar"><i id="qprog" style="width:0"></i></div><div class="mtop" id="qside"></div></div>
    <div class="lbody"><div class="qwrap" id="qw"></div></div><div class="lfoot" id="qf"><div class="in" id="qfi"></div></div></div>`;
}
function closeOverlay(){ clearInterval(Q&&Q.timer); Q=null; C().overlay().innerHTML=''; C().show('village'); }
function pickQs(n,weakFirst){
  const core=C(), pool=core.QS.slice();
  if(weakFirst){ return pool.sort((a,b)=>(core.isMistake(b)-core.isMistake(a))||(core.rank(a)-core.rank(b))).slice(0,n); }
  return core.shuffle(pool).slice(0,n);
}
function askQ(){
  const core=C(), q=Q.qs[Q.i]; Q.sel=null; Q.state='ask'; Q.ord=core.newOrder(q);
  $('qw').innerHTML=`<div class="qtag">${Q.kind==='attack'?'⚔️ Training soldiers':'🔧 Repairing '+esc(Q.bname)} · Chapter ${q.ch}</div><p class="qtext">${esc(q.q)}</p>
    <div class="opts">${Q.ord.map((i,pos)=>`<button class="opt" data-v="${i}"><span class="n">${core.L4[pos]}</span><span>${esc(q.o[i])}</span></button>`).join('')}</div>`;
  $('qw').parentElement.scrollTop=0;
  $('qw').querySelectorAll('.opt').forEach(b=>b.onclick=()=>{ if(Q.state!=='ask') return; Q.sel=+b.dataset.v; $('qw').querySelectorAll('.opt').forEach(x=>x.classList.toggle('sel',x===b)); answer(); });
  $('qf').className='lfoot'; side();
  if(Q.kind==='attack'){
    Q.left=TIME_PER_Q; $('qfi').innerHTML=`<div class="vtroops" style="justify-content:space-between"><span>Tap an answer</span><span id="qtime">${Q.left} s</span></div>`;
    clearInterval(Q.timer); Q.timer=setInterval(()=>{ if(!Q) return; Q.left--; const t=$('qtime'); if(t) t.textContent=Q.left+' s'; if(Q.left<=0){ clearInterval(Q.timer); answer(); } },1000);
  } else $('qfi').innerHTML='<p class="hint" style="margin:0;text-align:center">Tap an answer</p>';
}
function side(){
  if(Q.kind==='attack'){ $('qside').innerHTML=`<span class="vtroops"><i></i>${Q.right*TROOPS_PER} soldiers</span>`; $('qprog').style.width=(Q.i/Q.qs.length*100)+'%'; }
  else { $('qside').innerHTML=`${Q.right}/${Q.need} correct`; $('qprog').style.width=(Q.right/Q.need*100)+'%'; }
}
function answer(){
  if(Q.state!=='ask') return; Q.state='fb'; clearInterval(Q.timer);
  const core=C(), q=Q.qs[Q.i], ok=Q.sel===q.a;
  core.record(q,ok); core.save();
  if(ok) Q.right++;
  $('qw').querySelectorAll('.opt').forEach(b=>{ const v=+b.dataset.v; b.disabled=true; if(v===q.a) b.classList.add('right'); else if(v===Q.sel) b.classList.add('wrong'); });
  $('qf').className='lfoot '+(ok?'ok':'bad'); side();
  const done=Q.kind==='attack'?Q.i===Q.qs.length-1:Q.right>=Q.need;
  const msg=ok?(Q.kind==='attack'?`+${TROOPS_PER} soldiers`:'One step closer'):(Q.sel==null?'Time’s up':'Not quite');
  $('qfi').innerHTML=`<div class="fb" role="status"><h3>${ok?core.ICON.ok:core.ICON.no}${msg}</h3>${ok?'':`<p><b>Correct:</b> ${esc(q.o[q.a])}</p>`}<p>${esc(q.e)}</p></div>
    <button class="btn" id="qnext">${done?(Q.kind==='attack'?'⚔️ Attack!':'Finish repair'):'Next'}</button>`;
  const n=$('qnext'); n.focus(); n.onclick=()=>{ if(done) return Q.kind==='attack'?launch():finishRepair(); Q.i++; if(Q.i>=Q.qs.length) Q.qs.push(...pickQs(5,true)); askQ(); };
}
document.addEventListener('keydown',e=>{
  if(!Q||C().modal().innerHTML) return;
  if(e.key==='Escape'){ return; }                 // quitting is only via the ✕ button, so nothing is lost by accident
  const k=e.key.toLowerCase(), idx='1234'.indexOf(k)>=0?'1234'.indexOf(k):'abcd'.indexOf(k);
  if(Q.state==='ask'&&idx>=0&&Q.ord&&idx<Q.ord.length){ const b=$('qw').querySelector(`.opt[data-v="${Q.ord[idx]}"]`); if(b) b.click(); }
  else if(Q.state==='fb'&&e.key==='Enter'&&!e.repeat){ e.preventDefault(); const n=$('qnext'); if(n) n.click(); }
});

// ---------- repair ----------
function startRepair(id){
  const b=V().tiles.find(t=>t.id===id); if(!b) return;
  Q={kind:'repair',id,bname:TYPES[b.t].name.toLowerCase(),need:TYPES[b.t].repair,right:0,i:0,qs:pickQs(TYPES[b.t].repair+4,true)};
  shell('Repair'); $('qx').onclick=closeOverlay; askQ();
}
async function finishRepair(){
  const id=Q.id; $('qnext').disabled=true;
  if(me()&&sb()){
    try{
      const {data}=await sb().from('villages').select('damage').eq('user_id',me().id).maybeSingle();
      const nd=((data&&data.damage)||R.damage).filter(x=>x!==id);
      const {error}=await sb().from('villages').update({damage:nd}).eq('user_id',me().id); if(error) throw error;
      R.damage=nd;
    }catch(e){ $('qfi').insertAdjacentHTML('afterbegin','<p class="amsg err">Could not save the repair. Check your connection and try again.</p>'); $('qnext').disabled=false; return; }
  } else { V().damage=(V().damage||[]).filter(x=>x!==id); C().save(); }
  closeOverlay();
}

// ---------- targets ----------
function camp(name,th,list){ return {camp:true,name,th,trophies:0,damage:[],layout:list.map((b,i)=>({id:'c'+i,t:b[0],x:b[1],y:b[2],lv:b[3]||1}))}; }
const CAMPS=[
  camp('Training camp',1,[['townhall',4,4],['cannon',5,3],['house',3,4],['house',5,5],['house',2,2],['wall',3,3],['wall',4,3],['tree',7,7],['tree',1,6]]),
  camp('Hillside outpost',2,[['townhall',4,4,2],['cannon',3,3,2],['cannon',5,5],['tower',5,3],['house',2,4],['house',6,4],['house',4,6],['house',4,2],['wall',3,4],['wall',5,4],['wall',4,3],['wall',4,5],['tree',1,1],['tree',7,1]]),
  camp('Stone fortress',3,[['townhall',4,4,3],['mortar',4,2],['cannon',3,3,2],['cannon',5,5,2],['cannon',3,5],['tower',5,3,2],['tower',2,6],['house',6,6],['house',2,2],['house',6,2],['house',4,7],
    ['wall',3,4],['wall',5,4],['wall',4,3],['wall',4,5],['wall',2,4],['wall',6,4],['wall',4,6],['tree',0,0],['tree',8,8]])
];
async function openTargets(){
  const m=sheet(`${head('Attack','Choose a village to attack')}<div id="vtl" class="vshop"><p class="empty">Loading …</p></div>`);
  let players=[];
  if(me()&&sb()){
    try{ const {data,error}=await sb().from('villages').select('user_id,name,layout,th,trophies,damage,shield_until').neq('user_id',me().id).order('trophies',{ascending:false}).limit(40); if(error) throw error;
      players=(data||[]).filter(p=>(p.layout||[]).length).sort((a,b)=>Math.abs(a.trophies-R.trophies)-Math.abs(b.trophies-R.trophies)).slice(0,12); }catch(e){}
  }
  const list=$('vtl'); if(!list) return;
  const row=(t,i,kind)=>{ const sh=t.shield_until&&new Date(t.shield_until)>Date.now(); const intact=(t.layout||[]).filter(b=>!(t.damage||[]).includes(b.id)).length;
    return `<button class="vtarget" data-k="${kind}" data-i="${i}" ${sh?'disabled':''}><span><b>${esc(t.name||'Village')}</b><small>Town hall ${t.th} · ${intact} buildings standing${kind==='p'?` · 🏆 ${t.trophies}`:' · practice, no trophies'}${sh?` · 🛡️ shield ${until(t.shield_until)}`:''}</small></span><span>⚔️</span></button>`; };
  list.innerHTML=(players.length?`<p style="font-weight:600;margin:4px 0 0">Players</p>${players.map((p,i)=>row(p,i,'p')).join('')}`:(me()?'<p class="hint">No other players to attack yet. Practice on a training camp.</p>':'<p class="hint">Log in to attack other players. You can always practice on a training camp.</p>'))
    +`<p style="font-weight:600;margin:10px 0 0">Training camps</p>${CAMPS.map((c,i)=>row(c,i,'c')).join('')}`;
  list.querySelectorAll('.vtarget').forEach(b=>b.onclick=()=>{ const t=b.dataset.k==='p'?players[+b.dataset.i]:CAMPS[+b.dataset.i]; closeSheet(); preview(t); });
}
function preview(t){
  shell('Attack'); $('qx').onclick=closeOverlay; $('qside').textContent='';
  $('qw').innerHTML=`<div class="qtag">Attack</div><h2 style="font-size:1.3rem;margin:2px 0 6px">${esc(t.name||'Village')}</h2>
    <p style="margin:0;color:var(--muted)">Answer ${ATTACK_QS} questions. Every correct answer trains ${TROOPS_PER} soldiers (level ${V().th}: a higher town hall gives stronger soldiers). Then your soldiers attack: defenses shoot back, and destroyed buildings stay destroyed until the owner repairs them.</p>
    ${gridHtml(t.layout,t.damage||[],{ro:true,id:'vtgrid'})}`;
  $('qfi').innerHTML=`<button class="btn" id="qgo">Start: ${ATTACK_QS} questions</button>`;
  $('qgo').onclick=()=>{ Q={kind:'attack',target:t,right:0,i:0,qs:pickQs(ATTACK_QS,false)}; askQ(); };
}

// ---------- battle ----------
function rng(seed){ return ()=>{ seed=(seed*1664525+1013904223)%4294967296; return seed/4294967296; }; }
function simulate(layout,dmg,troops,seed,lv){
  const rand=rng(seed), tm=1+TUNE.lvl*((lv||1)-1);
  const B=layout.filter(b=>!dmg.includes(b.id)).map(b=>{const s=stat(b);return {id:b.id,t:b.t,x:b.x+.5,y:b.y+.5,hp:s.hp,max:s.hp,dps:s.dps,range:s.range,min:s.min,splash:s.splash};});
  const T=[]; for(let i=0;i<troops;i++){ const side=Math.floor(rand()*4),p=rand()*G; T.push({x:side===0?p:side===1?G:side===2?p:0,y:side===0?0:side===1?p:side===2?G:p,hp:TUNE.thp*tm,alive:true,at:i*.12,on:false,tg:null}); }
  const frames=[],dt=.1,speed=1.7,tdps=TUNE.tdps*tm; let t=0;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  while(t<70){
    const shots=[];
    for(const s of T){ if(!s.alive) continue; if(!s.on){ if(t>=s.at) s.on=true; else continue; }
      if(!s.tg||s.tg.hp<=0){ let best=null,bd=1e9; for(const b of B){ if(b.hp>0){ const dd=d(s,b); if(dd<bd){bd=dd;best=b;} } } s.tg=best; }
      if(!s.tg) continue;
      const dd=d(s,s.tg); if(dd>.62){ s.x+=(s.tg.x-s.x)/dd*speed*dt; s.y+=(s.tg.y-s.y)/dd*speed*dt; } else s.tg.hp-=tdps*dt; }
    for(const b of B){ if(b.hp<=0||!b.dps) continue; let best=null,bd=1e9;
      for(const s of T){ if(!s.alive||!s.on) continue; const dd=d(s,b); if(dd<=b.range&&dd>=b.min&&dd<bd){bd=dd;best=s;} }
      if(best){ shots.push([b.x,b.y,best.x,best.y,b.splash?1:0]);
        if(b.splash){ for(const s of T){ if(s.alive&&s.on&&d(s,best)<=b.splash){ s.hp-=b.dps*dt; if(s.hp<=0) s.alive=false; } } }
        else { best.hp-=b.dps*dt; if(best.hp<=0) best.alive=false; } } }
    if(Math.round(t*10)%2===0) frames.push({s:T.filter(s=>s.on).map(s=>[s.x,s.y,s.alive?1:0]),hp:Object.fromEntries(B.map(b=>[b.id,Math.max(0,b.hp)/b.max])),shots});
    t+=dt;
    const alive=T.some(s=>s.alive&&(s.on||t<s.at+.01)), standing=B.some(b=>b.hp>0);
    if(!alive||!standing){ frames.push({s:T.filter(s=>s.on).map(s=>[s.x,s.y,s.alive?1:0]),hp:Object.fromEntries(B.map(b=>[b.id,Math.max(0,b.hp)/b.max])),shots:[]}); break; }
  }
  const destroyed=B.filter(b=>b.hp<=0).map(b=>b.id);
  const core=B.filter(b=>b.t!=='wall'&&b.t!=='tree'), base=core.length?core:B;
  const percent=base.length?Math.round(base.filter(b=>b.hp<=0).length/base.length*100):0;
  return {frames,destroyed,percent};
}
function launch(){
  const t=Q.target, troops=Q.right*TROOPS_PER; clearInterval(Q.timer); Q.state='battle';
  const sim=simulate(t.layout,t.damage||[],troops,Date.now()%100000,V().th);
  $('qside').innerHTML=`<span class="vtroops"><i></i>${troops} soldiers</span>`; $('qprog').style.width='100%';
  $('qf').className='lfoot';
  $('qw').innerHTML=`<div class="qtag">Battle</div><h2 style="font-size:1.2rem;margin:2px 0 4px">${esc(t.name||'Village')}</h2>${gridHtml(t.layout,t.damage||[],{ro:true,id:'vbgrid'})}`;
  $('qfi').innerHTML=`<button class="btn ghost" id="qskip">Skip animation</button>`;
  const grid=$('vbgrid'), cv=document.createElement('canvas'); grid.appendChild(cv);
  const r=grid.getBoundingClientRect(), dpr=window.devicePixelRatio||1; cv.width=r.width*dpr; cv.height=r.height*dpr;
  const ctx=cv.getContext('2d'); ctx.scale(dpr,dpr); const u=r.width/G;
  const tileEl=id=>grid.querySelector(`.vt[data-id="${id}"]`);
  const ruinedNow=new Set();
  let fi=0, done=false;
  const draw=f=>{
    ctx.clearRect(0,0,r.width,r.height);
    for(const sh of f.shots){ ctx.strokeStyle=sh[4]?'rgba(234,88,12,.8)':'rgba(250,204,21,.9)'; ctx.lineWidth=sh[4]?2.5:1.5; ctx.beginPath(); ctx.moveTo(sh[0]*u,sh[1]*u); ctx.lineTo(sh[2]*u,sh[3]*u); ctx.stroke(); }
    for(const [x,y,al] of f.s){ ctx.fillStyle=al?'#2563eb':'rgba(113,113,122,.5)'; ctx.beginPath(); ctx.arc(x*u,y*u,al?u*.13:u*.09,0,7); ctx.fill(); if(al){ ctx.strokeStyle='#fff'; ctx.lineWidth=1; ctx.stroke(); } }
    for(const id in f.hp){ const h=f.hp[id]; const b=t.layout.find(x=>x.id===id);
      if(h<=0&&!ruinedNow.has(id)){ ruinedNow.add(id); const el=tileEl(id); if(el){ el.classList.add('ruin'); el.innerHTML=svg(b.t,true); } }
      else if(h>0&&h<1){ ctx.fillStyle='rgba(0,0,0,.35)'; ctx.fillRect(b.x*u+u*.12,b.y*u+u*.06,u*.76,u*.1); ctx.fillStyle=h>.5?'#22c55e':h>.25?'#f59e0b':'#ef4444'; ctx.fillRect(b.x*u+u*.12,b.y*u+u*.06,u*.76*h,u*.1); } }
  };
  const finish=()=>{ if(done) return; done=true; clearInterval(anim); draw(sim.frames[sim.frames.length-1]); result(t,sim,troops); };
  const anim=setInterval(()=>{ if(fi>=sim.frames.length) return finish(); draw(sim.frames[fi++]); },55);
  $('qskip').onclick=finish;
}
async function result(t,sim,troops){
  const real=!t.camp&&me()&&sb();
  let trophyMsg=t.camp?'Practice battle: no trophies, and the camp is rebuilt for next time.':'';
  $('qfi').innerHTML=`<p class="hint" style="margin:0;text-align:center">${real?'Saving the result …':''}</p>`;
  if(real){
    try{ const {data,error}=await sb().rpc('attack_village',{p_target:t.user_id,p_destroyed:sim.destroyed,p_percent:sim.percent}); if(error) throw error;
      const gain=(data||0)-R.trophies; R.trophies=data||R.trophies; trophyMsg=`🏆 +${gain} trophies. ${esc(t.name||'The village')} now has a shield for a while.`; }
    catch(e){ trophyMsg=`<span style="color:var(--bad)">The result could not be saved: ${esc(e.message||'connection problem')}</span>`; }
  }
  const lost=sim.frames.length?sim.frames[sim.frames.length-1].s.filter(s=>!s[2]).length:0;
  $('qf').className='lfoot '+(sim.percent>=50?'ok':'bad');
  $('qfi').innerHTML=`<div class="fb" role="status"><h3>${sim.percent>=50?C().ICON.ok:C().ICON.no}${sim.percent} % destroyed</h3>
    <p>${troops?`${sim.destroyed.length} building${sim.destroyed.length===1?'':'s'} destroyed with ${troops} soldiers (${lost} fell).`:'No correct answers, so no soldiers to attack with.'} ${trophyMsg}</p></div>
    <div class="vbtns" style="margin:0"><button class="btn ghost" id="qagain">Attack again</button><button class="btn" id="qhome">Back to village</button></div>`;
  $('qhome').onclick=closeOverlay; $('qagain').onclick=()=>{ closeOverlay(); openTargets(); };
}

window.OrgVillage={view,simulate,stat,TYPES,TUNE};
})();
