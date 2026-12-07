'use client';
import { companyName } from '@/lib/model';
import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, LoaderCircle, RotateCcw, Trash2, X } from 'lucide-react';
import type { ExportKind, ManagedEvent } from '@/lib/event-export';
import './event-manager.css';
type Props = { selectedId?: string; demo: boolean; load: () => Promise<ManagedEvent[]>; download: (event: ManagedEvent, kind: ExportKind) => Promise<void>; trash: (event: ManagedEvent) => Promise<void>; restore: (event: ManagedEvent) => Promise<void>; close: () => void };
export default function EventManager({ selectedId, demo, load, download, trash, restore, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [events, setEvents] = useState<ManagedEvent[]>([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [company,setCompany]=useState('all');
  const [tab, setTab] = useState('active'), [search, setSearch] = useState(''), [confirmId, setConfirmId] = useState(''), [confirmation, setConfirmation] = useState(''), [message, setMessage] = useState('');
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal(); const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    load().then(setEvents).catch(error => setError(error.message)).finally(() => setLoading(false));
    return () => { document.body.style.overflow = overflow; dialog.current?.close(); previous?.focus(); };
  }, []);
  async function action(event: ManagedEvent, operation: ExportKind | 'trash' | 'restore') {
    setBusy(event.id + operation); setError(''); setMessage('');
    try {
      if (operation === 'forms' || operation === 'evaluations') {
        await download(event, operation); setMessage(`${operation === 'forms' ? 'Formularios' : 'Valoraciones'} descargados: ${event.name}.`);
      } else {
        if (demo) setEvents(previous => previous.map(item => item.id === event.id ? { ...item, deletedAt: operation === 'trash' ? Date.now() : null } : item));
        else { await (operation === 'trash' ? trash(event) : restore(event)); setEvents(await load()); }
        setConfirmId(''); setConfirmation(''); setMessage(operation === 'trash' ? 'Evento enviado a la papelera. Puedes restaurarlo desde la pestaña Papelera.' : 'Evento restaurado. Las tablets pueden volver a entrar con sus PIN.');
      }
    } catch (error: any) { setError(error.message || 'No se ha podido completar la operación.'); }
    finally { setBusy(''); }
  }
  const filtered = events.filter(e=>company==='all'||(e.company||'united')===company).filter(event => (tab === 'trash' ? !!event.deletedAt : !event.deletedAt) && (event.name + ' ' + event.location + ' ' + event.date).toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')));
  return <dialog ref={dialog} className="event-manager" aria-labelledby="event-manager-title" onCancel={e => { if (busy) e.preventDefault(); else close(); }}>
    <header><div><span className="eyebrow">EVENTSFEED · ADMINISTRACIÓN</span><h2 id="event-manager-title"><FolderOpen size={24}/> Mis eventos</h2><p>Descarga formularios y valoraciones por separado, o gestiona los eventos creados.</p></div><button className="icon-btn" type="button" aria-label="Cerrar mis eventos" disabled={!!busy} onClick={close}><X size={23}/></button></header>
    <div className="event-manager-content">
      {demo && <p className="event-manager-note">Modo ejemplo: las descargas contienen jugadores ficticios. El borrado y la restauración solo se simulan en esta ventana.</p>}
      <div className="event-manager-tabs" role="group" aria-label="Listado de eventos"><button className={tab === 'active' ? 'selected' : ''} aria-pressed={tab === 'active'} onClick={() => { setTab('active'); setConfirmId(''); setConfirmation(''); }}>Eventos <span>{events.filter(e => !e.deletedAt).length}</span></button><button className={tab === 'trash' ? 'selected' : ''} aria-pressed={tab === 'trash'} onClick={() => { setTab('trash'); setConfirmId(''); setConfirmation(''); }}>Papelera <span>{events.filter(e => e.deletedAt).length}</span></button></div>
      <label className="event-manager-search">Empresa<select aria-label="Filtrar eventos por empresa" value={company} onChange={e=>setCompany(e.target.value)}><option value="all">Todas las empresas</option><option value="hundra">Hundra</option><option value="united">United Sports Agency</option></select></label><label className="event-manager-search">Buscar evento<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Nombre, fecha o ubicación"/></label>
      {error && <p className="error" role="alert">{error}</p>}{message && <p className="event-manager-message" role="status">{message}</p>}
      {loading ? <p className="event-manager-loading" role="status"><LoaderCircle className="spin" size={21}/> Cargando eventos…</p> : <div className="event-manager-list">{filtered.map(event => <article className="event-manager-card" key={event.id} aria-label={event.name}>
        <div className="event-manager-card-title"><h3>{event.name}</h3><span>{companyName(event.company)}</span>{!event.deletedAt && selectedId === event.id && <span>Evento seleccionado</span>}</div>
        <p>{event.date ? new Date(event.date + 'T12:00:00').toLocaleDateString('es-ES') : 'Fecha sin indicar'}{event.location ? ' · ' + event.location : ''} · {event.deletedAt ? 'En la papelera' : event.status === 'closed' ? 'Cerrado' : event.status === 'live' ? 'En juego' : 'Preparación'}</p>
        <div className="event-manager-counts"><span><b>{event.playerCount}</b> inscritos</span><span><b>{event.formCount}</b> formularios completados{event.draftCount ? ` · ${event.draftCount} borradores` : ''}</span><span><b>{event.evaluationCount}</b> con valoración</span></div>
        <div className="event-manager-actions"><button className="btn" disabled={!!busy} onClick={() => action(event, 'forms')}><Download size={17}/> Descargar formularios</button><button className="btn" disabled={!!busy} onClick={() => action(event, 'evaluations')}><Download size={17}/> Descargar valoraciones</button>{event.deletedAt ? <button className="btn" disabled={!!busy} onClick={() => action(event, 'restore')}><RotateCcw size={17}/> Restaurar evento</button> : <button className="btn event-trash-button" disabled={!!busy} onClick={() => { setConfirmId(event.id); setConfirmation(''); setMessage(''); }}><Trash2 size={17}/> Borrar evento</button>}</div>
        {confirmId === event.id && <form className="event-trash-confirm" onSubmit={e => { e.preventDefault(); if (confirmation === event.name) action(event, 'trash'); }}><h4>¿Borrar «{event.name}»?</h4><p>Se retirará de la lista y las tablets perderán su sesión. Sus jugadores, formularios y valoraciones quedarán en la papelera para poder restaurarlos. Puedes descargar los datos antes con los botones de arriba.</p><label>Escribe el nombre exacto del evento<input autoComplete="off" required value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={!!busy}/></label><div><button type="button" className="btn" disabled={!!busy} onClick={() => { setConfirmId(''); setConfirmation(''); }}>Cancelar</button><button className="btn event-trash-button" disabled={!!busy || confirmation !== event.name}>{busy ? <LoaderCircle className="spin" size={17}/> : <Trash2 size={17}/>} Confirmar borrado</button></div></form>}
      </article>)}{!filtered.length && <p className="event-manager-empty">{search ? 'No hay eventos que coincidan con la búsqueda.' : tab === 'trash' ? 'La papelera está vacía.' : 'No hay eventos. Puedes crear uno desde «Nuevo evento».'}</p>}</div>}
      <p className="event-manager-footnote">Archivos CSV compatibles con Excel y Google Sheets. Cada descarga incluye todos los inscritos del evento, con su asistencia y estado del formulario o de la valoración.</p>
    </div>
  </dialog>;
}
