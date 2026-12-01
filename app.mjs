import {calculate, DEFAULTS, RANGES, MODEL_VERSION} from './model.mjs';
import {drawSurvival, drawPrices, drawRC} from './charts.mjs';

import {text,put,setupLanguage} from './i18n.mjs';
import {initMethods, refreshMethodsLanguage} from './methods.mjs';
import {initRouter, refreshRouterLanguage} from './router.mjs';

const $ = id => document.getElementById(id);
const evidenceNames = {mcelree:'Garman–McElree', refugia:'Garman–Refugia'};
const presets = {
  gemPrice: [['Domestic',DEFAULTS.gemPrice], ['Imported',1415.83]],
  bcgPrice: [['Hospital',DEFAULTS.bcgPrice], ['Pharmacy',1890]]
};
const fields = {
  wtp: {label:'calc.wtp',unit:'controls.wtp.unit',help:'controls.wtp.help'},
  gemPrice: {label:'controls.gemdoce_price.label',unit:'calc.gemUnit',help:'calc.gemHelp'},
  bcgPrice: {label:'controls.bcg_price.label',unit:'calc.bcgDoseUnit',help:'controls.bcg_price.help'},
  rcGem: {label:'calc.rcGem',unit:'unit.percent',help:'calc.rcHelpGem'},
  rcBcg: {label:'calc.rcBcg',unit:'unit.percent',help:'calc.rcHelpBcg'}
};
const doseVars={mg:120,bcgDoseMg:120};
const presetKeys={Domestic:'calc.preset.domestic',Imported:'calc.preset.imported',Hospital:'calc.preset.hospital',Pharmacy:'calc.preset.pharmacy',Custom:'calc.preset.custom'};
const assumptions = {
  population:'BCG-naïve high-risk NMIBC excluding very-high-risk disease',
  perspective:'Chinese healthcare system', horizonMonths:60, modelStepMonths:0.25,
  annualCostDiscount:0.045, annualQalyDiscount:0.045, gemDocePlannedInstillations:28,
  scheduleAssumption:'BCG19 and BCG27 share fixed recurrence hazards',
  salvage:'Crossover induction only', difference:'Gem/Doce minus BCG',
  rcDenominator:'Eligible first non-muscle-invasive high-grade recurrences at the treatment decision'
};
const units = {
  evidence:'comparison',plan:'planned BCG instillations',wtp:'CNY/QALY',
  gemPrice:'CNY/Gem-Doce instillation',bcgPrice:'CNY/120 mg',rcGem:'%',rcBcg:'%'
};
const format = (value, digits=0) => value.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const decimal = value=>value.toLocaleString('en-US',{maximumFractionDigits:10});
const zero = (value, tolerance)=>Math.abs(value)<tolerance?0:value;
function signed(value, digits=0, epsilon=1e-7) {
  const clean=zero(value,epsilon);
  if (clean===0) return format(0,digits);
  // Retain the sign of small but nonzero results close to either threshold.
  const places=Math.max(digits,-Math.floor(Math.log10(Math.abs(clean))));
  if (places>Math.max(3,digits+1)) {
    return (clean<0?'−':'+')+Math.abs(clean).toExponential(1).replace('e-','e−');
  }
  return (clean<0?'−':'+')+format(Math.abs(clean),places);
}
let params={...DEFAULTS};
let result, activeFigure=null, readMonth=36, readMonthValid=true;
let mapPointer, curvePointer, schedulesForResult, notice;
let modelFailed=false;
const invalid = new Set();

function buildField(key) {
  const cfg=fields[key], isRC=key==='rcGem'||key==='rcBcg';
  const wrapper=document.createElement('div');
  wrapper.className='model-field';
  const [min,max]=RANGES[key], preset=presets[key];
  const presetId=key==='gemPrice'?'gem-preset':'bcg-preset';
  if (preset) {
    const presetField=document.createElement('div');
    presetField.className='selector-field';
    const labelKey=key==='gemPrice'?'scenario.gemPreset':'scenario.bcgPreset';
    presetField.innerHTML=`<label for="${presetId}" data-i18n="${labelKey}"></label>
      <select id="${presetId}">${preset.map(([name,value])=>`<option value="${value}" data-i18n="${presetKeys[name]}"></option>`).join('')}<option value="custom" data-i18n="calc.preset.custom"></option></select>`;
    $('preset-fields').append(presetField);
  }
  const range = isRC ? '' : `<input type="range" id="${key}-range" aria-describedby="${key}-help" min="${min}" max="${max}" step="any">
    <div class="range-limits" aria-hidden="true"><span>${format(min)}</span><span>${format(max)}</span></div>`;
  wrapper.innerHTML=`<div class="field-head"><label for="${key}" data-i18n="${cfg.label}"></label><button type="button" class="text-button" id="${key}-reset" data-i18n="calc.reset"></button></div>
    <div class="price-inputs"><div class="number-unit"><input id="${key}" type="number" min="${min}" max="${max}" step="any" inputmode="decimal" aria-describedby="${key}-help ${key}-err"><span data-i18n="${cfg.unit}"></span></div></div>
    ${range}<p class="hint ${isRC?'sr-only':''}" id="${key}-help" data-i18n="${cfg.help}"></p><p class="error" id="${key}-err" hidden></p>`;
  wrapper.querySelector('[data-i18n="'+cfg.unit+'"]').dataset.i18nVars=JSON.stringify(cfg.unit==='calc.bcgDoseUnit'?{mg:doseVars.mg}:{});
  wrapper.querySelector('#'+key+'-help').dataset.i18nVars=JSON.stringify(cfg.help==='controls.bcg_price.help'?{bcgDoseMg:doseVars.bcgDoseMg}:{});
  const host=isRC?'rc-fields':key==='wtp'?'wtp-field':'price-fields';
  $(host).append(wrapper);
  const numeric=$(key);
  numeric.addEventListener('input',()=>{
    const n=numeric.valueAsNumber;
    if (!Number.isFinite(n)||n<min||n>max) {
      invalid.add(key);
      renderInvalid();
      return;
    }
    setParam(key,n);
  });
  $(key+'-reset').addEventListener('click',()=>setParam(key,DEFAULTS[key]));
  if (!isRC) {
    const slider=$(key+'-range');
    const sliderStep=key==='wtp'?1:0.01;
    slider.addEventListener('input',()=>setParam(key,Number((Math.round(slider.valueAsNumber/sliderStep)*sliderStep).toFixed(2))));
    // Explicit steps keep keyboard and pointer input meaningful, while the
    // number input and thumb preserve imported full-precision settings.
    slider.addEventListener('keydown',event=>{
      const steps={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-100,PageUp:100};
      if (!Object.hasOwn(steps,event.key)&&!['Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next=event.key==='Home'?min:event.key==='End'?max:params[key]+sliderStep*steps[event.key];
      setParam(key,Number(Math.max(min,Math.min(max,next)).toFixed(2)));
    });
  }
  if (preset) {
    $(presetId).addEventListener('change',event=>{
      if (event.target.value==='custom') {
        $('economic-controls').open=true;
        numeric.focus();numeric.select();return;
      }
      setParam(key,Number(event.target.value));
    });
    numeric.addEventListener('blur',()=>{
      if (!invalid.has(key)) syncControls();
    });
  }
}
function setParam(key,val) { applyPatch({[key]:val}); }
function applyPatch(patch) {
  for (const key of Object.keys(patch)) invalid.delete(key);
  params={...params,...patch};
  showNotice(null);
  render();
}
function syncControls() {
  $('evidence').value=params.evidence;
  $('plan').value=params.plan;
  for (const key of Object.keys(fields)) {
    if (invalid.has(key)) continue;
    const input=$(key);
    if (input.valueAsNumber!==params[key]) input.value=params[key];
    const range=$(key+'-range');
    if (range) range.value=params[key];
    if (presets[key]) {
      const select=$(key==='gemPrice'?'gem-preset':'bcg-preset');
      select.value=presets[key].some(([,v])=>v===params[key])?String(params[key]):'custom';
    }
  }
}
function localField(key) {
  const label=fields[key]?.label || ({evidence:'controls.scenario.label',plan:'controls.regimen.label'})[key];
  return lang=>label ? text(label,{},lang) : String(key);
}
function localUnit(key) {
  const vars=key==='bcgPrice'?{mg:doseVars.mg}:{};
  return lang=>text(fields[key].unit,vars,lang);
}
function describeFields() {
  for(const key of Object.keys(fields)) {
    const field=localField(key), unit=localUnit(key);
    const reset=$(key+'-reset');
    reset.setAttribute('aria-label',text('calc.resetField',{field}));
    reset.title=text('calc.defaultValue',{value:decimal(DEFAULTS[key]),unit});
    const slider=$(key+'-range');
    if(slider) {
      slider.setAttribute('aria-label',text('calc.slider',{field,unit}));
      slider.setAttribute('aria-valuetext',decimal(params[key])+' '+text(fields[key].unit,key==='bcgPrice'?{mg:doseVars.mg}:{}));
    }
  }
}
function showNotice(key,vars={}) {
  notice=key?{key,vars}:null;
  if(notice) put($('scenario-message'),key,vars);
  else $('scenario-message').replaceChildren();
}
function renderScenarioSummaries() {
  const presetName=(key,lang)=>{
    const product=presets[key].find(([,price])=>price===params[key]);
    return text(presetKeys[product?.[0]??'Custom'],{},lang);
  };
  const settings={evidence:evidenceNames[params.evidence],plan:params.plan,
    years:assumptions.horizonMonths/12,rate:assumptions.annualCostDiscount*100,wtp:decimal(params.wtp)};
  const prices={gem:decimal(params.gemPrice),bcg:decimal(params.bcgPrice),
    gemPreset:lang=>presetName('gemPrice',lang),bcgPreset:lang=>presetName('bcgPrice',lang),
    dose:doseVars.mg,gemRC:decimal(params.rcGem),bcgRC:decimal(params.rcBcg)};
  for (const element of document.querySelectorAll('[data-scenario-summary]')) {
    const primary=document.createElement('p'), details=document.createElement('p');
    put(primary,'scenario.settings',settings);
    put(details,'scenario.prices',prices);
    element.replaceChildren(primary,details);
  }
}
function displayIncrements(values) {
  for (const [id,value] of Object.entries(values)) {
    $(id).textContent=value;
  }
}
function renderInvalid() {
  const blocked=invalid.size>0||modelFailed;
  put($('price-values'),'layout.run.priceValues',{
    gem:invalid.has('gemPrice')?'—':decimal(params.gemPrice),
    bcg:invalid.has('bcgPrice')?'—':decimal(params.bcgPrice)
  });
  for(const view of document.querySelectorAll('[data-view="run-model"], [data-view="thresholds"]')) {
    view.classList.toggle('has-invalid',blocked);
  }
  for(const summary of document.querySelectorAll('[data-scenario-summary]')) summary.hidden=blocked;
  for (const key of Object.keys(fields)) {
    const field=$(key), err=$(key+'-err');
    field.setAttribute('aria-invalid',String(invalid.has(key)));
    err.hidden=!invalid.has(key);
    if(invalid.has(key)) put(err,'calc.range',{min:format(RANGES[key][0]),max:format(RANGES[key][1]),unit:localUnit(key)});
    else err.replaceChildren();
  }
  for(const note of document.querySelectorAll('#invalid-note, [data-scenario-error]')) {
    note.hidden=!blocked;
    if(invalid.size) {
      put(note,'calc.inputError',{fields:lang=>[...invalid].map(k=>localField(k)(lang)).join(lang==='en'?', ':'、')});
      const field=[...invalid][0];
      const link=document.createElement('a');
      link.href=field==='rcGem'||field==='rcBcg'?'#thresholds/rc':'#run-model';
      put(link,'scenario.correctInput');
      link.addEventListener('click',()=>{
        if(link.hash===location.hash) requestAnimationFrame(()=>focusInput(field));
        else window.addEventListener('hashchange',()=>focusInput(field),{once:true});
      });
      note.append(' ',link);
    } else if(modelFailed) put(note,'calc.resultError');
    else note.replaceChildren();
  }
  $('download-results').disabled=blocked;
  $('download-parameters').disabled=blocked;
  if (blocked) {
    displayIncrements({'delta-cost':'—','delta-qaly':'—',inmb:'—'});
    for (const id of ['interpretation','curve-note','price-note','price-references','rc-note','rc-summary',
      'strategy-totals','component-tables','price-table','price-plot','rc-plot','survival-plot','read-gem','read-bcg']) {
      $(id).replaceChildren();
    }
    mapPointer=null;curvePointer=null;
  }
  return blocked;
}
function focusInput(field) {
  const input=$(field);
  for(let ancestor=input.closest('details');ancestor;ancestor=ancestor.parentElement.closest('details')) ancestor.open=true;
  input.focus();
}
// Classification always uses the unrounded model outputs and the established
// display tolerances. A non-finite or missing outcome cannot enter a sign branch.
export function classifyOutcomes(r) {
  if(!r||![r.deltaCost,r.deltaQaly,r.inmb].every(Number.isFinite)) return null;
  const sign=(v,tolerance)=>Math.abs(v)<tolerance?'zero':(v>0?'positive':'negative');
  return {cost:sign(r.deltaCost,1e-7),health:sign(r.deltaQaly,1e-11),money:sign(r.inmb,1e-7)};
}
export function renderInterpretation(element,outcomes,wtp) {
  const signs=classifyOutcomes(outcomes);
  if(!signs||!Number.isFinite(wtp)) return put(element,'calc.resultError');
  const phrase=field=>lang=>text('calc.'+field+'.'+signs[field],{},lang);
  put(element,'calc.summary',{cost:phrase('cost'),health:phrase('health'),money:phrase('money'),wtp:decimal(wtp)});
  if (Object.values(signs).includes('zero')) appendMessage(element,'calc.nearZero');
}
function messageNode(key,vars={}) {
  const el=document.createElement('span');put(el,key,vars);return el;
}
function appendMessage(el,key,vars={}) {
  el.append(' ',messageNode(key,vars));
}
function row(label,cells) {
  const tr=document.createElement('tr'), name=document.createElement('th');
  name.scope='row';name.append(label);tr.append(name);
  for (const value of cells) {const td=document.createElement('td');td.append(value);tr.append(td);}
  return tr;
}
function renderBreakdown() {
  const box=$('component-tables');
  if (!$('breakdown').open || !result || invalid.size || modelFailed) return;
  const tables=[];
  for (const [key,titleKey,precision] of [['cost','calc.breakCost',2],['qaly','calc.breakQaly',5],['events','calc.breakEvents',2]]) {
    const heading=document.createElement('h4');put(heading,titleKey);
    const table=document.createElement('table');table.className='data-table';table.setAttribute('aria-label',text(titleKey));
    table.innerHTML='<thead><tr><th scope="col"></th><th scope="col">Gem/Doce</th><th scope="col">BCG</th></tr></thead>';
    put(table.querySelector('th'),'calc.component');
    const tbody=table.createTBody();
    for (const entry of result.breakdown[key]) {
      const keyLabel='component.'+entry.label.toLowerCase().replace(/[^a-z0-9]+/g,'_');
      tbody.append(row(messageNode(keyLabel),[format(entry.gem,precision),format(entry.bcg,precision)]));
    }
    tables.push(heading,table);
  }
  box.replaceChildren(...tables);
}
function thresholdLabel(r,key) {
  const status=r.thresholdStatus[key];
  if (status==='all-prices') return messageNode('calc.allPrices');
  if (status==='no-root') return messageNode('calc.noRoot');
  const value=format(r.thresholds[key],2);
  if(status==='within-range')return value;
  const label=messageNode(status==='below-range'?'calc.below':'calc.above');
  label.prepend(value+' · ');return label;
}
function renderFigure() {
  if (!activeFigure||!result||invalid.size||modelFailed) return;
  if (activeFigure==='survival') {
    const data=result.curve;
    const readout=readMonthValid?data[Math.round(readMonth/(data[1].month-data[0].month))]:null;
    curvePointer=drawSurvival($('survival-plot'),data,readout);
    $('read-gem').textContent=readout?format(100*readout.gem,2)+'%':'—';
    $('read-bcg').textContent=readout?format(100*readout.bcg,2)+'%':'—';
    const note=$('curve-note');note.replaceChildren();
    if(!readMonthValid)appendMessage(note,'calc.monthErr',{min:0,max:60,step:data[1].month});
    if(params.evidence==='refugia')appendMessage(note,'calc.curveRefugia',{month:24});
    else appendMessage(note,'calc.curveMcElree');
    appendMessage(note,'calc.curveTail',{month:36});
  } else if (activeFigure==='price') {
    const schedules=schedulesForResult;
    const references=presets.gemPrice.map(([name,price])=>({name,price,current:price===params.gemPrice}));
    if (!references.some(ref=>ref.current)) references.push({name:'Custom',price:params.gemPrice,current:true});
    drawPrices($('price-plot'),$('price-references'),schedules,references,RANGES.gemPrice);
    $('price-table').replaceChildren(...[['cost','chart.price.equal_cost'],['inmb','chart.price.zero_inmb']].map(([key,label])=>row(messageNode(label),schedules.map(r=>thresholdLabel(r,key)))));
    const manuscriptInputs=['bcgPrice','rcGem','rcBcg','wtp'].every(k=>params[k]===DEFAULTS[k]);
    const note=$('price-note');put(note,manuscriptInputs?'calc.priceRef':'calc.priceCustom');
    appendMessage(note,'calc.priceNote',Object.fromEntries(['bcgPrice','rcGem','rcBcg','wtp'].map(k=>[k,decimal(params[k])])));
  } else {
    const map=drawRC($('rc-plot'),params,result.rcPlanes);
    mapPointer=map.mapEvent;
    const region=(zero(result.deltaQaly,1e-11)<0?1:0)+(zero(result.inmb,1e-7)<0?2:0)+1;
    put($('rc-summary'),'calc.rcPoint',{region,cost:signed(result.deltaCost),qaly:signed(result.deltaQaly,3,1e-11),inmb:signed(result.inmb)});
    const original=params.plan===27&&params.wtp===DEFAULTS.wtp&&params.bcgPrice===DEFAULTS.bcgPrice&&presets.gemPrice.some(([,v])=>v===params.gemPrice);
    const note=$('rc-note');
    note.replaceChildren();
    if(!original)put(note,'calc.rcCustom',{plan:params.plan});
    if(map.statuses.qaly===0)appendMessage(note,'calc.qalyOff');
    note.hidden=!note.childElementCount;
  }
}
function renderView() {
  describeFields();
  if(notice) put($('scenario-message'),notice.key,notice.vars);
  put($('evidence-help'),'calc.evidence.'+params.evidence);
  if(renderInvalid()||!result) return;
  renderScenarioSummaries();
  displayIncrements({'delta-cost':signed(result.deltaCost),'delta-qaly':signed(result.deltaQaly,3,1e-11),inmb:signed(result.inmb)});
  renderInterpretation($('interpretation'),result,params.wtp);
  $('strategy-totals').replaceChildren(row('Gem/Doce',[format(result.gem.cost),format(result.gem.qaly,3)]),row('BCG',[format(result.bcg.cost),format(result.bcg.qaly,3)]));
  renderFigure();
  renderBreakdown();
}
function render(validatedResult) {
  syncControls();
  if(!invalid.size) {
    try {
      result=validatedResult??calculate(params);
      modelFailed=!classifyOutcomes(result) ||
        ![result?.gem?.cost,result?.gem?.qaly,result?.bcg?.cost,result?.bcg?.qaly].every(Number.isFinite);
      // The thresholds and CSV use both schedules. Keep their outputs tied to
      // this parameter change so opening a view or changing language is read-only.
      schedulesForResult=[19,27].map(plan=>plan===params.plan?result:calculate({...params,plan}));
    } catch {
      result=null;modelFailed=true;
    }
  }
  renderView();
}
function onRoute({view,subview}) {
  activeFigure=view==='run-model'?'survival':view==='thresholds'?(subview==='rc'?'rc':'price'):null;
  const host=$(activeFigure==='price'?'threshold-price-controls':'run-price-controls');
  const controls=$('pricing-controls');
  if(controls.parentElement!==host)host.append(controls);
  renderFigure();
}
function wirePlots() {
  $('read-month').addEventListener('input',event=>{
    const n=event.target.valueAsNumber;
    if(!result||modelFailed||invalid.size)return;
    const period=result.curve[1].month;
    readMonthValid=Number.isFinite(n)&&n>=0&&n<=60&&Math.abs(n/period-Math.round(n/period))<1e-7;
    event.target.setAttribute('aria-invalid',String(!readMonthValid));
    if (readMonthValid) readMonth=n;
    renderFigure();
  });
  $('survival-plot').addEventListener('pointerdown',event=>{
    if (!curvePointer) return;
    readMonth=Math.round(curvePointer(event)*40)/40;readMonthValid=true;
    $('read-month').value=readMonth;
    $('read-month').setAttribute('aria-invalid','false');renderFigure();
  });
  let dragId=null;
  const chart=$('rc-plot');
  chart.addEventListener('pointerdown',event=>{
    if (dragId!==null||!event.isPrimary||event.button!==0||!mapPointer) return;
    const value=mapPointer(event);
    if (!value) return;
    dragId=event.pointerId;chart.focus({preventScroll:true});chart.setPointerCapture(dragId);applyPatch(value);
  });
  chart.addEventListener('pointermove',event=>{
    if (dragId!==null&&event.pointerId===dragId) applyPatch(mapPointer(event,true));
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) chart.addEventListener(name,event=>{
    if (dragId===event.pointerId) dragId=null;
  });
  chart.addEventListener('keydown',event=>{
    const arrows={ArrowLeft:['rcBcg',-1],ArrowRight:['rcBcg',1],ArrowUp:['rcGem',1],ArrowDown:['rcGem',-1]};
    const setting=arrows[event.key];
    if (!setting) return;
    event.preventDefault();const [key,step]=setting;
    setParam(key,Math.min(100,Math.max(0,Number((params[key]+step).toFixed(10)))));
  });
  const observer=new ResizeObserver(entries=>{
    if(entries.some(entry=>entry.target.id===activeFigure+'-plot'&&entry.contentRect.width>0)) renderFigure();
  });
  for(const key of ['survival','price','rc']) observer.observe($(key+'-plot'));
}
function download(text,type,extension) {
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement('a');
  a.href=url;a.download=`gemdoce-${params.evidence}-bcg${params.plan}-${extension}`;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function saveResults() {
  if (invalid.size||modelFailed||!result) return;
  const rows=[['section','measure','strategy_or_scenario','value','unit']];
  const add=(...values)=>rows.push(values);
  add('model','model_version','',MODEL_VERSION,'version');
  add('source','study','','Li et al. When Could Gemcitabine–Docetaxel Offer Value over BCG? Submitted manuscript (November 2026), Table 1, Figures 1–2 and Online Resource 1.','');
  add('source','comparative_evidence','',evidenceNames[params.evidence],'scenario');
  for (const [key,value] of Object.entries(assumptions)) add('assumption',key,'',value,'');
  for (const [key,value] of Object.entries(params)) add('parameter',key,'',value,units[key]);
  for (const [id,display] of [['gem','Gem/Doce'],['bcg','BCG']]) {
    add('outcome','Cost',display,result[id].cost,'CNY/patient');
    add('outcome','QALY',display,result[id].qaly,'QALYs/patient');
  }
  for (const [k,unit] of [['deltaCost','CNY/patient'],['deltaQaly','QALYs/patient'],['inmb','CNY/patient']]) add('increment',''+k,assumptions.difference,result[k],unit);
  for (const [index,r] of schedulesForResult.entries()) for (const key of ['cost','inmb']) {
    const scenario='BCG'+[19,27][index];
    add('price_threshold',key,scenario,r.thresholds[key]??'','CNY/Gem-Doce instillation');
    add('price_threshold_status',key,scenario,r.thresholdStatus[key],'');
  }
  for (const [key,arr] of Object.entries(result.breakdown)) {
    const unit={cost:'CNY/patient',qaly:'QALYs/patient',events:'events/100 starters'}[key];
    for (const item of arr) for (const [id,name] of [['gem','Gem/Doce'],['bcg','BCG']]) add('breakdown_'+key,item.label,name,item[id],unit);
  }
  for (const pt of result.curve) for (const [id,name] of [['gem','Gem/Doce'],['bcg','Conditional BCG']]) add('HG-RFS',pt.month+' months',name,pt[id],'probability');
  for (const [quantity,plane] of Object.entries(result.rcPlanes)) for (const [term,value] of Object.entries(plane)) {
    add('RC_plane_'+quantity,term,'RC rates as fractions (0–1)',value,quantity==='inmb'?'CNY/patient':'QALYs/patient');
  }
  const csv=rows.map(items=>items.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  download('\ufeff'+csv+'\r\n','text/csv;charset=utf-8','results.csv');
}
function importProblem(err) {
  const message=String(err?.message??'');
  if(err instanceof SyntaxError)return {key:'calc.import.syntax'};
  if(message==='Provide a scenario object.')return {key:'calc.import.object'};
  if(message.startsWith('Unsupported parameter: '))return {key:'calc.import.unsupported',vars:{field:message.slice('Unsupported parameter: '.length)}};
  if(message.startsWith('Missing parameter: '))return {key:'calc.import.missing',vars:{field:localField(message.slice('Missing parameter: '.length))}};
  if(message.startsWith('Only the two Garman'))return {key:'calc.import.evidence'};
  if(message.startsWith('Only the BCG19'))return {key:'calc.import.plan'};
  for(const [field,[min,max]] of Object.entries(RANGES)) {
    if(message.startsWith(field+' must be between '))return {key:'calc.import.range',vars:{field:localField(field),min:format(min),max:format(max)}};
  }
  return {key:'calc.import.failed'};
}
function wireFiles() {
  $('download-results').addEventListener('click',()=>{try {saveResults();} catch { showNotice('error.export'); }});
  $('download-parameters').addEventListener('click',()=>{
    if (invalid.size||modelFailed||!result) return;
    const file={schema:'gemdoce-value-scenario/1',modelVersion:MODEL_VERSION,parameters:params,units,assumptions};
    try {download(JSON.stringify(file,null,2)+'\n','application/json','parameters.json');} catch {showNotice('error.export');}
  });
  $('restore-button').addEventListener('click',()=>$('restore-file').click());
  $('restore-file').addEventListener('change',async event=>{
    const file=event.target.files[0];
    if (!file) return;
    try {
      if (file.size>100000) return showNotice('calc.import.large');
      const data=JSON.parse(await file.text());
      if (data?.schema!=='gemdoce-value-scenario/1'||data?.modelVersion!==MODEL_VERSION) return showNotice('calc.import.schema');
      const verified=calculate(data.parameters ?? null);
      invalid.clear();params={...data.parameters};render(verified);
      showNotice('calc.restored');
    } catch (err) {
      const problem=importProblem(err);showNotice(problem.key,problem.vars);
    } finally {event.target.value='';}
  });
}

// Keep the existing tab-specific storage key and parameter format. The URL
// records which view is open independently of the scenario.
const sessionKey='gemdoce:'+new URL('./',location.href).pathname+':'+MODEL_VERSION;
function readSession() {
  try {
    const saved=JSON.parse(sessionStorage.getItem(sessionKey));
    if (!saved) return;
    const verified=calculate(saved.parameters??null);
    params={...saved.parameters};
    return verified;
  } catch { /* A fresh tab or storage restriction uses manuscript defaults. */ }
}
function storeSession() {
  try { sessionStorage.setItem(sessionKey,JSON.stringify({parameters:params})); }
  catch { /* The explicit file download remains available. */ }
}
try {
  const savedResult=readSession();
  window.addEventListener('pagehide',storeSession);
  for (const key of Object.keys(fields)) buildField(key);
  $('evidence').addEventListener('change',event=>setParam('evidence',event.target.value));
  $('evidence').setAttribute('aria-describedby','evidence-help');
  $('plan').addEventListener('change',event=>setParam('plan',Number(event.target.value)));
  $('reset-all').addEventListener('click',()=>{
    invalid.clear();params={...DEFAULTS};
    readMonth=36;readMonthValid=true;$('read-month').value=readMonth;$('read-month').setAttribute('aria-invalid','false');
    render();showNotice('calc.baselineRestored');
  });
  $('breakdown').addEventListener('toggle',renderBreakdown);
  setupLanguage(()=>{
    refreshMethodsLanguage();
    refreshRouterLanguage();
    renderView();
  });
  initMethods();
  wireFiles();wirePlots();
  $('workspace').hidden=false;
  initRouter(onRoute);
  render(savedResult);
  $('boot-state').hidden=true;
} catch (error) {
  $('workspace').hidden=true;$('download-results').disabled=true;$('boot-state').hidden=false;
  put($('boot-state'),'calc.bootError');
  console.error(error);
}
