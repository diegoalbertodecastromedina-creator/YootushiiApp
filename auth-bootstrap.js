import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const appUrl = "https://diegoalbertodecastromedina-creator.github.io/YootushiiApp/";
const config = window.YootushiiSupabaseConfig;
const adapterFactory = window.YootushiiAuthAdapter;
const $ = id => document.getElementById(id);
const notice = $("notice");
const i18n = window.YootushiiI18n;
const tr = key => i18n?.t(key) || key;
let currentMode = "login";
let sessionScreenActive = false;
let auth = null;
let supabase = null;

function inform(message,error=false){notice.textContent=message;notice.classList.toggle("error",error);notice.classList.add("show");}
function clearNotice(){notice.textContent="";notice.classList.remove("show","error");}
function applyAuthLanguage(){i18n?.apply(document);const select=$("authLanguage");if(select)select.value=i18n?.getLanguage()||"es";}
function setMode(mode){
 sessionScreenActive=false;currentMode=mode;clearNotice();
 ["phoneLogin","phoneSignup","login","signup","reset","update"].forEach(id=>{const el=$(id);if(el)el.hidden=true;});
 $("continueToChat").hidden=true;$("logout").hidden=true;
 if(mode==="login"||mode==="signup"||mode==="reset"||mode==="update")$(mode).hidden=false;
 $("title").textContent=mode==="signup"?"Crear tu cuenta":mode==="reset"?"Recuperar contraseña":mode==="update"?"Crear una nueva contraseña":"Entra a tu comunidad";
 $("intro").textContent=mode==="signup"?"Regístrate con tu correo y crea una contraseña.":mode==="reset"?"Te enviaremos un enlace para recuperar el acceso.":mode==="update"?"Elige una contraseña nueva para tu cuenta.":"Inicia sesión con tu correo y contraseña para conversar con tu comunidad.";
 $("mode").hidden=mode==="reset"||mode==="update";
 $("forgot").hidden=mode!=="login";
 $("mode").textContent=mode==="signup"?"Ya tengo una cuenta":"Crear cuenta";
 applyAuthLanguage();
}
function renderSessionScreen(){
 ["phoneLogin","phoneSignup","login","signup","reset","update"].forEach(id=>{const el=$(id);if(el)el.hidden=true;});
 ["mode","forgot"].forEach(id=>$(id).hidden=true);
 $("title").textContent=tr("auth.session.title");$("intro").textContent=tr("auth.session.intro");
 $("continueToChat").textContent=tr("auth.session.continue");$("logout").textContent=tr("auth.session.logout");
 $("continueToChat").hidden=false;$("logout").hidden=false;
 inform(tr("auth.session.device_open"));applyAuthLanguage();
}
function sessionChanged(session,event){
 if(event==="PASSWORD_RECOVERY"){setMode("update");inform("Enlace de recuperación válido. Define tu nueva contraseña.");return;}
 if(session?.user){
  if(event==="INITIAL_SESSION"){sessionScreenActive=true;renderSessionScreen();return;}
  window.location.replace("chat.html");
 }else if(event==="SIGNED_OUT"&&sessionScreenActive){sessionScreenActive=false;setMode("login");}
}
function friendly(error){
 const msg=String(error?.message||"No se pudo completar el acceso.");
 if(/invalid login credentials/i.test(msg))return "El correo o la contraseña no coinciden.";
 if(/user already registered|already been registered/i.test(msg))return "Ese correo ya tiene una cuenta. Inicia sesión.";
 if(/password.*(least|characters)|weak password/i.test(msg))return "Usa una contraseña de al menos 8 caracteres.";
 if(/email.*disabled|signup.*disabled/i.test(msg))return "El registro por correo está desactivado en Supabase.";
 if(/email not confirmed/i.test(msg))return "Confirma tu correo desde el enlace que te enviamos y luego inicia sesión.";
 if(/duplicate key|unique constraint/i.test(msg))return "Ese nombre de usuario ya está ocupado. Prueba con otro.";
 return msg;
}
async function run(fn){clearNotice();try{await fn();}catch(error){inform(friendly(error),true);}}
$("login").addEventListener("submit",event=>{event.preventDefault();run(async()=>{
 const {data,error}=await supabase.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
 if(error)throw error;
 if(data.session)window.location.replace("chat.html");
});});
$("signup").addEventListener("submit",event=>{event.preventDefault();run(async()=>{
 const email=$("newEmail").value.trim().toLowerCase();
 const password=$("newPassword").value;
 const fullName=$("fullName").value.trim();
 const username=$("handle").value.trim().replace(/^@/,"").toLowerCase();
 if(!/^[a-z0-9_]{3,20}$/.test(username))throw new Error("El nombre de usuario debe tener entre 3 y 20 caracteres: letras, números o guion bajo.");
 const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:appUrl+"chat.html",data:{full_name:fullName,yootushii_username:username}}});
 if(error)throw error;
 if(data.session){window.location.replace("chat.html");return;}
 inform("Cuenta creada. Revisa tu correo y confirma el enlace para activar el acceso.");
});});
$("reset").addEventListener("submit",event=>{event.preventDefault();run(async()=>{
 const {error}=await supabase.auth.resetPasswordForEmail($("resetEmail").value.trim(),{redirectTo:appUrl+"auth.html"});
 if(error)throw error;
 inform("Si el correo está registrado, recibirás un enlace para recuperar tu cuenta.");
});});
$("update").addEventListener("submit",event=>{event.preventDefault();run(async()=>{
 const password=$("updatedPassword").value;
 if(password.length<8)throw new Error("La contraseña debe tener al menos 8 caracteres.");
 const {error}=await supabase.auth.updateUser({password});
 if(error)throw error;
 inform("Contraseña actualizada. Ya puedes entrar a YootushiiApp.");
 setMode("login");
});});
$("mode").addEventListener("click",()=>setMode(currentMode==="signup"?"login":"signup"));
$("forgot").addEventListener("click",()=>{setMode("reset");});
$("continueToChat").addEventListener("click",()=>{window.location.href="chat.html";});
$("logout").addEventListener("click",()=>run(async()=>{await auth.signOut();setMode("login");inform("Sesión cerrada.");}));
async function boot(){
 await i18n?.ready;
 if(!config?.url||!config?.publishableKey||!adapterFactory?.create)throw new Error("Falta la configuración pública o el adaptador de acceso.");
 supabase=createClient(config.url,config.publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
 auth=adapterFactory.create({supabase,onSessionChange:sessionChanged,onError:()=>{}});
 await auth.init();
}
setMode("login");
$("authLanguage").addEventListener("change",event=>i18n?.setLanguage(event.target.value));
i18n?.subscribe(()=>{if(sessionScreenActive){renderSessionScreen();}else{applyAuthLanguage();}});
boot().catch(error=>inform(friendly(error),true));
