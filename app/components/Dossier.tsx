'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, Eye, X } from 'lucide-react';
import type { Player } from '@/lib/model';
import { autoDossier, classifyStudies, sourceStudies, sourceDegree, sourceEnglish } from '@/lib/dossier-auto';
import { dossierIssues, euros, type DossierData, type DossierPayload } from '@/lib/dossier';
import './dossier.css';
type Props = { player: Player; demo: boolean; load: (id: string) => Promise<DossierPayload>; save: (id: string, data: DossierData, version: number, status: 'draft' | 'reviewed', source: DossierPayload['source']) => Promise<DossierPayload>; close: () => void };
export default function Dossier({ player, demo, load, save, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [payload, setPayload] = useState<DossierPayload | null>(null), [choice, setChoice] = useState<boolean | null>(null);
  const [min, setMin] = useState<number | null>(null), [max, setMax] = useState<number | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [preview, setPreview] = useState('');
  const [saved, setSaved] = useState(''); const key = JSON.stringify([choice, min, max]), dirty = saved !== '' && key !== saved;
  const live = useRef({ busy, dirty, close }); live.current = { busy, dirty, close };
  function dismiss() { if (!live.current.busy && (!live.current.dirty || confirm('Hay decisiones sin guardar. ¿Cerrar la ficha?'))) live.current.close(); }
  useEffect(() => { const focus = document.activeElement as HTMLElement | null; dialog.current?.showModal(); const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; const warn = (e: BeforeUnloadEvent) => { if (live.current.dirty) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', warn); return () => { document.body.style.overflow = overflow; dialog.current?.close(); focus?.focus(); window.removeEventListener('beforeunload', warn); }; }, []);
  useEffect(() => { let active = true; load(player.id).then(result => { if (!active) return; const d = result.record?.data; const values = [d?.academicDecisionVersion === 2 ? d.careerRecommended ?? null : null, d?.annualCostMin ?? null, d?.annualCostMax ?? null] as const; setPayload(result); setChoice(values[0]); setMin(values[1]); setMax(values[2]); setSaved(JSON.stringify(values)); }).catch(e => { if (active) setError(e.message); }); return () => { active = false; }; }, [player.id]);
  useEffect(() => { return () => { if (preview) URL.revokeObjectURL(preview); }; }, [preview]);
  const source = payload?.source, track = source ? classifyStudies(sourceStudies(source)) : null;
  const data = source ? autoDossier(source, { careerRecommended: choice, annualCostMin: min, annualCostMax: max }) : null;
  const issues = data && source ? dossierIssues(data, source) : [];
  async function generate(download: boolean) {
    if (!source || !data || !payload) return;
    setBusy(true); setError('');
    try {
      const module = await import('@/lib/dossier-pdf');
      if (!download) { const bytes = await module.buildDossierPDF({ data, source, status: 'reviewed', version: payload.record?.version || 0, updated: Date.now() }, demo); setPreview(URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }))); return; }
      const result = await save(player.id, data, payload.record?.version || 0, 'reviewed', source);
      setPayload(result); setSaved(key);
      if (demo) { await module.downloadDossierPDF(result.record!, true); return; }
      const fresh = await load(player.id);
      if (!fresh.record || fresh.stale || fresh.record.version !== result.record!.version) throw Error('Los datos han cambiado. Vuelve a abrir la ficha antes de descargar.');
      await module.downloadDossierPDF(fresh.record, demo);
    } catch (e: any) { setError(e.message || 'No se ha podido generar la ficha.'); } finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="dossier-modal auto-dossier" aria-labelledby="dossier-title" onCancel={e => { e.preventDefault(); dismiss(); }}><header className="dossier-header"><div><span className="eyebrow">FICHA USA AUTOMÁTICA · UNA HOJA</span><h2 id="dossier-title">{player.name}</h2><p>{track ? `${track.programme}${track.year ? ' · Agosto ' + track.year : ''}` : 'Cargando datos…'}</p></div><button className="icon-btn" aria-label="Cerrar ficha USA" disabled={busy} onClick={dismiss}><X size={23}/></button></header>
    {!source || !data ? <div className="dossier-body"><p role="status">{error || 'Uniendo inscripción, valoración y formulario…'}</p></div> : <><div className="dossier-body">
      {demo && <p className="dossier-note">Ejemplo ficticio. No modifica datos reales.</p>}
      {payload?.stale && <p className="dossier-note">Las fuentes han cambiado. El contenido se ha regenerado con los datos actuales; revisa estas decisiones antes de descargar.</p>}
      <div className="dossier-program"><strong>Agosto {track?.year || 'por confirmar'}</strong><p>{track?.reason} El nombre del programa solo aparece en administración; no se imprime en la ficha.</p></div>
      <section><h3>Solo tienes que decidir esto</h3><div className="dossier-readonly"><strong>Carrera solicitada</strong><p>{sourceDegree(source) || 'Sin indicar'}</p></div><fieldset className="career-choice"><legend>¿La carrera se convalida en España?</legend><button type="button" className={'btn' + (choice === true ? ' primary' : '')} aria-pressed={choice === true} disabled={busy} onClick={() => { setChoice(true); setPreview(''); }}>Sí, se convalida</button><button type="button" className={'btn' + (choice === false ? ' primary' : '')} aria-pressed={choice === false} disabled={busy} onClick={() => { setChoice(false); setPreview(''); }}>No se convalida</button></fieldset>
      {track?.year === '2028' ? <fieldset className="dossier-range"><legend>Coste anual después de beca (€)</legend><label className="field">Desde<input type="number" min={0} max={1000000} step="0.01" value={min ?? ''} disabled={busy} onChange={e => { setMin(e.target.value === '' ? null : Number(e.target.value)); setPreview(''); }}/></label><label className="field">Hasta<input type="number" min={0} max={1000000} step="0.01" value={max ?? ''} disabled={busy} onChange={e => { setMax(e.target.value === '' ? null : Number(e.target.value)); setPreview(''); }}/></label></fieldset> : track?.year === '2027' ? <p className="dossier-note">Se imprime automáticamente la referencia general de <strong>8.000–12.000 € al año</strong>, sin asegurar una oferta ni un coste individual.</p> : <p className="error">Falta aclarar los estudios actuales en la ficha del jugador. No se asignará una fecha por suposición.</p>}
      <p className="dossier-help">Presupuesto declarado: {euros(source.form?.data.budgetAnnualEUR)} al año. El contenido de inglés, fútbol, seguros, alojamiento, trabajo, honorarios y tiempos ya está preparado.</p></section>
      <details className="dossier-source"><summary>Datos y contenido generado</summary><p><strong>Estudios actuales:</strong> {sourceStudies(source) || 'Sin indicar'}</p><p><strong>Inglés declarado:</strong> {sourceEnglish(source).toUpperCase() || 'Sin indicar'}</p><p><strong>Feedback del evento:</strong> {data.eventFeedback}</p><p><strong>Carrera:</strong> {data.academicVerdict}</p><p><strong>Inglés:</strong> {data.englishVerdict}</p><p><strong>Tiempos:</strong> {data.nextSteps}</p><p className="dossier-help">El feedback resume las palabras del entrenador. Los tres listados se vinculan al mismo jugador dentro del evento.</p></details>
      {issues.length > 0 && <div className="dossier-source"><strong>Pendiente para generar la ficha</strong><ul>{issues.map(i => <li key={i}>{i}</li>)}</ul></div>}
      {error && <p className="error" role="alert">{error}</p>}
      {preview && <iframe className="onepage-preview" title="Vista previa de la ficha USA de una página" src={preview}/>}
    </div><footer className="dossier-footer"><button className="btn" disabled={busy || issues.length > 0} onClick={() => generate(false)}><Eye size={17}/> Vista previa</button><button className="btn primary" disabled={busy || issues.length > 0} onClick={() => generate(true)}><Download size={17}/>{busy ? 'Preparando ficha…' : 'Guardar y descargar ficha'}</button></footer></>}
  </dialog>;
}
function playerTrack(p: Player) { return classifyStudies(p.dossierProfile?.studies || p.currentStudies || ''); }
export function DossiersPanel({ players, open }: { players: Player[]; open: (p: Player) => void }) {
  const [search, setSearch] = useState(''), [group, setGroup] = useState('2027'), [expanded, setExpanded] = useState(false);
  const present = players.filter(p => p.attendance === 'present'), visible = present.filter(p => playerTrack(p).year === group && p.name.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')));
  return <section className="dossiers-panel panel" aria-label="Fichas USA automáticas"><header><div><span className="eyebrow">INSCRIPCIÓN + VALORACIÓN + FORMULARIO</span><h2>Fichas USA de una hoja</h2><p>Clasificación automática por estudios. Confirma la convalidación y, solo para 2028, indica la horquilla.</p></div></header><div className="dossier-groups">{[['2027','Performance · 2027'],['2028','Premium · 2028'],['','Revisar datos']].map(([key,label]) => <button className={'btn'+(group===key?' primary':'')} key={key} aria-pressed={group===key} onClick={()=>{setGroup(key);setExpanded(false);}}>{label} <strong>{present.filter(p=>playerTrack(p).year===key).length}</strong></button>)}</div><label className="field">Buscar jugador<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Nombre del jugador"/></label><div className="dossiers-list">{(expanded ? visible : visible.slice(0, 8)).map(p => <article key={p.id}><div><strong>{p.name}</strong><small>{p.dossierProfile?.studies || p.currentStudies || 'Estudios actuales sin indicar'} · {p.dossierProfile?.degree || p.desiredDegree || 'Carrera sin indicar'}</small></div><span>{p.dossier?.formatVersion === 2 && p.dossier.academicDecisionVersion === 2 && !p.dossier.stale ? 'Ficha guardada' : p.exitForm?.status !== 'submitted' ? 'Formulario pendiente' : !p.evaluation ? 'Valoración pendiente' : 'Por preparar'}</span><button className="btn" onClick={() => open(p)} aria-label={'Ficha USA de ' + p.name}>Preparar ficha</button></article>)}{!visible.length && <p>No hay asistentes en este grupo con los filtros actuales.</p>}{visible.length > 8 && <button className="text-btn" onClick={() => setExpanded(!expanded)}>{expanded ? 'Mostrar menos' : `Ver los ${visible.length} jugadores`}</button>}</div></section>;
}
