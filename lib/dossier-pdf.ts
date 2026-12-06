import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import { budgetComparison, dossierIssues, euros, programme, programmeTerms, type DossierRecord } from './dossier';
import { englishLevels, gradeCourses } from './exit-form';
export async function buildDossierPDF(record: DossierRecord, demo = false): Promise<Uint8Array> {
  const d = record.data, s = record.source;
  if (record.status !== 'reviewed' || dossierIssues(d, s).length) throw Error('Confirma la revisión del dossier antes de generar el PDF.');
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Propuesta USA · ${s.player.name}`); pdf.setAuthor('United Sports Agency'); pdf.setSubject('Orientación académica, deportiva y económica individual');
  const regular = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.12, .14, .16), blue = rgb(0, .22, .45), muted = rgb(.34, .38, .43), pale = rgb(.93, .95, .97);
  const W = 595.28, H = 841.89, M = 48, width = W - M * 2;
  let page: PDFPage, y = 0;
  // Standard PDF fonts cover Spanish and euro symbols. Replace unsupported glyphs rather than failing the download.
  const safe = (input: string) => Array.from(input.replace(/\t/g, ' ').replace(/[\x00-\x08\x0b-\x1f]/g, '')).map(c => { if (c === '\n') return c; try { regular.encodeText(c); return c; } catch { return '?'; } }).join('');
  function newPage() {
    page = pdf.addPage([W, H]); page.drawRectangle({ x: 0, y: H - 12, width: W, height: 12, color: blue });
    page.drawText('UNITED SPORTS AGENCY', { x: M, y: H - 43, font: bold, size: 11, color: ink });
    page.drawText(demo ? 'EJEMPLO FICTICIO' : 'YOUR PATH TO USA', { x: 360, y: H - 43, font: bold, size: 10, color: blue }); y = H - 80;
  }
  function ensure(height: number) { if (y - height < 66) { newPage(); text('Continuación · ' + s.player.name, 12, true, muted); y -= 10; } }
  function lines(input: string, size: number, heavy: boolean) {
    const font = heavy ? bold : regular, result: string[] = [];
    for (const paragraph of safe(input).split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        if (font.widthOfTextAtSize(word, size) > width) {
          if (line) { result.push(line); line = ''; }
          let part = '';
          for (const char of word) { if (font.widthOfTextAtSize(part + char, size) > width) { result.push(part); part = ''; } part += char; } line = part;
        } else if (line && font.widthOfTextAtSize(line + ' ' + word, size) > width) { result.push(line); line = word; } else line += (line ? ' ' : '') + word;
      }
      result.push(line);
    }
    return result;
  }
  function text(input: string, size = 10.5, heavy = false, color = ink) {
    for (const line of lines(input, size, heavy)) { ensure(size * 1.5); if (line) page.drawText(line, { x: M, y, font: heavy ? bold : regular, size, color }); y -= size * 1.5; }
  }
  function title(kicker: string, label: string) { text(kicker.toUpperCase(), 10, true, blue); y -= 18; text(label, 27, true); y -= 13; }
  function section(label: string, content: string) { if (!content.trim()) return; ensure(65); y -= 12; text(label, 13, true, blue); y -= 4; text(content); }
  function band(label: string, content: string) { ensure(72); page.drawRectangle({ x: M - 10, y: y - 51, width: width + 20, height: 72, color: pale }); text(label, 10, true, blue); text(content, 17, true); y -= 20; }
  const date = new Date(record.updated).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
  newPage(); title('Propuesta individual · ' + date, s.player.name);
  text(s.event.name + (s.event.date ? ' · ' + s.event.date.split('-').reverse().join('/') : ''), 10, false, muted); y -= 23;
  band('TU PROGRAMA', `${programme(d.departureYear)} · Agosto ${d.departureYear}`);
  section('Nuestro veredicto', d.finalVerdict);
  section('Lo que vimos en el evento', d.eventFeedback);
  section('Tu proyección deportiva en USA', d.sportsVerdict);
  if (s.evaluation?.category) text('Categoría orientativa evaluada en Madrid: ' + s.evaluation.category, 10, false, muted);
  section('Vías universitarias que exploraremos', d.targetLeagues || 'Se concretarán tras revisar el perfil completo con los entrenadores universitarios.');
  section('Orientación de beca', d.scholarshipMin === null ? 'La estimación de beca se concretará al disponer de una valoración y ofertas universitarias comparables.' : `${d.scholarshipMin}–${d.scholarshipMax} % estimado. Revisa los conceptos de aplicación en la orientación deportiva. El porcentaje definitivo dependerá de cada oferta.`);
  newPage(); title('Tu formación y el idioma', 'Estudios para tu futuro');
  section('Estudios actuales y fecha de salida', d.currentStudies);
  section('Carrera que te interesa', s.form?.data.degree || 'Por confirmar');
  section('Nuestra orientación académica', d.academicVerdict);
  section('Convalidaciones y reconocimiento', d.recognitionScope);
  const grades = gradeCourses.flatMap(([key, label]) => { const g = s.form?.data.grades[key]; return g?.kind === 'grade' && g.value !== null ? [`${label}: ${g.value}/10`] : []; });
  if (grades.length) section('Notas aproximadas declaradas', grades.join(' · ') + '\nLa admisión y la elegibilidad requieren revisar los expedientes oficiales.');
  section('Tu inglés y el Duolingo English Test', d.englishVerdict);
  text('Nivel declarado: ' + (englishLevels.find(([key]) => key === s.form?.data.english)?.[1] || 'Sin indicar') + '. La puntuación y la aceptación del examen dependen de la universidad y del programa de destino.', 9.5, false, muted);
  newPage(); title('Viabilidad y propuesta', 'El plan para dar el paso');
  band('PRESUPUESTO MÁXIMO DECLARADO', euros(s.form?.data.budgetAnnualEUR) + ' / año');
  section('Coste neto anual estimado para la familia', d.annualCostMin === null ? 'Pendiente de estimación individual.' : `${euros(d.annualCostMin)} – ${euros(d.annualCostMax)} al año. Orientación sujeta a las ofertas concretas.`);
  text(budgetComparison(d, s.form?.data.budgetAnnualEUR), 10, false, muted);
  section('Qué incluye y qué queda fuera', d.costIncludes);
  section('Conclusión económica', d.budgetVerdict);
  section('Honorarios de agencia · coste total 3.993 €', programmeTerms(d.departureYear));
  text('Estos honorarios son independientes del coste anual de universidad y de otros gastos de la experiencia.', 9.5, false, muted);
  section('Condiciones de la propuesta', d.contractConditions || 'Las condiciones definitivas se formalizarán en el contrato de agencia.');
  section('Tus próximos pasos', d.nextSteps);
  section('Revisado por', d.reviewer + ' · ' + date);
  text('Documento de orientación individual. Las condiciones comprometidas se recogen en el contrato. La beca, admisión y reconocimiento académico requieren confirmación de las instituciones competentes.', 9, false, muted);
  const pages = pdf.getPages();
  pages.forEach((p, index) => { p.drawLine({ start: { x: M, y: 48 }, end: { x: W - M, y: 48 }, thickness: .5, color: rgb(.8, .83, .86) }); p.drawText(safe(s.player.name).slice(0, 60), { x: M, y: 32, font: regular, size: 8, color: muted }); p.drawText(`${index + 1} / ${pages.length}`, { x: W - M - 28, y: 32, font: regular, size: 8, color: muted }); });
  return pdf.save();
}
export async function downloadDossierPDF(record: DossierRecord, demo = false) {
  const bytes = await buildDossierPDF(record, demo), blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `Dossier-${record.source.player.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 80)}-${programme(record.data.departureYear)}${demo ? '-EJEMPLO' : ''}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
