// Deterministic five-year reward model. Currency is CNY per treatment starter.
import data from './model-data.mjs';

export const MODEL_VERSION = '2026-12-01.v1';
export const DEFAULTS = Object.freeze({
  evidence:'mcelree', plan:27, gemPrice:111.86, bcgPrice:1476, wtp:199330, rcGem:25, rcBcg:25
});
export const RANGES = Object.freeze({
  gemPrice:Object.freeze([0,4000]), bcgPrice:Object.freeze([0,4000]), wtp:Object.freeze([0,500000]),
  rcGem:Object.freeze([0,100]), rcBcg:Object.freeze([0,100])
});
function checkParameters(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new TypeError('Provide a scenario object.');
  for (const key of Object.keys(p)) {
    if (!Object.hasOwn(DEFAULTS,key)) throw new RangeError('Unsupported parameter: '+key);
  }
  for (const key of Object.keys(DEFAULTS)) {
    if (!Object.hasOwn(p,key)) throw new RangeError('Missing parameter: '+key);
  }
  if (!['mcelree','refugia'].includes(p.evidence)) throw new RangeError('Only the two Garman-anchored comparisons have been validated.');
  if (![19,27].includes(p.plan)) throw new RangeError('Only the BCG19 and BCG27 acquisition schedules have been validated.');
  for (const [key,[min,max]] of Object.entries(RANGES)) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) throw new RangeError(key+' must be between '+min+' and '+max+'.');
  }
}
export function incremental(gemCost,bcgCost,gemQaly,bcgQaly,wtp) {
  const deltaCost = gemCost-bcgCost;
  const deltaQaly = gemQaly-bcgQaly;
  return {deltaCost,deltaQaly,inmb:wtp*deltaQaly-deltaCost};
}

function sum(values) { return values.reduce((a,b)=>a+b,0); }
function blend(a,b,r) { return (1-r)*a+r*b; }

// Each arm chooses direct RC or crossover only once at its eligible recurrence
// decision. Subsequent path rewards are additive, with fixed hazards per branch.
function armResults(endpoints,arm,rc,gemPrice,bcgPrice) {
  const [atZero,atOne] = endpoints.map(row=>row[arm]);
  const mixed = field=>atZero[field].map((v,i)=>blend(v,atOne[field][i],rc));
  const cost = mixed('cost'), qaly = mixed('qaly');
  const first = data.drugRows.initial, salvage = data.drugRows.salvage;
  const gemRow = arm === 'gem' ? first : salvage;
  const bcgRow = arm === 'bcg' ? first : salvage;
  const gemDoses = cost[gemRow];
  cost[gemRow] *= gemPrice;
  cost[bcgRow] *= bcgPrice;
  return {cost:sum(cost),qaly:sum(qaly),gemDoses,components:{cost,qaly,events:mixed('events')}};
}

function responsePlanes(endpoints,p) {
  const gem = [0,1].map(r=>armResults(endpoints,'gem',r,p.gemPrice,p.bcgPrice));
  const bcg = [0,1].map(r=>armResults(endpoints,'bcg',r,p.gemPrice,p.bcgPrice));
  const change = (g,b)=>incremental(gem[g].cost,bcg[b].cost,gem[g].qaly,bcg[b].qaly,p.wtp);
  const origin = change(0,0), gemEnd = change(1,0), bcgEnd = change(0,1);
  const plane = key=>({intercept:origin[key],gem:gemEnd[key]-origin[key],bcg:bcgEnd[key]-origin[key]});
  return {qaly:plane('deltaQaly'),inmb:plane('inmb')};
}

// A root outside the controls is kept at its true price. Never clip a root
// onto a displayed axis. Status distinguishes parallel and coincident functions.
export function priceRoot(currentPrice,currentValue,slope) {
  if (Math.abs(slope) <= 1e-12) {
    return {value:null,status:Math.abs(currentValue)<=1e-8?'all-prices':'no-root'};
  }
  const value = currentPrice-currentValue/slope;
  const [min,max] = RANGES.gemPrice;
  const status = value < min ? 'below-range' : value > max ? 'above-range' : 'within-range';
  return {value,status};
}

const curveCache = new Map();
function trajectory(evidence) {
  if (!curveCache.has(evidence)) {
    const knots = data.curves[evidence];
    // Figure 1 used a 0.025-month rendering grid. The disease kernel used a
    // 0.25-month integration step. This is the exact maintained piecewise
    // exponential curve used by that kernel, with its native starting values.
    const points = Array.from({length:2401},(_,i)=>{
      const month = i/40;
      const knot = knots[Math.min(Math.floor(month/12),3)];
      const elapsed = month-knot.month;
      return Object.freeze({
        month, gem:knot.gem*Math.exp(-knot.gemHazard*elapsed),
        bcg:knot.bcg*Math.exp(-knot.bcgHazard*elapsed)
      });
    });
    curveCache.set(evidence,Object.freeze(points));
  }
  return curveCache.get(evidence);
}

export function calculate(params = DEFAULTS) {
  checkParameters(params);
  const {evidence,plan,rcGem,rcBcg,gemPrice,bcgPrice,wtp} = params;
  const endpoints = data.scenarios[evidence][plan];
  const g = armResults(endpoints,'gem',rcGem/100,gemPrice,bcgPrice);
  const b = armResults(endpoints,'bcg',rcBcg/100,gemPrice,bcgPrice);
  const increments = incremental(g.cost,b.cost,g.qaly,b.qaly,wtp);
  const slope = g.gemDoses-b.gemDoses;
  const equalCost = priceRoot(gemPrice,increments.deltaCost,slope);
  const equalNmb = priceRoot(gemPrice,increments.inmb,-slope);
  const breakdown = Object.fromEntries(Object.entries(data.labels).map(([field,labels])=>[
    field, labels.map((label,i)=>({label,gem:g.components[field][i],bcg:b.components[field][i]}))
  ]));
  return {
    gem:{cost:g.cost,qaly:g.qaly}, bcg:{cost:b.cost,qaly:b.qaly}, ...increments,
    thresholds:{cost:equalCost.value,inmb:equalNmb.value},
    thresholdStatus:{cost:equalCost.status,inmb:equalNmb.status}, breakdown,
    curve:trajectory(evidence), rcPlanes:responsePlanes(endpoints,params)
  };
}
