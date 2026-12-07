// Hands-free mode for ORG-126 quizzes: reads each question and its options aloud,
// listens for "A", "B", "C", "D" (or "true"/"false", or the answer itself), says whether it was right,
// and moves on by itself. Uses the browser's built-in speech synthesis and speech recognition.
// index.html calls OrgVoice.ask / feedback / done / stop at the right moments.
(function(){
const synth=window.speechSynthesis;
const Rec=window.SpeechRecognition||window.webkitSpeechRecognition;
const canSpeak=!!(synth&&window.SpeechSynthesisUtterance);
const canListen=!!Rec;
const KEY='org126-voice';
let on=false, rate=1, rec=null, token=0, cur=null, misses=0;
try{ const s=JSON.parse(localStorage.getItem(KEY)||'{}'); on=!!s.on&&canSpeak; rate=s.rate||1; }catch(e){}
const store=()=>{ try{ localStorage.setItem(KEY,JSON.stringify({on,rate})); }catch(e){} };
const $=id=>document.getElementById(id);
const L=['A','B','C','D'];

// ---------- speaking ----------
let voice=null;
function pickVoice(){
  if(!canSpeak) return;
  const vs=synth.getVoices().filter(v=>/^en[-_]/i.test(v.lang));
  voice=vs.find(v=>/google us english|samantha|aria|jenny|daniel|google uk english female/i.test(v.name))||vs.find(v=>/en[-_]US/i.test(v.lang))||vs[0]||null;
}
if(canSpeak){ pickVoice(); synth.onvoiceschanged=pickVoice; }
const clean=t=>String(t).replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/_{2,}/g,' blank ').replace(/\s+/g,' ').trim();
function speak(text,my){
  return new Promise(res=>{
    if(!canSpeak||my!==token) return res(false);
    const u=new SpeechSynthesisUtterance(clean(text)); u.rate=rate; u.lang='en-US'; if(voice) u.voice=voice;
    let done=false; const fin=ok=>{ if(done) return; done=true; clearInterval(keep); res(ok&&my===token); };
    u.onend=()=>fin(true); u.onerror=()=>fin(false);
    // Chrome stops long utterances after ~15 s unless nudged
    const keep=setInterval(()=>{ if(!synth.speaking) return; synth.pause(); synth.resume(); },10000);
    synth.speak(u);
  });
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));

// ---------- listening ----------
const WORDS={
  0:['a','ay','eh','hey','alpha','one','1','first','option a','answer a','letter a','a.'],
  1:['b','be','bee','beat','bravo','two','2','to','too','second','option b','answer b','letter b','b.'],
  2:['c','see','sea','si','charlie','three','3','third','option c','answer c','letter c','c.'],
  3:['d','dee','de','delta','four','4','for','fourth','option d','answer d','letter d','d.']
};
const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const STOP=new Set('the a an of to and or in is are be for on that this with as by it its which following all none'.split(' '));
function interpret(said,q,ord){
  const t=norm(said); if(!t) return null;
  if(/\b(repeat|again|say again|what)\b/.test(t)&&t.split(' ').length<=3) return {cmd:'repeat'};
  if(/^(stop|pause|quit|exit|turn off)\b/.test(t)) return {cmd:'stop'};
  if(/^(skip|pass|next question)$/.test(t)) return {cmd:'skip'};
  const tf=q.o.length===2&&/^true$/i.test(q.o[0])&&/^false$/i.test(q.o[1]);
  if(tf){ if(/\b(true|correct|right|yes|true)\b/.test(t)&&!/\b(false|not|wrong)\b/.test(t)) return {v:0}; if(/\b(false|wrong|not true|untrue|no)\b/.test(t)) return {v:1}; }
  // a letter, said on its own or as "option b", "answer c"
  for(let pos=0;pos<ord.length;pos++){ if(WORDS[pos].includes(t)) return {v:ord[pos]}; }
  const m=t.match(/\b(?:option|answer|letter|alternative|it s|its|i say|i think)\s+(a|b|c|d|be|bee|see|sea|dee)\b/);
  if(m){ const k=m[1], pos='abcd'.indexOf(k[0]==='s'?'c':k[0]); if(pos>=0&&pos<ord.length) return {v:ord[pos]}; }
  // the answer itself: best word overlap with one of the options
  const tw=new Set(t.split(' ').filter(w=>w.length>2&&!STOP.has(w)));
  if(tw.size){
    const sc=q.o.map((o,i)=>{ const ow=norm(o).split(' ').filter(w=>w.length>2&&!STOP.has(w)); if(!ow.length) return {i,s:0}; let hit=0; ow.forEach(w=>{ if(tw.has(w)) hit++; }); return {i,s:hit/Math.max(ow.length,Math.min(tw.size,ow.length+2))}; }).sort((a,b)=>b.s-a.s);
    if(sc[0].s>=0.5&&sc[0].s-(sc[1]?sc[1].s:0)>=0.2) return {v:sc[0].i};
  }
  return null;
}
function stopRec(){ if(rec){ const r=rec; rec=null; r.onresult=r.onend=r.onerror=null; try{ r.abort(); }catch(e){} } mic(''); }
function listen(my){
  return new Promise(res=>{
    if(!canListen||my!==token) return res(null);
    stopRec();
    const r=new Rec(); rec=r; r.lang='en-US'; r.interimResults=false; r.maxAlternatives=5; r.continuous=false;
    let got=null, err=null;
    r.onresult=e=>{ const res0=e.results[e.results.length-1]; got=[...res0].map(a=>a.transcript); };
    r.onerror=e=>{ err=e.error; };
    r.onend=()=>{ if(rec===r) rec=null; mic(''); res(my===token?{alts:got,err}:null); };
    try{ r.start(); mic('listen'); }catch(e){ rec=null; res({alts:null,err:'start'}); }
  });
}
function mic(state,text){
  const el=$('vmic'); if(!el) return;
  el.className='vmic '+state; el.textContent=text||(state==='listen'?'Listening … say A, B, C or D':state==='speak'?'Reading …':'');
}

// ---------- flow ----------
function optionsText(q,ord){
  const tf=q.o.length===2&&/^true$/i.test(q.o[0]);
  if(tf) return 'True or false?';
  return ord.map((v,pos)=>`${L[pos]}. ${String(q.o[v]).replace(/[.\s]+$/,'')}.`).join(' ');
}
async function ask(z){
  if(!on) return;
  const my=++token; synth&&synth.cancel(); stopRec(); misses=0;
  const q=z.qs[z.i], ord=z.ord; cur={z,q,ord};
  mic('speak');
  if(!await speak(`Question ${z.i+1}. ${q.q}`,my)) return;
  await wait(250);
  if(!await speak(optionsText(q,ord),my)) return;
  await loop(my);
}
async function loop(my){
  const {z,q,ord}=cur;
  while(my===token&&on&&z.state==='ask'){
    if(!canListen){ mic('','Tap your answer'); return; }
    const r=await listen(my); if(!r||my!==token||z.state!=='ask') return;
    if(r.err==='not-allowed'||r.err==='service-not-allowed'||r.err==='start'){ mic('err','Microphone blocked. Allow it in the browser to answer by voice, or tap your answer.'); return; }
    if(!r.alts){ misses++; if(misses===3){ mic('speak'); if(!await speak('Say A, B, C or D. Or say repeat.',my)) return; } if(misses>6){ mic('','Paused. Tap 🎧 or an answer to go on.'); return; } continue; }
    let hit=null; for(const a of r.alts){ hit=interpret(a,q,ord); if(hit) break; }
    if(!hit){ mic('err',`Heard “${r.alts[0]}”. Say A, B, C or D.`); await wait(900); continue; }
    if(hit.cmd==='repeat'){ mic('speak'); if(!await speak(`${q.q}. ${optionsText(q,ord)}`,my)) return; continue; }
    if(hit.cmd==='stop'){ setOn(false); await speakOnce('Hands-free is off.'); return; }
    if(hit.cmd==='skip'){ const s=$('zskip'); if(s){ s.click(); return; } mic('speak'); if(!await speak('There is no other question to skip to.',my)) return; continue; }
    // select and check, as if tapped
    const btn=document.querySelector(`#zw .opt[data-v="${hit.v}"]`); if(btn) btn.click();
    const chk=$('zchk'); if(chk&&!chk.disabled) chk.click();
    return;
  }
}
async function feedback(z,q,ok,sel,ord){
  if(!on) return;
  const my=++token; stopRec(); synth&&synth.cancel(); mic('speak');
  const pos=ord.indexOf(q.a), tf=q.o.length===2&&/^true$/i.test(q.o[0]);
  const right=tf?q.o[q.a]:`${L[pos]}, ${q.o[q.a]}`;
  const ex=String(q.e).replace(/\s*This is the answer in the Connect answer key\.?/i,'').trim();
  const text=ok?'Correct!':`Not quite. The answer is ${String(right).replace(/[.\s]+$/,'')}.${ex&&norm(ex)!==norm(q.o[q.a])?' '+ex:''}`;
  if(!await speak(text,my)) return;
  await wait(500); if(my!==token) return;
  const c=$('zcont'); if(c) c.click();
}
async function done(right,n){
  if(!on) return;
  const my=++token; stopRec();
  await speak(`Round finished. You got ${right} of ${n} right.`,my);
}
async function speakOnce(t){ const my=++token; await speak(t,my); }
function stop(){ token++; stopRec(); if(canSpeak) synth.cancel(); cur=null; }

// ---------- toggle button in the quiz header ----------
const HEAD='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="22" height="22"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5"/></svg>';
function button(){ return canSpeak?`<button class="x vbtn ${on?'on':''}" id="vtog" type="button" aria-pressed="${on}" title="Hands-free: read questions aloud and answer by voice">${HEAD}</button>`:''; }
function setOn(v){
  on=v&&canSpeak; store();
  const b=$('vtog'); if(b){ b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); }
  const bar=$('vbar'); if(bar) bar.hidden=!on;
  if(!on) stop();
}
function bind(getZ){
  const b=$('vtog'); if(!b) return;
  b.onclick=()=>{
    setOn(!on);
    if(on){
      const z=getZ();
      if(!canListen) toast('Your browser can read aloud but can’t listen. Tap your answers. (Chrome, Edge and Safari can listen.)');
      else toast('Hands-free on. Say A, B, C or D, or the answer. Say “repeat” to hear it again, or “stop”.');
      if(z&&z.state==='ask') ask(z);
    }
  };
}
function toast(t){ const el=$('vmic'); if(el){ el.className='vmic'; el.textContent=t; } }
function bar(){ return `<div class="vbar" id="vbar" ${on?'':'hidden'}><span class="vmic" id="vmic"></span></div>`; }

const css=document.createElement('style');
css.textContent=`.vbtn{color:var(--muted)}.vbtn.on{color:#fff;background:var(--accent);border-radius:10px}
.vbar{padding:6px 0 0;text-align:center;min-height:30px}
.vmic{display:inline-flex;align-items:center;gap:8px;font-size:.88rem;font-weight:600;color:var(--muted);line-height:1.3}
.vmic.listen{color:var(--accent)}.vmic.listen::before{content:"";width:10px;height:10px;border-radius:50%;background:var(--bad);animation:vpulse 1.1s ease-in-out infinite}
.vmic.err{color:var(--bad)}
@keyframes vpulse{50%{opacity:.25;transform:scale(.7)}}`;
document.head.appendChild(css);

window.OrgVoice={get on(){return on;},canSpeak,canListen,button,bar,bind,ask,feedback,done,stop,interpret};
})();
