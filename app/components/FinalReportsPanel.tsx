'use client';
import { useState } from 'react';
import { FileCheck2, Search } from 'lucide-react';
import { companyName, type EventInfo, type Player } from '@/lib/model';
import { decisionLabels, euros } from '@/lib/dossier';
import './final-reports.css';
export default function FinalReportsPanel({event,players,open}:{event:EventInfo;players:Player[];open:(p:Player)=>void}) {
 const [filter,setFilter]=useState('all'),[search,setSearch]=useState('');
 const hundra=event.company==='hundra';
 const statuses=hundra?['apto','no_apto']:['viable','no_viable','duda'];
 const present=players.filter(p=>p.attendance==='present');
 const decision=(p:Player)=>p.dossier?.finalReviewVersion===1 && p.dossier.reportCompany===(event.company||'united') ? p.dossier.decision || 'pending':'pending';
 const rows=present.filter(p=>(filter==='all'||(filter==='stale'?p.dossier?.stale:decision(p)===filter))&&p.name.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')));
 return <section className="panel final-reports"><header className="panel-heading"><div><span className="eyebrow">{companyName(event.company)}</span><h2><FileCheck2 size={20}/> Informes finales</h2><p>{hundra?'Decisión deportiva y motivo de cada jugador.':'Revisión de Antonio: carrera, inglés, coste y decisión final.'}</p></div><span>{present.length} asistentes</span></header>
 <div className="report-filters">{[['all','Todos'],['pending','Sin decisión'],...statuses.map(key=>[key,decisionLabels[key]]),['stale','Datos actualizados']].map(([key,label])=><button type="button" className={filter===key?'active':''} key={key} onClick={()=>setFilter(key)}>{label}<strong>{key==='all'?present.length:present.filter(p=>key==='stale'?p.dossier?.stale:decision(p)===key).length}</strong></button>)}</div>
 <div className="search-input"><Search size={17}/><input aria-label="Buscar en informes finales" placeholder="Buscar jugador…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 <div className="table-scroll"><table><thead><tr><th>JUGADOR</th><th>NIVEL DEPORTIVO</th>{!hundra&&<th>PRESUPUESTO / COSTE</th>}<th>DECISIÓN DE ANTONIO</th><th>MOTIVO / DATOS PENDIENTES</th><th/></tr></thead><tbody>{rows.map(p=>{const d=p.dossier,key=decision(p),scores=p.evaluation?.scores||[],complete=scores.length===4&&scores.every(n=>n!==null);return <tr key={p.id}><td><button className="player-name" onClick={()=>open(p)}><span><strong>{p.name}</strong><small>{p.position} · {p.club}</small></span></button></td><td>{complete?((scores as number[]).reduce((a,b)=>a+b,0)/4).toFixed(1)+' / 10':'Sin completar'}<small className="report-secondary">{p.evaluation?.category||'Sin categoría'}</small></td>{!hundra&&<td>{(p.dossierProfile?.budget??p.budgetAnnualEUR??0)>0?euros(p.dossierProfile?.budget??p.budgetAnnualEUR):'Presupuesto por confirmar'}<small className="report-secondary">{d?.analysisCostMin!=null&&d.analysisCostMax!=null?`${euros(d.analysisCostMin)} – ${euros(d.analysisCostMax)}`:'Coste sin estimar'}</small></td>}<td><span className={'report-status '+key}>{decisionLabels[key]||'Sin decisión'}</span>{d?.stale&&<small className="report-secondary">Revisar: fuentes actualizadas</small>}{d?.status==='draft'&&key!=='pending'&&<small className="report-secondary">Borrador</small>}</td><td className="report-reason">{key==='pending'?'Pendiente de revisión de Antonio':key==='duda'?d?.pendingChecks:d?.finalReason}</td><td><button className="btn small" onClick={()=>open(p)}>Revisar informe</button></td></tr>;})}</tbody></table></div>{rows.length===0&&<p className="small-empty">No hay jugadores en esta selección.</p>}
 </section>;
}
