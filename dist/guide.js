"use strict";
/* Guided storytelling, lifestyle (monk <-> king), max-3 follow-up questions and an editable assumptions panel.
   Rule-based and local. Loaded after story.js; it wraps a few story.js functions. */
const LIFESTYLES=[
 {key:"monk",label:"Monk — very simple",factor:.30,re:/\b(?:monk|minimali\w*|frugal|very simple|bare minimum|ascetic|austere|simple living|simple life|simple lifestyle)\b/i},
 {key:"modest",label:"Modest — careful, no frills",factor:.45,re:/\b(?:modest|budget|careful|no frills|basic|lean)\b/i},
 {key:"comfortable",label:"Comfortable — balanced",factor:.60,re:/\b(?:comfortable|balanced|middle[- ]class|normal life|decent)\b/i},
 {key:"premium",label:"Premium — nice things, regular treats",factor:.75,re:/\b(?:premium|upscale|good life|enjoy life|dine out|fine dining|nice things)\b/i},
 {key:"king",label:"King — luxury, no compromise",factor:.90,re:/\b(?:king|queen|royal|luxur\w*|lavish|extravagant|rich life|live big|first[- ]class)\b/i}
];
const CAREER_PATHS=[
 [/\b(?:software|developer|programmer|front[- ]?end|back[- ]?end|full[- ]?stack|swe|devops|data engineer)\b/i,"Software / tech","Engineer → Senior engineer → Tech lead or manager",8],
 [/\b(?:data scientist|analyst|ml engineer|machine learning)\b/i,"Data / analytics","Analyst → Senior analyst → Lead or manager",8],
 [/\b(?:designer|ux|ui)\b/i,"Design","Designer → Senior designer → Design lead",7],
 [/\b(?:doctor|physician|surgeon|dentist|nurse)\b/i,"Healthcare","Junior → Specialist → Senior consultant or own practice",9],
 [/\b(?:teacher|lecturer|professor)\b/i,"Education","Teacher → Senior teacher → Head / principal",6],
 [/\b(?:ca|accountant|finance|banker|bank)\b/i,"Finance","Associate → Manager → Senior leadership",8],
 [/\b(?:manager|marketing|sales|hr|operations)\b/i,"Business / management","Executive → Manager → Senior manager or director",8],
 [/\b(?:business|founder|entrepreneur|self[- ]employed|freelanc\w*|shop)\b/i,"Own business / freelance","Income can swing; assume a modest steady rise",7],
 [/\b(?:government|govt|clerk|officer|police|railway)\b/i,"Government","Fixed pay scales with periodic promotions",6]
];
function detectLifestyle(text){
 // Check from the extremes inward so "luxury" beats a stray "decent".
 for(const k of ["king","monk","premium","modest","comfortable"]){const l=LIFESTYLES.find(x=>x.key===k);if(l.re.test(text))return l.key}
 return ""
}
function detectJob(text){
 const m=text.match(/\b(?:i am|i['’]m|work(?:ing)? as|working as|my job is|i do)\s+(?:an?\s+|the\s+)?([a-z][a-z \-\/]{2,40}?)(?=\s+(?:at|in|for|with|earning|and|who)\b|[,.;]|$)/i);
 if(m&&!/^(?:\d|married|single|years?|old|from|based|living|looking|planning|hoping|thinking)/i.test(m[1]))return m[1].trim();
 const k=text.match(/\b(software engineer|front[- ]?end developer|back[- ]?end developer|developer|designer|doctor|teacher|accountant|data scientist|analyst|manager|entrepreneur|freelancer|engineer|nurse|lawyer|consultant)\b/i);
 return k?k[1]:""
}
function careerFor(job){const t=job||"";const c=CAREER_PATHS.find(x=>x[0].test(t));return c?{field:c[1],path:c[2],growth:c[3]}:{field:"General",path:"Steady promotions over time",growth:6}}
function lifeObj(key){return LIFESTYLES.find(x=>x.key===key)}
function srcTag(s){return s==="said"?tag("You said"):s==="you"?tag("Edited by you"):tag("Assumed","amber")}

/* ---------- 1. What to talk about (home screen) ---------- */
const _storyHome=storyHome;
storyHome=function(){
 _storyHome();
 const wrap=document.querySelector(".chat-input-wrap");if(!wrap)return;
 const box=document.createElement("div");box.className="note talk-guide";
 box.innerHTML='<strong>What to talk about (rough is fine)</strong><ul class="talk-list">'
  +'<li><b>You:</b> age, city, and what you do — “I’m a front-end developer at a startup, earning about ₹90,000 a month.”</li>'
  +'<li><b>Life you want:</b> anywhere from <i>monk</i> (simple, minimal) to <i>king</i> (luxury, no compromise) — say it in your own words.</li>'
  +'<li><b>Family:</b> partner, children, parents you support or may support.</li>'
  +'<li><b>Big goals:</b> home, travel, a break, a business, a child’s education — with rough timing.</li>'
  +'<li><b>Retirement:</b> when, and how you want to live then.</li>'
  +'<li><b>Anything unusual:</b> health costs, egg freezing, a sabbatical, supporting siblings…</li></ul>'
  +'<p class="small">Skip anything you’re unsure of. We’ll ask at most 3 questions, make sensible assumptions, and show you every one so you can correct it.</p>';
 wrap.parentNode.insertBefore(box,wrap);
};

/* ---------- 2. Max-3 follow-up questions ---------- */
function followupQuestions(){
 const q=[];
 if(p.income===undefined||p.income==="")q.push("income");
 if(!p.job)q.push("job");
 if(!p.city)q.push("city");
 if(!p.lifestyle)q.push("lifestyle");
 return q.slice(0,3)
}
function followupField(k){
 if(k==="income")return field("fu_income","Monthly take-home income (₹)",p.income,{money:true,required:false,hint:"Approximate is fine."});
 if(k==="job")return field("fu_job","What do you do for work?",p.job||"",{type:"text",required:false,hint:"e.g. front-end developer at a startup. We use this to guess your career path."});
 if(k==="city")return field("fu_city","Which city do you live in?",p.city||"",{type:"text",required:false});
 return '<div class="field"><label for="fu_lifestyle">How do you want to live — monk to king?</label><select id="fu_lifestyle"><option value="">Not sure — assume comfortable</option>'+LIFESTYLES.map(l=>'<option value="'+l.key+'">'+esc(l.label)+'</option>').join("")+'</select></div>'
}
function prepareProfile(){
 const text=p.story||"";p.src=p.src||{};
 ["income","expenses"].forEach(k=>{if(p[k]!==undefined&&p[k]!=="")p.src[k]="said"});
 if(p.city)p.src.city="said";
 if(!p.job){p.job=detectJob(text);if(p.job)p.src.job="said"}
 if(!p.lifestyle){p.lifestyle=detectLifestyle(text);if(p.lifestyle)p.src.lifestyle="said"}
 p._prepared=true
}
function finishAssumptions(){
 // Fill what is still missing with disclosed assumptions.
 p.src=p.src||{};
 if(!p.lifestyle){p.lifestyle="comfortable";p.src.lifestyle="assumed"}
 const life=lifeObj(p.lifestyle);
 if((p.expenses===undefined||p.expenses==="")&&n(p.income)>0){p.expenses=Math.round(n(p.income)*life.factor/1000)*1000;p.src.expenses="assumed"}
 const c=careerFor(p.job);
 if(p.incomeGrowth===undefined||p.incomeGrowth===""){p.incomeGrowth=c.growth;p.src.incomeGrowth="assumed"}
 p.careerField=c.field;p.careerPath=c.path;
 if(p.lifeInflation===undefined||p.lifeInflation===""){}
}
const _beginReview=beginReview;
beginReview=function(e){
 e.preventDefault();p.age=n($("storyAge").value);if(p.age<18||p.age>85)return;
 if(!p._prepared)prepareProfile();
 const qs=p._fuDone?[]:followupQuestions();
 if(!qs.length){finishAssumptions();p._fuDone=true;return _beginReview({preventDefault(){}})}
 page="followup";
 show(storyProgress(0)+'<div class="review-wrap"><section class="card chat-card"><div class="guide-row"><div class="guide-avatar">d</div><div class="guide-bubble">Thanks. '+(qs.length===1?"One quick question":qs.length+" quick questions")+' so the plan fits you better. Skip any — I’ll assume something sensible and show you what I assumed.</div></div><form class="formrow" onsubmit="submitFollowups(event)"><input type="hidden" id="storyAge" value="'+n(p.age)+'">'+qs.map(followupField).join("")+'<button class="btn full">Continue</button><button class="textbtn" type="button" onclick="skipFollowups()">Skip — use assumptions</button></form><button class="textbtn" onclick="storyHome()">Edit my story</button></section></div>');
};
function submitFollowups(e){
 e.preventDefault();p.src=p.src||{};
 const inc=$("fu_income"),job=$("fu_job"),city=$("fu_city"),ls=$("fu_lifestyle");
 if(inc&&inc.value!==""){p.income=n(inc.value);p.src.income="you"}
 if(job&&job.value.trim()){p.job=job.value.trim();p.src.job="you"}
 if(city&&city.value.trim()){p.city=city.value.trim();p.src.city="you"}
 if(ls&&ls.value){p.lifestyle=ls.value;p.src.lifestyle="you"}
 finishAssumptions();p._fuDone=true;_beginReview({preventDefault(){}})
}
function skipFollowups(){finishAssumptions();p._fuDone=true;_beginReview({preventDefault(){}})}
// A fresh story must ask again.
const _generateStory=generateStory;
generateStory=function(){_generateStory()};

/* ---------- 3. Editable assumptions panel (timeline) ---------- */
function retirementGoal(){return p.goals.find(g=>g.type==="retirement")}
function assumptionRow(label,control,key,note){return '<div class="assump-row"><div><b>'+label+'</b>'+(note?'<p class="small">'+note+'</p>':"")+'</div><div class="assump-ctl">'+control+'</div><div>'+srcTag((p.src||{})[key])+'</div></div>'}
function numInput(id,val,min,max,step,key){return '<input class="assump-input" id="'+id+'" type="number" inputmode="decimal" value="'+esc(val===undefined?"":val)+'" min="'+min+'" max="'+max+'" step="'+step+'" onchange="updateAssumption(\''+key+'\',this.value)">'}
function assumptionsPanel(){
 const rg=retirementGoal(),life=lifeObj(p.lifestyle)||lifeObj("comfortable"),src=p.src||{};
 const rows=[];
 rows.push(assumptionRow("Lifestyle",'<select class="assump-input" onchange="updateAssumption(\'lifestyle\',this.value)">'+LIFESTYLES.map(l=>'<option value="'+l.key+'" '+(l.key===p.lifestyle?"selected":"")+'>'+esc(l.label)+'</option>').join("")+'</select>',"lifestyle","Sets monthly spending as a share of income when you haven’t told us your spending."));
 rows.push(assumptionRow("Monthly take-home (₹)",numInput("as_income",p.income,0,1e8,1000,"income"),"income",""));
 rows.push(assumptionRow("Monthly spending today (₹)",numInput("as_exp",p.expenses,0,1e8,500,"expenses"),"expenses",src.expenses==="assumed"?"Guessed as "+Math.round(life.factor*100)+"% of income for a ‘"+life.key+"’ lifestyle.":""));
 rows.push(assumptionRow("Price rise on everyday costs (%/yr)",numInput("as_infl",p.lifeInflation??5,0,20,.5,"lifeInflation"),"lifeInflation","Used in the expense chart below."));
 if(rg)rows.push(assumptionRow("Retirement age",numInput("as_ret",Math.round(n(p.age)+n(rg.years)),n(p.age)+1,90,1,"retireAge"),"retireAge","Changes the retirement milestone date."));
 rows.push(assumptionRow("Your work",'<input class="assump-input" type="text" maxlength="60" value="'+esc(p.job||"")+'" onchange="updateAssumption(\'job\',this.value)">',"job","Used only to guess a career path."));
 rows.push(assumptionRow("Yearly income growth (%)",numInput("as_ig",p.incomeGrowth,0,25,.5,"incomeGrowth"),"incomeGrowth","Guessed from your field ("+esc(p.careerField||"General")+"). Used in your plan projections."));
 const path=p.careerPath?'<p class="small"><b>Possible career path:</b> '+esc(p.careerPath)+'. This is a guess, not a forecast.</p>':"";
 const qs=[...((p._ai&&p._ai.questions)||[]).map(esc)];
 const noCost=p.goals.filter(g=>g.cost===""||g.cost===undefined||g.cost===null);
 if(noCost.length)qs.push("What do you think "+esc(noCost[0].name)+" will cost? "+(noCost.length>1?"(and "+(noCost.length-1)+" more without a price)":""));
 if(!p.city)qs.push("Which city do you live in? Costs differ a lot between cities.");
 if(!rg)qs.push("Do you want to include retirement? If so, at what age?");
 if(p.family==="Single"&&!/\b(?:child|kids?|baby|partner|wife|husband|parents?)\b/i.test(p.story||""))qs.push("Anyone you support or plan to — partner, children, parents?");
 return '<div class="card assump-card"><div class="row-between"><h3>What we assumed</h3><span class="small">Edit any line — the plan updates</span></div><p class="sub small">You told us some of this; the rest we guessed. Each line is tagged so you can see which.</p>'+rows.join("")+path+aiAssumptionList()+(qs.length?'<div class="note"><strong>To improve this plan, tell us:</strong><ul class="talk-list">'+qs.slice(0,3).map(x=>"<li>"+x+"</li>").join("")+'</ul></div>':"")+'</div>'
}
function aiAssumptionList(){
 const a=(p._ai&&p._ai.assumptions||[]).filter(x=>x.label);
 return a.length?'<div class="note"><strong>AI assumed</strong><ul class="talk-list">'+a.map(x=>'<li><b>'+esc(x.label)+(x.value&&x.value!=="null"?": "+esc(x.value):"")+'</b> — '+esc(x.reason)+'</li>').join("")+'</ul><p class="small">Fix anything wrong by editing the milestones or the lines above.</p></div>':""
}
function updateAssumption(key,val){
 p.src=p.src||{};const v=n(val);
 if(key==="lifestyle"){p.lifestyle=val;p.src.lifestyle="you";if(p.src.expenses==="assumed"&&n(p.income)>0){p.expenses=Math.round(n(p.income)*lifeObj(val).factor/1000)*1000}}
 else if(key==="income"){p.income=v;p.src.income="you";if(p.src.expenses==="assumed")p.expenses=Math.round(v*(lifeObj(p.lifestyle)||lifeObj("comfortable")).factor/1000)*1000}
 else if(key==="expenses"){p.expenses=v;p.src.expenses="you"}
 else if(key==="lifeInflation"){p.lifeInflation=clamp(v,0,20);p.src.lifeInflation="you"}
 else if(key==="retireAge"){const g=retirementGoal();if(g){const a=clamp(Math.round(v),n(p.age)+1,90);g.years=a-n(p.age);g.endAge=Math.max(n(g.endAge),a+1);g.durationYears=g.endAge-a;p.src.retireAge="you"}}
 else if(key==="job"){p.job=String(val).trim();p.src.job="you";const c=careerFor(p.job);p.careerField=c.field;p.careerPath=c.path;if(p.src.incomeGrowth!=="you"){p.incomeGrowth=c.growth;p.src.incomeGrowth="assumed"}}
 else if(key==="incomeGrowth"){p.incomeGrowth=clamp(v,0,25);p.src.incomeGrowth="you"}
 showTimeline(false);toast("Assumption updated")
}
const _showTimeline=showTimeline;
showTimeline=function(scroll=true){
 _showTimeline(scroll);
 if(demo||!p._fuDone)return;
 const anchor=document.querySelector(".timeline-start");
 if(anchor){const d=document.createElement("div");d.innerHTML=assumptionsPanel();anchor.parentNode.insertBefore(d.firstChild,anchor.nextSibling)}
};

if(page==="home"&&!document.querySelector(".talk-guide"))storyHome();
