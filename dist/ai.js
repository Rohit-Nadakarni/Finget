"use strict";
/* Optional AI interpretation of the story via the local server (/api/interpret).
   If the server or key is missing, everything falls back to the rule-based parser. */
let aiOn=false,pendingAI=null;
fetch("/api/health").then(r=>r.json()).then(j=>{aiOn=!!j.ai;if(aiOn&&page==="home")storyHome()}).catch(()=>{});

function aiNote(){return aiOn?"AI is on: when you tap Create, your story text is sent through this app’s server to an AI service (OpenRouter) to suggest milestones. Don’t include bank or ID numbers. Voice uses your browser’s speech service.":"AI is off (no server key), so a built-in rule-based reader is used and your typing stays on this device. Voice uses your browser’s speech service."}
const _storyHomeAI=storyHome;
storyHome=function(){
 _storyHomeAI();
 for(const el of document.querySelectorAll(".chat-input-wrap p.small")){if(/processed locally|rules to suggest/i.test(el.textContent))el.textContent=aiNote()}
};

async function askAI(story){
 const r=await fetch("/api/interpret",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({story}),signal:AbortSignal.timeout(35000)});
 if(!r.ok)throw new Error("ai "+r.status);return r.json()
}
const _generateStoryAI=generateStory;
generateStory=async function(){
 const input=$("storyInput"),txt=input?input.value.trim():"";
 pendingAI=null;
 if(aiOn&&txt.length>=12&&txt.length<=4000){
  const btn=document.querySelector(".story-actions .btn.primary");
  if(btn){btn.disabled=true;btn.textContent="Reading your story…"}
  try{pendingAI=await askAI(txt);if(typeof me!=="undefined"&&me&&typeof loadStories==="function")setTimeout(loadStories,800)}catch(e){toast("AI unavailable — using the built-in reader")}
  if(btn){btn.disabled=false;btn.textContent="Create my life map"}
 }
 _generateStoryAI()
};

// Merge AI-read profile fields (never overriding what the rule parser found).
const _readProfileAI=readProfile;
readProfile=function(text){
 const prof=_readProfileAI(text);
 if(!pendingAI)return prof;
 const a=pendingAI.profile||{};prof._ai=pendingAI;prof.src=prof.src||{};
 if(!prof.age&&a.age)prof.age=a.age;
 if(prof.income===undefined&&a.monthlyIncome){prof.income=a.monthlyIncome}
 if(prof.expenses===undefined&&a.monthlyExpenses){prof.expenses=a.monthlyExpenses}
 if(!prof.city&&a.city)prof.city=a.city;
 if(a.job){prof.job=a.job;prof.src.job="said"}
 if(a.lifestyle){prof.lifestyle=a.lifestyle;prof.src.lifestyle="said"}
 if(a.yearlyIncomeGrowthPct!=null){prof.incomeGrowth=a.yearlyIncomeGrowthPct;prof.src.incomeGrowth="assumed"}
 return prof
};

// Turn AI events into review cards (same card format as rule-based ones).
const _inferEventsAI=inferEvents;
inferEvents=function(text,age,profile={}){
 const ai=profile&&profile._ai;
 if(!ai||!ai.events||!ai.events.length)return _inferEventsAI(text,age,profile);
 const found=[];
 for(const e of ai.events){
  const rule=eventRules.find(r=>r.type===e.type)||{type:"custom",label:e.name,defaultYears:3,frequency:"one-time",desc:"Something that matters to you."};
  const g=makeCandidate(rule,age,"",false,profile);
  g.name=e.name?e.name.charAt(0).toUpperCase()+e.name.slice(1):rule.label;
  g.years=e.type==="retirement"?Math.max(1,(e.yearsFromNow||Math.max(1,60-age))):Math.max(1/12,e.yearsFromNow);
  g.timingKnown=true;g.origin=e.custom?"Suggested by AI":"From your story";
  g.frequency=e.frequency;g.durationYears=e.frequency==="monthly"?(e.durationYears||1):0;
  if(e.type==="retirement"){g.frequency="monthly";g.endAge=Math.max(90,Math.floor(age+g.years)+1);g.durationYears=g.endAge-age-g.years;
   g.cost=e.costToday!=null?e.costToday:(profile.expenses!==undefined?profile.expenses:"")}
  else g.cost=e.costToday!=null?e.costToday:"";
  g.desc=e.note||rule.desc;
  g.amountOrigin=g.cost===""?"No amount given — please add your own estimate.":e.custom?"AI estimate — please verify.":(e.type==="retirement"&&e.costToday==null)?"Based on your monthly spending today (partly assumed). Change this to the lifestyle you want in retirement.":"Amount from your story. Please confirm.";
  found.push(g)
 }
 return found.sort((a,b)=>(a.origin==="Possible milestone")-(b.origin==="Possible milestone")||a.years-b.years)
};

if(page==="home")storyHome();
