// Presentation state is independent of the model and versioned scenario exports.
const languages = ['zh-CN','en'];
const preference = 'GemDoce-value:display-language';
function savedLanguage() {
  const saved = localStorage.getItem(preference);
  if (languages.includes(saved)) return saved;
  if (saved === 'dual') localStorage.setItem(preference,'zh-CN');
  return 'zh-CN';
}
let active = 'zh-CN';
try { active = savedLanguage(); } catch { /* Storage is optional. */ }

export const interfaceLanguage = () => active;

let messages;
try {
  const response = await fetch(new URL('./messages.json',import.meta.url));
  if (!response.ok) throw new Error('Language resource HTTP '+response.status);
  ({messages} = await response.json());
  if (!messages || typeof messages !== 'object' || Array.isArray(messages)) throw new Error('Invalid language catalog');
} catch (err) {
  // This message also works when the catalog itself cannot be loaded.
  const host=document.querySelector('#boot-state') || document.querySelector('main');
  if (host) {
    host.setAttribute('role','alert');
    host.hidden=false;
    host.replaceChildren();
    const error={en:'The language file could not be loaded. Reload the page from the local preview.', 'zh-CN':'语言文件加载失败。请通过本地预览重新打开页面。'};
    const line = document.createElement('p');
    line.lang = interfaceLanguage();
    line.textContent = error[line.lang];
    host.append(line);
  }
  throw err;
}

export function text(key,vars={},lang=active) {
  if (!languages.includes(lang)) throw new Error('Unknown display language');
  const template=messages[key]?.[lang];
  if (!template) throw new Error('Missing translation: '+key+' / '+lang);
  return template.replace(/\{([A-Za-z][\w]*)\}/g, (_,name)=>{
    const source=vars[name];
    const value=typeof source==='function'?source(lang):source && typeof source==='object'?source[lang]:source;
    if (value===undefined || value===null) throw new Error('Missing placeholder: '+key+' / '+name);
    return String(value);
  });
}
export function put(el,key,vars={},lang=active) {
  const value=text(key,vars,lang);
  if (el.matches('title,option')) {
    el.textContent=value;
    el.lang=lang;
    return;
  }
  const span=document.createElement('span');
  span.className='i18n-part';
  span.lang=lang;
  span.textContent=value;
  el.replaceChildren(span);
}
const attributeKeys = ['aria-label','title','placeholder','aria-description','alt'];
const selector=['[data-i18n]',...attributeKeys.map(name=>'[data-i18n-'+name+']')].join(',');
export function applyStatic(root=document) {
  const els=[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
  for (const el of els) {
    const vars=el.dataset.i18nVars?JSON.parse(el.dataset.i18nVars):{};
    if (el.dataset.i18n) put(el,el.dataset.i18n,vars);
    for (const attr of attributeKeys) {
      const key=el.getAttribute('data-i18n-'+attr);
      if (key) el.setAttribute(attr,text(key,vars,interfaceLanguage()));
    }
  }
}
export function setupLanguage(onChange=()=>{}) {
  const buttons=[...document.querySelectorAll('button[data-language]')];
  function paint() {
    document.documentElement.lang=interfaceLanguage();
    document.body.dataset.langMode=active;
    applyStatic();
    for(const button of buttons) button.setAttribute('aria-pressed',String(button.dataset.language===active));
  }
  function change(next,persist) {
    if (!languages.includes(next)) return;
    if (persist) try {localStorage.setItem(preference,next);} catch { /* Local selection still works. */ }
    if (next===active) return;
    active=next;
    paint();
    onChange(next);
  }
  for(const button of buttons) button.addEventListener('click',()=>change(button.dataset.language,true));
  function restoreLanguage() {
    try { change(savedLanguage(),false); } catch { /* Storage unavailable. */ }
  }
  window.addEventListener('storage',e=>{if(e.key===preference || e.key===null) restoreLanguage();});
  window.addEventListener('pageshow',e=>{
    if(e.persisted) restoreLanguage();
  });
  paint();
}
