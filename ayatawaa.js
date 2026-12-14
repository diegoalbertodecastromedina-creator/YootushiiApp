(() => {
  "use strict";
  const root=document.getElementById("ayatawaaScreen"); if(!root)return;
  const patterns=[
    ["Paralo'uyaa","Que está uno encima del otro","Simboliza la unión, el equilibrio y la continuidad de los lazos familiares."],
    ["Jalianaa","La madre de los kanasü","El tejido base más sencillo y fundamental del arte textil wayuu."],
    ["Jime'uyaa","Ojo de pescado","Referencia aportada al mar y la pesca artesanal."],
    ["Kalepsü","Gancho de madera","Inspirado en el garabato usado para colgar mochilas y objetos en la enramada."],
    ["Molokonoutayaa","Caparazón del morrocoy","Referencia aportada a la fortaleza, la paciencia y la protección en el territorio."]
  ];
  const words=[
    ["Anasü watta'a","Buenos días","Saludos"],["Anasü aliika","Buenas tardes","Saludos"],["Anasü ai","Buenas noches","Saludos"],["Jamaya pia","¿Cómo estás? / saludo (variante por revisar)","Saludos"],["Jamaya pia?","¿Cómo estás?","Saludos"],["Anasü ma'in, taya'a","Estoy muy bien","Saludos"],["Anasü waya","Estamos bien","Saludos"],["Antüshi taya","Ya llegué (hombre)","Saludos"],["Antüsü taya","Ya llegué (mujer)","Saludos"],["Analu'u","Gracias","Saludos"],
    ["O'unaa","Ir / entrar","Mensajería"],["Aashajawaa","Conversar / hablar","Mensajería"],["Pütchi","Palabra / mensaje / consejo","Mensajería"],["Pütchipü'ü","Palabrero (mediador tradicional)","Cultura"],["Sütoo","En línea / presente","Mensajería"],["Nnojo","No","Mensajería"],["Aa","Sí","Mensajería"],
    ["Wayuu","Persona wayuu","Familia"],["Alijuna","Persona no wayuu / criollo","Familia"],["Tashii","Mi padre","Familia"],["Teii","Mi madre","Familia"],["Talaüla","Mi tío materno (autoridad familiar)","Familia"],["Tawala","Mi hermano / mi hermana","Familia"],["Tepichikana","Los niños","Familia"],["Majayut","Señorita / joven wayuu","Familia"],["Laülaa","Mayor / anciano sabio","Familia"],["E'irukuu","Clan / linaje materno","Familia"],
    ["Woumain","Nuestra tierra / territorio guajiro","Territorio"],["Mma","Tierra","Territorio"],["Wüin","Agua","Naturaleza"],["Ka'i","Sol / día","Naturaleza"],["Kashi","Luna / mes","Naturaleza"],["Juya","Lluvia / año","Naturaleza"],["Joutai","Viento / brisa","Naturaleza"],["Palaa","Mar","Naturaleza"],["Uuchi","Cerro / montaña","Territorio"],["Ipaa","Piedra","Naturaleza"],["Yosu","Cardón / cactus","Naturaleza"],
    ["Kanasü","Tejido geométrico tradicional","Artesanía"],["Susu","Mochila wayuu","Artesanía"],["Süi","Chinchorro / hamaca","Artesanía"],["She'in","Manta wayuu","Artesanía"],["Wale'kerü","Araña tejedora","Cultura"],["Yonna","Danza tradicional wayuu","Cultura"],["Kasha","Tambor tradicional wayuu","Cultura"],["Piichi","Casa / enramada","Territorio"]
  ];
  const patternList=document.getElementById("ayatawaaKanasuList"),list=document.getElementById("ayatawaaGlossaryList"),query=document.getElementById("ayatawaaSearch"),count=document.getElementById("ayatawaaResultCount"),filters=document.getElementById("ayatawaaCategoryFilters");
  let category="all";
  const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  patterns.forEach(([name,meaning,description])=>{const card=make("article","yoo-kanasu-card");card.append(make("h3","",name),make("strong","",meaning),make("p","",description),make("span","yoo-content-status","Pendiente de validación comunitaria"));patternList.append(card);});
  function render(){const q=(query?.value||"").trim().toLocaleLowerCase();const found=words.filter(([w,m,c])=>(category==="all"||category===c)&&(w+" "+m+" "+c).toLocaleLowerCase().includes(q));list.replaceChildren();found.forEach(([w,m,c])=>{const row=make("article","yoo-glossary-entry"),copy=make("div","");copy.append(make("strong","",w),make("span","",m));row.append(copy,make("small","",c));list.append(row);});if(count)count.textContent=found.length+" expresiones";if(!found.length)list.append(make("p","yoo-ayatawaa-footnote","No encontramos coincidencias. Prueba otra palabra o categoría."));}
  query?.addEventListener("input",render);
  filters?.addEventListener("click",event=>{const button=event.target.closest("button[data-category]");if(!button)return;category=button.dataset.category;filters.querySelectorAll("button[data-category]").forEach(item=>item.classList.toggle("active",item===button));render();});
  render();
})();
