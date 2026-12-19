"use strict";
/* Realistic plan engine + simple dashboard.
   - Returns depend on risk style and time horizon (instead of 0% for most goals).
   - Costs rise at goal-specific rates (education, healthcare and property rise faster than 5%).
   - Month-by-month simulation: income grows, spending rises with inflation, EMIs end, goals are paid on their dates.
   All numbers are illustrative, pre-tax and editable. Loaded after guide.js. */

const RISK_STYLES=["Conservative","Balanced","Growth"];
// Nominal yearly return by horizon bucket (<=2y, <=5y, <=10y, >10y). Illustrative, before tax and fees.
const RETURNS={Conservative:[5.5,6.5,7.5,8.5],Balanced:[6,7.5,9.5,10.5],Growth:[6.5,8.5,11,12]};
const POST_RETIREMENT={Conservative:6.5,Balanced:7.5,Growth:8.5};
const INFLATION_BY_TYPE={education:8,school:8,care:9,home:6,vacation:6,child:7};

function riskStyle(){
 if(RISK_STYLES.includes(p.riskStyle))return p.riskStyle;
 if(p.loss==="Sell to avoid more loss")return "Conservative";
 if(p.loss==="Comfortable with temporary falls")return "Growth";
 return "Balanced"
}
function horizonBucket(y){return y<=2?0:y<=5?1:y<=10?2:3}
function effGrowth(g,yrs){
 if(g.type==="emergency")return 4.5;
 const custom=g.type==="retirement"?(n(g.growth)>0&&n(g.growth)!==7):n(g.growth)>0;
 return custom?n(g.growth):RETURNS[riskStyle()][horizonBucket(yrs)]
}
function effPost(g){return n(g.postGrowth)>0&&n(g.postGrowth)!==5?n(g.postGrowth):POST_RETIREMENT[riskStyle()]}
function effInfl(g){return g.type==="emergency"?n(g.inflation):(n(g.inflation)===5&&INFLATION_BY_TYPE[g.type])?INFLATION_BY_TYPE[g.type]:n(g.inflation)}

// Make every existing calculation (money map, timeline cards) use the realistic assumptions.
const _goalCalc=goalCalc;
goalCalc=function(g,age){return _goalCalc({...g,growth:effGrowth(g,n(g.years)),postGrowth:effPost(g),inflation:effInfl(g)},age)};

/* ---------- Month-by-month simulation ---------- */
function planInputs(){
 return {age:n(p.age),gs:(p.incomeGrowth===undefined||p.incomeGrowth===""?6:n(p.incomeGrowth))/100,inf:(p.lifeInflation===undefined||p.lifeInflation===""?5:n(p.lifeInflation))/100,emiYears:p.emiYears===undefined||p.emiYears===""?10:n(p.emiYears)}
}
function simulate(opts={}){
 const extra=opts.extra||0,delay=opts.delay||{},I=planInputs();
 const goals=p.goals.filter(g=>g.cost!==""&&g.cost!==null&&n(g.cost)>0&&g.include!==false).map(g=>{
  const yrs=n(g.years)+(delay[g.id]||0),gg={...g,years:yrs},months=Math.max(1,Math.round(yrs*12)),c=goalCalc(gg,I.age);
  return {id:g.id,name:g.name,type:g.type,priority:g.priority||"Important",date:months,target:c.target,bal:n(g.saved),r:rate(effGrowth(gg,yrs)),done:false,pct:null,short:0,first:0,paid:0,
   brk:g.type==="career"?{start:months,len:Math.max(1,Math.round(n(g.durationYears||1)*12))}:null}
 });
 if(!goals.length)return {goals,rows:[],deficit:0,free:0,H:0,start:0,spare0:0};
 const ret=goals.find(c=>c.type==="retirement"),H=Math.min(720,Math.max(...goals.map(c=>c.date))),workEnd=ret?ret.date:H;
 const loans=p.loanRecords&&p.loanRecords.length?p.loanRecords.map(l=>({emi:n(l.emi),end:Math.round(n(l.years)*12)})):(n(p.emi)>0?[{emi:n(p.emi),end:Math.round(I.emiYears*12)}]:[]);
 const rows=[],pri=x=>priorities.indexOf(x.priority);let free=0,deficit=0,start=0,spare0=0;
 for(let m=0;m<H;m++){
  const y=Math.floor(m/12),row=rows[y]||(rows[y]={y,age:I.age+y,income:0,spend:0,emi:0,saved:0,events:[],held:0,months:0});
  const inBreak=goals.some(c=>c.brk&&m>=c.brk.start&&m<c.brk.start+c.brk.len);
  const income=m<workEnd&&!inBreak?n(p.income)*Math.pow(1+I.gs,y):0,spend=n(p.expenses)*Math.pow(1+I.inf,y),emi=loans.reduce((s,l)=>s+(m<l.end?l.emi:0),0);
  if(m===0)start=income-spend-emi;
  if(income>0&&income-spend-emi<0)deficit++;
  const surplus=Math.max(0,income-spend-emi+(m<workEnd&&!inBreak?extra:0));
  if(m===0)spare0=surplus;
  const active=goals.filter(c=>!c.done&&m<c.date);
  const need=new Map(active.map(c=>{const k=c.date-m,f=Math.abs(c.r)<1e-12?k:(Math.pow(1+c.r,k)-1)/c.r;return [c,Math.max(0,(c.target-c.bal*Math.pow(1+c.r,k))/f)]}));
  let left=surplus;
  // Goals due soonest are funded first (they can't catch up later); far-off goals like retirement catch up as income grows.
  for(const c of [...active].sort((a,b)=>a.date-b.date||pri(a)-pri(b))){const a=Math.min(left,need.get(c));c.alloc=a;left-=a}
  let put=0;
  for(const c of active){c.bal=c.bal*(1+c.r)+c.alloc;c.paid+=c.alloc;put+=c.alloc;if(m<12)c.y0=(c.y0||0)+c.alloc;if(m===0)c.first=c.alloc;if(c.alloc>0.5&&c.startM===undefined)c.startM=m}
  free+=surplus-put;
  row.income+=income;row.spend+=spend;row.emi+=emi;row.saved+=put;row.months++;
  for(const c of goals){if(!c.done&&m+1===c.date){const funded=Math.min(c.bal,c.target);c.funded=funded;c.pct=c.target>0?100*funded/c.target:100;c.short=c.target-funded;free+=c.bal-funded;c.bal=0;c.done=true;row.events.push(c)}}
  row.held=goals.filter(c=>!c.done).reduce((s,c)=>s+c.bal,0);
 }
 return {goals,rows,deficit,free,H,start,spare0}
}
const allFunded=sim=>sim.goals.every(c=>c.pct>=99);
function verdict(sim){
 if(!sim.goals.length)return {key:"empty"};
 if(sim.start<=0)return {key:"deficit"};
 if(allFunded(sim))return {key:"ontrack"};
 const ess=sim.goals.filter(c=>c.priority==="Essential"),low=Math.min(...sim.goals.map(c=>c.pct));
 return ess.every(c=>c.pct>=90)&&low>=70?{key:"stretched"}:{key:"off"}
}
function findFixes(sim){
 const fixes=[],under=sim.goals.filter(c=>c.pct<99);if(!under.length)return fixes;
 const ok=e=>allFunded(simulate({extra:e}));
 if(ok(500000)){let lo=0,hi=500000;for(let i=0;i<22;i++){const mid=(lo+hi)/2;if(ok(mid))hi=mid;else lo=mid}fixes.push({icon:"💰",text:"Set aside about "+rs(Math.ceil(hi/500)*500)+" more every month (extra savings or extra income) and every goal is funded."})}
 for(const c of [...under].sort((a,b)=>["Nice to have","Important","Essential"].indexOf(a.priority)-["Nice to have","Important","Essential"].indexOf(b.priority))){
  const g=p.goals.find(x=>x.id===c.id);if(!g)continue;
  for(let d=1;d<=5;d++){if(simulate({delay:{[c.id]:d}}).goals.find(x=>x.id===c.id).pct>=99){fixes.push({icon:"⏳",text:"Move “"+c.name+"” about "+d+" year"+(d>1?"s":"")+" later and it becomes fully funded."});break}}
  const cut=Math.min(90,Math.max(5,Math.ceil(100*c.short/c.target/5)*5));
  fixes.push({icon:"✂️",text:"Trim “"+c.name+"” by about "+cut+"% (to "+compact(n(g.cost)*(1-cut/100))+" in today’s money) to close its gap."})
 }
 return fixes.slice(0,4)
}

/* ---------- Dashboard ---------- */
const VERDICTS={
 ontrack:{emoji:"✅",title:"You’re on track",cls:"ok",text:"At today’s numbers, every goal you picked can be paid for on time."},
 stretched:{emoji:"🟡",title:"Doable, but tight",cls:"warn",text:"Most goals work. A few fall short — the fixes below show how to close the gap."},
 off:{emoji:"🔧",title:"This needs a few changes",cls:"bad",text:"Your goals cost more than you can save at this pace. Nothing is wrong with you — the plan just needs adjusting. Try the fixes below."},
 deficit:{emoji:"🧾",title:"Spending is above income",cls:"bad",text:"Your monthly spending and EMIs are more than you earn, so there is nothing left for goals yet. Check the figures, or trim spending first."},
 empty:{emoji:"🧭",title:"Add a goal to begin",cls:"warn",text:"Add at least one goal with a cost and your plan will appear here."}
};
function goalPill(c){return c.pct>=99?tag("Fully funded"):c.pct>=80?tag(Math.round(c.pct)+"% funded","amber"):tag(Math.round(c.pct)+"% funded","amber")}
function planAssumptions(){
 const I=planInputs(),loansKnown=p.loanRecords&&p.loanRecords.length;
 return '<details class="plan-assump"><summary>What this plan assumes (tap to change)</summary><div class="assump-card" style="box-shadow:none;padding:6px 0">'
  +assumptionRow("Yearly income growth (%)",numInputP("pa_gs",I.gs*100,0,25,.5,"incomeGrowth"),"incomeGrowth","Your income rises this much each year until retirement."+(p.careerField?" Guessed from your field ("+esc(p.careerField)+").":""))
  +assumptionRow("Yearly rise in everyday costs (%)",numInputP("pa_inf",I.inf*100,0,20,.5,"lifeInflation"),"lifeInflation","Spending rises each year by this much.")
  +assumptionRow("How your savings are invested",'<select class="assump-input" onchange="setPlanAssumption(\'riskStyle\',this.value)">'+RISK_STYLES.map(r=>'<option '+(r===riskStyle()?"selected":"")+'>'+r+'</option>').join("")+'</select>',"riskStyle","Sets expected returns: "+RETURNS[riskStyle()].map((v,i)=>["≤2y","≤5y","≤10y",">10y"][i]+" "+v+"%").join(" · ")+" a year, before tax. Not a promise.")
  +(!loansKnown&&n(p.emi)>0?assumptionRow("Years your EMIs continue",numInputP("pa_emi",I.emiYears,0,40,1,"emiYears"),"emiYears","You didn’t list loan end dates, so we assumed this."):"")
  +'<p class="small">Existing savings only count when you assign them to a goal (“saved so far”). Returns are before tax and fees. Everything here is an estimate, not advice.</p></div></details>'
}
function numInputP(id,val,min,max,step,key){return '<input class="assump-input" id="'+id+'" type="number" inputmode="decimal" value="'+esc(String(Math.round(val*100)/100))+'" min="'+min+'" max="'+max+'" step="'+step+'" onchange="setPlanAssumption(\''+key+'\',this.value)">'}
function setPlanAssumption(k,v){
 p.src=p.src||{};
 if(k==="riskStyle")p.riskStyle=v;else p[k]=clamp(n(v),0,k==="emiYears"?40:25);
 p.src[k]="you";renderReport(false);toast("Plan updated")
}
function yearsTable(sim){
 const maxSaved=Math.max(1,...sim.rows.map(r=>r.saved));
 return '<details class="year-plan"><summary>Year-by-year plan</summary><div class="table-scroll"><table class="year-table"><thead><tr><th>Year</th><th>Age</th><th>Income / mo</th><th>Spending + EMI / mo</th><th>Saved for goals / yr</th><th>What happens</th></tr></thead><tbody>'
  +sim.rows.map(r=>{const mo=r.months||1;return '<tr><td>'+(currentYear()+r.y)+'</td><td>'+r.age+'</td><td>'+compact(r.income/mo)+'</td><td>'+compact((r.spend+r.emi)/mo)+'</td><td><div class="bar"><span style="width:'+Math.round(100*r.saved/maxSaved)+'%"></span></div>'+compact(r.saved)+'</td><td>'+(r.events.length?r.events.map(c=>icon(c.type)+" "+esc(c.name)+" — "+(c.pct>=99?"paid in full":"<b class=\"gapwarn\">"+Math.round(c.pct)+"% funded, short "+compact(c.short)+"</b>")).join("<br>"):'<span class="small">Saving</span>')+'</td></tr>'}).join("")
  +'</tbody></table></div><p class="small">Month-by-month model: income grows, spending rises with prices, EMIs end, and each goal is paid on its date. Income stops at retirement.</p></details>'
}
function planPanel(){
 const sim=simulate(),v=verdict(sim),V=VERDICTS[v.key];
 if(v.key==="empty")return '<section class="plan-wrap"><article class="card plan-verdict '+V.cls+'"><div class="verdict-emoji">'+V.emoji+'</div><div><h2>'+V.title+'</h2><p>'+V.text+'</p></div></article>'+retirementSection(sim)+'</section>';
 const first=sim.goals.filter(c=>c.first>0.5).sort((a,b)=>a.date-b.date),sumFirst=first.reduce((s,c)=>s+Math.ceil(c.first/100)*100,0),buffer=Math.max(0,sim.spare0-sumFirst);
 const yr2=sim.rows[1]?sim.rows[1].saved/Math.max(1,sim.rows[1].months):0,fixes=v.key==="ontrack"?[]:findFixes(sim);
 const nFunded=sim.goals.filter(c=>c.pct>=99).length;
 return '<section class="plan-wrap">'
  +'<article class="card plan-verdict '+V.cls+'"><div class="verdict-emoji">'+V.emoji+'</div><div><h2>'+V.title+'</h2><p>'+V.text+'</p></div></article>'
  +'<div class="plan-numbers">'+stat("Free each month today",compact(Math.max(0,sim.start)),"After spending and EMIs")+stat("Goals fully funded",nFunded+" of "+sim.goals.length,"By their dates")+stat("Your income in "+Math.min(10,Math.floor(sim.H/12))+" yrs",compact(n(p.income)*Math.pow(1+planInputs().gs,Math.min(10,Math.floor(sim.H/12)))),"At "+clean(planInputs().gs*100)+"% yearly growth")+'</div>'
  +'<article class="card"><h2>Do this each month</h2>'+(first.length?'<ul class="action-list">'+first.map(c=>'<li><span class="a-icon">'+icon(c.type)+'</span><span><b>Set aside '+rs(Math.ceil(c.first/100)*100)+'</b> for '+esc(c.name)+'<span class="small"> · needed by age '+Math.floor(planInputs().age+c.date/12)+'</span></span></li>').join("")+sim.goals.filter(c=>c.first<=0.5&&c.startM!==undefined).sort((a,b)=>a.startM-b.startM).map(c=>'<li><span class="a-icon">'+icon(c.type)+'</span><span><b>Start saving for '+esc(c.name)+' in '+(currentYear()+Math.floor(c.startM/12))+'</b><span class="small"> · once nearer goals are funded and your income has grown</span></span></li>').join("")+'</ul>':'<p class="sub">Your existing savings already cover the goals — nothing extra to set aside right now.</p>')+(buffer>100?'<p class="small">Left over after this: about '+rs(Math.floor(buffer/100)*100)+' a month as a buffer or for fun.</p>':"")+(yr2>sumFirst*1.05?'<p class="small">As your income grows, next year’s plan is about '+rs(Math.round(yr2/100)*100)+' a month.</p>':"")+'</article>'
  +(fixes.length?'<article class="card"><h2>Ways to close the gap</h2><ul class="action-list">'+fixes.map(f=>'<li><span class="a-icon">'+f.icon+'</span><span>'+f.text+'</span></li>').join("")+'</ul><p class="small">Try one. You can change goals, dates and costs from “Edit answers” or the life map.</p></article>':"")
  +retirementSection(sim)+'<article class="card"><h2>Your goals at a glance</h2><div class="goal-glance">'+[...sim.goals].sort((a,b)=>a.date-b.date).map(c=>'<div class="glance-row"><div class="glance-top"><span>'+icon(c.type)+' <b>'+esc(c.name)+'</b></span>'+goalPill(c)+'</div><div class="bar big"><span class="'+(c.pct>=99?"":"amber")+'" style="width:'+Math.round(clamp(c.pct,0,100))+'%"></span></div><p class="small">Age '+Math.floor(planInputs().age+c.date/12)+' · needs about '+compact(c.target)+' by then (price rises included)'+(c.short>1?' · short by '+compact(c.short):'')+'</p></div>').join("")+'</div></article>'
  +yearsTable(sim)+planAssumptions()
  +'</section>'
}

/* ---------- Wire into the report ---------- */
tabs.unshift(["plan","Your plan"]);tabs.splice(1,0,["track","Track progress"]);tabs.find(t=>t[0]==="map")[1]="Details";
const _reportPanel=reportPanel;
reportPanel=function(t){return t==="plan"?planPanel():t==="track"?trackPanel():_reportPanel(t)};
let pickedDetails=false;
const _switchTab=switchTab;
switchTab=function(t){pickedDetails=t==="map";_switchTab(t)};
const _renderReport=renderReport;
renderReport=function(scroll=true){if(tab==="map"&&!pickedDetails)tab="plan";_renderReport(scroll)};

/* ---------- One-tap plan (no long forms) ---------- */
function quickPlan(){
 if(!n(p.income)){
  page="quick";
  show(storyProgress(2)+'<div class="review-wrap"><section class="card chat-card"><div class="guide-row"><div class="guide-avatar">d</div><div class="guide-bubble">One number and your plan is ready: roughly how much do you take home each month? Everything else we’ll assume, and you can change it.</div></div><form class="formrow" onsubmit="quickPlanGo(event)">'+field("qp_income","Monthly take-home income (₹)","",{money:true})+'<button class="btn full">Show my plan</button></form><button class="textbtn" onclick="showTimeline()">Back to my life map</button></section></div>');
  return
 }
 quickPlanFinish()
}
function quickPlanGo(e){e.preventDefault();p.src=p.src||{};p.income=n($("qp_income").value);p.src.income="you";quickPlanFinish()}
function quickPlanFinish(){
 p.src=p.src||{};
 finishAssumptions();
 if((p.expenses===undefined||p.expenses==="")&&n(p.income)>0){p.expenses=Math.round(n(p.income)*(lifeObj(p.lifestyle)||lifeObj("comfortable")).factor/1000)*1000;p.src.expenses="assumed"}
 p.planComplete=true;pickedDetails=false;tab="plan";renderReport()
}

/* ---------- Retirement corpus ---------- */
function retInput(label,id,val,min,max,step,key,note){return '<div class="ret-field"><label for="'+id+'">'+label+'</label><input class="assump-input" id="'+id+'" type="number" inputmode="decimal" value="'+esc(val===undefined||val===""?"":String(Math.round(val*100)/100))+'" min="'+min+'" max="'+max+'" step="'+step+'" onchange="setRetire(\''+key+'\',this.value)">'+(note?'<span class="small">'+note+'</span>':"")+'</div>'}
function setRetire(key,v){
 const g=retirementGoal();if(!g)return;const age=n(p.age),x=n(v);
 if(key==="retireAge"){const a=clamp(Math.round(x),age+1,90);g.years=a-age;g.endAge=Math.max(n(g.endAge),a+5)}
 else if(key==="endAge")g.endAge=clamp(Math.round(x),Math.round(age+n(g.years))+1,110);
 else if(key==="cost")g.cost=x;
 else if(key==="saved")g.saved=x;
 else if(key==="pension")g.pension=x;
 renderReport(false);toast("Retirement updated")
}
function retirementSection(sim){
 const g=retirementGoal();if(!g)return retirementPreview();
 const age=n(p.age),c=sim.goals.find(x=>x.type==="retirement"),retAge=Math.round(age+n(g.years)),endAge=Math.round(n(g.endAge)||90);
 const inputs='<div class="ret-grid">'+retInput("Retire at age","ret_age",retAge,age+1,90,1,"retireAge")+retInput("Monthly spending wanted (today’s ₹)","ret_cost",g.cost,0,1e7,1000,"cost","What you’d like to live on, in today’s prices.")+retInput("Plan until age","ret_end",endAge,retAge+1,110,1,"endAge","Longer is safer.")+retInput("Saved for retirement already (₹)","ret_saved",g.saved,0,1e9,10000,"saved","Only money set aside for this.")+retInput("Pension / rent at retirement (₹/mo)","ret_pen",g.pension,0,1e7,1000,"pension","In the year you retire’s rupees. Leave 0 if none.")+'</div>';
 if(!c)return '<article class="card ret-card"><h2>🌿 Retirement</h2><p class="sub">Add what you’d like to spend each month in retirement and we’ll work out the corpus you need.</p>'+inputs+'</article>';
 const calc=goalCalc(g,age),monthlyAtRet=calc.monthlyAtRetirement,corpus=c.target,projected=c.funded||0,yrs=n(g.years),infl=effInfl(g)/100;
 const todayValue=corpus/Math.pow(1+infl,yrs),yearsCover=monthlyAtRet>0?corpus/(monthlyAtRet*12):0,monthly=(c.y0||0)/12;
 const growth=Math.max(0,projected-c.paid-n(g.saved)*0), contributions=c.paid;
 const gap=Math.max(0,corpus-projected);
 return '<article class="card ret-card"><div class="row-between"><h2>🌿 Your retirement</h2>'+goalPill(c)+'</div>'
  +'<div class="ret-hero"><div><p class="caption">Corpus you need at age '+retAge+'</p><div class="big-number">'+compact(corpus)+'</div><p class="small">About '+compact(todayValue)+' in today’s money · lasts to age '+endAge+' ('+Math.max(0,endAge-retAge)+' years)</p></div><div><p class="caption">Your plan builds</p><div class="big-number '+(gap>1?"gapwarn":"")+'">'+compact(projected)+'</div><p class="small">'+(gap>1?"Short by "+compact(gap):"Fully funded")+'</p></div></div>'
  +'<div class="bar big"><span class="'+(c.pct>=99?"":"amber")+'" style="width:'+Math.round(clamp(c.pct,0,100))+'%"></span></div>'
  +'<div class="ret-stats">'+stat("Monthly spending at retirement",rs(monthlyAtRet),rs(g.cost)+" today, with price rises")+stat("Corpus ÷ yearly spending",clean(yearsCover)+" yrs","Years of spending the corpus covers at the start")+stat("Saving for it now",c.first>0.5?rs(Math.ceil(c.first/100)*100)+"/mo":(c.startM!==undefined?"From "+(currentYear()+Math.floor(c.startM/12)):"—"),c.first>0.5?"Rises as your income grows":"After nearer goals")+stat("You put in vs growth",compact(contributions+n(g.saved)),"Growth adds about "+compact(Math.max(0,projected-contributions-n(g.saved))))+'</div>'
  +'<details class="plan-assump" open><summary>Change retirement details</summary>'+inputs+'<p class="small">Returns assumed: about '+clean(effGrowth(g,yrs))+'% a year while saving and '+clean(effPost(g))+'% after you retire ('+riskStyle()+' style), price rise '+clean(infl*100)+'% a year. Estimates, before tax, not a promise.</p></details></article>'
}

/* ---------- Progress tracking (monthly check-ins) ---------- */
function monthKey(d=new Date()){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
function plannedMonthly(sim){const o={};for(const c of sim.goals)o[c.id]=Math.round((c.y0||0)/12/100)*100;return o}
function logCheckin(e){
 e.preventDefault();const sim=simulate(),m=$("ck_month").value||monthKey(),saved={};
 for(const c of sim.goals){const el=$("ck_"+c.id);saved[c.id]=el?n(el.value):0}
 p.checkins=(p.checkins||[]).filter(x=>x.month!==m);p.checkins.push({month:m,saved,at:Date.now()});p.checkins.sort((a,b)=>a.month<b.month?-1:1);
 if(typeof track==="function")track("checkin");renderReport(false);toast("Logged for "+m)
}
function removeCheckin(m){p.checkins=(p.checkins||[]).filter(x=>x.month!==m);renderReport(false)}
function trackPanel(){
 const sim=simulate();if(!sim.goals.length)return '<article class="card"><h2>Track your progress</h2><p class="sub">Add goals with a cost first, then log what you save each month.</p></article>';
 const plan=plannedMonthly(sim),cks=p.checkins||[],totalPlan=Object.values(plan).reduce((s,v)=>s+v,0);
 const actualAll=cks.reduce((s,k)=>s+Object.values(k.saved).reduce((a,b)=>a+n(b),0),0),plannedAll=totalPlan*cks.length,pct=plannedAll>0?100*actualAll/plannedAll:0;
 const cur=monthKey(),existing=cks.find(k=>k.month===cur),status=!cks.length?"Log your first month to start tracking":pct>=95?"On plan — keep going":pct>=70?"Slightly behind plan":"Behind plan — consider the fixes on the Your plan tab";
 const perGoal=sim.goals.map(c=>{const act=cks.reduce((s,k)=>s+n(k.saved[c.id]),0),pl=plan[c.id]*cks.length;return '<div class="glance-row"><div class="glance-top"><span>'+icon(c.type)+' <b>'+esc(c.name)+'</b></span><span class="small">'+compact(act)+' of '+compact(pl)+' planned</span></div><div class="bar big"><span class="'+(pl>0&&act>=pl*.95?"":"amber")+'" style="width:'+(pl>0?Math.round(clamp(100*act/pl,0,100)):0)+'%"></span></div></div>'}).join("");
 return '<section class="plan-wrap"><article class="card"><h2>Track your progress</h2><p class="sub">Once a month, note how much you actually set aside for each goal. We’ll compare it with your plan.</p>'
  +'<div class="plan-numbers">'+stat("Months logged",cks.length,cks.length?"Latest: "+cks[cks.length-1].month:"None yet")+stat("Saved vs plan",cks.length?Math.round(pct)+"%":"—",cks.length?compact(actualAll)+" of "+compact(plannedAll):"Plan is "+compact(totalPlan)+"/mo")+stat("Status",cks.length?(pct>=95?"On plan":pct>=70?"Behind":"Off track"):"Not started",status)+'</div></article>'
  +'<article class="card"><h2>Log a month</h2><form class="formrow" onsubmit="logCheckin(event)"><div class="field"><label for="ck_month">Month</label><input id="ck_month" type="month" value="'+cur+'" max="'+cur+'"></div>'
  +sim.goals.map(c=>{const prev=existing?n(existing.saved[c.id]):plan[c.id];return '<div class="field"><label for="ck_'+c.id+'">'+esc(c.name)+' — saved this month (₹)</label><input id="ck_'+c.id+'" type="number" inputmode="decimal" min="0" step="100" value="'+prev+'"><span class="hint">Plan: '+rs(plan[c.id])+' a month this year</span></div>'}).join("")
  +'<button class="btn full">Save this month</button></form></article>'
  +(cks.length?'<article class="card"><h2>By goal</h2><div class="goal-glance">'+perGoal+'</div></article><article class="card"><h2>History</h2><div class="table-scroll"><table class="year-table"><thead><tr><th>Month</th><th>Saved</th><th>Planned</th><th></th></tr></thead><tbody>'+[...cks].reverse().slice(0,24).map(k=>{const a=Object.values(k.saved).reduce((x,y)=>x+n(y),0);return '<tr><td>'+k.month+'</td><td>'+rs(a)+'</td><td>'+rs(totalPlan)+'</td><td><button class="textbtn remove" onclick="removeCheckin(\''+k.month+'\')">Remove</button></td></tr>'}).join("")+'</tbody></table></div><p class="small">Planned amounts use this year’s plan. If you change goals later, past months keep what you logged.</p></article>':"")
  +'</section>'
}

/* ---------- Retirement preview (when it isn't in the plan yet) ---------- */
function retPreviewGoal(){
 const age=n(p.age),pv=p.retPreview||{};
 const retAge=clamp(Math.round(n(pv.age)||60),age+1,90),cost=n(pv.cost)||n(p.expenses)||Math.round(n(p.income)*.5/1000)*1000||30000;
 const g={...blankGoal("retirement",age),cost,years:retAge-age,endAge:Math.max(90,retAge+5),priority:"Essential",include:true,origin:"Added by you"};
 return {g,retAge,cost,assumed:!n(pv.cost)}
}
function setRetPreview(key,v){p.retPreview={...(p.retPreview||{}),[key]:n(v)};renderReport(false)}
function addRetirementToPlan(){const {g}=retPreviewGoal();p.goals.push(g);p.timelineReady=true;renderReport(false);toast("Retirement added to your plan")}
function retirementPreview(){
 const age=n(p.age);if(!age)return "";
 const {g,retAge,cost,assumed}=retPreviewGoal(),calc=goalCalc(g,age),I=planInputs(),endAge=Math.round(g.endAge);
 const corpus=calc.target,todayValue=corpus/Math.pow(1+effInfl(g)/100,n(g.years));
 return '<article class="card ret-card"><div class="row-between"><h2>🌿 Retirement corpus</h2>'+tag("Not in your plan yet","neutral")+'</div><p class="sub">You didn’t mention retirement, so here’s what it would take. Nothing is added unless you choose.</p>'
  +'<div class="ret-hero"><div><p class="caption">Corpus you’d need at age '+retAge+'</p><div class="big-number">'+compact(corpus)+'</div><p class="small">About '+compact(todayValue)+' in today’s money · covers age '+retAge+' to '+endAge+'</p></div><div><p class="caption">Spending it supports</p><div class="big-number">'+rs(calc.monthlyAtRetirement)+'<span class="small">/mo</span></div><p class="small">'+rs(cost)+' a month today, with price rises'+(assumed?" (we assumed this from your spending)":"")+'</p></div></div>'
  +'<div class="ret-grid">'+retInput("Retire at age","rp_age",retAge,age+1,90,1,"__preview_age")+retInput("Monthly spending wanted (today’s ₹)","rp_cost",cost,0,1e7,1000,"__preview_cost","Change it to the lifestyle you want.")+'</div>'
  +'<p class="small">Returns assumed: about '+clean(effGrowth(g,n(g.years)))+'% a year while saving and '+clean(effPost(g))+'% after retiring ('+riskStyle()+' style). Estimates, before tax.</p>'
  +'<div class="timeline-actions"><button class="btn primary" onclick="addRetirementToPlan()">Add retirement to my plan</button></div></article>'
}
const _setRetire=setRetire;
setRetire=function(key,v){if(key==="__preview_age")return setRetPreview("age",v);if(key==="__preview_cost")return setRetPreview("cost",v);_setRetire(key,v)};
