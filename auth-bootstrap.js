import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const appUrl = "https://diegoalbertodecastromedina-creator.github.io/YootushiiApp/";
const config = window.YootushiiSupabaseConfig;
const adapterFactory = window.YootushiiAuthAdapter;
const $ = id => document.getElementById(id);
const notice = $("notice");
const i18n = window.YootushiiI18n;
const tr = key => i18n?.t(key) || key;
function applyAuthLanguage(){ i18n?.apply(document); const select=$("authLanguage"); if(select)select.value=i18n?.getLanguage()||"es"; }
let currentMode = "phoneLogin";
let sessionScreenActive = false;
let auth = null;
function inform(message,error=false){notice.textContent=message;notice.classList.toggle("error",error);notice.classList.add("show");}
function clearNotice(){notice.textContent="";notice.classList.remove("show","error");}
function setMode(mode){
 sessionScreenActive=false;currentMode=mode;clearNotice();
 $("continueToChat").hidden=true;$("logout").hidden=true;
 $("phoneLogin").hidden=mode!=="phoneLogin";$("phoneSignup").hidden=mode!=="phoneSignup";
 ["login","signup","reset","update","otpVerify"].forEach(id=>{const el=$(id);if(el)el.hidden=true;});
 const titles={phoneLogin:"Entra a tu comunidad",phoneSignup:"Crea tu cuenta"};
 const intros={phoneLogin:"Usa tu número de celular y contraseña. No necesitas SMS ni correo electrónico.",phoneSignup:"Regístrate con tu número, nombre de usuario y contraseña. Tu número no será visible para otros."};
 $("title").textContent=titles[mode];$("intro").textContent=intros[mode];
 $("mode").hidden=false;$("forgot").hidden=true;
 $("mode").textContent=mode==="phoneSignup"?"Ya tengo una cuenta":"Crear cuenta";
 const phoneMode=$("phoneMode"),emailMode=$("emailMode");if(phoneMode)phoneMode.hidden=true;if(emailMode)emailMode.hidden=true;
 applyAuthLanguage();
}
function renderSessionScreen(){
 ["phoneLogin","phoneSignup","login","signup","reset","update","otpVerify"].forEach(id=>{const el=$(id);if(el)el.hidden=true;});
 ["phoneMode","emailMode","mode","forgot"].forEach(id=>{const el=$(id);if(el)el.hidden=true;});
 $("title").textContent=tr("auth.session.title");$("intro").textContent=tr("auth.session.intro");
 $("continueToChat").textContent=tr("auth.session.continue");$("logout").textContent=tr("auth.session.logout");
 $("continueToChat").hidden=false;$("logout").hidden=false;
 inform(tr("auth.session.device_open"));applyAuthLanguage();
}
function sessionChanged(session,event){
 if(event==="PASSWORD_RECOVERY"){setMode("phoneLogin");return;}
 if(session?.user){
  if(event==="INITIAL_SESSION"){sessionScreenActive=true;renderSessionScreen();return;}
  window.location.replace("chat.html");
 }else if(event==="SIGNED_OUT"&&sessionScreenActive){sessionScreenActive=false;setMode("phoneLogin");}
}
function friendly(error){
 const msg=String(error?.message||"No se pudo completar el acceso.");
 if(/invalid login credentials/i.test(msg))return "El número o la contraseña no coinciden.";
 if(/user already registered|phone.*already/i.test(msg))return "Ese número ya tiene una cuenta. Entra con tu contraseña.";
 if(/password.*(least|characters)|weak password/i.test(msg))return "Usa una contraseña de al menos 8 caracteres.";
 if(/phone provider|phone.*disabled|provider.*disabled/i.test(msg))return "Falta activar el proveedor Teléfono en Supabase. No hace falta configurar SMS.";
 if(/confirmation|confirm phone/i.test(msg))return "El proyecto está pidiendo confirmar el teléfono. Desactiva «Confirm phone» en Supabase para permitir el registro sin SMS.";
 if(/duplicate key|unique constraint/i.test(msg))return "Ese nombre de usuario ya está ocupado. Prueba con otro.";
 return msg;
}
async function run(fn){clearNotice();try{await fn();}catch(error){inform(friendly(error),true);}}
$("phoneLogin").addEventListener("submit",event=>{event.preventDefault();run(async()=>{await auth.signInPhone($("phone").value,$("phonePassword").value);inform("Sesión iniciada.");});});
$("phoneSignup").addEventListener("submit",event=>{event.preventDefault();run(async()=>{await auth.signUpPhone({phone:$("signupPhone").value,fullName:$("phoneFullName").value,username:$("phoneHandle").value,password:$("phoneSignupPassword").value});inform("Tu cuenta está lista. Bienvenido a YootushiiApp.");});});
$("mode").addEventListener("click",()=>setMode(currentMode==="phoneSignup"?"phoneLogin":"phoneSignup"));
$("continueToChat").addEventListener("click",()=>{window.location.href="chat.html";});
$("logout").addEventListener("click",()=>run(async()=>{await auth.signOut();$("logout").hidden=true;$("continueToChat").hidden=true;setMode("phoneLogin");inform("Sesión cerrada.");}));
async function boot(){
 await i18n?.ready;
 if(!config?.url||!config?.publishableKey||!adapterFactory?.create)throw new Error("Falta la configuración pública o el adaptador de acceso.");
 const supabase=createClient(config.url,config.publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
 auth=adapterFactory.create({supabase,onSessionChange:sessionChanged,onError:()=>{}});
 await auth.init();
}
setMode("phoneLogin");
$("authLanguage").addEventListener("change",event=>i18n?.setLanguage(event.target.value));
i18n?.subscribe(()=>{applyAuthLanguage();if(sessionScreenActive)renderSessionScreen();else setMode(currentMode);});
boot().catch(error=>inform(friendly(error),true));
