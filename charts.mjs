// Plot coordinates are projections of the calculation module's outputs.
import {interfaceLanguage, put, text} from './i18n.mjs';

const ns = 'http://www.w3.org/2000/svg';
const color = {gem:'#11746f', bcg:'#a35012', ink:'#202c35', grid:'#dce3e5', money:'#742f42'};
function svgNode(name, attrs, content) {
  const node = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (content !== undefined) node.textContent = content;
  return node;
}
function layer(svg) {
  const width = Math.max(200, svg.clientWidth);
  const height = svg.clientHeight;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const group = document.createDocumentFragment();
  return {
    width, height,
    add(name, attrs, text) {
      const node = svgNode(name, attrs, text);
      group.append(node);
      return node;
    },
    finish: () => svg.replaceChildren(group)
  };
}
function line(g, x1, y1, x2, y2, stroke, attrs={}) {
  g.add('line', {x1,y1,x2,y2,stroke,...attrs});
}
function label(g, x, y, text, anchor='middle', attrs={}) {
  g.add('text', {x,y,'text-anchor':anchor,class:'chart-text',...attrs}, text);
}

function caption(g, x, y, key, anchor='middle', className='chart-label') {
  const lang = interfaceLanguage();
  const node = g.add('text', {x,y,'text-anchor':anchor,class:className});
  node.append(svgNode('tspan', {x,y,lang}, text(key,{},lang)));
}

export function drawSurvival(svg, curve, readout) {
  const g = layer(svg), left = 41, right = g.width - 13, top = 25, bottom = g.height - 39;
  const x = t => left + t/60*(right-left);
  const y = probability => bottom - (probability-.5)/.5*(bottom-top);
  g.add('rect', {x:x(36), y:top, width:right-x(36), height:bottom-top, fill:'#f0f3f4'});
  caption(g,left,14,'chart.survival.y','start');
  caption(g,right,14,'plot.survival.tail','end','chart-text');
  for (const tick of [50,60,70,80,90,100]) {
    line(g,left,y(tick/100),right,y(tick/100),color.grid);
    label(g,left-6,y(tick/100)+3.5,tick,'end');
  }
  line(g,x(36),top,x(36),bottom,'#8c9a9e',{'stroke-dasharray':'3 4'});
  for (const tick of [0,12,24,36,48,60]) label(g,x(tick),bottom+16,tick);
  caption(g,(left+right)/2,g.height-4,'chart.survival.x');
  for (const [arm,stroke,dash] of [['bcg',color.bcg,'7 4'],['gem',color.gem,'none']]) {
    const points = curve.map(d=>x(d.month).toFixed(2)+','+y(d[arm]).toFixed(2)).join(' ');
    g.add('polyline',{points,fill:'none',stroke,'stroke-width':2.6,'stroke-dasharray':dash});
  }
  for (const month of [12,24,36]) {
    const anchor = curve.find(p=>p.month===month);
    g.add('circle',{cx:x(month),cy:y(anchor.gem),r:3.3,fill:color.gem,stroke:'#fff','stroke-width':1});
  }
  if (readout) {
    for (const arm of ['gem','bcg']) {
      g.add('circle',{cx:x(readout.month),cy:y(readout[arm]),r:4.2,fill:'#fff',stroke:color[arm],'stroke-width':2});
    }
  }
  g.finish();
  return event => Math.min(60,Math.max(0,(event.clientX-svg.getBoundingClientRect().left-left)/(right-left)*60));
}

export function drawPrices(svg, legend, scheduleResults, references, priceRange) {
  const g=layer(svg), left=g.width<425?71:87, right=g.width-18, top=21, bottom=g.height-44;
  const allRoots = scheduleResults.flatMap(d=>Object.entries(d.thresholds)
    .filter(([k])=>d.thresholdStatus[k]==='within-range').map(([,v])=>v));
  const extent = Math.min(priceRange[1], Math.max(500, Math.ceil(Math.max(...references.map(r=>r.price), ...allRoots)/500)*500));
  const x = value=>left+value/extent*(right-left);
  const interval = extent<=1000?250:extent<=2500&&g.width>=420?500:1000;
  const ticks = new Set([0,extent]);
  for (let tick=interval; tick<extent; tick+=interval) {
    if (x(extent)-x(tick)>35) ticks.add(tick);
  }
  for (const tick of ticks) {
    line(g,x(tick),top,x(tick),bottom,color.grid);
    label(g,x(tick),bottom+16,tick.toLocaleString('en-US'));
  }
  const referenceStyles={
    Domestic:{stroke:'#586a70',dash:'2 3',key:'plot.price.domestic'},
    Imported:{stroke:'#586a70',dash:'7 4',key:'plot.price.imported'},
    Custom:{stroke:'#513b65',dash:'none',key:'plot.price.custom'}
  };
  const legendEntries=references.map(ref=>{
    const {stroke,dash,key}=referenceStyles[ref.name];
    const style={'stroke-dasharray':dash,'stroke-width':1.8};
    line(g,x(ref.price),top,x(ref.price),bottom,stroke,style);
    const entry=document.createElement('span');
    const swatch=svgNode('svg',{width:26,height:8,viewBox:'0 0 26 8','aria-hidden':'true'});
    swatch.append(svgNode('line',{x1:0,y1:4,x2:26,y2:4,stroke,...style}));
    const price=ref.price.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:12});
    const name=document.createElement('span');
    put(name,key);
    entry.append(swatch,name,' '+price);
    if (ref.current) {
      const current=document.createElement('span');
      put(current,'plot.price.selected');
      entry.append(' ',current);
    }
    return entry;
  });
  legend.replaceChildren(...legendEntries);
  for (const [key,yy,captionKey] of [['cost',top+29,'plot.price.cost_zero'],['inmb',bottom-22,'plot.price.inmb_zero']]) {
    const visible = scheduleResults.map(d=>d.thresholdStatus[key]==='within-range');
    const [r19,r27]=scheduleResults.map(d=>d.thresholds[key]);
    caption(g,left-8,yy+4,captionKey,'end');
    if (visible.every(Boolean)) line(g,x(r19),yy,x(r27),yy,'#809196',{'stroke-width':2});
    if (visible[0]) g.add('circle',{cx:x(r19),cy:yy,r:5,fill:'#fff',stroke:'#22496d','stroke-width':2});
    if (visible[1]) {
      const mid = x(r27);
      g.add('polygon',{points:`${mid},${yy-6} ${mid+6},${yy} ${mid},${yy+6} ${mid-6},${yy}`,fill:color.gem});
    }
  }
  caption(g,g.width/2,g.height-4,g.width<425?'plot.price.x_short':'chart.price.x');
  g.finish();
}

const square = [[0,0],[1,0],[1,1],[0,1]];
const planeValue = (plane,[x,y])=>plane.intercept+plane.bcg*x+plane.gem*y;
// Sutherland–Hodgman clipping on a convex unit square gives exact region
// polygons for the affine QALY and INMB response surfaces.
function clip(poly,plane,positive) {
  const out=[];
  for (let i=0;i<poly.length;i++) {
    const a=poly[i], b=poly[(i+1)%poly.length];
    const va=planeValue(plane,a), vb=planeValue(plane,b);
    const aInside=positive?va>=0:va<0, bInside=positive?vb>=0:vb<0;
    if (aInside) out.push(a);
    if (aInside!==bInside) {
      const t=va/(va-vb);
      out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
    }
  }
  return out;
}
function boundary(plane) {
  const coords=[];
  const add=(point)=>{
    if (!coords.some(c=>Math.hypot(c[0]-point[0],c[1]-point[1])<1e-10)) coords.push(point);
  };
  for (let i=0;i<4;i++) {
    const a=square[i], b=square[(i+1)%4], va=planeValue(plane,a), vb=planeValue(plane,b);
    if (va===0) add(a);
    if ((va<0&&vb>0)||(va>0&&vb<0)) {
      const t=va/(va-vb);
      add([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
    }
  }
  return coords;
}

export function drawRC(svg,params,planes) {
  const g=layer(svg), left=40, top=24, bottom=g.height-43, right=g.width-14;
  const x=u=>left+u*(right-left), y=v=>bottom-v*(bottom-top);
  const regions=[[true,true,'#a8d7d4'],[false,true,'#f6d99a'],[true,false,'#c9c3e2'],[false,false,'#dcadad']];
  const regionLabels=[];
  regions.forEach(([q,n,fill],i)=>{
    const poly=clip(clip(square,planes.qaly,q),planes.inmb,n);
    if (poly.length<3) return;
    g.add('polygon',{points:poly.map(([u,v])=>x(u)+','+y(v)).join(' '),fill});
    const center=poly.reduce(([cx,cy],[u,v])=>[cx+u/poly.length,cy+v/poly.length],[0,0]);
    // Leave tiny slivers clear. The legend and selected-point output remain available.
    const area=Math.abs(poly.reduce((s,a,j)=>{const b=poly[(j+1)%poly.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;
    if (area>.028) regionLabels.push([x(center[0]),y(center[1]),i+1]);
  });
  for (const tick of [0,25,50,75,100]) {
    line(g,left,y(tick/100),right,y(tick/100),'#fff',{'stroke-opacity':.55});
    line(g,x(tick/100),top,x(tick/100),bottom,'#fff',{'stroke-opacity':.55});
    label(g,left-6,y(tick/100)+3.5,tick,'end');
    label(g,x(tick/100),bottom+15,tick);
  }
  g.add('rect',{x:left,y:top,width:right-left,height:bottom-top,fill:'none',stroke:'#7e9097'});
  const statuses={};
  for (const [key,stroke,dash] of [['qaly',color.ink,'none'],['inmb',color.money,'7 4']]) {
    const coords=boundary(planes[key]);
    statuses[key]=coords.length;
    if (coords.length===2) {
      const [a,b]=coords;
      line(g,x(a[0]),y(a[1]),x(b[0]),y(b[1]),stroke,{'stroke-width':2.1,'stroke-dasharray':dash});
    } else if (coords.length===1) {
      g.add('circle',{cx:x(coords[0][0]),cy:y(coords[0][1]),r:2,fill:stroke});
    }
  }
  for (const [px,py,number] of regionLabels) label(g,px,py+4,number,'middle',{class:'chart-label','font-weight':700});
  const px=x(params.rcBcg/100), py=y(params.rcGem/100);
  g.add('circle',{cx:px,cy:py,r:7,fill:'#fff',stroke:color.ink,'stroke-width':2.4});
  g.add('circle',{cx:px,cy:py,r:2.4,fill:color.ink});
  caption(g,left,14,'chart.rc.y','start');
  caption(g,(left+right)/2,g.height-5,'chart.rc.x');
  g.finish();
  const mapEvent=(event,allowOutside=false)=>{
    const rect=svg.getBoundingClientRect();
    const u=(event.clientX-rect.left-left)/(right-left), v=(bottom-(event.clientY-rect.top))/(bottom-top);
    if (!allowOutside && (u<-.02||v<-.02||u>1.02||v>1.02)) return null;
    const pct=n=>Math.round(Math.min(1,Math.max(0,n))*1000)/10;
    return {rcGem:pct(v),rcBcg:pct(u)};
  };
  return {mapEvent,statuses};
}
