// økad: shared accounts and progress sync for the front page and every subject except SE-213
// (SE-213 has its own copy of this logic and keeps using the `progress` table).
// Progress for other subjects lives in the `subject_progress` table, one row per user and subject.
// Usage on a subject page:  Okad.init({subject:'org126', onStart:state=>{...}});  then Okad.save(state) on every change.
(function(){
const CFG={
  supabaseUrl:'https://pnjtryajarpitojzpkzd.supabase.co',
  supabaseAnonKey:'sb_publishable_wsyQPlcFKngPTvcNZXczbg_VhQZKNNh',
  googleLogin:false            // keep in sync with SE-213 (se213/index.html)
};
const ROOT=(document.currentScript&&document.currentScript.src)?new URL('..',document.currentScript.src).href:'/';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const recovering=/type=recovery/.test(location.hash);
let sb=null,user=null,started=false,guest=false,mode='login',opts={},booted=false;
let pending=null,saving=false,timer=null,lastRemote=null,status='ok';

// ---------- login popup ----------
function injectModal(){
  const d=document.createElement('div');
  d.className='auth'; d.id='auth';
  d.innerHTML=`<form class="acard pop" id="aform" novalidate role="dialog" aria-modal="true" aria-label="Log in">
    <button type="button" class="x aclose" id="aClose" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" width="24" height="24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <div class="brand" style="text-align:center;font-size:2.1rem">økad<small style="display:block;margin:0;font-size:.85rem">One account for all subjects</small></div>
    <p class="atag" id="atag"></p>
    <div class="atabs" id="atabs" role="tablist"><button type="button" class="tab" role="tab" data-mode="login" aria-selected="true">Log in</button><button type="button" class="tab" role="tab" data-mode="signup" aria-selected="false">Create account</button></div>
    <div id="gWrap" hidden><button type="button" class="btn ghost gbtn" id="aGoogle"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6a5.1 5.1 0 0 1-2.2 3.4v2.8h3.6c2-1.9 3.2-4.7 3.2-8.2z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.7H2v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.7 13.9a6.6 6.6 0 0 1 0-4.2V6.8H2a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2 6.8l3.7 2.9C6.6 7.3 9.1 5.4 12 5.4z"/></svg>Continue with Google</button><div class="aor"><span>or with email</span></div></div>
    <div class="afield" id="fName" hidden><label for="aName">Name</label><input id="aName" autocomplete="name" maxlength="60"></div>
    <div class="afield" id="fEmail"><label for="aEmail">Email</label><input id="aEmail" type="email" autocomplete="email" required></div>
    <div class="afield" id="fPass"><label for="aPass">Password</label><input id="aPass" type="password" autocomplete="current-password" minlength="6" required></div>
    <p class="amsg" id="amsg" role="status"></p>
    <button class="btn" id="abtn" type="submit">Log in</button>
    <div class="alinks"><button type="button" id="aForgot">Forgot password?</button><button type="button" id="aBack" hidden>Back to log in</button></div>
    <p class="apriv">By creating an account you accept the <a href="${ROOT}privacy.html">privacy policy</a>.</p>
  </form>`;
  document.body.appendChild(d);
  const sh=document.createElement('div'); sh.id='okadSheet'; document.body.appendChild(sh);
}
function msg(t,k){const m=$('amsg');m.textContent=t||'';m.className='amsg'+(k?' '+k:'');}
function busy(on,label){const b=$('abtn');b.disabled=on;if(label)b.textContent=label;}
const LABEL={login:'Log in',signup:'Create account',forgot:'Send reset link',reset:'Save new password',retry:'Try again'};
const TAG={login:'Log in to save your progress in every subject and continue on any device.',signup:'Create a free account. The progress you already have on this device comes with you.',forgot:'Enter your email and we’ll send you a link to choose a new password.',reset:'Choose a new password for your account.'};
function setMode(m){
  mode=m; msg('');
  $('atabs').hidden=(m==='forgot'||m==='reset'||m==='retry');
  $('atabs').querySelectorAll('.tab').forEach(t=>t.setAttribute('aria-selected',t.dataset.mode===m));
  $('gWrap').hidden=!(CFG.googleLogin&&(m==='login'||m==='signup'));
  $('fName').hidden=m!=='signup'; $('fEmail').hidden=(m==='reset'||m==='retry'); $('fPass').hidden=(m==='forgot'||m==='retry');
  $('aPass').autocomplete=(m==='signup'||m==='reset')?'new-password':'current-password';
  $('aForgot').hidden=m!=='login'; $('aBack').hidden=!(m==='forgot'||m==='reset');
  $('atag').textContent=TAG[m]||''; busy(false,LABEL[m]);
}
function openAuth(m){ setMode(m||'login'); document.body.classList.add('show-auth'); setTimeout(()=>{const f=m==='reset'?$('aPass'):$('aEmail');f&&f.focus();},30); }
function closeAuth(){ document.body.classList.remove('show-auth'); }
function niceError(e){
  const m=(e&&e.message)||String(e);
  if(/invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if(/email not confirmed/i.test(m)) return 'Confirm your email first. Check your inbox for the link.';
  if(/already registered|already exists/i.test(m)) return 'There is already an account with this email. Log in instead.';
  if(/password should be at least/i.test(m)) return 'The password must be at least 6 characters.';
  if(/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  if(/failed to fetch|network/i.test(m)) return 'Could not reach the server. Check your connection.';
  return m;
}
function bindModal(){
  $('atabs').querySelectorAll('.tab').forEach(t=>t.onclick=()=>setMode(t.dataset.mode));
  $('aForgot').onclick=()=>setMode('forgot'); $('aBack').onclick=()=>setMode('login');
  $('aClose').onclick=()=>{ closeAuth(); if(mode==='reset'||mode==='retry') location.reload(); };
  $('auth').addEventListener('click',e=>{ if(e.target.id==='auth'&&mode!=='reset') closeAuth(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&document.body.classList.contains('show-auth')&&mode!=='reset'){ e.stopImmediatePropagation(); closeAuth(); } },true);
  $('aGoogle').onclick=async()=>{ if(!sb) return; busy(true); const {error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}}); if(error){msg(niceError(error),'err');busy(false,LABEL[mode]);} };
  $('aform').addEventListener('submit',async e=>{
    e.preventDefault(); if(!sb) return;
    if(mode==='retry') return location.reload();
    const email=$('aEmail').value.trim(),pass=$('aPass').value,name=$('aName').value.trim(),back=location.origin+location.pathname;
    if(mode!=='reset'&&!/^\S+@\S+\.\S+$/.test(email)) return msg('Enter a valid email address.','err');
    if(mode!=='forgot'&&pass.length<6) return msg('The password must be at least 6 characters.','err');
    busy(true,'Please wait …'); msg('');
    try{
      if(mode==='login'){ const {error}=await sb.auth.signInWithPassword({email,password:pass}); if(error) throw error; }
      else if(mode==='signup'){
        const {data,error}=await sb.auth.signUp({email,password:pass,options:{data:{display_name:name||email.split('@')[0]},emailRedirectTo:back}});
        if(error) throw error;
        if(data.user&&data.user.identities&&data.user.identities.length===0) throw new Error('already registered');
        if(!data.session){ setMode('login'); $('aEmail').value=email; msg('Account created! Check your email and click the confirmation link, then log in.','ok'); return; }
      } else if(mode==='forgot'){
        const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:back}); if(error) throw error;
        msg('If that email has an account, a reset link is on its way.','ok'); busy(false,LABEL[mode]); return;
      } else if(mode==='reset'){ const {error}=await sb.auth.updateUser({password:pass}); if(error) throw error; location.replace(location.pathname); return; }
    }catch(err){ msg(niceError(err),'err'); busy(false,LABEL[mode]); }
  });
}

// ---------- progress ----------
function localKey(){ return opts.localKey+(user?':'+user.id:''); }
function readLocal(k){ try{const r=localStorage.getItem(k);return r?JSON.parse(r):null;}catch(e){return null;} }
async function fetchRemote(){
  const {data,error}=await sb.from('subject_progress').select('data,updated_at').eq('user_id',user.id).eq('subject',opts.subject).maybeSingle();
  if(error) throw error; return data;
}
function displayName(){ return user?((user.user_metadata&&(user.user_metadata.display_name||user.user_metadata.full_name||user.user_metadata.name))||user.email.split('@')[0]):''; }
function setStatus(s){ status=s; const d=$('syncDot'); if(d) d.className=s==='ok'?'':s; const t=$('syncTxt'); if(t) t.textContent=statusText(); }
function statusText(){ if(!opts.subject) return 'Logged in.'; return status==='ok'?'All progress saved to your account.':status==='saving'?'Saving …':'Couldn’t save just now. Retrying automatically. Your progress is kept on this device meanwhile.'; }
function markAccount(){
  const b=$('acct'); if(!b) return;
  if(user){ b.classList.remove('guest'); b.setAttribute('aria-label','Account'); b.firstChild.textContent=(displayName()||'?').trim().charAt(0).toUpperCase(); }
  else { b.classList.add('guest'); b.firstChild.textContent='Log in'; }
}
async function enter(u){
  if(started) return; started=true; user=u;
  let remote=null;
  if(opts.subject){
    try{ remote=await fetchRemote(); }
    catch(err){
      console.error(err); const missing=/relation|does not exist|schema cache/i.test(err.message||'');
      user=null; guest=true; markAccount(); opts.onStart(readLocal(opts.localKey));
      openAuth('login'); setMode('retry');
      msg(missing?'The database table for this subject is missing. Run supabase/update-3.sql in the Supabase SQL editor.':niceError(err),'err');
      return;
    }
  }
  const mine=readLocal(opts.localKey+':'+u.id), legacy=readLocal(opts.localKey);
  const rd=remote&&remote.data&&Object.keys(remote.data).length?remote.data:null;
  let initial=rd;
  if(mine&&(!rd||(mine._t||0)>(rd._t||0))) initial=mine;
  if(!initial&&legacy) initial=legacy;
  lastRemote=remote?remote.updated_at:null;
  if(history.replaceState&&/access_token|type=/.test(location.hash)) history.replaceState(null,'',location.pathname);
  markAccount(); closeAuth();
  opts.onStart(initial||null);
}
function startGuest(){ if(started) return; started=true; guest=true; markAccount(); opts.onStart(opts.subject?readLocal(opts.localKey):null); }
function save(state){
  state._t=Date.now();
  try{ localStorage.setItem(localKey(),JSON.stringify(state)); }catch(e){}
  if(!user||!opts.subject) return;
  pending=JSON.parse(JSON.stringify(state)); setStatus('saving');
  clearTimeout(timer); timer=setTimeout(flush,1200);
}
async function flush(){
  clearTimeout(timer);
  if(!pending||saving||!user||!opts.subject) return;
  saving=true; const body=pending; pending=null;
  try{
    const {data,error}=await sb.from('subject_progress').upsert({user_id:user.id,subject:opts.subject,data:body},{onConflict:'user_id,subject'}).select('updated_at').single();
    if(error) throw error;
    lastRemote=data.updated_at; if(!pending) setStatus('ok');
  }catch(err){ console.warn('Sync failed',err); if(!pending) pending=body; setStatus('err'); timer=setTimeout(flush,6000); }
  finally{ saving=false; if(pending&&status!=='err') timer=setTimeout(flush,300); }
}
document.addEventListener('visibilitychange',async()=>{
  if(!user||!opts.subject) return;
  if(document.visibilityState==='hidden'){ flush(); return; }
  if(pending||saving||(opts.busy&&opts.busy())) return;
  try{ const r=await fetchRemote(); if(r&&lastRemote&&r.updated_at!==lastRemote&&!pending&&!saving) location.reload(); }catch(e){}
});
window.addEventListener('pagehide',()=>flush());

// ---------- account menu ----------
function closeSheet(){ $('okadSheet').innerHTML=''; }
function openAccount(){
  if(!user){ openAuth('login'); return; }
  const nm=displayName();
  $('okadSheet').innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="actitle"><div class="card pop">
    <div class="row"><div><div class="qtag">Account</div><h2 id="actitle">${esc(nm||user.email)}</h2></div><button class="x" id="acclose" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" width="26" height="26"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <p style="color:var(--muted);margin:10px 0 4px">${esc(user.email)}</p>
    <p id="syncTxt" style="font-weight:700;margin:4px 0 14px">${statusText()}</p>
    ${window.OkadGate&&OkadGate.isAdmin()?`<a class="btn ghost" href="${ROOT}admin/" style="display:block;text-align:center;text-decoration:none;margin-bottom:10px">Admin: manage access</a>`:''}
    <button class="btn ghost" id="aclogout">Log out</button>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:18px;flex-wrap:wrap"><a href="${ROOT}privacy.html" style="color:var(--muted);font-weight:700;font-size:.85rem">Privacy</a><button class="link" id="acdel" style="color:var(--bad)">Delete account</button></div>
    <div id="acdelbox" hidden><p style="color:var(--ink);font-weight:700;margin:10px 0 6px">This permanently deletes your account and your progress in all subjects. It can’t be undone.</p><p class="amsg" id="acdelmsg"></p><button class="btn danger" id="acdelyes">Yes, delete everything</button></div></div></div>`;
  $('okadSheet').querySelector('.sheet').addEventListener('click',e=>{ if(e.target.classList.contains('sheet')) closeSheet(); });
  $('acclose').onclick=closeSheet;
  $('acdel').onclick=()=>{ $('acdelbox').hidden=false; $('acdel').hidden=true; };
  $('acdelyes').onclick=async()=>{
    const b=$('acdelyes'); b.disabled=true; b.textContent='Deleting …'; clearTimeout(timer); pending=null;
    const {error}=await sb.rpc('delete_my_account');
    if(error){ $('acdelmsg').className='amsg err'; $('acdelmsg').textContent=niceError(error); b.disabled=false; b.textContent='Yes, delete everything'; return; }
    try{ Object.keys(localStorage).filter(k=>k.endsWith(':'+user.id)).forEach(k=>localStorage.removeItem(k)); }catch(e){}
    user=null; try{ await sb.auth.signOut({scope:'local'}); }catch(e){}
    location.replace(location.pathname);
  };
  $('aclogout').onclick=async()=>{ $('aclogout').disabled=true; $('aclogout').textContent='Saving and logging out …'; await flush(); await sb.auth.signOut(); location.reload(); };
}
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&$('okadSheet')&&$('okadSheet').innerHTML){ e.stopImmediatePropagation(); closeSheet(); } },true);

// ---------- public API ----------
window.Okad={
  init(o){
    opts=Object.assign({subject:null,localKey:'okad',onStart:()=>{}},o);
    injectModal(); bindModal();
    const b=$('acct'); if(b) b.onclick=openAccount;
    const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(CFG.supabaseUrl)&&CFG.supabaseAnonKey&&!/^YOUR/.test(CFG.supabaseAnonKey);
    if(!configured||!window.supabase){ if(b) b.hidden=true; startGuest(); return; }
    sb=(window.OkadGate&&OkadGate.client())||window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    sb.auth.onAuthStateChange((event,session)=>{
      if(event==='PASSWORD_RECOVERY'){ openAuth('reset'); return; }
      if(event==='INITIAL_SESSION'&&!booted){
        booted=true;
        if(recovering){ startGuest(); openAuth('reset'); return; }
        if(session) setTimeout(()=>enter(session.user),0); else startGuest();
        return;
      }
      if(event==='SIGNED_IN'&&guest&&mode!=='reset'){ location.replace(location.pathname); return; }
      if(event==='SIGNED_OUT'&&user){ location.reload(); }
    });
  },
  save, flush,
  user:()=>user, displayName,
  rpc:(name,args)=>sb.rpc(name,args),
  async setName(name){ const {data,error}=await sb.auth.updateUser({data:{display_name:name}}); if(error) throw error; user=data.user; markAccount(); }, login:()=>openAuth('login'), account:openAccount,
  ready:()=>!!sb,
  // Progress in every subject (for the front page). Returns {se213:data|null, org126:data|null}
  async allProgress(){
    if(!sb||!user) return {};
    const out={};
    try{ const {data}=await sb.from('progress').select('data').eq('user_id',user.id).maybeSingle(); out.se213=data&&data.data; }catch(e){}
    try{ const {data}=await sb.from('subject_progress').select('subject,data').eq('user_id',user.id); (data||[]).forEach(r=>out[r.subject]=r.data); }catch(e){}
    return out;
  },
  async report(qid,qtext,message){ if(!sb) throw new Error('offline'); const {error}=await sb.from('question_reports').insert({question_id:qid,question_text:qtext,message}); if(error) throw error; }
};
})();
