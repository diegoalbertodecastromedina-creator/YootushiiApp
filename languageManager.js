(function(){
  "use strict";
  const supported=["es","en","guc"];
  const catalogs={};
  let current="es";
  const listeners=new Set();
  function readPath(object,path){
    return path.split(".").reduce((value,key)=>value&&Object.prototype.hasOwnProperty.call(value,key)?value[key]:undefined,object);
  }
  async function load(code){
    if(catalogs[code])return catalogs[code];
    const response=await fetch("locales/"+code+".json",{cache:"no-cache"});
    if(!response.ok)throw new Error("No se pudo cargar el idioma "+code);
    catalogs[code]=await response.json();
    return catalogs[code];
  }
  function translate(path){
    const selected=readPath(catalogs[current]||{},path);
    if(typeof selected==="string"&&selected.trim())return selected;
    const fallback=readPath(catalogs.es||{},path);
    return typeof fallback==="string"?fallback:path;
  }
  function apply(root=document){
    root.querySelectorAll("[data-i18n]").forEach(node=>{node.textContent=translate(node.dataset.i18n);});
    root.querySelectorAll("[data-i18n-placeholder]").forEach(node=>{node.setAttribute("placeholder",translate(node.dataset.i18nPlaceholder));});
    root.querySelectorAll("[data-i18n-title]").forEach(node=>{node.setAttribute("title",translate(node.dataset.i18nTitle));});
    root.querySelectorAll("[data-i18n-aria]").forEach(node=>{node.setAttribute("aria-label",translate(node.dataset.i18nAria));});
    document.documentElement.lang=current==="guc"?"guc":current;
  }
  async function setLanguage(code){
    const next=supported.includes(code)?code:"es";
    try{await load(next);}catch(error){console.warn("[Yootushii idioma]",error);next==="es"?null:await load("es");}
    current=next;
    try{localStorage.setItem("yootushii.language",current);}catch(_){}
    apply();
    listeners.forEach(callback=>{try{callback(current);}catch(error){console.error(error);}});
    return current;
  }
  async function init(){
    await Promise.all([load("es"),load("en"),load("guc").catch(error=>{console.warn("[Yootushii idioma Wayuunaiki]",error);catalogs.guc={};})]);
    let saved="es";
    try{saved=localStorage.getItem("yootushii.language")||"es";}catch(_){}
    await setLanguage(saved);
  }
  window.YootushiiI18n={t:translate,setLanguage,getLanguage:()=>current,getLanguages:()=>[{code:"es",label:"Español"},{code:"en",label:"English"},{code:"guc",label:"Wayuunaiki"}],subscribe:callback=>{listeners.add(callback);return()=>listeners.delete(callback);},apply};
  init().catch(error=>console.error("[Yootushii idioma]",error));
})(); 
