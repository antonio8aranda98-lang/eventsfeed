'use client';
import { Shirt } from 'lucide-react';
import { isGoalkeeper } from '@/lib/allocation';
import type { EventTeam, Player } from '@/lib/model';
import './team-kit.css';

export default function TeamKitList({ team, players }: { team: EventTeam; players: Player[] }) {
  const present = players.filter(player => player.attendance === 'present' && player.team === team.id);
  const numbered = present.filter(player => player.number).length;
  const sorted = [...present].sort((a, b) => (Number(a.number) || Infinity) - (Number(b.number) || Infinity) || a.name.localeCompare(b.name, 'es'));
  return <section className="team-kit" aria-label={`Entrega de camisetas de ${team.name}`}>
    <header><span className="team-kit-icon"><Shirt size={25}/></span><div><h2>Entrega de camisetas · {team.name}</h2><p>{numbered}/{present.length} jugadores con dorsal · Porteros: 1 y 13 · Campo: 2–12 y 14–22</p></div></header>
    {!numbered && <p className="team-kit-hint">Al organizar los equipos automáticamente se asignará un dorsal a cada asistente.</p>}
    <ul>{sorted.map(player => <li key={player.id}><span className={'jersey-badge ' + (isGoalkeeper(player.position) ? 'keeper' : '')} aria-label={`Dorsal ${player.number || 'pendiente'}`}>{player.number || '—'}</span><div><strong>{player.name}</strong><span>{isGoalkeeper(player.position) ? 'Portero' : player.position || 'Posición sin indicar'}{!player.number ? ' · Sin dorsal' : ''}</span></div></li>)}</ul>
    {!present.length && <p className="team-kit-hint">Los asistentes de este equipo aparecerán aquí.</p>}
  </section>;
}
