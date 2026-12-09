// økad access gate. Load right after supabase-js in <head>:
//   front page:   <script src="common/gate.js"></script>                      (must be logged in)
//   course page:  <script src="../common/gate.js" data-course="org126"></script> (logged in + access to that course)
//   admin page:   <script src="../common/gate.js" data-admin></script>          (logged in + admin)
// Needs supabase/update-6.sql. This is a lock in the browser: it stops normal visitors, but the question files are public.
(function(){
const URL_='https://pnjtryajarpitojzpkzd.supabase.co', KEY='sb_publishable_wsyQPlcFKngPTvcNZXczbg_VhQZKNNh';
const me=document.currentScript;
const ROOT=(me&&me.src)?new URL('..',me.src).href:'/';
const COURSE=me&&me.dataset.course||null, ADMIN=!!(me&&me.hasAttribute('data-admin'));
const NAMES={se213:'Mikroøkonomi (SE-213-1)',org126:'Innovasjon og entreprenørskap (ORG-126-1)',be209:'Finansregnskap og rapportering (BE-209-1)'};
const CACHE='okad-access';
const de=document.documentElement;
const sb=window.supabase?window.supabase.createClient(URL_,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
const state={access:null,user:null};
window.OkadGate={client:()=>sb, get access(){return state.access;}, isAdmin:()=>!!(state.access&&state.access.admin),
  status:c=>state.access?(state.access.admin?'approved':(state.access.courses||{})[c]||null):null, request, names:NAMES};
// a password-reset link must reach the page's own login code, so don't block it
if(/type=recovery/.test(location.hash)) return;
de.classList.add('gate-wait');

const css=document.createElement('style');
css.textContent=`
html.gate-wait body>*:not(#gate){visibility:hidden!important}
html.gate-wait body{overflow:hidden}
#gate{position:fixed;inset:0;z-index:9999;background:var(--bg,#f6f6f4);color:var(--ink,#18181b);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:max(6vh,24px) 16px 40px;font-family:Inter,system-ui,sans-serif}
#gate .gcard{width:100%;max-width:400px;background:var(--surface,#fff);border:1px solid var(--line,#e4e4e7);border-radius:14px;padding:26px 22px}
#gate .glogo{font-weight:700;font-size:2rem;letter-spacing:-.02em;text-align:center}
#gate .gsub{text-align:center;color:var(--muted,#71717a);margin:2px 0 18px;font-size:.95rem}
#gate h2{font-size:1.15rem;margin:0 0 6px}
#gate p{line-height:1.5;margin:6px 0}
#gate .gtabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--line,#e4e4e7);margin-bottom:14px}
#gate .gtabs button{background:none;border:none;border-bottom:2px solid transparent;padding:10px 0;font:inherit;font-weight:600;color:var(--muted,#71717a);cursor:pointer}
#gate .gtabs button[aria-selected=true]{color:var(--ink,#18181b);border-bottom-color:var(--ink,#18181b)}
#gate label{display:block;font-size:.85rem;font-weight:600;margin:10px 0 4px}
#gate input{width:100%;box-sizing:border-box;font:inherit;padding:11px 12px;border:1px solid var(--line,#e4e4e7);border-radius:10px;background:var(--bg,#fff);color:var(--ink,#18181b)}
#gate .gbtn{display:block;width:100%;box-sizing:border-box;text-align:center;text-decoration:none;margin-top:12px;padding:12px;border-radius:10px;border:1px solid var(--ink,#18181b);background:var(--ink,#18181b);color:var(--bg,#fff);font:inherit;font-weight:600;cursor:pointer}
#gate .gbtn.ghost{background:none;color:var(--ink,#18181b);border-color:var(--line,#d4d4d8)}
#gate .gbtn:disabled{opacity:.55;cursor:default}
#gate .glink{background:none;border:none;padding:0;font:inherit;color:var(--muted,#71717a);text-decoration:underline;cursor:pointer;font-size:.88rem}
#gate .gmsg{min-height:1.2em;font-size:.9rem;margin:10px 0 0}
#gate .gmsg.err{color:var(--bad,#dc2626)}#gate .gmsg.ok{color:var(--good,#16a34a)}
#gate .gfoot{text-align:center;margin-top:16px;font-size:.85rem;color:var(--muted,#71717a)}
#gate .gfoot a{color:inherit}
#gate .gstate{font-size:2.2rem;text-align:center;margin:4px 0 6px}
`;
document.head.appendChild(css);

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let box=null, mode='login';
function ready(fn){ if(document.body) fn(); else document.addEventListener('DOMContentLoaded',fn); }
function open(){ if(!box){ box=document.createElement('div'); box.id='gate'; box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); document.body.appendChild(box); } de.classList.add('gate-wait'); }
function pass(){ de.classList.remove('gate-wait'); if(box){ box.remove(); box=null; } document.dispatchEvent(new CustomEvent('okad-gate',{detail:state.access})); }
function card(inner){ open(); box.innerHTML=`<div class="gcard"><div class="glogo">økad</div><p class="gsub">Exam practice</p>${inner}</div>`; }
const foot=`<p class="gfoot"><a href="${ROOT}privacy.html">Privacy</a></p>`;
function msg(t,k){ const m=box&&box.querySelector('.gmsg'); if(m){ m.textContent=t||''; m.className='gmsg'+(k?' '+k:''); } }
function nice(e){
  const m=(e&&e.message)||String(e);
  if(/invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if(/email not confirmed/i.test(m)) return 'Confirm your email first. Check your inbox for the link.';
  if(/already registered|already exists/i.test(m)) return 'There is already an account with this email. Log in instead.';
  if(/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  if(/failed to fetch|network/i.test(m)) return 'Could not reach the server. Check your connection.';
  return m;
}

// ---------- log in / create account ----------
function showLogin(m,note){
  mode=m||mode;
  const signup=mode==='signup', forgot=mode==='forgot';
  card(`${forgot?'<h2>Reset password</h2><p>Enter your email and we’ll send you a link to choose a new password.</p>':`
    <p style="margin:0 0 14px">Log in to use økad. New here? Create a free account. You then ask for access to the courses you need.</p>
    <div class="gtabs" role="tablist"><button type="button" role="tab" data-m="login" aria-selected="${!signup}">Log in</button><button type="button" role="tab" data-m="signup" aria-selected="${signup}">Create account</button></div>`}
    <form id="gform" novalidate>
      ${signup?'<label for="gName">Full name</label><input id="gName" autocomplete="name" maxlength="60" required>':''}
      <label for="gEmail">Email</label><input id="gEmail" type="email" autocomplete="email" required>
      ${forgot?'':`<label for="gPass">Password</label><input id="gPass" type="password" autocomplete="${signup?'new-password':'current-password'}" minlength="6" required>`}
      <p class="gmsg" role="status"></p>
      <button class="gbtn" id="gGo" type="submit">${signup?'Create account':forgot?'Send reset link':'Log in'}</button>
    </form>
    <p style="text-align:center;margin-top:12px">${forgot?'<button class="glink" data-m="login">Back to log in</button>':mode==='login'?'<button class="glink" data-m="forgot">Forgot password?</button>':''}</p>
    ${signup?`<p style="font-size:.8rem;color:var(--muted,#71717a)">By creating an account you accept the <a href="${ROOT}privacy.html" style="color:inherit">privacy policy</a>.</p>`:''}${foot}`);
  box.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>showLogin(b.dataset.m));
  if(note) msg(note[0],note[1]);
  const f=box.querySelector(signup?'#gName':'#gEmail'); if(f) setTimeout(()=>f.focus(),20);
  box.querySelector('#gform').onsubmit=async e=>{
    e.preventDefault();
    const email=box.querySelector('#gEmail').value.trim(), pw=box.querySelector('#gPass')?box.querySelector('#gPass').value:'', name=signup?box.querySelector('#gName').value.trim():'';
    if(signup&&!name) return msg('Enter your name, so the admin knows who you are.','err');
    if(!/^\S+@\S+\.\S+$/.test(email)) return msg('Enter a valid email address.','err');
    if(!forgot&&pw.length<6) return msg('The password must be at least 6 characters.','err');
    const go=box.querySelector('#gGo'); go.disabled=true; msg('');
    const back=location.origin+location.pathname;
    try{
      if(mode==='login'){ const {error}=await sb.auth.signInWithPassword({email,password:pw}); if(error) throw error; location.reload(); return; }
      if(mode==='signup'){
        const {data,error}=await sb.auth.signUp({email,password:pw,options:{data:{display_name:name},emailRedirectTo:back}});
        if(error) throw error;
        if(data.user&&data.user.identities&&data.user.identities.length===0) throw new Error('already registered');
        if(!data.session){ showLogin('login',['Account created! Check your email and click the confirmation link. Then log in here.','ok']); box.querySelector('#gEmail').value=email; return; }
        location.reload(); return;
      }
      const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:back}); if(error) throw error;
      msg('If that email has an account, a reset link is on its way.','ok'); go.disabled=false;
    }catch(err){ msg(nice(err),'err'); go.disabled=false; }
  };
}

// ---------- no access to this course ----------
function showCourse(st){
  const nm=NAMES[COURSE]||COURSE;
  const t={none:['🔒','You don’t have access yet',`Ask for access to <b>${esc(nm)}</b>. The admin decides who gets access.`],
           pending:['⏳','Waiting for approval',`Your request for <b>${esc(nm)}</b> has been sent. You can start as soon as the admin approves it.`],
           denied:['🚫','No access',`The admin has not given you access to <b>${esc(nm)}</b>.`]}[st||'none'];
  card(`<div class="gstate">${t[0]}</div><h2 style="text-align:center">${t[1]}</h2><p style="text-align:center">${t[2]}</p>
    <p style="text-align:center;color:var(--muted,#71717a);font-size:.9rem">Logged in as ${esc(state.user.email)}</p>
    <p class="gmsg" role="status"></p>
    ${!st?'<button class="gbtn" id="gReq">Ask for access</button>':st==='pending'?'<button class="gbtn" id="gCheck">Check again</button>':''}
    <p style="text-align:center;font-size:.88rem;color:var(--muted,#71717a)">Or email <a href="mailto:kontaktokad@gmail.com?subject=Access%20to%20%C3%B8kad" style="color:inherit;font-weight:600">kontaktokad@gmail.com</a> and tell us who you are</p>
    <a class="gbtn ghost" href="${ROOT}">All courses</a>
    <p style="text-align:center;margin-top:12px"><button class="glink" id="gOut">Log out</button></p>${foot}`);
  const r=box.querySelector('#gReq'); if(r) r.onclick=async()=>{ r.disabled=true; try{ await request(COURSE); decide(); }catch(e){ msg(nice(e),'err'); r.disabled=false; } };
  const c=box.querySelector('#gCheck'); if(c) c.onclick=async()=>{ c.disabled=true; await load(); if(decide()==='pending'){ msg('Not approved yet. Try again a little later.'); } };
  box.querySelector('#gOut').onclick=async()=>{ try{ await sb.auth.signOut(); }catch(e){} location.reload(); };
}
function showError(text){
  card(`<h2>Something went wrong</h2><p>${esc(text)}</p><button class="gbtn" id="gRetry">Try again</button>${foot}`);
  box.querySelector('#gRetry').onclick=()=>location.reload();
}

// ---------- access ----------
function cached(){ try{ const c=JSON.parse(localStorage.getItem(CACHE)||'null'); return c&&state.user&&c.uid===state.user.id?c.a:null; }catch(e){ return null; } }
function remember(){ try{ localStorage.setItem(CACHE,JSON.stringify({uid:state.user.id,a:state.access})); }catch(e){} }
async function load(){
  const {data,error}=await sb.rpc('my_access'); if(error) throw error;
  state.access=data||{admin:false,courses:{}}; remember(); return state.access;
}
async function request(course){
  const {data,error}=await sb.rpc('request_course',{p_course:course}); if(error) throw error;
  state.access=data; remember(); return data;
}
// returns the course status and shows or hides the gate
function decide(){
  if(ADMIN){ if(state.access.admin) pass(); else card(`<h2>Admins only</h2><p>This page is only for admins.</p><a class="gbtn" href="${ROOT}">Go to økad</a>${foot}`); return null; }
  if(!COURSE){ pass(); return null; }
  const st=window.OkadGate.status(COURSE);
  if(st==='approved') pass(); else showCourse(st);
  return st;
}

ready(async()=>{
  if(!sb){ showError('Could not load the login service. Check your internet connection.'); return; }
  let session=null;
  try{ const r=await sb.auth.getSession(); session=r.data&&r.data.session; }catch(e){}
  if(!session){
    // a confirmation link that failed (expired, already used, wrong address) comes back with #error=...
    const h=new URLSearchParams(location.hash.slice(1)), err=h.get('error_description')||h.get('error');
    if(err&&history.replaceState) history.replaceState(null,'',location.pathname);
    showLogin('login',err?[/expired|invalid/i.test(err)?'That link has expired or was already used. Try logging in; if your email is not confirmed yet, create the account again to get a new link.':'The link did not work: '+err,'err']:null);
    return;
  }
  state.user=session.user;
  const c=cached();
  if(c){ state.access=c; decide(); }                      // fast start (and offline): use the last known access, then re-check
  try{ await load(); }
  catch(e){
    const m=(e&&e.message)||'';
    if(/function|schema cache|does not exist/i.test(m)){ console.warn('økad: run supabase/update-6.sql'); state.access={admin:false,courses:{},open:true}; window.OkadGate.status=()=> 'approved'; pass(); return; } // not set up yet: stay open
    if(!c) showError('Could not check your access. Check your internet connection.');
    return;
  }
  decide();
});
})();
