export const gradeCourses = [
  ['eso3', '3.º ESO'], ['eso4', '4.º ESO'], ['bach1', '1.º Bachillerato'],
  ['bach2', '2.º Bachillerato'], ['fp1', '1.º FP'], ['fp2', '2.º FP'],
] as const;
export type GradeKey = typeof gradeCourses[number][0];
export type GradeAnswer = { kind: '' | 'grade' | 'not_taken' | 'unknown'; value: number | null };
export type ExitAnswers = {
  currentStudies?: string; expectedGraduationYear?: number | null;
  club: string; league: string; weightKg: number | null; heightCm: number | null;
  english: '' | 'none' | 'b1' | 'b2' | 'c1'; degree: string;
  grades: Record<GradeKey, GradeAnswer>;
  video: '' | 'ready' | 'footage' | 'no'; budgetAnnualEUR: number | null;
};
export type ExitFormSummary = { status: 'draft' | 'submitted'; version: number; updated: number; submittedAt: number | null };
export type ExitFormRecord = ExitFormSummary & { data: ExitAnswers };
export const englishLevels = [['none', 'Sin nivel'], ['b1', 'B1'], ['b2', 'B2'], ['c1', 'C1']] as const;
export const videoOptions = [['ready', 'Ya tengo un vídeo de mejores jugadas'], ['footage', 'Tengo vídeos para prepararlo en un corto plazo'], ['no', 'Todavía no tengo vídeo ni material suficiente']] as const;
export function emptyExitAnswers(club = '', league = ''): ExitAnswers {
  return { currentStudies: '', expectedGraduationYear: null, club, league, weightKg: null, heightCm: null, english: '', degree: '', grades: Object.fromEntries(gradeCourses.map(([key]) => [key, { kind: '', value: null }])) as ExitAnswers['grades'], video: '', budgetAnnualEUR: null };
}
export function normalizeExitAnswers(raw: unknown, submit: boolean): ExitAnswers {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Revisa las respuestas del formulario.');
  const source = raw as Record<string, any>;
  function text(key: string, label: string) {
    if (typeof source[key] !== 'string' || source[key].length > 300) throw Error(`Revisa ${label}.`);
    const value = source[key].trim();
    if (submit && !value) throw Error(`Completa ${label}.`);
    return value;
  }
  function number(key: string, label: string, min: number, max: number) {
    const value = source[key];
    if (value === null || value === undefined) { if (submit) throw Error(`Completa ${label}.`); return null; }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw Error(`Revisa ${label}: introduce un número entre ${min} y ${max}.`);
    return value;
  }
  function choice(key: string, label: string, values: string[]) {
    if (source[key] === '' && !submit) return '';
    if (!values.includes(source[key])) throw Error(`Selecciona ${label}.`);
    return source[key];
  }
  const grades = {} as ExitAnswers['grades'];
  for (const [key, label] of gradeCourses) {
    const grade = source.grades?.[key];
    if (!grade || !['', 'grade', 'not_taken', 'unknown'].includes(grade.kind)) throw Error(`Revisa la nota de ${label}.`);
    if (!grade.kind && submit) throw Error(`Indica la nota de ${label} o selecciona «No cursado» / «No lo recuerdo».`);
    if (grade.kind === 'grade') {
      if (grade.value === null && !submit) { grades[key] = { kind: 'grade', value: null }; continue; }
      if (typeof grade.value !== 'number' || !Number.isFinite(grade.value) || grade.value < 0 || grade.value > 10) throw Error(`La nota de ${label} debe estar entre 0 y 10.`);
    }
    grades[key] = { kind: grade.kind, value: grade.kind === 'grade' ? grade.value : null };
  }
  if (source.currentStudies !== undefined && (typeof source.currentStudies !== 'string' || source.currentStudies.length > 300)) throw Error('Revisa tus estudios actuales.');
  if (source.expectedGraduationYear != null && (!Number.isInteger(source.expectedGraduationYear) || source.expectedGraduationYear < 2026 || source.expectedGraduationYear > 2040)) throw Error('Revisa el año previsto de finalización.');
  return { currentStudies: source.currentStudies?.trim() || '', expectedGraduationYear: source.expectedGraduationYear ?? null, club: text('club', 'tu equipo actual'), league: text('league', 'tu liga actual'), weightKg: number('weightKg', 'el peso en kg', 10, 350), heightCm: number('heightCm', 'la altura en cm', 50, 250), english: choice('english', 'tu nivel de inglés', ['none', 'b1', 'b2', 'c1']), degree: text('degree', 'la carrera universitaria deseada'), grades, video: choice('video', 'la situación de tu vídeo', ['ready', 'footage', 'no']), budgetAnnualEUR: number('budgetAnnualEUR', 'el presupuesto máximo anual en euros', 0, 1000000) };
}
export function exitStatus(form?: ExitFormSummary) { return form?.status === 'submitted' ? 'Completado' : form?.status === 'draft' ? 'Borrador' : 'Pendiente'; }
export function exitFormCSVRow(player: { name: string; club: string; currentLeague?: string; exitForm?: ExitFormSummary }, team: string, record?: ExitFormRecord | null) {
  const d = record?.data;
  return [player.name, team, exitStatus(player.exitForm), d?.club ?? '', d?.league ?? '', d?.weightKg ?? '', d?.heightCm ?? '', englishLevels.find(([k]) => k === d?.english)?.[1] ?? '', d?.degree ?? '', d?.currentStudies ?? '', d?.expectedGraduationYear ?? '', ...gradeCourses.map(([k]) => { const g = d?.grades[k]; return g?.kind === 'grade' ? g.value : g?.kind === 'not_taken' ? 'No cursado' : g?.kind === 'unknown' ? 'No lo recuerdo' : ''; }), videoOptions.find(([k]) => k === d?.video)?.[1] ?? '', d?.budgetAnnualEUR ?? '', record?.submittedAt ? new Date(record.submittedAt).toISOString() : ''];
}
export const exitFormCSVHeaders = ['Jugador', 'Equipo del evento', 'Estado del formulario', 'Equipo actual', 'Liga actual', 'Peso (kg)', 'Altura (cm)', 'Inglés estimado', 'Carrera universitaria deseada', 'Estudios actuales', 'Año previsto de finalización', ...gradeCourses.map(([, label]) => `Nota ${label}`), 'Vídeo de mejores jugadas', 'Presupuesto máximo anual (EUR)', 'Fecha de envío'];
