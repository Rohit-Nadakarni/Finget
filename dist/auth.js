"use strict";
/* Google sign-in, per-user plan sync and opt-out anonymous usage analytics. Needs the local server. */
let me=null,googleId=null,syncTimer=null,cloudSave=true;

/* ---------- Analytics (anonymous, opt-out) ---------- */
const anonId=(()=>{try{let a=localStorage.getItem("dp-anon");if(!a){a=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");localStorage.setItem("dp-anon",a)}return a}catch{return "anon"+Math.random().toString(16).slice(2,14)}})();
const analyticsOn=()=>{try{return localStorage.getItem("dp-noanalytics")!=="1"}catch{return true}};
let lastEvent="";
function track(name){
 if(!analyticsOn()||name===lastEvent&&name.startsWith("view_"))return;lastEvent=name;
 try{fetch("/api/event",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,anon:anonId}),keepalive:true}).catch(()=>{})}catch{}
}
function toggleAnalytics(){try{localStorage.setItem("dp-noanalytics",analyticsOn()?"1":"0")}catch{}renderFooterPrefs();toast(analyticsOn()?"Anonymous usage counts are on":"Usage counts are off")}
function renderFooterPrefs(){
 const f=document.querySelector(".footer");if(!f)return;let b=document.getElementById("analyticsToggle");
 if(!b){b=document.createElement("button");b.id="analyticsToggle";b.className="textbtn";b.onclick=toggleAnalytics;f.appendChild(b)}
 if(googleId&&!document.getElementById("signinNotice")){const n=document.createElement("span");n.id="signinNotice";n.className="small";n.textContent="Signing in saves your name and email, your plan, and the stories you type with the AI’s suggestions (last 50), so you can come back to them. Only you can see them, and you can delete everything from your account menu.";f.appendChild(n)}
 b.textContent="Anonymous usage counts: "+(analyticsOn()?"on":"off")+" (tap to change)"
}
// Page views for funnel stats (page name only, never content).
const _showTrack=show;
show=function(html,scroll){track("view_"+(page||"home"));return _showTrack(html,scroll)};
const _genStoryTrack=generateStory;generateStory=function(){track("story_created");return _genStoryTrack()};
if(typeof quickPlan==="function"){const _qp=quickPlan;quickPlan=function(){track("quick_plan");return _qp()}}

/* ---------- Header sign-in ---------- */
function authBox(){
 let box=document.getElementById("authBox");
 if(!box){box=document.createElement("div");box.id="authBox";box.className="auth-box";const help=document.querySelector(".header-help");help.parentNode.insertBefore(box,help)}
 return box
}
function renderAuth(){
 const box=authBox();
 if(me){
  box.innerHTML='<button class="auth-user" onclick="toggleAuthMenu()" aria-label="Account menu">'+(me.picture?'<img src="'+esc(me.picture)+'" alt="" referrerpolicy="no-referrer">':'<span class="auth-initial">'+esc((me.name||me.email||"?")[0])+'</span>')+'<span class="auth-name">'+esc((me.name||me.email).split(" ")[0])+'</span></button><div class="auth-menu" id="authMenu" hidden><p class="small">'+esc(me.email)+'</p><p class="small">We keep your name, email, plan and your last 50 stories with the AI’s suggestions. Only you can see them.</p>'+(cloudSave?'<button class="textbtn" onclick="saveToAccount(true)">Save plan to my account</button>':'<p class="small">Plans are saved in this browser.</p>')+(me.admin?'<a class="textbtn" href="/admin.html">Usage dashboard</a>':"")+'<button class="textbtn" onclick="signOut()">Sign out</button><button class="textbtn remove" onclick="deleteAccount()">Delete my account data</button></div>'
 }else if(googleId){box.innerHTML='<div id="gBtn"></div>';drawGoogleButton()}
 else box.innerHTML=""
}
function toggleAuthMenu(){const m=document.getElementById("authMenu");if(m)m.hidden=!m.hidden}
// Close the account menu when clicking elsewhere or pressing Escape.
document.addEventListener("click",e=>{const m=document.getElementById("authMenu");if(m&&!m.hidden&&!e.target.closest("#authBox"))m.hidden=true});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const m=document.getElementById("authMenu");if(m)m.hidden=true}});
function drawGoogleButton(){
 if(!window.google||!google.accounts||!document.getElementById("gBtn"))return;
 google.accounts.id.initialize({client_id:googleId,callback:onGoogle,auto_select:false,ux_mode:"popup"});
 google.accounts.id.renderButton(document.getElementById("gBtn"),{theme:"outline",size:"medium",text:"signin",shape:"pill"})
}
function loadGoogle(){
 if(window.google&&google.accounts)return drawGoogleButton();
 const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=drawGoogleButton;
 s.onerror=()=>toast("Could not load Google sign-in");document.head.appendChild(s)
}
async function onGoogle(resp){
 try{
  const r=await fetch("/api/auth/google",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({credential:resp.credential})});
  if(!r.ok)throw new Error();me=(await r.json()).user;renderAuth();track("signin");toast("Signed in as "+(me.name||me.email));if(cloudSave){await loadAccountPlan();loadStories()}
 }catch{toast("Sign-in failed. Please try again.")}
}
async function signOut(){try{await fetch("/api/auth/logout",{method:"POST"})}catch{}me=null;track("signout");renderAuth();if(window.google&&google.accounts)google.accounts.id.disableAutoSelect();toast("Signed out")}
async function deleteAccount(){
 if(!confirm("Delete your account and the plan saved on this server? This cannot be undone. Plans saved only on this device are not affected."))return;
 try{const r=await fetch("/api/me",{method:"DELETE"});if(!r.ok)throw new Error();me=null;renderAuth();toast("Your account data was deleted")}catch{toast("Could not delete. Try again.")}
}

/* ---------- Plan sync + memory ---------- */
let accountHistory=[],storyHistory=[];
function openPlan(plan){
 p={...blank(),...plan};demo=false;
 if(p.planComplete){tab="plan";pickedDetails=false;renderReport()}
 else if(p.timelineReady&&p.goals.length)showTimeline();
 else storyHome()
}
async function loadAccountPlan(){
 try{
  const r=await fetch("/api/plan");if(!r.ok)return;const j=await r.json();accountHistory=j.history||[];
  if(!j.plan||!Array.isArray(j.plan.goals)){if(page==="home")storyHome();return}
  saved={...blank(),...j.plan};try{localStorage.setItem("dhanpath-life-v3",JSON.stringify(saved))}catch{}
  // Welcome back: open the last plan unless the person has already started typing something new.
  if(page==="home"&&!(storyText||"").trim()&&!(document.getElementById("storyInput")||{value:""}).value.trim()){openPlan(j.plan);toast("Welcome back — here’s where you left off")}
  else if(page==="home"){storyHome();toast("Your saved plan is ready to open")}
 }catch{}
}
async function restoreSession(i){
 if(!confirm("Open this earlier plan? Your current plan is kept in your history."))return;
 try{const r=await fetch("/api/plan?h="+i);if(!r.ok)throw new Error();const j=await r.json();openPlan(j.plan);toast("Earlier plan restored")}catch{toast("Could not open that plan")}
}
async function loadStories(){
 if(!me||!cloudSave){storyHistory=[];return}
 try{const r=await fetch("/api/history");if(r.ok)storyHistory=(await r.json()).items||[]}catch{}
 if(page==="home")storyHome()
}
async function fetchStory(i){const r=await fetch("/api/history?i="+i);if(!r.ok)throw new Error();return r.json()}
async function useStory(i){
 try{const e=await fetchStory(i);const el=document.getElementById("storyInput");if(el){el.value=e.prompt;storyChanged(e.prompt);el.focus();toast("Story added. Edit it or create a life map.")}}catch{toast("Could not open that story")}
}
async function viewStory(i){
 try{
  const e=await fetchStory(i),o=e.output||{},ev=(o.events||[]).map(x=>"<li><b>"+esc(x.name)+"</b> — in "+esc(x.yearsFromNow)+" yrs"+(x.costToday!=null?", about "+esc(compact(x.costToday)):"")+(x.custom?" (AI estimate)":"")+"</li>").join("");
  const as=(o.assumptions||[]).map(x=>"<li>"+esc(x.label)+(x.value&&x.value!=="null"?": "+esc(x.value):"")+" — "+esc(x.reason)+"</li>").join("");
  const d=$("help");d.innerHTML='<div class="dialog-card"><h2>'+esc(new Date(e.at).toLocaleString())+'</h2><p class="caption">Your story</p><p>'+esc(e.prompt)+'</p><p class="caption">What the AI suggested</p><ul class="talk-list">'+(ev||"<li>No events</li>")+'</ul>'+(as?'<p class="caption">Its assumptions</p><ul class="talk-list">'+as+'</ul>':"")+'<button class="btn secondary" onclick="document.getElementById(\'help\').close()">Close</button></div>';d.showModal()
 }catch{toast("Could not open that result")}
}
// Previous sessions list on the home screen for signed-in users.
const _homeHist=storyHome;
storyHome=function(){
 _homeHist();
 if(!me)return;
 const aside=document.querySelector(".story-aside");if(!aside)return;
 if(storyHistory.length&&!document.getElementById("storyBox")){const sb=document.createElement("div");sb.id="storyBox";sb.className="note";
  sb.innerHTML='<strong>Your earlier stories</strong><p class="small">Only you can see these.</p>'+storyHistory.slice(0,8).map((h,i)=>'<div class="story-row"><p class="small"><b>'+esc(new Date(h.at).toLocaleDateString())+'</b> — '+esc(h.prompt)+(h.prompt.length>=240?"…":"")+'</p><button class="textbtn" onclick="useStory('+i+')">Use again</button><button class="textbtn" onclick="viewStory('+i+')">See AI result</button></div>').join("");
  aside.prepend(sb)}
 if(!accountHistory.length||document.getElementById("histBox"))return;
 const b=document.createElement("div");b.id="histBox";b.className="note";
 b.innerHTML='<strong>Your earlier plans</strong>'+accountHistory.map((h,i)=>'<button class="textbtn hist-row" onclick="restoreSession('+i+')">'+esc(new Date(h.at).toLocaleDateString())+' — '+esc(h.label||"Saved plan")+'</button>').join("");
 aside.prepend(b)
};
async function saveToAccount(explicit){
 if(!me||demo||!p.goals||!p.timelineReady&&!p.planComplete){if(explicit)toast(me?"Create a plan first":"Sign in first");return}
 try{
  const r=await fetch("/api/plan",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({plan:p})});
  if(!r.ok)throw new Error();if(explicit){track("plan_saved");toast("Saved to your account")}
 }catch{if(explicit)toast("Could not save to your account")}
}
function scheduleSync(){if(!me||!cloudSave)return;clearTimeout(syncTimer);syncTimer=setTimeout(()=>saveToAccount(false),2000)}
const _saveLocal=save;save=function(){_saveLocal();scheduleSync()};
const _rrSync=renderReport;renderReport=function(s){_rrSync(s);scheduleSync()};
const _stSync=showTimeline;showTimeline=function(s){_stSync(s);scheduleSync()};

/* ---------- Boot ---------- */
(async()=>{
 renderFooterPrefs();
 try{
  const cfg=await (await fetch("/api/health")).json();googleId=cfg.auth===false?null:(cfg.googleClientId||null);cloudSave=cfg.storage!==false;
  const m=await (await fetch("/api/me")).json();me=m.user;
  renderAuth();renderFooterPrefs();
  if(me&&cloudSave){loadAccountPlan();loadStories()}else if(googleId)loadGoogle()
 }catch{}
})();
