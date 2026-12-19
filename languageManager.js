(function () {
  "use strict";

  const supported = ["es", "en", "guc", "ar"];
  const scriptBase = document.currentScript && document.currentScript.src ? new URL(".", document.currentScript.src) : new URL("./", window.location.href);
  const catalogs = Object.create(null);
  const listeners = new Set();
  let current = "es";
  let observer = null;

  function readPath(object, path) {
    return String(path || "").split(".").reduce(function (value, key) {
      return value && Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined;
    }, object);
  }

  async function load(code) {
    if (catalogs[code]) return catalogs[code];
    const response = await fetch(new URL("locales/" + code + ".json", scriptBase).href, { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo cargar el idioma " + code);
    const catalog = await response.json();
    if (!catalog || typeof catalog !== "object") throw new Error("Catálogo de idioma inválido: " + code);
    catalogs[code] = catalog;
    return catalog;
  }

  function translate(path) {
    const selected = readPath(catalogs[current] || {}, path);
    if (typeof selected === "string" && selected.trim()) return selected;
    const fallback = readPath(catalogs.es || {}, path);
    return typeof fallback === "string" && fallback.trim() ? fallback : undefined;
  }

  function valueForNode(node, key, fallbackProperty) {
    const selected = readPath(catalogs[current] || {}, key);
    if (typeof selected === "string" && selected.trim()) return selected;
    const fallback = readPath(catalogs.es || {}, key);
    if (typeof fallback === "string" && fallback.trim()) return fallback;
    if (!node.dataset[fallbackProperty]) node.dataset[fallbackProperty] = node.textContent || "";
    return node.dataset[fallbackProperty];
  }

  function attributeForNode(node, key, attribute, fallbackProperty) {
    const selected = readPath(catalogs[current] || {}, key);
    if (typeof selected === "string" && selected.trim()) return selected;
    const fallback = readPath(catalogs.es || {}, key);
    if (typeof fallback === "string" && fallback.trim()) return fallback;
    if (!node.dataset[fallbackProperty]) node.dataset[fallbackProperty] = node.getAttribute(attribute) || "";
    return node.dataset[fallbackProperty];
  }

  function translateNode(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.matches("[data-i18n]")) node.textContent = valueForNode(node, node.dataset.i18n, "i18nFallback");
    if (node.matches("[data-i18n-placeholder]")) node.setAttribute("placeholder", attributeForNode(node, node.dataset.i18nPlaceholder, "placeholder", "i18nPlaceholderFallback"));
    if (node.matches("[data-i18n-title]")) node.setAttribute("title", attributeForNode(node, node.dataset.i18nTitle, "title", "i18nTitleFallback"));
    if (node.matches("[data-i18n-aria]")) node.setAttribute("aria-label", attributeForNode(node, node.dataset.i18nAria, "aria-label", "i18nAriaFallback"));
    if (node.matches("[data-i18n-value]")) node.value = valueForNode(node, node.dataset.i18nValue, "i18nValueFallback");
    if (node.matches("[data-i18n-alt]")) node.setAttribute("alt", attributeForNode(node, node.dataset.i18nAlt, "alt", "i18nAltFallback"));
  }

  function ensureLanguageOptions() {
    const labels = { es: "Español", en: "English", guc: "Dialecto Wayuunaiki", ar: "Árabe" };
    document.querySelectorAll("#authLanguage,#chatLanguage,#homeLanguage,#dictionaryLanguage").forEach(function (select) {
      supported.forEach(function (code) {
        let option = select.querySelector('option[value="' + code + '"]');
        if (!option) {
          option = document.createElement("option");
          option.value = code;
        }
        option.textContent = labels[code];
        select.appendChild(option);
      });
      if (!select.dataset.yooLanguageBound) {
        select.addEventListener("change", function () { setLanguage(select.value); });
        select.dataset.yooLanguageBound = "true";
      }
    });
  }

  function applyDirection() {
    const rtl = current === "ar";
    if (!document.getElementById("yootushii-rtl-styles")) {
      const style = document.createElement("style");
      style.id = "yootushii-rtl-styles";
      style.textContent = [
        "html[dir='rtl']{direction:rtl}",
        "html[dir='rtl'] body{text-align:right}",
        "html[dir='rtl'] input,html[dir='rtl'] textarea,html[dir='rtl'] select{direction:rtl;text-align:right}",
        "html[dir='rtl'] .nav,html[dir='rtl'] .nav-links,html[dir='rtl'] .yoo-top,html[dir='rtl'] .yoo-top-actions,html[dir='rtl'] .yoo-bottom-nav{direction:rtl}",
        "html[dir='rtl'] .hero,html[dir='rtl'] .feature-grid{direction:rtl}",
        "html[dir='rtl'] .chat-shell{direction:rtl}",
        "html[dir='rtl'] .chat-compose,html[dir='rtl'] .yoo-group-compose{direction:rtl}",
        "html[dir='rtl'] .chat-bubble{direction:rtl;text-align:right}",
        "html[dir='rtl'] .yoo-groups-heading,html[dir='rtl'] .yoo-groups-toolbar{direction:rtl}",
        "html[dir='rtl'] .brand,html[dir='rtl'] .field{direction:rtl;text-align:right}"
      ].join("");
      document.head.appendChild(style);
    }
    document.documentElement.lang = current;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
    document.body.classList.toggle("yoo-rtl", rtl);
    document.querySelectorAll(".yoo-top,.yoo-main,.yoo-bottom-nav,.card,.page,header,main,footer").forEach(function (element) {
      if (element.closest("svg")) return;
      element.dir = rtl ? "rtl" : "ltr";
    });
  }

  function countStrings(object) {
    if (!object || typeof object !== "object") return 0;
    return Object.values(object).reduce(function (total, value) {
      if (typeof value === "string") return total + (value.trim() ? 1 : 0);
      if (value && typeof value === "object" && !Array.isArray(value)) return total + countStrings(value);
      return total;
    }, 0);
  }

  function countTranslated(base, target) {
    if (!base || typeof base !== "object" || !target || typeof target !== "object") return 0;
    return Object.entries(base).reduce(function (total, entry) {
      const key = entry[0], baseValue = entry[1], translatedValue = target[key];
      if (typeof baseValue === "string") return total + (typeof translatedValue === "string" && translatedValue.trim() ? 1 : 0);
      if (baseValue && typeof baseValue === "object" && !Array.isArray(baseValue)) return total + countTranslated(baseValue, translatedValue);
      return total;
    }, 0);
  }

  function getCoverage(code) {
    const target = supported.includes(code) ? catalogs[code] : catalogs[current];
    const total = countStrings(catalogs.es);
    const translated = countTranslated(catalogs.es, target);
    return { code: supported.includes(code) ? code : current, translated: translated, total: total, percent: total ? Math.round(translated / total * 100) : 0 };
  }

  function updateWayuunaikiNotice() {
    const notice = document.getElementById("wayuuNotice");
    if (!notice) return;
    if (current !== "guc") { notice.hidden = true; return; }
    const coverage = getCoverage("guc");
    notice.hidden = false;
    notice.textContent = "Dialecto Wayuunaiki: " + coverage.translated + " de " + coverage.total + " textos base disponibles (" + coverage.percent + "%). Las expresiones del diccionario entregado se conservan literalmente; las claves sin una forma proporcionada se muestran en español.";
  }

  function apply(root) {
    const target = root && root.querySelectorAll ? root : document;
    if (target.nodeType === 1) translateNode(target);
    target.querySelectorAll("[data-i18n],[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria],[data-i18n-value],[data-i18n-alt]").forEach(translateNode);
    ensureLanguageOptions();
    applyDirection();
    updateWayuunaikiNotice();
    document.querySelectorAll("#authLanguage,#chatLanguage,#homeLanguage,#dictionaryLanguage").forEach(function (select) {
      if (select.value !== current) select.value = current;
    });
  }

  async function setLanguage(code) {
    let next = supported.includes(code) ? code : "es";
    try {
      await load(next);
    } catch (error) {
      console.warn("[Yootushii idioma]", error);
      next = "es";
      await load("es");
    }
    current = next;
    try {
      localStorage.setItem("yootushii.language", current);
      localStorage.setItem("yootushii.language.updatedAt", String(Date.now()));
    } catch (_) {}
    apply(document);
    listeners.forEach(function (callback) {
      try { callback(current); } catch (error) { console.error("[Yootushii idioma]", error); }
    });
    return current;
  }

  async function init() {
    await Promise.all([
      load("es"),
      load("en"),
      load("guc").catch(function (error) {
        console.warn("[Yootushii idioma Wayuunaiki]", error);
        catalogs.guc = {};
      }),
      load("ar").catch(function (error) {
        console.warn("[Yootushii idioma árabe]", error);
        catalogs.ar = {};
      })
    ]);
    let saved = "es";
    try { saved = localStorage.getItem("yootushii.language") || "es"; } catch (_) {}
    await setLanguage(saved);
    if (!observer && document.body) {
      observer = new MutationObserver(function (records) {
        records.forEach(function (record) {
          record.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) {
              translateNode(node);
              node.querySelectorAll("[data-i18n],[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria],[data-i18n-value],[data-i18n-alt]").forEach(translateNode);
            }
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  window.YootushiiI18n = {
    t: translate,
    setLanguage: setLanguage,
    getLanguage: function () { return current; },
    getCoverage: getCoverage,
    getLanguages: function () {
      return [
        { code: "es", label: "Español" },
        { code: "en", label: "English" },
        { code: "guc", label: "Dialecto Wayuunaiki" },
        { code: "ar", label: "Árabe" }
      ];
    },
    subscribe: function (callback) {
      listeners.add(callback);
      return function () { listeners.delete(callback); };
    },
    apply: apply
  };

  init().catch(function (error) { console.error("[Yootushii idioma]", error); });
})();