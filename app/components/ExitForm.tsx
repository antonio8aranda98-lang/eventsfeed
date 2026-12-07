'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, CheckCheck, ClipboardList, LoaderCircle, Save, X } from 'lucide-react';
import type { Player } from '@/lib/model';
import { emptyExitAnswers, englishLevels, exitStatus, gradeCourses, videoOptions, type ExitAnswers, type ExitFormRecord, type GradeKey } from '@/lib/exit-form';
import './exit-form.css';

type Props = {
  player: Player; teamName: string; eventName: string; closed: boolean; demo: boolean;
  load: (id: string) => Promise<ExitFormRecord | null>;
  save: (id: string, data: ExitAnswers, version: number, submit: boolean) => Promise<ExitFormRecord>;
  onClose: () => void;
};
export default function ExitForm({ player, teamName, eventName, closed, demo, load, save, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), firstInput = useRef<HTMLInputElement>(null);
  const [answers, setAnswers] = useState(() => emptyExitAnswers(player.club, player.currentLeague));
  const [saved, setSaved] = useState(''), [version, setVersion] = useState(0), [status, setStatus] = useState<string>('');
  const [loading, setLoading] = useState(true), [working, setWorking] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState(''), [sent, setSent] = useState(false);
  const dirty = saved !== '' && JSON.stringify(answers) !== saved;
  const dirtyRef = useRef(false); dirtyRef.current = dirty;
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const workingRef = useRef(false); workingRef.current = working;
  function close() { if (!workingRef.current && (!dirtyRef.current || confirm('Hay respuestas sin guardar. ¿Salir del formulario?'))) closeRef.current(); }
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    const oldOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = oldOverflow; dialog.current?.close(); previousFocus?.focus(); };
  }, []);
  useEffect(() => {
    let active = true;
    load(player.id).then(form => {
      if (!active) return;
      const initial = form?.data || emptyExitAnswers(player.club, player.currentLeague);
      setAnswers(initial); setSaved(JSON.stringify(initial)); setVersion(form?.version || 0); setStatus(form?.status || ''); setLoading(false);
    }).catch(error => { if (active) { setError(error.message); setLoading(false); } });
    return () => { active = false; };
  }, [player.id]);
  useEffect(() => { if (!loading && saved) firstInput.current?.focus(); }, [loading]);
  useEffect(() => { const warn = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ''; } }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, []);
  function change<K extends keyof ExitAnswers>(key: K, value: ExitAnswers[K]) { setAnswers(previous => ({ ...previous, [key]: value })); setMessage(''); }
  function grade(key: GradeKey, value: ExitAnswers['grades'][GradeKey]) { setAnswers(previous => ({ ...previous, grades: { ...previous.grades, [key]: value } })); setMessage(''); }
  async function persist(submit: boolean) {
    setWorking(true); setError(''); setMessage('');
    try {
      const result = await save(player.id, answers, version, submit);
      setVersion(result.version); setAnswers(result.data); setSaved(JSON.stringify(result.data)); setStatus(result.status);
      if (submit) setSent(true); else setMessage('Borrador guardado. Puedes continuar más tarde desde esta tablet.');
    } catch (error: any) { setError(error.message || 'No se ha podido guardar. Las respuestas siguen aquí; vuelve a intentarlo.'); }
    finally { setWorking(false); }
  }
  const disabled = working || closed;
  return <dialog ref={dialog} className="exit-form-modal" aria-labelledby="exit-form-title" onCancel={e => { e.preventDefault(); close(); }}>
    <header className="exit-form-header"><div><span className="eyebrow">ANTES DE SALIR DEL CAMPO</span><h2 id="exit-form-title">{sent ? 'Formulario completado' : 'Tu siguiente paso empieza aquí.'}</h2><p><strong>{player.name}</strong> · {teamName}</p><small>{eventName}</small></div><button className="icon-btn" aria-label="Cerrar formulario" type="button" disabled={working} onClick={close}><X size={23}/></button></header>
    {loading ? <div className="exit-form-loading" role="status"><LoaderCircle size={24} className="spin"/> Cargando formulario…</div> : sent ? <div className="exit-form-success" role="status"><CheckCheck size={48}/><h3>¡Gracias, {player.name.split(' ')[0]}!</h3><p>{demo ? 'Has completado el formulario de ejemplo.' : 'Tus respuestas se han guardado para este evento.'} El entrenador ya puede ver que lo has completado.</p><p>Devuelve la tablet al entrenador.</p><button className="btn primary" onClick={onClose}>Volver al equipo</button></div> : !saved ? <div className="exit-form-loading"><p className="error" role="alert">{error}</p><button className="btn" onClick={onClose}>Volver al equipo</button></div> : <form onSubmit={e => { e.preventDefault(); persist(true); }}>
      <div className="exit-form-content">
        {demo && <p className="exit-form-note">Modo ejemplo: las respuestas son ficticias y se perderán al salir.</p>}
        {closed && <p className="exit-form-note">Evento cerrado. Puedes consultar las respuestas. Antonio puede reabrirlo para modificarlas.</p>}
        <p className="exit-form-intro">Rellena este formulario antes de irte. Puedes indicar datos aproximados. Todos los apartados necesitan una respuesta para marcarlo como completado.</p>
        <section className="exit-form-section"><h3><ClipboardList size={19}/> Tu fútbol y tus datos</h3><div className="exit-form-grid">
          <label className="field">Equipo actual<input ref={firstInput} required maxLength={300} value={answers.club} disabled={disabled} onChange={e => change('club', e.target.value)} placeholder="Si no tienes: Sin equipo"/></label>
          <label className="field">Liga actual<input required maxLength={300} value={answers.league} disabled={disabled} onChange={e => change('league', e.target.value)} placeholder="Ej.: Primera juvenil · Madrid"/></label>
          <label className="field">Peso aproximado (kg)<input required type="number" inputMode="decimal" min={10} max={350} step="0.1" value={answers.weightKg ?? ''} disabled={disabled} onChange={e => change('weightKg', e.target.value === '' ? null : Number(e.target.value))} placeholder="Ej.: 72"/></label>
          <label className="field">Altura aproximada (cm)<input required type="number" inputMode="decimal" min={50} max={250} step="0.1" value={answers.heightCm ?? ''} disabled={disabled} onChange={e => change('heightCm', e.target.value === '' ? null : Number(e.target.value))} placeholder="Ej.: 178"/></label>
        </div></section>
        <section className="exit-form-section"><h3>Tu futuro académico</h3><div className="exit-form-grid">
          <label className="field">Nivel de inglés estimado<select required value={answers.english} disabled={disabled} onChange={e => change('english', e.target.value as ExitAnswers['english'])}><option value="">Seleccionar nivel</option>{englishLevels.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
          <label className="field">Carrera universitaria deseada<input required maxLength={300} value={answers.degree} disabled={disabled} onChange={e => change('degree', e.target.value)} placeholder="Si aún no lo sabes: Por decidir"/></label>
        </div><div className="exit-form-grid"><label className="field">¿Qué estás estudiando actualmente?<input required maxLength={300} value={answers.currentStudies || ''} disabled={disabled} onChange={e => change('currentStudies', e.target.value)} placeholder="Ej.: 2.º Bachillerato, 1.º FP superior…"/></label><label className="field">¿En qué año esperas terminar esos estudios?<input type="number" min={2026} max={2040} value={answers.expectedGraduationYear ?? ''} disabled={disabled} onChange={e => change('expectedGraduationYear', e.target.value === '' ? null : Number(e.target.value))} placeholder="Ej.: 2027"/></label></div><p className="exit-form-help">Estos datos ayudan a orientar la fecha de salida. Antonio confirmará el año y el programa contigo.</p><p className="exit-form-help">Notas medias aproximadas de 0 a 10. Para los cursos que no hayas hecho, elige «No cursado»; si no recuerdas la nota, elige «No lo recuerdo».</p>
        <div className="exit-form-grades">{gradeCourses.map(([key, label]) => <div className="exit-form-grade" key={key}><label className="field">{label}<select required aria-label={`Situación de ${label}`} value={answers.grades[key].kind} disabled={disabled} onChange={e => grade(key, { kind: e.target.value as ExitAnswers['grades'][GradeKey]['kind'], value: null })}><option value="">Seleccionar</option><option value="grade">Indicar nota aproximada</option><option value="not_taken">No cursado</option><option value="unknown">No lo recuerdo</option></select></label>{answers.grades[key].kind === 'grade' && <label className="field exit-grade-number">Nota de {label}<input required type="number" inputMode="decimal" min={0} max={10} step="0.01" value={answers.grades[key].value ?? ''} disabled={disabled} onChange={e => grade(key, { kind: 'grade', value: e.target.value === '' ? null : Number(e.target.value) })} placeholder="0–10"/></label>}</div>)}</div></section>
        <section className="exit-form-section"><h3>Vídeo y presupuesto</h3><label className="field">¿Tienes vídeo de mejores jugadas o material para hacerlo pronto?<select required value={answers.video} disabled={disabled} onChange={e => change('video', e.target.value as ExitAnswers['video'])}><option value="">Seleccionar opción</option>{videoOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label className="field">Presupuesto máximo anual (€)<input required type="number" inputMode="decimal" min={0} max={1000000} step="0.01" value={answers.budgetAnnualEUR ?? ''} disabled={disabled} onChange={e => change('budgetAnnualEUR', e.target.value === '' ? null : Number(e.target.value))} placeholder="Cantidad máxima aproximada al año"/></label></section>
        {message && <p className="exit-form-message" role="status"><Check size={18}/>{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <footer className="exit-form-footer"><span className={'exit-status ' + (status || 'pending')}>{status === 'submitted' ? 'Completado' : status === 'draft' ? 'Borrador' : 'Pendiente'}{dirty ? ' · Cambios sin guardar' : ''}</span><div><button type="button" className="btn" disabled={disabled} onClick={() => persist(false)}><Save size={17}/> Guardar borrador</button><button className="btn primary" disabled={disabled}>{working ? <LoaderCircle className="spin" size={17}/> : <CheckCheck size={18}/>} {status === 'submitted' ? 'Guardar y confirmar' : 'Enviar formulario'}</button></div></footer>
    </form>}
  </dialog>;
}

export function ExitFormsPanel({ players, teamName, open, exportCSV }: { players: Player[]; teamName: (id: number) => string; open: (player: Player) => void; exportCSV?: () => void }) {
  const [filter, setFilter] = useState('pending'), [search, setSearch] = useState(''), [showAll, setShowAll] = useState(false);
  const present = players.filter(p => p.attendance === 'present');
  const completed = present.filter(p => p.exitForm?.status === 'submitted').length;
  const visible = present.filter(p => (filter === 'all' || (filter === 'completed' ? p.exitForm?.status === 'submitted' : p.exitForm?.status !== 'submitted')) && p.name.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')));
  return <section className="exit-forms-panel" aria-label="Formularios de salida"><header><div><span className="eyebrow">ANTES DE VOLVER A CASA</span><h2>Formularios de salida</h2><p><strong>{completed}/{present.length}</strong> completados · <strong>{present.length - completed}</strong> pendientes</p></div>{exportCSV && <button className="btn" onClick={exportCSV}>Exportar respuestas CSV</button>}</header><div className="exit-forms-tools"><label>Ver formularios<select aria-label="Filtrar formularios" value={filter} onChange={e => setFilter(e.target.value)}><option value="pending">Pendientes y borradores</option><option value="completed">Completados</option><option value="all">Todos los asistentes</option></select></label><label>Buscar jugador<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Nombre del jugador"/></label></div><div className="exit-forms-list">{(showAll ? visible : visible.slice(0, 6)).map(p => <article className="exit-forms-player" key={p.id}><div><strong>{p.name}</strong><small>{teamName(p.team)} · {p.position || 'Sin posición'}</small></div><span className={'exit-status ' + (p.exitForm?.status || 'pending')}>{exitStatus(p.exitForm)}</span><button className="btn" aria-label={`Formulario de salida de ${p.name}`} onClick={() => open(p)}>{p.exitForm?.status === 'submitted' ? 'Ver formulario' : p.exitForm ? 'Continuar formulario' : 'Rellenar formulario'}</button></article>)}{visible.length > 6 && <button className="exit-forms-more" onClick={() => setShowAll(value => !value)}>{showAll ? 'Mostrar menos' : `Ver los ${visible.length - 6} jugadores restantes`}</button>}{!visible.length && <p className="exit-forms-empty">{!present.length ? 'Aquí aparecerán los jugadores marcados como «Asiste».' : filter === 'pending' && !search ? '¡Todo listo! Todos los asistentes han completado el formulario.' : 'No hay jugadores que coincidan con este filtro.'}</p>}</div></section>;
}
