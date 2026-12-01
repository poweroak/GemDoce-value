import {DEFAULTS, MODEL_VERSION, incremental} from './model.mjs';
import {sensitivityRows, sensitivityWtp} from './sensitivity-data.mjs';
import {interfaceLanguage, put, text} from './i18n.mjs';

const select = document.querySelector('#sensitivity-case');
const body = document.querySelector('#sensitivity-body');
const caption = document.querySelector('#sensitivity-caption');
const money = new Intl.NumberFormat('en', {maximumFractionDigits: 0, signDisplay: 'exceptZero'});
const qaly = new Intl.NumberFormat('en', {minimumFractionDigits: 4, maximumFractionDigits: 4, signDisplay: 'exceptZero'});
const decimal = new Intl.NumberFormat('en', {maximumFractionDigits: 2});

// Documentary inputs refer to the manuscript and the fixed S3C settings.
// No language choice sets or changes a model input.
const studyFacts = {
  n:25, s1:92, s2:84, s3:80, m1:12, m2:24, m3:36, end:60,
  hr:0.57, withInterferon:137, bcgPatients:174, atRisk:5,
  step:0.25, wait:0.5, day:28, repeat:75, gdDoses:28, longPlan:DEFAULTS.plan, shortPlan:19,
  dose:120, salvage:6, years:5, discount:4.5, bcgPrice:decimal.format(DEFAULTS.bcgPrice),
  rc:DEFAULTS.rcGem, wtp:decimal.format(sensitivityWtp),
  domestic:decimal.format(DEFAULTS.gemPrice), imported:decimal.format(1415.83), version:MODEL_VERSION
};
for (const element of document.querySelectorAll('[data-facts]')) {
  const entries = element.dataset.facts.split(' ').map(key => [key,studyFacts[key]]);
  element.dataset.i18nVars = JSON.stringify(Object.fromEntries(entries));
}

function scenarioCaption() {
  const [evidence,product] = select.value.split('-');
  const name = evidence==='mcelree' ? 'Garman–McElree' : 'Garman–Refugia';
  put(caption, 'methods.caption.'+product, {evidence:name});
}
export function refreshMethodsLanguage() {
  for (const option of select.options) {
    const [evidence,product] = option.value.split('-');
    const name = text('evidence.garman_'+evidence);
    // A native select shows one line. Write the shared study name only once.
    option.textContent = name+' · '+text('methods.product.'+product);
    option.lang = interfaceLanguage();
  }
  scenarioCaption();
}
function showScenario() {
  const [evidence, product] = select.value.split('-');
  const rows = sensitivityRows.filter(row => row.evidence === evidence && row.product === product);
  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const {deltaCost, deltaQaly, inmb} = incremental(row.gemCost, row.bcgCost, row.gemQaly, row.bcgQaly, sensitivityWtp);
    const cells = [row.months, (row.rate * 100) + '%', money.format(deltaCost), qaly.format(deltaQaly), money.format(inmb)];
    const tr = document.createElement('tr');
    for (const value of cells) tr.insertCell().textContent = value;
    fragment.append(tr);
  }
  body.replaceChildren(fragment);
  scenarioCaption();
}

export function initMethods() {
  refreshMethodsLanguage();
  select.addEventListener('change', showScenario);
  showScenario();
  document.querySelector('#sensitivity-panel').hidden = false;
}
