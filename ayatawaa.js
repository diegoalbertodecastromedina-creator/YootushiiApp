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
  const motifs=[
    '<path d="M0 18 18 0l18 18-18 18Z M36 18 54 0l18 18-18 18Z M72 18 90 0l18 18-18 18Z M0 54 18 36l18 18-18 18Z M36 54 54 36l18 18-18 18Z M72 54 90 36l18 18-18 18Z" fill="none" stroke="#E7BD79" stroke-width="3"/>',
    '<path d="M0 12h108M0 36h108M0 60h108" stroke="#E7BD79" stroke-width="3"/><path d="M18 0v72M54 0v72M90 0v72" stroke="#D96B4C" stroke-width="4"/><path d="M0 24h108M0 48h108" stroke="#3C91A4" stroke-width="3"/>',
    '<circle cx="18" cy="18" r="12" fill="none" stroke="#E7BD79" stroke-width="3"/><circle cx="54" cy="18" r="12" fill="none" stroke="#D96B4C" stroke-width="3"/><circle cx="90" cy="18" r="12" fill="none" stroke="#3C91A4" stroke-width="3"/><circle cx="18" cy="54" r="12" fill="none" stroke="#3C91A4" stroke-width="3"/><circle cx="54" cy="54" r="12" fill="none" stroke="#E7BD79" stroke-width="3"/><circle cx="90" cy="54" r="12" fill="none" stroke="#D96B4C" stroke-width="3"/>',
    '<path d="M0 0 36 36 0 72M36 0 72 36 36 72M72 0 108 36 72 72" fill="none" stroke="#E7BD79" stroke-width="4"/><path d="M18 0 54 36 18 72M54 0 90 36 54 72" fill="none" stroke="#D96B4C" stroke-width="3"/>',
    '<path d="M0 36Q18 0 36 36T72 36T108 36M0 54Q18 18 36 54T72 54T108 54" fill="none" stroke="#E7BD79" stroke-width="4"/><path d="M0 18Q18 -18 36 18T72 18T108 18" fill="none" stroke="#3C91A4" stroke-width="3"/>'
  ];
  patterns.forEach(([name,meaning,description],index)=>{
    const card=make("article","yoo-kanasu-card");
    const art=make("div","yoo-kanasu-art");
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 72"><rect width="108" height="72" rx="8" fill="#102D45"/>'+motifs[index%motifs.length]+'</svg>';
    const image=make("img","yoo-kanasu-image");image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);image.alt="Ilustración geométrica de referencia para memoria textil";image.loading="lazy";art.append(image);
    card.append(art,make("h3","",name),make("strong","",meaning),make("p","",description),make("span","yoo-content-status","Ilustración de referencia · Validación comunitaria pendiente"));
    patternList.append(card);
  });
  function render(){const q=(query?.value||"").trim().toLocaleLowerCase();const found=words.filter(([w,m,c])=>(category==="all"||category===c)&&(w+" "+m+" "+c).toLocaleLowerCase().includes(q));list.replaceChildren();found.forEach(([w,m,c])=>{const row=make("article","yoo-glossary-entry"),copy=make("div","");copy.append(make("strong","",w),make("span","",m));row.append(copy,make("small","",c));list.append(row);});if(count)count.textContent=found.length+" expresiones";if(!found.length)list.append(make("p","yoo-ayatawaa-footnote","No encontramos coincidencias. Prueba otra palabra o categoría."));}
  query?.addEventListener("input",render);
  filters?.addEventListener("click",event=>{const button=event.target.closest("button[data-category]");if(!button)return;category=button.dataset.category;filters.querySelectorAll("button[data-category]").forEach(item=>item.classList.toggle("active",item===button));render();});
  render();
})();
