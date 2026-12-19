"use strict";
/* Hardened voice input (replaces the basic version in story.js).
   - Android Chrome: continuous mode repeats text, so we use short sessions and restart them.
   - Clear messages for insecure pages (plain http on an IP), blocked mic, no speech and network errors.
   - English (India) / Hindi / English (US). */
let wantVoice=false,vBase="",vDone="",vSession="",vInterim="",vSilent=0,vTimer=null,vStop=null,voiceLang=(()=>{try{return localStorage.getItem("dp-voice-lang")||"en-IN"}catch{return "en-IN"}})();
const isAndroid=()=>/Android/i.test(navigator.userAgent);
function voiceMsg(t){const el=$("voiceStatus");if(el)el.textContent=t}
function voiceUI(on){const b=$("micButton");if(!b)return;b.classList.toggle("recording",on);b.setAttribute("aria-label",on?"Stop recording":"Speak your story");b.setAttribute("aria-pressed",on?"true":"false")}
function voiceText(){return [vBase,vDone,vSession,vInterim].map(x=>x.trim()).filter(Boolean).join(" ")}
function voicePaint(){const el=$("storyInput");if(!el)return;const t=voiceText();el.value=t;storyChanged(t)}
function stopVoice(msg){
 wantVoice=false;clearTimeout(vTimer);clearTimeout(vStop);
 if(recognition){try{recognition.onend=null;recognition.stop()}catch{}recognition=null}
 // keep whatever was heard
 vDone=[vDone,vSession||vInterim].filter(Boolean).join(" ");vSession="";vInterim="";voicePaint();
 recording=false;voiceUI(false);if(msg)voiceMsg(msg)
}
function voiceProblem(){
 if(!window.isSecureContext)return "Voice needs a secure page (https) or localhost, so it can’t work on this address. Use your keyboard’s microphone key to dictate instead, or open the app at localhost.";
 if(!speechSupported())return "This browser has no built-in speech recognition (Firefox and some in-app browsers don’t). Use Chrome or Edge, or your keyboard’s microphone key.";
 return ""
}
function launchVoice(){
 if(!wantVoice)return;
 if(!$("storyInput")){wantVoice=false;recording=false;return}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition,rec=new SR();recognition=rec;
 rec.lang=voiceLang;rec.interimResults=true;rec.continuous=!isAndroid();rec.maxAlternatives=1;
 vSession="";vInterim="";let gotAny=false;
 rec.onstart=()=>{recording=true;voiceUI(true);voiceMsg("Listening… tap the microphone when you finish.")};
 rec.onresult=e=>{
  gotAny=true;vSilent=0;let fin="",interim="";
  for(let i=0;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)fin+=(fin?" ":"")+t.trim();else interim+=t}
  vSession=fin;vInterim=interim;voicePaint()
 };
 rec.onerror=e=>{
  const err=e.error||"";
  if(err==="no-speech"){vSilent++;return}      // onend restarts us
  if(err==="aborted")return;
  if(err==="not-allowed"||err==="service-not-allowed")return stopVoice("The microphone is blocked. Tap the lock icon in the address bar, allow Microphone for this site, and try again.");
  if(err==="audio-capture")return stopVoice("No microphone was found, or another app is using it.");
  if(err==="network")return stopVoice("Voice needs an internet connection to your browser’s speech service (some browsers, like Brave, block it). You can type or use your keyboard’s microphone key.");
  if(err==="language-not-supported")return stopVoice("This language isn’t supported for voice here. Pick another language.");
  stopVoice("Voice input stopped ("+(err||"unknown")+"). You can type or use your keyboard’s microphone key.")
 };
 rec.onend=()=>{
  recording=false;
  // commit this session's text, then continue listening until the user taps stop
  vDone=[vDone,vSession||vInterim].filter(Boolean).join(" ");vSession="";vInterim="";voicePaint();
  if(!wantVoice){voiceUI(false);return}
  if(vSilent>=3){stopVoice("I didn’t hear anything. Tap the microphone and try again.");return}
  vTimer=setTimeout(launchVoice,gotAny?150:400)
 };
 try{rec.start()}catch{stopVoice("Could not start voice input. Please type instead.")}
}
function startVoice(){
 if(wantVoice||recording){stopVoice("Voice input stopped. Review and edit the text above.");return}
 const problem=voiceProblem();if(problem){voiceMsg(problem);return}
 wantVoice=true;vSilent=0;vBase=($("storyInput")||{value:""}).value.trim();vDone="";vSession="";vInterim="";
 voiceMsg("Starting the microphone… allow access if your browser asks.");
 launchVoice();
 vStop=setTimeout(()=>{if(wantVoice)stopVoice("Stopped after 5 minutes. Tap the microphone to continue.")},300000)
}
function setVoiceLang(v){voiceLang=v;try{localStorage.setItem("dp-voice-lang",v)}catch{}if(wantVoice){const keep=voiceText();try{recognition&&(recognition.onend=null,recognition.stop())}catch{}recognition=null;vBase=keep;vDone="";launchVoice()}}

// Add a language picker next to the mic and surface problems up front.
const _storyHomeVoice=storyHome;
storyHome=function(){
 wantVoice=false;_storyHomeVoice();
 const acts=document.querySelector(".story-actions"),mic=$("micButton");
 if(acts&&mic&&!$("voiceLang")){
  const s=document.createElement("select");s.id="voiceLang";s.className="voice-lang";s.setAttribute("aria-label","Voice language");
  s.innerHTML='<option value="en-IN">English (India)</option><option value="hi-IN">हिन्दी</option><option value="en-US">English (US)</option>';
  s.value=voiceLang;s.onchange=()=>setVoiceLang(s.value);mic.after(s)
 }
 const prob=voiceProblem();if(prob&&$("voiceStatus"))voiceMsg(prob.split(". ")[0]+".")
};
if(page==="home")storyHome();
