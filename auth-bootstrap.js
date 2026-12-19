import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const appUrl = "https://diegoalbertodecastromedina-creator.github.io/YootushiiApp/";
const config = window.YootushiiSupabaseConfig;
const adapterFactory = window.YootushiiAuthAdapter;
const phoneFactory = window.YootushiiPhoneAuth;
const $ = id => document.getElementById(id);
const notice = $("notice");
const i18n = window.YootushiiI18n;
const tr = key => i18n?.t(key) || key;
function applyAuthLanguage(){ i18n?.apply(document); $("authLanguage").value=i18n?.getLanguage()||"es"; const n=$("wayuuNotice"); if(n)n.hidden=(i18n?.getLanguage()||"es")!=="guc"; }
const formIds = ["login","signup","reset","update","phoneLogin","phoneSignup","otpVerify"];
let currentMode = "phoneLogin";
let sessionScreenActive = false;
let auth = null;
let phoneAuth = null;
let pendingPhone = "";
let pendingKind = "login";
function inform(text,error=false){notice.textContent=text;notice.classList.toggle("error",error);notice.classList.add("show");}
function clearNotice(){notice.textContent="";notice.classList.remove("show","error");}
function setMode(mode){
 sessionScreenActive=false;
 currentMode=mode;clearNotice();
 $("continueToChat").hidden=true;
 $("logout").hidden=true;
 formIds.forEach(id=>$(id).hidden=id!==mode);
 const titles={login:tr("auth.modes.login.title"),signup:tr("auth.modes.signup.title"),reset:tr("auth.modes.reset.title"),update:tr("auth.modes.update.title"),phoneLogin:tr("auth.modes.phoneLogin.title"),phoneSignup:tr("auth.modes.phoneSignup.title"),otpVerify:tr("auth.modes.otpVerify.title")};
 const intros={login:tr("auth.modes.login.intro"),signup:tr("auth.modes.signup.intro"),reset:tr("auth.modes.reset.intro"),update:tr("auth.modes.update.intro"),phoneLogin:tr("auth.modes.phoneLogin.intro"),phoneSignup:tr("auth.modes.phoneSignup.intro"),otpVerify:tr("auth.modes.otpVerify.intro")+" "+pendingPhone+"."};
 $("title").textContent=titles[mode];
 $("intro").textContent=intros[mode];
 $("mode").hidden=mode==="reset"||mode==="update"||mode==="otpVerify";
 $("forgot").hidden=mode!=="login";
 $("mode").textContent=mode==="signup"||mode==="phoneSignup"?tr("auth.have_account"):tr("auth.create_account_link");
 $("phoneMode").hidden=!(mode==="login"||mode==="signup");
 $("emailMode").hidden=!(mode==="phoneLogin"||mode==="phoneSignup");
 applyAuthLanguage();
}
function renderSessionScreen(){
 formIds.forEach(id=>$(id).hidden=true);
 $("phoneMode").hidden=true;$("emailMode").hidden=true;
 $("mode").hidden=true;$("forgot").hidden=true;
 $("title").textContent=tr("auth.session.title");
 $("intro").textContent=tr("auth.session.intro");
 $("continueToChat").textContent=tr("auth.session.continue");
 $("logout").textContent=tr("auth.session.logout");
 $("continueToChat").hidden=false;$("logout").hidden=false;
 inform(tr("auth.session.device_open"));
 applyAuthLanguage();
}
function sessionChanged(session,event){
 if(event==="PASSWORD_RECOVERY"){sessionScreenActive=false;setMode("update");return;}
 if(session?.user){
  if(event==="INITIAL_SESSION"){
   sessionScreenActive=true;
   renderSessionScreen();
   return;
  }
  window.location.replace("chat.html");
 }else if(event==="SIGNED_OUT" && sessionScreenActive){
  sessionScreenActive=false;
  setMode("phoneLogin");
 }
}
function friendly(error){
 const msg=String(error?.message||tr("auth.messages.generic_error"));
 if(/invalid login credentials/i.test(msg))return tr("auth.messages.invalid_credentials");
 if(/user already registered/i.test(msg))return tr("auth.messages.already_registered");
 if(/rate limit/i.test(msg))return tr("auth.messages.rate_limit");
 if(/signups? not allowed for otp|signup.*disabled|new users.*disabled/i.test(msg))return "El registro de cuentas nuevas por SMS está desactivado en el servicio de autenticación. Para crear tu cuenta ahora, cambia a «Entrar con correo» y selecciona «Crear cuenta». El acceso por SMS queda disponible para cuentas ya registradas.";
 if(/sms|phone provider|provider.*disabled|not configured/i.test(msg))return tr("auth.messages.sms_unavailable");
 return msg;
}
async function run(fn){clearNotice();try{await fn();}catch(error){inform(friendly(error),true);}}
$("login").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.signIn($("email").value,$("password").value);inform(tr("auth.messages.session_started"));});});
$("signup").addEventListener("submit",e=>{e.preventDefault();run(async()=>{const result=await auth.signUp({fullName:$("fullName").value,email:$("newEmail").value,password:$("newPassword").value,handle:$("handle").value,emailRedirectTo:appUrl});if(!result.session)inform(tr("auth.messages.account_created"));else inform(tr("auth.messages.account_ready"));});});
$("reset").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.requestPasswordReset($("resetEmail").value,appUrl);inform(tr("auth.messages.reset_sent"));});});
$("update").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.updatePassword($("updatedPassword").value);history.replaceState({},document.title,appUrl);setMode("login");inform(tr("auth.messages.password_updated"));});});
$("phoneLogin").addEventListener("submit",e=>{e.preventDefault();run(async()=>{const result=await phoneAuth.requestLoginCode($("phone").value);pendingPhone=result.phone;pendingKind="login";setMode("otpVerify");inform(tr("auth.messages.phone_code_requested"));});});
$("phoneSignup").addEventListener("submit",e=>{e.preventDefault();run(async()=>{const result=await phoneAuth.requestSignupCode({phone:$("signupPhone").value,fullName:$("phoneFullName").value,handle:$("phoneHandle").value});pendingPhone=result.phone;pendingKind="signup";setMode("otpVerify");inform(tr("auth.messages.phone_signup_started"));});});
$("otpVerify").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await phoneAuth.verifyCode(pendingPhone,$("otpCode").value);inform(tr("auth.messages.phone_verified"));});});
$("resendCode").addEventListener("click",()=>run(async()=>{if(!pendingPhone)throw new Error(tr("auth.messages.request_code_first"));await phoneAuth.requestLoginCode(pendingPhone);inform(tr("auth.messages.code_resent"));}));
$("mode").addEventListener("click",()=>setMode(currentMode==="signup"||currentMode==="phoneSignup"?"phoneLogin":currentMode==="login"?"signup":"phoneSignup"));
$("forgot").addEventListener("click",()=>setMode("reset"));
$("phoneMode").addEventListener("click",()=>setMode("phoneLogin"));
$("emailMode").addEventListener("click",()=>setMode("login"));
$("continueToChat").addEventListener("click",()=>{window.location.href="chat.html";});
$("logout").addEventListener("click",()=>run(async()=>{await auth.signOut();$("logout").hidden=true;$("continueToChat").hidden=true;setMode("phoneLogin");inform(tr("auth.messages.session_closed"));}));
async function boot(){
 await i18n?.ready;
 if(!config?.url||!config?.publishableKey||!adapterFactory?.create||!phoneFactory?.create)throw new Error("Falta la configuración pública o los adaptadores de acceso.");
 const supabase=createClient(config.url,config.publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true,flowType:"pkce"}});
 auth=adapterFactory.create({supabase,onSessionChange:sessionChanged,onError:()=>{}});
 phoneAuth=phoneFactory.create({supabase,onSessionChange:sessionChanged,onError:()=>{}});
 await auth.init();
 await phoneAuth.init();
}
setMode("phoneLogin");
$("authLanguage").addEventListener("change",event=>i18n?.setLanguage(event.target.value));
i18n?.subscribe(()=>{applyAuthLanguage();if(sessionScreenActive){renderSessionScreen();}else{const mode=currentMode;setMode(mode);}});
boot().catch(error=>inform(friendly(error),true));
