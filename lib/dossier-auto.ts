import type { DossierSource, DossierData } from './dossier';
export type Track = { year: '' | '2027' | '2028'; programme: 'Performance' | 'Premium' | 'Revisar datos'; studies: string; reason: string };
const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ºª°.,¿?()/_-]/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').replace(/\s+/g, ' ').trim().replace(/\bf p\b/g, 'fp');
export function classifyStudies(studies: string): Track {
  const n = norm(studies || '');
  if (!n || ['no se', 'por confirmar', 'sin indicar', 'pendiente', 'desconocido', 'por decidir', 'no lo recuerdo'].includes(n)) return { year: '', programme: 'Revisar datos', studies, reason: 'Falta el curso actual.' };
  const first = /\b(1|1er|primero|primer|primera|i)\b/.test(n);
  const bach = /\b(bachillerato|bachiller|bach)\b/.test(n);
  const medium = /\b(medio|media|gm|cfgm|fpm)\b/.test(n);
  const fp = /\b(fp|formacion profesional|grado|ciclo|gm|cfgm|fpm)\b/.test(n);
  if (first && (bach || (fp && medium))) return { year: '2028', programme: 'Premium', studies, reason: bach ? '1.º Bachillerato: salida en agosto de 2028.' : '1.º FP de grado medio: salida en agosto de 2028.' };
  if ((bach && !/\b(2|2do|segundo|segunda|finalizado|terminado|completado)\b/.test(n)) || (first && fp && !medium && !/\b(superior|gs)\b/.test(n))) return { year: '', programme: 'Revisar datos', studies, reason: 'El curso no distingue el año o el grado de FP.' };
  return { year: '2027', programme: 'Performance', studies, reason: 'Otros estudios: salida en agosto de 2027.' };
}
export function sourceStudies(s: DossierSource) { return s.form?.data.currentStudies?.trim() || s.player.currentStudies?.trim() || ''; }
export function sourceDegree(s: DossierSource) { return s.form?.data.degree?.trim() || s.player.desiredDegree?.trim() || ''; }
export function sourceEnglish(s: DossierSource) { return s.form?.data.english || normalizeEnglish(s.player.englishLevel || ''); }
export function normalizeEnglish(value: string) { const n = norm(value); if (/\bc1\b/.test(n)) return 'c1'; if (/\bb2\b/.test(n)) return 'b2'; if (/\bb1\b/.test(n)) return 'b1'; return ['none', 'sin nivel', 'ninguno', 'a1', 'a2'].includes(n) ? 'none' : ''; }
export function feedback(s: DossierSource) {
  const comment = s.evaluation?.comment?.replace(/\s+/g, ' ').trim() || '';
  if (comment) {
    // Extract the trainer's actual words; never infer personality or invent observations.
    const sentences = comment.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [comment];
    const improvement = sentences.slice(1).find(sentence => /mejor|trabaj|desarroll|falta|debe|necesit|pulir/.test(norm(sentence)));
    const selected = improvement ? [sentences[0], improvement] : sentences.slice(0, 2);
    let summary = '';
    for (const sentence of selected) { if ((summary + sentence).length > 260) break; summary += sentence; }
    if (!summary) { const words = comment.split(' '); for (const word of words) { if ((summary + ' ' + word).length > 245) break; summary += (summary ? ' ' : '') + word; } summary += '…'; }
    return summary.trim();
  }
  const scores = s.evaluation?.scores || [], labels = ['físico', 'imagen', 'técnica', 'táctica'];
  const entries = scores.map((value, i) => ({ value, label: labels[i] })).filter(e => e.value != null).sort((a, b) => b.value! - a.value!);
  return entries.length ? `La nota más alta del evento fue ${entries[0].label} (${entries[0].value}/10). ${s.evaluation?.category ? 'Categoría orientativa: ' + s.evaluation.category + '.' : 'La valoración de categoría está pendiente.'}` : 'Todavía no hay observaciones del entrenador para resumir.';
}
export type Decisions = { careerRecommended: boolean | null; annualCostMin: number | null; annualCostMax: number | null };
export function autoDossier(s: DossierSource, decision: Decisions): DossierData {
  const track = classifyStudies(sourceStudies(s)), level = sourceEnglish(s);
  const academic = decision.careerRecommended === true ? `Recomendamos explorar ${sourceDegree(s)} en USA. Revisaremos los requisitos de admisión, el plan de estudios y, si procede, el reconocimiento del título en España.` : decision.careerRecommended === false ? `No recomendamos ${sourceDegree(s)} como primera vía en USA para este caso. Conviene estudiar alternativas y revisar las convalidaciones o la habilitación profesional antes de elegir.` : 'Antonio debe marcar si recomienda la carrera solicitada.';
  return {
    formatVersion: 2, careerRecommended: decision.careerRecommended,
    departureYear: track.year, currentStudies: track.studies, eventFeedback: feedback(s),
    sportsVerdict: 'NCAA DI es un objetivo de nivel muy alto para esta etapa. Centraremos la búsqueda en NCAA DII, NAIA y NJCAA, según tu perfil, vídeo, elegibilidad e interés de los entrenadores.',
    targetLeagues: 'NCAA DII, NAIA y NJCAA', scholarshipMin: null, scholarshipMax: null,
    englishVerdict: level === 'b2' || level === 'c1' ? `Nivel declarado ${level.toUpperCase()}: preparado para afrontar el Duolingo English Test. Haz una prueba de práctica para confirmar el nivel y la puntuación que exige la universidad.` : level === 'b1' ? 'Nivel declarado B1: recomendamos preparar el Duolingo English Test y realizar una prueba de práctica antes del examen.' : level === 'none' ? 'Necesitas preparación de inglés antes de afrontar el Duolingo English Test.' : 'Falta tu nivel de inglés para orientar la preparación del Duolingo English Test.',
    academicVerdict: academic, recognitionScope: '',
    budgetVerdict: track.year === '2028' ? 'Horquilla individual de coste anual después de beca, indicada por la agencia. Las condiciones comprometidas se recogen en el contrato.' : 'Referencia general de nuestra experiencia: entre 8.000 y 12.000 € anuales después de beca. No es una oferta ni una garantía de precio individual. El importe depende de las ofertas recibidas.',
    annualCostMin: track.year === '2028' ? decision.annualCostMin : null, annualCostMax: track.year === '2028' ? decision.annualCostMax : null,
    costIncludes: 'Compara matrícula, alojamiento, manutención y seguro en cada oferta. Honorarios de agencia, vuelos, visado y otros gastos se revisan aparte.',
    contractConditions: track.year === '2028' ? 'Las condiciones universitarias acordadas deben figurar en el contrato de agencia.' : '',
    finalVerdict: `Tu objetivo: empezar la universidad en USA en agosto de ${track.year || 'fecha pendiente'}.`,
    nextSteps: track.year === '2028' ? '2027: preparar vídeo y examen de inglés, con objetivo de tenerlos listos en septiembre. Otoño-navidades de 2027: comparar opciones universitarias. Enero-marzo de 2028: documentación y cita de visado según disponibilidad. Agosto de 2028: salida prevista.' : 'Prioridad inmediata: vídeo de mejores jugadas y examen de inglés. Después: presentar el perfil, comparar ofertas y elegir universidad. Primavera-verano de 2027: admisión, documentación y visado según citas disponibles. Agosto de 2027: salida prevista.',
    reviewer: 'Antonio',
  };
}
export function autoIssues(d: DossierData, s: DossierSource) {
  const issues: string[] = [];
  if (s.player.attendance !== 'present') issues.push('Falta confirmar la asistencia.');
  if (s.form?.status !== 'submitted') issues.push('Falta el formulario de salida completado.');
  if (!s.evaluation || !(s.evaluation.comment || s.evaluation.category || s.evaluation.scores.some(n => n !== null))) issues.push('Falta la valoración del evento.');
  if (!classifyStudies(sourceStudies(s)).year) issues.push('Completa o aclara el curso actual en la ficha del jugador.');
  if (!sourceDegree(s)) issues.push('Falta la carrera deseada.');
  if (!sourceEnglish(s)) issues.push('Falta el nivel de inglés.');
  if (typeof d.careerRecommended !== 'boolean') issues.push('Marca si la carrera es recomendable.');
  if (d.departureYear === '2028' && (d.annualCostMin == null || d.annualCostMax == null || d.annualCostMin < 0 || d.annualCostMax < d.annualCostMin)) issues.push('Indica una horquilla de coste anual válida.');
  return issues;
}
export const commonCopy = {
  housing: 'El plan habitual combina residencia universitaria y comidas en el campus, cerca del equipo y de las clases. Confirmaremos alojamiento, plan de comidas y servicios incluidos en cada oferta.',
  insurance: 'Revisaremos la cobertura deportiva para entrenar y competir y el seguro médico fuera del deporte. La universidad puede exigir su póliza para internacionales o aceptar una externa. Coberturas y límites dependen de la póliza.',
  work: 'Puedes optar a empleos en el campus, según disponibilidad y autorización del centro. Con visado F-1, hasta 20 h/semana durante las clases. Referencia de agencia: unos 600 USD/mes y 4.800 USD/curso; empleo e ingresos no garantizados.',
  spain: 'Referencia anual de la agencia: universidad 1.200 €, fútbol 700 €, inglés 1.000 €, transporte 400 € y comida 3.600 €. Total viviendo en casa: 6.900 €. Si añades 5.400 € de habitación, total: 12.300 €. Comparativa orientativa, según familia y ciudad.',
  services: 'Incluye vídeo, búsqueda de ofertas, apoyo en admisión y visado, seguimiento durante la experiencia y futura representación deportiva al regreso.',
};
