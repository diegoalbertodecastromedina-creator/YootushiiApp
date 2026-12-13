import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const appUrl = "https://diegoalbertodecastromedina-creator.github.io/YootushiiApp/";
const config = window.YootushiiSupabaseConfig;
const adapterFactory = window.YootushiiAuthAdapter;
const phoneFactory = window.YootushiiPhoneAuth;
const $ = id => document.getElementById(id);
const notice = $("notice");
const i18n = window.YootushiiI18n;
const tr = key => i18n?.t(key) || key;
function applyAuthLanguage(){ i18n?.apply(document); $("authLanguage").value=i18n?.getLanguage()||"es"; }
const formIds = ["login","signup","reset","update","phoneLogin","phoneSignup","otpVerify"];
let currentMode = "phoneLogin";
let auth = null;
let phoneAuth = null;
let pendingPhone = "";
let pendingKind = "login";
function inform(text,error=false){notice.textContent=text;notice.classList.toggle("error",error);notice.classList.add("show");}
function clearNotice(){notice.textContent="";notice.classList.remove("show","error");}
function setMode(mode){
 currentMode=mode;clearNotice();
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
function sessionChanged(session,event){
 if(event==="PASSWORD_RECOVERY"){setMode("update");return;}
 if(session?.user){window.location.replace("chat.html");}
}
function friendly(error){
 const msg=String(error?.message||"No se pudo completar la solicitud.");
 if(/invalid login credentials/i.test(msg))return "Correo o contraseña incorrectos.";
 if(/user already registered/i.test(msg))return "Ese correo ya tiene una cuenta. Inicia sesión.";
 if(/rate limit/i.test(msg))return "Se alcanzó el límite temporal de intentos. Espera un momento.";
 if(/sms|phone provider|provider.*disabled|not configured/i.test(msg))return "La verificación SMS no está disponible todavía. Puedes entrar con correo o contraseña mientras se habilita el proveedor de mensajes.";
 return msg;
}
async function run(fn){clearNotice();try{await fn();}catch(error){inform(friendly(error),true);}}
$("login").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.signIn($("email").value,$("password").value);inform("Sesión iniciada correctamente.");});});
$("signup").addEventListener("submit",e=>{e.preventDefault();run(async()=>{const result=await auth.signUp({fullName:$("fullName").value,email:$("newEmail").value,password:$("newPassword").value,handle:$("handle").value,emailRedirectTo:appUrl});if(!result.session)inform("Cuenta creada. Revisa tu correo para confirmar el registro y vuelve a YootushiiApp.");else inform("¡Tu cuenta está lista!");});});
$("reset").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.requestPasswordReset($("resetEmail").value,appUrl);inform("Si el correo corresponde a una cuenta, recibirás instrucciones para recuperar el acceso.");});});
$("update").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.updatePassword($("updatedPassword").value);history.replaceState({},document.title,appUrl);setMode("login");inform("Contraseña actualizada. Ya puedes iniciar sesión.");});});
$("phoneLogin").addEventListener("submit",e=>{e.preventDefault();run(async()=>{const result=await phoneAuth.requestLoginCode($("phone").value);pendingPhone=result.phone;pendingKind="login";setMode("otpVerify");inform("Código solicitado. Revisa tus mensajes SMS.");});});
$("phoneSignup").addEventListener("submit",e=>{e.preventDefault();run(async()=>{const result=await phoneAuth.requestSignupCode({phone:$("signupPhone").value,fullName:$("phoneFullName").value,handle:$("phoneHandle").value});pendingPhone=result.phone;pendingKind="signup";setMode("otpVerify");inform("Registro iniciado. Revisa tus mensajes SMS para confirmar el número.");});});
$("otpVerify").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await phoneAuth.verifyCode(pendingPhone,$("otpCode").value);inform("Número verificado. Abriendo tu comunidad…");});});
$("resendCode").addEventListener("click",()=>run(async()=>{if(!pendingPhone)throw new Error("Primero solicita un código.");await phoneAuth.requestLoginCode(pendingPhone);inform("Solicitamos otro código. Revisa tus mensajes SMS.");}));
$("mode").addEventListener("click",()=>setMode(currentMode==="signup"||currentMode==="phoneSignup"?"phoneLogin":currentMode==="login"?"signup":"phoneSignup"));
$("forgot").addEventListener("click",()=>setMode("reset"));
$("phoneMode").addEventListener("click",()=>setMode("phoneLogin"));
$("emailMode").addEventListener("click",()=>setMode("login"));
$("logout").addEventListener("click",()=>run(async()=>{await auth.signOut();$("logout").hidden=true;setMode("phoneLogin");inform("Sesión cerrada correctamente.");}));
async function boot(){
 if(!config?.url||!config?.publishableKey||!adapterFactory?.create||!phoneFactory?.create)throw new Error("Falta la configuración pública o los adaptadores de acceso.");
 const supabase=createClient(config.url,config.publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true,flowType:"pkce"}});
 auth=adapterFactory.create({supabase,onSessionChange:sessionChanged,onError:()=>{}});
 phoneAuth=phoneFactory.create({supabase,onSessionChange:sessionChanged,onError:()=>{}});
 await auth.init();
 await phoneAuth.init();
}
setMode("phoneLogin");
$("authLanguage").addEventListener("change",event=>i18n?.setLanguage(event.target.value));
i18n?.subscribe(()=>{const mode=currentMode;applyAuthLanguage();setMode(mode);});
boot().catch(error=>inform(friendly(error),true));
