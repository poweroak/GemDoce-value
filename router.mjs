import { put, text } from './i18n.mjs';

const pages = ['home', 'run-model', 'thresholds', 'methods'];
const guideHash = '#run-model/interpretation';
const contactHash = '#methods/contact';
const thresholdPages = ['price', 'rc'];
const mobile = matchMedia('(max-width: 800px)');
let current;

function readLocation() {
  const hash = location.hash.slice(1);
  if (location.hash === contactHash) return {view: 'methods', subview: 'contact'};
  if (hash === 'interpretation' || location.hash === guideHash) {
    if (hash === 'interpretation') history.replaceState(history.state, '', guideHash);
    return {view: 'run-model', subview: 'interpretation'};
  }
  if (hash === 'thresholds' || thresholdPages.some(id => hash === 'thresholds/' + id)) {
    return {view: 'thresholds', subview: hash.split('/')[1] || 'price'};
  }
  if (pages.includes(hash)) return {view: hash, subview: null};
  history.replaceState(history.state, '', '#home');
  return {view: 'home', subview: null};
}

export function refreshRouterLanguage() {
  if (!current) return;
  const key = 'nav.' + current.view;
  put(document.getElementById('mobile-current'), key);
  const title = document.querySelector('title');
  title.textContent = text(key) + ' · Gem/Doce Value';
  title.lang = document.documentElement.lang;
}

export function initRouter(onRoute) {
  const sidebar = document.getElementById('site-sidebar');
  const main = document.getElementById('main-content');
  const menu = document.getElementById('menu-toggle');
  const scrim = document.getElementById('menu-scrim');
  const nav = [...sidebar.querySelectorAll('a[data-nav]')];
  const subnav = [...document.querySelectorAll('a[data-threshold]')];
  const views = [...main.querySelectorAll('[data-view]')];
  const languageControls = document.getElementById('language-controls');
  const definitions = document.getElementById('metric-definitions');
  const guideToggle = definitions.querySelector('summary');
  const contactHeading = document.getElementById('contact-heading');
  const footer = document.querySelector('.site-footer');
  let menuOpen = false;

  function setMenu(open, returnFocus = false) {
    menuOpen = open && mobile.matches;
    if (returnFocus) menu.focus({preventScroll: true});
    document.body.dataset.menuOpen = String(menuOpen);
    menu.setAttribute('aria-expanded', String(menuOpen));
    sidebar.inert = mobile.matches && !menuOpen;
    if (sidebar.inert) sidebar.setAttribute('aria-hidden', 'true');
    else sidebar.removeAttribute('aria-hidden');
    main.inert = menuOpen;
    footer.inert = menuOpen;
    scrim.hidden = !menuOpen;
    if (menuOpen) nav.find(a => a.dataset.nav === current.view)?.focus({preventScroll: true});
  }

  function arrangeMenu() {
    const slot = document.getElementById(mobile.matches ? 'mobile-language-slot' : 'desktop-language-slot');
    const focused = document.activeElement;
    if (slot !== languageControls.parentElement) {
      slot.append(languageControls);
      if (languageControls.contains(focused)) focused.focus({preventScroll: true});
    }
    setMenu(false, mobile.matches && sidebar.contains(document.activeElement));
  }

  function showRoute({initial = false, fromDisclosure = false} = {}) {
    const next = readLocation();
    const sameView = current?.view === next.view;
    if (sameView && current.subview === next.subview && !menuOpen) return;
    const fromMenu = menuOpen;
    const fromHiddenLink = mobile.matches && sidebar.contains(document.activeElement);
    if (fromMenu || fromHiddenLink) menu.focus({preventScroll: true});
    setMenu(false);
    current = next;
    const activeView = views.find(el => el.dataset.view === next.view);
    for (const view of views) view.hidden = view !== activeView;
    for (const link of nav) {
      if (link.dataset.nav === next.view) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    for (const link of subnav) {
      const active = next.subview === link.dataset.threshold;
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
      if (link.getAttribute('role') === 'tab') {
        link.setAttribute('aria-selected', String(active));
        link.tabIndex = active ? 0 : -1;
      }
      document.getElementById('panel-' + link.dataset.threshold).hidden = !active;
    }
    const showGuide = next.view === 'run-model' && next.subview === 'interpretation';
    if (next.view === 'run-model') definitions.open = showGuide;
    refreshRouterLanguage();
    onRoute({...next});
    if (fromDisclosure) return;
    const sectionTarget = showGuide ? guideToggle : next.subview === 'contact' ? contactHeading : null;
    if (sectionTarget) {
      requestAnimationFrame(() => {
        if (current !== next) return;
        focusSection(sectionTarget);
      });
    } else if (!initial) {
      const useSubnav = sameView && next.view === 'thresholds' && !fromMenu;
      const focusTarget = useSubnav ? subnav.find(link => link.dataset.threshold === next.subview) : activeView.querySelector('h1');
      focusTarget.tabIndex = useSubnav ? 0 : -1;
      focusTarget.focus({preventScroll: true});
      if (!useSubnav) window.scrollTo(0, 0);
    }
  }

  function focusSection(target) {
    target.focus({preventScroll: true});
    target.scrollIntoView({block: 'start'});
  }
  footer.querySelector('a').addEventListener('click', event => {
    if (location.hash !== contactHash || event.defaultPrevented ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    focusSection(contactHeading);
  });
  definitions.addEventListener('toggle', () => {
    if (current?.view !== 'run-model' || definitions.open === (current.subview === 'interpretation')) return;
    history.pushState(history.state, '', definitions.open ? guideHash : '#run-model');
    showRoute({fromDisclosure: true});
  });
  menu.addEventListener('click', () => setMenu(!menuOpen, menuOpen));
  scrim.addEventListener('click', () => setMenu(false, true));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuOpen) {
      event.preventDefault();
      setMenu(false, true);
    }
  });
  for (const link of nav) link.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // Selecting the current item does not generate a hashchange.
    if (menuOpen && link.hash === location.hash) showRoute();
  });
  for (const [i, link] of subnav.entries()) link.addEventListener('keydown', event => {
    let nextIndex;
    if (event.key === 'ArrowRight') nextIndex = (i + 1) % subnav.length;
    else if (event.key === 'ArrowLeft') nextIndex = (i + subnav.length - 1) % subnav.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = subnav.length - 1;
    else return;
    event.preventDefault();
    subnav[nextIndex].focus();
    subnav[nextIndex].click();
  });
  const skip = document.querySelector('.skip');
  skip?.addEventListener('click', event => {
    event.preventDefault();
    setMenu(false);
    const heading = main.querySelector('[data-view]:not([hidden]) h1');
    heading.tabIndex = -1;
    heading.focus();
  });
  document.getElementById('jump-outcomes').addEventListener('click', () => {
    const heading = document.getElementById('outcomes');
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: 'start'});
  });
  mobile.addEventListener('change', arrangeMenu);
  window.addEventListener('hashchange', () => showRoute());
  window.addEventListener('pageshow', event => { if (event.persisted) showRoute(); });
  arrangeMenu();
  showRoute({initial: true});
}
