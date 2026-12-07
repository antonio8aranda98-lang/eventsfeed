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
  return feedbackDetails(s).text;
}
// Controlled sporting vocabulary: source text is classified, never pasted into the family PDF.
// Unrecognized wording falls back to actual scores rather than an invented paraphrase.
export function feedbackDetails(s: DossierSource) {
  const raw = s.evaluation?.comment || '';
  const comment = norm(raw).replace(/\bno (?:va|es) mal[oa]?\b/g, 'aceptable').replace(/\bno pierde (?:el )?balon\b/g, 'conserva el balon').replace(/\bsin (fisico|tecnica|ritmo|recorrido) ni (fisico|tecnica|ritmo|recorrido)/g, 'sin $1 sin $2');
  if (/\b(poca valoracion|sin poder valorar|no (?:se )?puede valorar|no valorable)\b/.test(comment) || /\b(se lesiona|lesionado)\b/.test(comment) && /\b(empezar|inicio|pocos minutos|casi al)\b/.test(comment)) return { text: 'Tu participación fue demasiado breve para emitir una valoración deportiva completa. Será necesario observarte en otra jornada para identificar con rigor tus fortalezas y prioridades de mejora.', basis: 'limited' as const };
  const good = (topic: string) => new RegExp(`\\b(?:buen[oa]?|muy buen[oa]?|much[oa]|muchisima|gran|aceptable|correct[oa]|asead[oa]) (?:nivel de |calidad en |capacidad de |un poco de )?(?:${topic})\\b`);
  const weak = (topic: string) => new RegExp(`\\b(?:poc[oa]|sin|mal[oa]? en|mal[oa]?|flojo en|floja en|debil en|no es|no tiene|tampoco tiene|tampoco mucho|le falta|falta|carece de|limitado en|debe mejorar|mejorar|trabajar|reforzar) (?:un poco de |algo de |mucha |mucho |muy |buen |buena |el |la |los |las |su |sus )?(?:${topic})\\b|\\b(?:${topic}) (?:bastante |muy |algo )?(?:floj[oa]|mal[oa]|limitad[oa]|debil)\\b(?! fisicamente)`);
  type Topic = { name: string; metric: number; positive: RegExp[]; negative: RegExp[] };
  const topics: Topic[] = [
    {name:'el manejo del balón',metric:2,positive:[good('control(?:es)?|tecnica|toque(?: de balon)?|calidad|tecnico'),/\b(?:muy tecnico|aseado tecnicamente|bueno tecnicamente|tecnicamente (?:muy )?bien|muy habilidoso|habilidoso con (?:el balon|balon)|con el balon en los pies aceptable|conserva el balon|va sobrado tecnicamente)\b/],negative:[weak('control(?:es)?|tecnica|toque|calidad|tecnico'),/\berratico en (?:los )?controles|\bmal con (?:el )?balon|\bcon (?:el )?balon en los pies (?:muy )?flojo\b/]},
    {name:'la salida de balón',metric:2,positive:[good('pase|salida de balon|desplazamiento(?: de balon)?|juego de pies|juego depies'),/\b(?:bueno|muy bueno|bien|aceptable) con (?:los )?pies\b|\bbuen[oa] (?:calidad en el )?pase\b/],negative:[weak('pase|salida de balon|juego (?:de ?pies|con los pies)'),/\b(?:mal[oa]?|limitado) con (?:los )?pies\b|\bcon (?:los )?pies limitado\b|\bapenas tiene salidas de balon\b/]},
    {name:'la lectura del juego',metric:3,positive:[good('lectura(?: del juego)?|vision(?: de juego)?'),/\bmuy organizador|\bjuega (?:muy |bastante )?facil\b|\bjugador ultimo pase\b/],negative:[weak('lectura(?: del juego)?|vision(?: de juego)?')]},
    {name:'la toma de decisiones',metric:3,positive:[good('toma de decisiones|decisiones')],negative:[weak('toma de decisiones|decisiones'),/\bse lia\b|\b(?:intenta|quiere) hacer mas cosas de las que sabe|\bhace cosas sin sentido\b/]},
    {name:'el posicionamiento táctico',metric:3,positive:[good('colocacion|posicionamiento|posicion(?: en el campo)?'),/\bsin perder el sitio\b|\bbastante (?:posicional|aplicado en posicion)\b/],negative:[weak('colocacion|posicionamiento'),/\bmal (?:colocado|perfilado)\b|\bsin colocacion\b|\bno se sabe colocar\b|\bpara saber colocarse mejor\b/]},
    {name:'la velocidad',metric:0,positive:[/\brapido\b|\b(?:tiene|con) velocidad\b|\bpotencia en la carrera\b/,good('velocidad|potencia en la carrera')],negative:[weak('velocidad|rapidez|rapido|potencia en la carrera')]},
    {name:'la preparación física',metric:0,positive:[good('fisico|despliegue fisico|recorrido'),/\bfisico aceptable\b/,/\b(?:tiene|con) fuerza\b|\bfuerte (?:en|al) (?:los )?choque(?:s)?\b|\bjugador fuerte\b|\bgran fisico\b/],negative:[weak('fisico|fuerza|ritmo'),/\bfloj[oa] fisicamente\b|\bdebil fisicamente\b|\bflojo de cara al cuerpo\b|\ble falta cuerpo\b/]},
    {name:'la regularidad del rendimiento',metric:-1,positive:[good('continuidad|regularidad')],negative:[weak('continuidad|regularidad')]},
    {name:'el uno contra uno ofensivo',metric:2,positive:[good('uno contra uno|regate'),/\bextremo (?:habilidoso|desequilibrante)\b|\buno contra uno (?:muy )?(?:bueno|aceptable)\b/],negative:[weak('uno contra uno|regate')]},
    {name:'la finalización',metric:2,positive:[good('definicion|golpeo'),/\btiene gol\b/],negative:[weak('definicion|golpeo'),/\ble falta definir\b/]},
    {name:'los movimientos de desmarque',metric:3,positive:[/\bse desmarca bien\b/,good('desmarques?')],negative:[weak('desmarques?')]},
    {name:'la eficacia en los duelos defensivos',metric:0,positive:[good('contundencia'),/\b(?:muy )?contundente\b|\bmuy bien al corte\b/],negative:[weak('contundencia|contundente|juego defensivo')]},
    {name:'el trabajo defensivo sin balón',metric:3,positive:[good('trabajo defensivo|recuperacion')],negative:[/\ble cuesta bajar a defender\b|\bpoco trabajo\b|\btampoco mucho trabajo\b/]},
    {name:'el juego aéreo',metric:2,positive:[good('juego aereo')],negative:[weak('juego aereo')]},
    {name:'el juego de espaldas',metric:2,positive:[good('juego de espaldas?'),/\bpara jugar de espaldas\b/],negative:[weak('juego de espaldas?')]},
    {name:'la agilidad',metric:0,positive:[/\b(?:muy |bastante )?agil\b/],negative:[weak('agilidad|agil')]},
    {name:'la comunicación en el campo',metric:3,positive:[/\b(?:comunica|habla) mucho\b|\bhabla y coloca\b/],negative:[weak('comunicacion')]},
  ];
  const negatives = topics.filter(t=>t.negative.some(re=>re.test(comment)));
  const positives = topics.filter(t=>!negatives.includes(t)&&t.positive.some(re=>re.test(comment)));
  // Do not turn a negated adjective into praise (e.g. "poco contundente", "no es ágil").
  const strengths = positives.filter(t=>!new RegExp(`\\b(?:no es|no tiene|poco|nada|sin) (?:muy )?(?:${t.name==='la eficacia en los duelos defensivos'?'contundente':t.name==='la agilidad'?'agil':'(?!)'})\\b`).test(comment));
  const scores=(s.evaluation?.scores||[]).map((value,i)=>({value,i})).filter(e=>e.i!==1&&typeof e.value==='number'&&Number.isFinite(e.value)&&e.value>=1&&e.value<=10) as {value:number;i:number}[];
  const highest=[...scores].sort((a,b)=>b.value-a.value),lowest=[...scores].sort((a,b)=>a.value-b.value);
  const label: Record<number,string>={0:'la preparación física',2:'la ejecución técnica',3:'la comprensión táctica'};
  const join=(items:string[])=>items.length===1?items[0]:items.slice(0,-1).join(', ')+' y '+items.at(-1);
  let opening='';
  if(strengths.length) opening=`Durante el evento mostraste recursos en ${join(strengths.slice(0,2).map(t=>t.name))}.`;
  else if(highest[0]?.value>=7&&!negatives.some(t=>t.metric===highest[0].i)) opening=`Las puntuaciones del evento destacan ${label[highest[0].i]} como una de tus áreas mejor valoradas.`;
  const priorities=negatives.slice(0,2).map(t=>t.name);
  if(!priorities.length) priorities.push(...lowest.filter(e=>e.value<=6&&!strengths.some(t=>t.metric===e.i)).slice(0,2).map(e=>label[e.i]));
  const improvement=priorities.length?`${opening?'Para seguir progresando, la prioridad es':'Tu desarrollo debe centrarse en'} reforzar ${join(priorities)}.`:'';
  const followup=!opening&&improvement?'Un trabajo progresivo en estos aspectos marcará el siguiente paso de tu preparación.':'';
  const text=[opening,improvement,followup].filter(Boolean).join(' ');
  if(text) return {text,basis: strengths.length||negatives.length?'observations' as const:'scores' as const};
  if(scores.length) return {text:highest[0].value<7?'La evaluación del evento señala que necesitas consolidar tus bases deportivas antes de afrontar un mayor nivel de exigencia. Un trabajo progresivo en los apartados técnicos, tácticos y físicos orientará tu preparación.':'La evaluación del evento refleja puntuaciones favorables en los apartados deportivos registrados. El objetivo es mantener esa base con un trabajo continuado y contrastar tu evolución en próximas observaciones.',basis:'scores' as const};
  return {text:'Todavía no hay información deportiva suficiente para redactar una valoración individual. Es necesario completar las observaciones o las puntuaciones del evento.',basis:'insufficient' as const};
}
export type Decisions = { careerRecommended: boolean | null; annualCostMin: number | null; annualCostMax: number | null; analysisCostMin?: number | null; analysisCostMax?: number | null; meetingPriority?: boolean; manualDoubt?: boolean };
export type Viability = { status: 'viable' | 'not_viable' | 'doubt'; label: string; reasons: string[]; budget: number | null; min: number | null; max: number | null; budgetMissing: boolean; action: string; summary: string; economic: string; message: string };
export function assessViability(d: Partial<DossierData>, s: DossierSource): Viability {
  const degree=sourceDegree(s), hasDegree=!!degree&&!/^(por decidir|sin indicar|no se|pendiente)$/i.test(degree.trim());
  const budget=s.form?.data.budgetAnnualEUR, budgetMissing=typeof budget!=='number'||!Number.isFinite(budget)||budget<=0;
  const min=d.analysisCostMin??(d.departureYear==='2028'?d.annualCostMin:null)??null, max=d.analysisCostMax??(d.departureYear==='2028'?d.annualCostMax:null)??null;
  const rangeValid=typeof min==='number'&&Number.isFinite(min)&&min>=0&&typeof max==='number'&&Number.isFinite(max)&&max>=min;
  const blocked:string[]=[], pending:string[]=[];
  if(!hasDegree) pending.push('Confirmar carrera deseada');
  else if(d.academicDecisionVersion!==2||typeof d.careerRecommended!=='boolean') pending.push('Revisar convalidación');
  else if(!d.careerRecommended) blocked.push('La carrera solicitada no se convalida');
  if(budgetMissing) pending.push('Confirmar presupuesto');
  if(!rangeValid) pending.push('Estimar coste según nivel deportivo');
  if(!budgetMissing&&rangeValid&&budget!<min!) blocked.push('El presupuesto está por debajo del coste mínimo estimado');
  if(!s.evaluation||s.evaluation.scores.length!==4||!s.evaluation.scores.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=1&&n<=10)) pending.push('Completar valoración deportiva');
  if(s.form?.status!=='submitted') pending.push('Completar formulario');
  if(!classifyStudies(sourceStudies(s)).year) pending.push('Confirmar curso y fecha de salida');
  if(d.manualDoubt) pending.unshift('Revisión manual de Antonio');
  const status=d.manualDoubt?'doubt':blocked.length?'not_viable':pending.length?'doubt':'viable';
  const reasons=status==='not_viable'?blocked:status==='doubt'?[...pending,...blocked]:['Carrera convalidable y presupuesto compatible con la estimación deportiva'];
  const label=status==='viable'?'Viable con los datos actuales':status==='not_viable'?'No viable en las condiciones actuales':'En duda · Pendiente de confirmar';
  const economic=budgetMissing?'Falta confirmar tu presupuesto anual disponible. Un importe de 0 € o sin respuesta se considera pendiente, no un presupuesto validado.':!rangeValid?'Estamos pendientes de concretar el coste estimado según tu nivel deportivo para compararlo con tu presupuesto.':budget!<min!?'Tu presupuesto está por debajo del mínimo estimado para las opciones que valoramos según tu nivel deportivo. Es necesario ampliar presupuesto o replantear las opciones.':budget!<max!?'Tu presupuesto permite explorar opciones dentro de la parte inferior de la horquilla estimada. El encaje dependerá de conseguir una oferta que no supere tu presupuesto.':'Tu presupuesto cubre la horquilla estimada según tu nivel deportivo. El coste definitivo dependerá de la oferta y de los conceptos incluidos.';
  const summary=status==='viable'?'Tu proyecto presenta un encaje inicial favorable: la carrera se convalida y tu presupuesto permite explorar opciones acordes con la valoración deportiva.':status==='not_viable'?'Con la carrera o el presupuesto actuales, tu proyecto necesita ajustes antes de iniciar la búsqueda de universidad.': 'Necesitamos completar o confirmar algunos datos antes de valorar el encaje de tu proyecto en USA.';
  const action=d.meetingPriority?'Priorizar reunión':status==='viable'?'Enviar informe y proponer siguiente paso':blocked.some(r=>r.includes('carrera'))?'Consultar alternativa académica':budgetMissing?'Pedir presupuesto anual':status==='not_viable'?'Consultar si puede ampliar presupuesto':'Completar análisis con Antonio';
  const first=s.player.name.trim().split(/\s+/)[0]||'jugador';
  const message=`Hola, ${first}. `+(status==='viable'?'Tras revisar tus datos y la valoración del evento, vemos un encaje inicial favorable para tu proyecto en USA. Tu presupuesto permite buscar opciones acordes a tu perfil y la carrera elegida se convalida en España. El siguiente paso es revisar contigo el informe y decidir si quieres avanzar.':blocked.some(r=>r.includes('carrera'))?`La carrera que has indicado (${degree}) no se convalida en España según nuestra revisión. Para avanzar con ese objetivo necesitamos valorar otra opción académica. ¿Estarías dispuesto a considerar alguna alternativa?`:budgetMissing?'Para terminar de valorar tu proyecto en USA, necesitamos confirmar qué presupuesto máximo anual podéis asumir tú o tu familia, después de beca, para universidad, alojamiento, comidas y seguro. En tu formulario aparece 0 € o no consta una respuesta. ¿Qué importe o rango anual sería realista para vosotros?':status==='not_viable'?'Tras revisar tu perfil deportivo y presupuesto, el importe anual indicado queda por debajo del mínimo que estimamos para tus opciones actuales. Antes de avanzar, necesitamos saber si sería posible ampliar ese presupuesto o replantear el proyecto. ¿Podríais valorar algún ajuste?':'Estamos revisando la carrera, el presupuesto y tu valoración deportiva para concretar si tu proyecto en USA encaja. Aún hay información o condiciones que debemos confirmar antes de proponerte el siguiente paso.');
  return {status,label,reasons,budget:budgetMissing?null:budget!,min:rangeValid?min:null,max:rangeValid?max:null,budgetMissing,action,summary,economic,message};
}
export function autoDossier(s: DossierSource, decision: Decisions): DossierData {
  const track = classifyStudies(sourceStudies(s)), level = sourceEnglish(s);
  const academic = decision.careerRecommended === true ? `${sourceDegree(s)}: se convalida en España, según la revisión realizada por la agencia.` : decision.careerRecommended === false ? `${sourceDegree(s)}: no se convalida en España, según la revisión realizada por la agencia.` : 'Antonio debe confirmar si la carrera se convalida en España.';
  const data: DossierData = {
    formatVersion: 2, academicDecisionVersion: 2, careerRecommended: decision.careerRecommended,
    assessmentVersion: 1, analysisCostMin: track.year==='2028'?decision.annualCostMin:decision.analysisCostMin??null, analysisCostMax: track.year==='2028'?decision.annualCostMax:decision.analysisCostMax??null, meetingPriority: decision.meetingPriority===true, manualDoubt: decision.manualDoubt===true,
    departureYear: track.year, currentStudies: track.studies, eventFeedback: feedback(s),
    sportsVerdict: 'NCAA DI es un objetivo de nivel muy alto para esta etapa. Centraremos la búsqueda en NCAA DII, NAIA y NJCAA, según tu perfil, vídeo, elegibilidad e interés de los entrenadores.',
    targetLeagues: 'NCAA DII, NAIA y NJCAA', scholarshipMin: null, scholarshipMax: null,
    englishVerdict: level === 'b2' || level === 'c1' ? `Nivel declarado ${level.toUpperCase()}: apto para afrontar el Duolingo English Test según el nivel declarado. Haz una prueba de práctica para confirmar el nivel y la puntuación que exige la universidad.` : level === 'b1' ? 'Nivel declarado B1: no apto todavía como orientación inicial; recomendamos preparar el Duolingo English Test y realizar una prueba de práctica antes del examen.' : level === 'none' ? 'Preparación estimada: no apto todavía. Necesitas preparación de inglés antes de afrontar el Duolingo English Test.' : 'Inglés pendiente de confirmar. No modifica la viabilidad académica y económica; debemos conocerlo para orientar la preparación del Duolingo English Test.',
    academicVerdict: academic, recognitionScope: '',
    budgetVerdict: track.year === '2028' ? 'Horquilla individual de coste anual después de beca, indicada por la agencia. Las condiciones comprometidas se recogen en el contrato.' : 'Referencia general de nuestra experiencia: entre 8.000 y 12.000 € anuales después de beca. No es una oferta ni una garantía de precio individual. El importe depende de las ofertas recibidas.',
    annualCostMin: track.year === '2028' ? decision.annualCostMin : null, annualCostMax: track.year === '2028' ? decision.annualCostMax : null,
    costIncludes: 'Compara matrícula, alojamiento, manutención y seguro en cada oferta. Honorarios de agencia, vuelos, visado y otros gastos se revisan aparte.',
    contractConditions: track.year === '2028' ? 'Las condiciones universitarias acordadas deben figurar en el contrato de agencia.' : '',
    finalVerdict: `Tu objetivo: empezar la universidad en USA en agosto de ${track.year || 'fecha pendiente'}.`,
    nextSteps: track.year === '2028' ? '2027: preparar vídeo y examen de inglés, con objetivo de tenerlos listos en septiembre. Otoño-navidades de 2027: comparar opciones universitarias. Enero-marzo de 2028: documentación y cita de visado según disponibilidad. Agosto de 2028: salida prevista.' : 'Prioridad inmediata: vídeo de mejores jugadas y examen de inglés. Después: presentar el perfil, comparar ofertas y elegir universidad. Primavera-verano de 2027: admisión, documentación y visado según citas disponibles. Agosto de 2027: salida prevista.',
    reviewer: 'Antonio',
  };
  const viability=assessViability(data,s); data.budgetVerdict=viability.economic; data.finalVerdict=viability.summary;
  return data;
}
export function autoIssues(d: DossierData, s: DossierSource) {
  const issues: string[] = [];
  if (s.player.attendance !== 'present') issues.push('Falta confirmar la asistencia.');
  if (s.form?.status !== 'submitted') issues.push('Falta el formulario de salida completado.');
  if (!s.evaluation || !(s.evaluation.comment || s.evaluation.category || s.evaluation.scores.some(n => n !== null))) issues.push('Falta la valoración del evento.');
  if (!classifyStudies(sourceStudies(s)).year) issues.push('Completa o aclara el curso actual en la ficha del jugador.');
  if (!sourceDegree(s)) issues.push('Falta la carrera deseada.');
  if (d.academicDecisionVersion !== 2) issues.push('Confirma la convalidación con el criterio actualizado.');
  if (typeof d.careerRecommended !== 'boolean') issues.push('Confirma si la carrera se convalida en España.');
  if (d.departureYear === '2028' && (d.annualCostMin == null || d.annualCostMax == null || d.annualCostMin < 0 || d.annualCostMax < d.annualCostMin)) issues.push('Indica una horquilla de coste anual válida.');
  return issues;
}
export const commonCopy = {
  housing: 'El plan habitual combina residencia universitaria y comidas en el campus, cerca del equipo y de las clases. Confirmaremos alojamiento, plan de comidas y servicios incluidos en cada oferta.',
  insurance: 'Seguro médico deportivo y extradeportivo incluido en todas las ofertas. Cobertura para la actividad deportiva y para la asistencia médica fuera del deporte.',
  work: 'Puedes optar a empleos en el campus, según disponibilidad y autorización del centro. Con visado F-1, hasta 20 h/semana durante las clases. Referencia de agencia: unos 600 USD/mes y 4.800 USD/curso; empleo e ingresos no garantizados.',
  spain: 'Referencia anual de la agencia: universidad 1.200 €, fútbol 700 €, inglés 1.000 €, transporte 400 € y comida 3.600 €. Total viviendo en casa: 6.900 €. Si añades 5.400 € de habitación, total: 12.300 €. Comparativa orientativa, según familia y ciudad.',
  services: 'Incluye vídeo, búsqueda de ofertas, apoyo en admisión y visado, seguimiento durante la experiencia y futura representación deportiva al regreso.',
};
