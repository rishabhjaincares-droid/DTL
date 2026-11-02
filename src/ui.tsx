import { useEffect, useRef, useState, type ReactNode } from 'react';
import assetManifest from './assets.json';
import remainingAssets from './remaining-assets.json';

export function Icon({name,source='student'}:{name:string;source?:string}) {
  const key=source+'-img'+name;
  const asset=(remainingAssets as Record<string,{path:string}>)[key]??(assetManifest as Record<string,{path:string}>)[key];
  return asset ? <span className={'icon icon-'+name}><img src={asset.path} alt="" /></span> : null;
}
export function Badge({children,tone='purple'}:{children:ReactNode;tone?:string}) {return <span className={'badge '+tone}>{children}</span>}
export function Panel({title,subtitle,action,children,className=''}:{title?:string;subtitle?:string;action?:ReactNode;children:ReactNode;className?:string}) {return <section className={'panel '+className}>{title&&<div className="panel-heading"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>}{children}</section>}
export function Heading({eyebrow,title,subtitle,action}:{eyebrow:string;title:string;subtitle:string;action?:ReactNode}) {return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-subtitle">{subtitle}</p></div>{action}</div>}
export function Metrics({items}:{items:{label:string;value:string;note:string;icon:string;tone?:string}[]}){return <div className="metrics">{items.map(item=><section className="metric" key={item.label}><div className="metric-label">{item.label}<span className="metric-icon"><Icon name={item.icon}/></span></div><strong>{item.value}</strong><p className={item.tone??'green-text'}>{item.note}</p></section>)}</div>}
export function Chart({teacher=false}:{teacher?:boolean}) {
  const source=teacher?'4-60933':'student';
  const plotRef=useRef<HTMLDivElement>(null);
  const [scale,setScale]=useState(1);
  useEffect(()=>{const plot=plotRef.current;if(!plot)return;const observer=new ResizeObserver(entries=>setScale(entries[0].contentRect.width/612));observer.observe(plot);return()=>observer.disconnect();},[]);
  return <div className="chart"><div className="legend"><span><Icon name="Marker" source={source}/>{teacher?'Class average':'Your average'}</span><span><Icon name="Marker1" source={source}/>{teacher?'Attendance':'Class average'}</span></div><div className="chart-body"><div className="scale">{[100,75,50,25].map(n=><span key={n}>{n}</span>)}</div><div className="plot" ref={plotRef}><div className="gridlines">{[0,1,2,3].map(n=><i key={n}/>)}</div><div className="chart-layer area" style={{transform:`scaleX(${scale})`,width:612}}><Icon name="AverageArea" source={source}/></div><div className="chart-layer trend" style={{transform:`scaleX(${scale})`,width:612}}><Icon name="AverageTrend" source={source}/></div><div className="chart-layer comparison" style={{transform:`scaleX(${scale})`,width:612}}><Icon name="ComparisonTrend" source={source}/></div></div></div><div className="chart-weeks">{[2,4,6,8,10,12].map(n=><span key={n}>Week {n}</span>)}</div></div>;
}
export function useStored<T>(key:string,initial:T):[T,(value:T|((current:T)=>T))=>void] {
  const [value,setValue]=useState<T>(()=>{try {const saved=localStorage.getItem('scholarly:'+key); return saved?JSON.parse(saved):initial;}catch{return initial;}});
  useEffect(()=>{try{localStorage.setItem('scholarly:'+key,JSON.stringify(value));}catch{/* Storage may be disabled; the current session remains usable. */}},[key,value]);
  return [value,setValue];
}
export function Select({value,onChange,options,label}:{value:string;onChange:(value:string)=>void;options:string[];label:string}) {return <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{options.map(x=><option key={x}>{x}</option>)}</select>}
