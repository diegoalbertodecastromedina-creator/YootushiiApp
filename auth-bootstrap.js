import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const appUrl = "https://diegoalbertodecastromedina-creator.github.io/YootushiiApp/";
const config = window.YootushiiSupabaseConfig;
const adapterFactory = window.YootushiiAuthAdapter;
const $ = id => document.getElementById(id);
const notice = $("notice");
const formIds = ["login","signup","reset","update"];
let currentMode = "login";
let auth = null;
function inform(text,error=false){notice.textContent=text;notice.classList.toggle("error",error);notice.classList.add("show");}
function clearNotice(){notice.textContent="";notice.classList.remove("show","error");}
function setMode(mode){
 currentMode=mode;clearNotice();
 const active={login:"login",signup:"signup",reset:"reset",update:"update"}[mode];
 formIds.forEach(id=>$(id).hidden=id!==active);
 $("title").textContent={login:"Entra a tu comunidad",signup:"Crea tu cuenta",reset:"Recupera tu acceso",update:"Elige una nueva contraseña"}[mode];
 $("intro").textContent={login:"Inicia sesión con tu cuenta. Si ya usas VANLUC, conservas tu misma identidad de Supabase.",signup:"Regístrate con un identificador único para que otras personas puedan encontrarte.",reset:"Te enviaremos instrucciones al correo de tu cuenta.",update:"Define una contraseña nueva para recuperar tu acceso."}[mode];
 $("mode").hidden=mode==="reset"||mode==="update";
 $("forgot").hidden=mode!=="login";
 $("mode").textContent=mode==="signup"?"Ya tengo cuenta":"Crear cuenta";
}
function sessionChanged(session,event){
 if(event==="PASSWORD_RECOVERY"){setMode("update");return;}
 if(session?.user){window.location.replace("chat.html");return;}
 if(false){$("title").textContent="¡Bienvenido a YootushiiApp!";$("intro").textContent="Tu sesión está activa con la identidad compartida de Supabase.";$("logout").hidden=false;formIds.forEach(id=>$(id).hidden=true);$("mode").hidden=true;$("forgot").hidden=true;inform("Sesión iniciada: "+(session.user.email||"cuenta activa"));return;}
}
function friendly(error){
 const msg=String(error?.message||"No se pudo completar la solicitud.");
 if(/invalid login credentials/i.test(msg))return "Correo o contraseña incorrectos.";
 if(/user already registered/i.test(msg))return "Ese correo ya tiene una cuenta. Inicia sesión.";
 if(/rate limit/i.test(msg))return "Se alcanzó el límite temporal de intentos. Espera un momento.";
 return msg;
}
async function run(fn){clearNotice();try{await fn();}catch(error){inform(friendly(error),true);}}
$("login").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.signIn($("email").value,$("password").value);inform("Sesión iniciada correctamente.");});});
$("signup").addEventListener("submit",e=>{e.preventDefault();run(async()=>{const result=await auth.signUp({fullName:$("fullName").value,email:$("newEmail").value,password:$("newPassword").value,handle:$("handle").value,emailRedirectTo:appUrl});if(!result.session)inform("Cuenta creada. Revisa tu correo para confirmar el registro y vuelve a YootushiiApp.");else inform("¡Tu cuenta está lista!");});});
$("reset").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.requestPasswordReset($("resetEmail").value,appUrl);inform("Si el correo corresponde a una cuenta, recibirás instrucciones para recuperar el acceso.");});});
$("update").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await auth.updatePassword($("updatedPassword").value);history.replaceState({},document.title,appUrl);setMode("login");inform("Contraseña actualizada. Ya puedes iniciar sesión.");});});
$("mode").addEventListener("click",()=>setMode(currentMode==="signup"?"login":"signup"));
$("forgot").addEventListener("click",()=>setMode("reset"));
$("logout").addEventListener("click",()=>run(async()=>{await auth.signOut();$("logout").hidden=true;setMode("login");inform("Sesión cerrada correctamente.");}));
async function boot(){
 if(!config?.url||!config?.publishableKey||!adapterFactory?.create)throw new Error("Falta la configuración pública de Supabase.");
 const supabase=createClient(config.url,config.publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true,flowType:"pkce"}});
 auth=adapterFactory.create({supabase,onSessionChange:sessionChanged,onError:()=>{}});
 await auth.init();
}
setMode("login");
boot().catch(error=>inform(friendly(error),true));
