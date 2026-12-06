import { safeCSV, teamAppearance, type EventInfo, type Player } from './model';
import { exitFormCSVHeaders, exitFormCSVRow, type ExitFormRecord } from './exit-form';
export type ExportKind = 'forms' | 'evaluations';
export type ManagedEvent = EventInfo & { deletedAt: number | null; playerCount: number; formCount: number; draftCount: number; evaluationCount: number };
export const attendanceLabel = (attendance: string) => attendance === 'present' ? 'Asiste' : attendance === 'absent' ? 'No asiste' : 'Pendiente';
export function eventCSVFilename(event: Pick<EventInfo, 'id' | 'name' | 'date'>, kind: ExportKind) {
  const slug = event.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'evento';
  const date = event.date.replace(/[^0-9-]/g, '') || 'sin-fecha';
  const id = event.id.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 8);
  return `${date}-${slug}-${id}-${kind === 'forms' ? 'formularios' : 'valoraciones'}.csv`;
}
export function buildEventCSV(event: EventInfo, players: Player[], forms: Record<string, ExitFormRecord>, kind: ExportKind) {
  const prefix = ['Evento', 'Fecha del evento', 'ID del jugador', 'Asistencia'];
  if (kind === 'forms') {
    return safeCSV([[...prefix, ...exitFormCSVHeaders, 'Última actualización del formulario'], ...players.map(player => {
      const form = forms[player.id];
      return [event.name, event.date, player.id, attendanceLabel(player.attendance), ...exitFormCSVRow({ ...player, exitForm: form || player.exitForm }, teamAppearance(player.team, event.teamSettings).name, form), form?.updated ? new Date(form.updated).toISOString() : ''];
    })]);
  }
  return safeCSV([[...prefix, 'Jugador', 'Año de nacimiento', 'Equipo actual', 'Liga actual', 'Posición', 'Teléfono', 'Equipo del evento', 'Dorsal', 'Estado de la valoración', 'Físico', 'Imagen', 'Técnico', 'Táctico', 'Categoría recomendada', 'Comentarios', 'Goles', 'Última actualización de la valoración'], ...players.map(player => {
    const evaluation = player.evaluation;
    const status = !evaluation ? 'Sin valoración' : evaluation.scores.every(n => n !== null) && evaluation.category ? 'Completa' : 'Borrador';
    return [event.name, event.date, player.id, attendanceLabel(player.attendance), player.name, player.birthyear, player.club, player.currentLeague, player.position, player.phone, teamAppearance(player.team, event.teamSettings).name, player.number, status, ...(evaluation?.scores || [null, null, null, null]), evaluation?.category, evaluation?.comment, player.goals, evaluation?.updated ? new Date(evaluation.updated).toISOString() : ''];
  })]);
}
