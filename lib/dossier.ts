import type { Player, EventInfo } from './model';
import { autoIssues, autoDossier } from './dossier-auto';
import { englishLevels, type ExitFormRecord } from './exit-form';
export type DossierSource = {
  player: Pick<Player, 'id' | 'name' | 'position' | 'birthyear' | 'club' | 'attendance' | 'version' | 'currentStudies' | 'desiredDegree' | 'englishLevel' | 'budgetAnnualEUR' | 'currentCategory' | 'currentLeague'>;
  event: Pick<EventInfo, 'id' | 'name' | 'date' | 'company'>;
  evaluation: Player['evaluation'] | null;
  form: ExitFormRecord | null;
};
export type DossierData = {
  finalReviewVersion?: 1; reportCompany?: 'united' | 'hundra'; decision?: import('./model').FinalDecision; finalReason?: string; pendingChecks?: string; englishReady?: boolean | null;
  formatVersion?: 2; academicDecisionVersion?: 2; careerRecommended?: boolean | null;
  assessmentVersion?: 1; analysisCostMin?: number | null; analysisCostMax?: number | null; meetingPriority?: boolean; manualDoubt?: boolean;
  departureYear: '' | '2027' | '2028'; currentStudies: string;
  eventFeedback: string; sportsVerdict: string; targetLeagues: string;
  scholarshipMin: number | null; scholarshipMax: number | null;
  englishVerdict: string; academicVerdict: string;
  recognitionScope: string; budgetVerdict: string;
  annualCostMin: number | null; annualCostMax: number | null;
  costIncludes: string; contractConditions: string;
  finalVerdict: string; nextSteps: string; reviewer: string;
};
export type DossierRecord = { data: DossierData; source: DossierSource; status: 'draft' | 'reviewed'; version: number; updated: number };
export type DossierPayload = { source: DossierSource; record: DossierRecord | null; stale: boolean };
export const programme = (year: DossierData['departureYear']) => year === '2027' ? 'Performance' : year === '2028' ? 'Premium' : 'Pendiente de definir';
export const euros = (value: number | null | undefined) => value == null ? 'Sin estimación' : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: 'always' }).format(value);
export function programmeTerms(year: DossierData['departureYear']) {
  if (year === '2027') return 'Performance: primer pago de 1.996,50 € para iniciar la búsqueda de ofertas. Si no aceptas ninguna oferta, no pagas nada más. Si decides aceptar una, abonas otros 1.996,50 €. Total al aceptar: 3.993 €.';
  if (year === '2028') return 'Premium: pago inicial de 3.993 €. Las condiciones universitarias que la agencia se compromete a conseguir deben quedar expresamente recogidas en el contrato.';
  return 'Define el año de salida para elegir el programa.';
}
export function initialDossier(source: DossierSource): DossierData {
  const form = source.form?.data;
  const year = String(form?.expectedGraduationYear || '');
  const english = englishLevels.find(([key]) => key === form?.english)?.[1];
  return {
    departureYear: year === '2027' || year === '2028' ? year : '', currentStudies: form?.currentStudies || '',
    eventFeedback: '', sportsVerdict: '', targetLeagues: '', scholarshipMin: null, scholarshipMax: null,
    englishVerdict: english ? `Nivel declarado: ${english}. Es una orientación, no una puntuación certificada. Recomendamos una prueba oficial de práctica del Duolingo English Test y contrastar el resultado con el mínimo de cada universidad.` : '',
    academicVerdict: '', recognitionScope: 'Revisar por separado la admisión en la universidad de destino, la transferencia de asignaturas ya cursadas y, si procede, el reconocimiento del título o la habilitación profesional en España.',
    budgetVerdict: '', annualCostMin: null, annualCostMax: null,
    costIncludes: '', contractConditions: '', finalVerdict: '', nextSteps: '', reviewer: '',
  };
}
export function normalizeDossier(raw: unknown): DossierData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Revisa el contenido del dossier.');
  const d = raw as Record<string, any>, result = {} as DossierData;
  if (!['', '2027', '2028'].includes(d.departureYear)) throw Error('Selecciona agosto de 2027 o agosto de 2028.');
  result.departureYear = d.departureYear;
  const fields = ['currentStudies', 'eventFeedback', 'sportsVerdict', 'targetLeagues', 'englishVerdict', 'academicVerdict', 'recognitionScope', 'budgetVerdict', 'costIncludes', 'contractConditions', 'finalVerdict', 'nextSteps', 'reviewer'] as const;
  for (const key of fields) {
    if (typeof d[key] !== 'string' || d[key].length > (key === 'reviewer' ? 100 : 1800)) throw Error('Revisa los textos: máximo 1.800 caracteres por apartado y 100 para quien revisa.');
    result[key] = d[key].trim();
  }
  for (const key of ['scholarshipMin', 'scholarshipMax', 'annualCostMin', 'annualCostMax'] as const) {
    const value = d[key];
    if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > (key.startsWith('scholarship') ? 100 : 1000000))) throw Error('Revisa los importes y porcentajes estimados.');
    result[key] = value;
  }
  if ((result.scholarshipMin === null) !== (result.scholarshipMax === null) || (result.annualCostMin === null) !== (result.annualCostMax === null)) throw Error('Completa ambos extremos del rango o deja los dos vacíos.');
  if (result.scholarshipMin !== null && result.scholarshipMin > result.scholarshipMax!) throw Error('El mínimo de beca no puede superar el máximo.');
  if (result.annualCostMin !== null && result.annualCostMin > result.annualCostMax!) throw Error('El coste mínimo no puede superar el máximo.');
  return result;
}
export function dossierIssues(d: DossierData, s: DossierSource): string[] {
  if (d.finalReviewVersion === 1) return finalReviewIssues(d, s);
  if (d.formatVersion === 2) return autoIssues(d, s);
  const issues: string[] = [];
  if (s.player.attendance !== 'present') issues.push('El jugador debe estar marcado como asistente.');
  if (s.form?.status !== 'submitted') issues.push('Falta el formulario de salida completado.');
  if (!s.evaluation?.category || s.evaluation.scores.length !== 4 || s.evaluation.scores.some(n => n === null)) issues.push('Falta la valoración deportiva completa.');
  if (!d.departureYear) issues.push('Confirma el año de salida y el programa.');
  const required = [['currentStudies', 'estudios actuales y motivo del año de salida'], ['eventFeedback', 'feedback breve del evento'], ['sportsVerdict', 'orientación deportiva'], ['englishVerdict', 'orientación de inglés'], ['academicVerdict', 'viabilidad académica'], ['recognitionScope', 'revisión de convalidaciones'], ['budgetVerdict', 'viabilidad económica'], ['costIncludes', 'alcance del coste estimado o datos pendientes'], ['finalVerdict', 'veredicto final'], ['nextSteps', 'siguientes pasos'], ['reviewer', 'nombre de quien revisa']] as const;
  for (const [key, label] of required) if (!d[key]) issues.push(`Completa: ${label}.`);
  if (d.departureYear === '2028' && !d.contractConditions) issues.push('Especifica las condiciones de universidad que se recogerán en el contrato Premium.');
  return issues;
}
export function budgetComparison(d: DossierData, budget: number | null | undefined) {
  if (budget == null || d.annualCostMin === null || d.annualCostMax === null) return 'Faltan datos para comparar el presupuesto con el coste anual.';
  if (budget < d.annualCostMin) return 'El presupuesto declarado está por debajo del rango estimado. Es necesario ampliar presupuesto o revisar las opciones.';
  if (budget < d.annualCostMax) return 'El presupuesto cubre una parte del rango estimado; la viabilidad depende del coste de la oferta concreta.';
  return 'El presupuesto declarado cubre el rango anual estimado. Confirma los conceptos incluidos y los gastos adicionales.';
}
export function dossierSourceChanged(a: DossierSource, b: DossierSource) { return JSON.stringify(a) !== JSON.stringify(b); }

export function finalReviewIssues(d: DossierData, s: DossierSource): string[] {
 const issues: string[] = [], hundra = s.event.company === 'hundra';
 if (s.player.attendance !== 'present') issues.push('El jugador debe estar marcado como asistente.');
 if (!s.evaluation || s.evaluation.scores.length !== 4 || s.evaluation.scores.some(n => typeof n !== 'number' || n < 1 || n > 10) || !s.evaluation.category) issues.push('Falta la valoración deportiva completa.');
 if (!(hundra ? ['apto','no_apto'] : ['viable','no_viable','duda']).includes(d.decision || '')) issues.push('Selecciona el veredicto final de Antonio.');
 if (!d.finalReason?.trim()) issues.push('Explica el motivo del veredicto.');
 if (!d.eventFeedback.trim()) issues.push('Completa el feedback deportivo.');
 if (!hundra) {
  if (d.decision === 'duda' && !d.pendingChecks?.trim()) issues.push('Indica exactamente qué datos hay que verificar.');
  if (d.decision !== 'duda') {
   if (typeof d.careerRecommended !== 'boolean') issues.push('Confirma si la carrera se convalida.');
   if (typeof d.englishReady !== 'boolean') issues.push('Confirma si el inglés es apto para el Duolingo English Test.');
   if (d.analysisCostMin == null || d.analysisCostMax == null) issues.push('Completa la horquilla de coste anual.');
   if (!(s.form?.data.degree || s.player.desiredDegree)) issues.push('Falta la carrera deseada.');
   if (!(s.form?.data.currentStudies || s.player.currentStudies)) issues.push('Faltan los estudios actuales.');
   if (d.decision === 'viable' && (s.form?.data.budgetAnnualEUR ?? s.player.budgetAnnualEUR ?? 0) <= 0) issues.push('Confirma un presupuesto antes de marcar viable.');
  }
 }
 return issues;
}

export const decisionLabels: Record<string,string> = { apto: 'Apto', no_apto: 'No apto', viable: 'Viable', no_viable: 'No viable', duda: 'En duda' };
export function makeFinalReview(s: DossierSource, raw: unknown): DossierData {
 if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Revisa el informe final.');
 const d = raw as DossierData, hundra = s.event.company === 'hundra';
 const allowed = hundra ? ['', 'apto', 'no_apto'] : ['', 'viable', 'no_viable', 'duda'];
 if (!allowed.includes(d.decision || '')) throw Error('El veredicto no corresponde a esta empresa.');
 for (const key of ['careerRecommended','englishReady'] as const) if (d[key] != null && typeof d[key] !== 'boolean') throw Error('Revisa las comprobaciones de Antonio.');
 for (const key of ['analysisCostMin','analysisCostMax'] as const) if (d[key] != null && (typeof d[key] !== 'number' || !Number.isFinite(d[key]) || d[key]! < 0 || d[key]! > 1000000)) throw Error('Indica importes válidos en euros.');
 if (d.analysisCostMin != null && d.analysisCostMax != null && d.analysisCostMax < d.analysisCostMin) throw Error('El coste máximo no puede ser inferior al mínimo.');
 for (const key of ['finalReason','pendingChecks','eventFeedback'] as const) if (d[key] != null && (typeof d[key] !== 'string' || d[key]!.length > 1200)) throw Error('Usa un máximo de 1.200 caracteres por texto.');
 const base = autoDossier(s, {careerRecommended:d.careerRecommended ?? null,annualCostMin:d.analysisCostMin ?? null,annualCostMax:d.analysisCostMax ?? null,analysisCostMin:d.analysisCostMin ?? null,analysisCostMax:d.analysisCostMax ?? null});
 return {...base, finalReviewVersion:1, reportCompany: hundra ? 'hundra':'united', decision:d.decision || '', finalReason:d.finalReason?.trim() || '', pendingChecks:d.pendingChecks?.trim() || '', englishReady:d.englishReady ?? null, eventFeedback:d.eventFeedback?.trim() || base.eventFeedback, finalVerdict:d.finalReason?.trim() || '', meetingPriority:d.meetingPriority === true};
}

export function draftFinalReason(s: DossierSource, d: DossierData): {reason:string;pending:string} {
 const hundra=s.event.company==='hundra', pending:string[]=[];
 if (hundra) return {reason:`Tras la observación del evento, la revisión de Antonio concluye que tu perfil ${d.decision==='apto'?'es apto':'no es apto'} para el objetivo deportivo valorado. ${d.eventFeedback}`.slice(0,1200),pending:''};
 const degree=s.form?.data.degree||s.player.desiredDegree||'',studies=s.form?.data.currentStudies||s.player.currentStudies||'',budget=s.form?.data.budgetAnnualEUR??s.player.budgetAnnualEUR;
 if(!degree)pending.push('Confirmar la carrera universitaria deseada');
 if(!studies)pending.push('Confirmar los estudios actuales y la fecha de salida');
 if(d.careerRecommended==null)pending.push('Verificar si la carrera se convalida');
 if(d.englishReady==null)pending.push('Verificar la aptitud de inglés para el Duolingo English Test');
 if(budget==null||budget<=0)pending.push('Confirmar el presupuesto máximo anual disponible');
 if(d.analysisCostMin==null||d.analysisCostMax==null)pending.push('Estimar la horquilla anual según su nivel deportivo');
 const facts:string[]=[];
 if(degree&&typeof d.careerRecommended==='boolean')facts.push(`La carrera solicitada (${degree}) ${d.careerRecommended?'se convalida':'no se convalida'} en España según la revisión de Antonio.`);
 if(budget!=null&&budget>0&&d.analysisCostMin!=null&&d.analysisCostMax!=null)facts.push(`El presupuesto declarado es de ${euros(budget)} anuales y ${budget>=d.analysisCostMin?'alcanza':'no alcanza'} el mínimo de la horquilla estimada de ${euros(d.analysisCostMin)} a ${euros(d.analysisCostMax)} según el nivel deportivo observado.`);
 const intro=d.decision==='viable'?'Tras cruzar los datos de inscripción y la valoración del evento, Antonio considera que tu proyecto es viable con las condiciones analizadas.':d.decision==='no_viable'?'Tras revisar el perfil deportivo y las condiciones académicas y económicas, Antonio considera que tu proyecto no es viable en las condiciones actuales.':'Tu proyecto queda en duda hasta concretar los datos pendientes. Necesitamos completar la revisión antes de emitir una conclusión definitiva.';
 return {reason:[intro,...facts].join(' ').slice(0,1200),pending:pending.map(item=>item+'.').join('\n')};
}
