import { PDFDocument, rgb, type PDFImage, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { budgetComparison, dossierIssues, euros, programme, type DossierRecord } from './dossier';
import { englishLevels } from './exit-form';
export const dossierAssetFiles = ['Barlow-Regular.ttf', 'Barlow-Bold.ttf', 'Barlow-Black.ttf', 'united-symbol.png', 'mascot.png', 'football.jpg', 'locker-room.jpg', 'campus.jpg', 'english.jpg'] as const;
export type DossierAssets = Record<typeof dossierAssetFiles[number], Uint8Array>;
async function loadAssets(): Promise<DossierAssets> {
  const entries = await Promise.all(dossierAssetFiles.map(async name => {
    const response = await fetch('/dossier/' + name);
    if (!response.ok) throw Error('No se han podido cargar las imágenes de la presentación. Revisa la conexión y vuelve a intentarlo.');
    return [name, new Uint8Array(await response.arrayBuffer())];
  }));
  return Object.fromEntries(entries) as DossierAssets;
}
const W = 1280, H = 720;
const color = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
const C = { navy: color('#0B1321'), blue: color('#0055EB'), lightBlue: color('#91B9FF'), paper: color('#F3F5F7'), white: rgb(1, 1, 1), ink: color('#111B2B'), gray: color('#58677C'), light: color('#CED8E6'), line: color('#D9E1EB') };
export async function buildDossierPDF(record: DossierRecord, demo = false, providedAssets?: DossierAssets): Promise<Uint8Array> {
  const d = record.data, s = record.source;
  if (record.status !== 'reviewed' || dossierIssues(d, s).length) throw Error('Confirma la revisión del dossier antes de generar la presentación.');
  const assets = providedAssets || await loadAssets(), pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Tu propuesta USA - ${s.player.name}`); pdf.setAuthor('United Sports Agency'); pdf.setSubject('Propuesta deportiva y académica individual');
  const regular = await pdf.embedFont(assets['Barlow-Regular.ttf'], { subset: true }), bold = await pdf.embedFont(assets['Barlow-Bold.ttf'], { subset: true }), black = await pdf.embedFont(assets['Barlow-Black.ttf'], { subset: true });
  const logo = await pdf.embedPng(assets['united-symbol.png']), mascot = await pdf.embedPng(assets['mascot.png']);
  const images: Record<string, PDFImage> = {};
  for (const name of ['football', 'locker-room', 'campus', 'english']) images[name] = await pdf.embedJpg(assets[(name + '.jpg') as keyof DossierAssets]);
  const chars = new Set(regular.getCharacterSet());
  const safe = (str: string) => Array.from(str.normalize('NFC').replace(/\t/g, ' ').replace(/[\x00-\x08\x0b-\x1f]/g, '')).map(c => c === '\n' || chars.has(c.codePointAt(0)!) ? c : '?').join('');
  let page: PDFPage;
  const themes = new Map<PDFPage, boolean>();
  function rect(x: number, top: number, width: number, height: number, fill = C.blue, opacity = 1) { page.drawRectangle({ x, y: H - top - height, width, height, color: fill, opacity }); }
  function txt(value: string, x: number, top: number, size = 24, font = regular, fill = C.ink, opacity = 1) { page.drawText(safe(value), { x, y: H - top - size, size, font, color: fill, opacity }); }
  function rule(x: number, top: number, width: number, fill = C.line) { rect(x, top, width, 1, fill); }
  function photo(image: PDFImage, x: number, top: number, width: number, height: number, focus = .5) {
    // Clip via a page-local PDF graphics state so full-height imagery always fills its frame.
    const scale = Math.max(width / image.width, height / image.height), iw = image.width * scale, ih = image.height * scale;
    page.pushOperators(pushGraphicsState(), rectangle(x, H - top - height, width, height), clip(), endPath());
    page.drawImage(image, { x: x - (iw - width) * focus, y: H - top - height - (ih - height) * .5, width: iw, height: ih }); page.pushOperators(popGraphicsState());
  }
  function brand(top = 34, dark = true, small = false) {
    if (dark) page.drawImage(logo, { x: 64, y: H - top - 48, width: 48, height: 48 });
    else { rect(64, top, 48, 48, C.blue); page.drawImage(logo, { x: 68, y: H - top - 44, width: 40, height: 40 }); }
    txt('UNITED SPORTS AGENCY', 126, top + 5, small ? 16 : 18, bold, dark ? C.white : C.ink);
    txt('YOUR PATH TO USA', 126, top + 28, 11, regular, dark ? C.lightBlue : C.gray);
  }
  function slide(dark = false) { page = pdf.addPage([W, H]); themes.set(page, dark); rect(0, 0, W, H, dark ? C.navy : C.paper); brand(32, dark); return page; }
  function wrap(value: string, width: number, size: number, font: PDFFont = regular) {
    const output: string[] = [];
    for (const para of safe(value).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        if (font.widthOfTextAtSize(word, size) > width) {
          if (line) { output.push(line); line = ''; }
          let part = '';
          for (const ch of word) { if (font.widthOfTextAtSize(part + ch, size) > width) { output.push(part); part = ''; } part += ch; } line = part;
        } else if (line && font.widthOfTextAtSize(line + ' ' + word, size) > width) { output.push(line); line = word; } else line += (line ? ' ' : '') + word;
      }
      output.push(line);
    }
    return output;
  }
  function heading(title: string, dark = false, label = '') {
    if (label) txt(label.toUpperCase(), 64, 124, 14, bold, dark ? C.lightBlue : C.blue);
    txt(title, 64, label ? 151 : 132, 48, black, dark ? C.white : C.ink);
  }
  function fitText(value: string, x: number, top: number, width: number, maxHeight: number, maxSize = 42, minSize = 24, fill = C.ink, font = bold) {
    let size = maxSize, lines = wrap(value, width, size, font);
    while (size > minSize && lines.length * size * 1.15 > maxHeight) { size -= .5; lines = wrap(value, width, size, font); }
    if (lines.length * size * 1.15 > maxHeight) throw Error('Un nombre o título es demasiado largo para la presentación. Acórtalo en el dossier.');
    lines.forEach((line, i) => txt(line, x, top + i * size * 1.15, size, font, fill));
    return lines.length * size * 1.15;
  }
  function block(value: string, x: number, top: number, width: number, bottom: number, size = 25, fill = C.ink, font = regular) {
    const lines = wrap(value, width, size, font), capacity = Math.floor((bottom - top) / (size * 1.32));
    lines.slice(0, capacity).forEach((line, i) => txt(line, x, top + i * size * 1.32, size, font, fill));
    return lines.slice(capacity);
  }
  // Long reviewed copy gets extra slides at a readable size, never ellipsis or tiny text.
  function overflow(lines: string[], title: string, dark = false) {
    while (lines.length) {
      slide(dark); heading(title, dark, 'Continuación');
      const take = lines.splice(0, 12);
      take.forEach((line, i) => txt(line, 64, 238 + i * 31, 24, regular, dark ? C.white : C.ink));
    }
  }
  const date = new Date(record.updated).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
  const budget = s.form?.data.budgetAnnualEUR, level = englishLevels.find(([key]) => key === s.form?.data.english)?.[1] || 'Por evaluar';

  // Cover: full-height football image, agency mark and a personal name, with no report-like furniture.
  page = pdf.addPage([W, H]); themes.set(page, true); rect(0, 0, W, H, C.navy);
  photo(images.football, 600, 0, 680, H, .55); rect(600, 0, 680, H, C.navy, .23); rect(0, 0, 640, H, C.navy);
  for (let i = 0; i < 80; i++) rect(640 + i * 2, 0, 2, H, C.navy, (1 - i / 80) * .95);
  brand(40, true);
  txt('YOUR PATH', 64, 178, 90, black, C.white); txt('TO USA', 64, 270, 104, black, C.lightBlue);
  const nameHeight = fitText(s.player.name, 69, 432, 640, 142, 43, 24, C.white, bold);
  txt(`${programme(d.departureYear).toUpperCase()} / AGOSTO ${d.departureYear}`, 70, Math.max(580, 446 + nameHeight), 20, bold, C.lightBlue);
  txt(date.charAt(0).toUpperCase() + date.slice(1), 70, 650, 16, regular, C.light);
  txt('Una propuesta pensada para ti', 833, 643, 22, bold, C.white);

  // Programme and final verdict come first, as requested by the agency.
  slide(true); heading('Esta es nuestra propuesta para ti', true);
  txt(programme(d.departureYear), 64, 220, 100, black, C.white);
  txt('AGOSTO', 900, 221, 20, bold, C.lightBlue); txt(d.departureYear, 894, 244, 100, black, C.lightBlue);
  rule(64, 357, 1152, color('#2B394F'));
  const verdictRest = block(d.finalVerdict, 64, 396, 1020, 620, 30, C.white); overflow(verdictRest, 'Nuestra propuesta para ti', true);

  // The actual event assessment uses only the stored coach scores, with no invented rank.
  slide(); heading('Lo que vimos en el evento', false, 'Tu fútbol, de cerca');
  txt('NIVEL OBSERVADO', 64, 235, 14, bold, C.blue);
  fitText(s.evaluation!.category, 64, 264, 650, 94, 44, 32, C.ink, black);
  const feedbackRest = block(d.eventFeedback, 64, 388, 660, 620, 25);
  rect(790, 218, 426, 402, C.navy);
  txt('VALORACIÓN DEL ENTRENADOR', 822, 245, 16, bold, C.lightBlue);
  ['Físico', 'Imagen', 'Técnico', 'Táctico'].forEach((label, i) => {
    const y = 304 + i * 72, score = s.evaluation!.scores[i]!;
    txt(label, 822, y, 22, regular, C.white); txt(String(score), 1110, y - 5, 30, bold, C.white); txt('/10', 1146, y + 7, 14, regular, C.light);
    rect(822, y + 38, 348, 5, color('#30415D')); rect(822, y + 38, 348 * score / 10, 5, C.blue);
  });
  overflow(feedbackRest, 'Tu feedback del evento');

  slide(true); photo(images['locker-room'], 760, 0, 520, H, .55); rect(760, 0, 520, H, C.navy, .35); heading('Tu fútbol en USA', true);
  txt('ORIENTACIÓN DEPORTIVA', 64, 220, 15, bold, C.lightBlue);
  const sportRest = block(d.sportsVerdict, 64, 254, 636, 445, 25, C.white);
  rule(64, 472, 630, color('#30415D'));
  txt('VÍAS QUE EXPLORAREMOS', 64, 494, 14, bold, C.lightBlue);
  const leagueRest = block(d.targetLeagues || 'Las concretaremos tras revisar tu perfil completo y el interés de los entrenadores.', 64, 530, 630, 640, 23, C.white);
  overflow(sportRest, 'Tu proyección deportiva en USA', true); overflow(leagueRest, 'Vías universitarias a explorar', true);
  if (d.scholarshipMin !== null) {
    slide(); heading('La beca que vamos a explorar');
    txt(`${d.scholarshipMin}–${d.scholarshipMax}%`, 64, 235, 134, black, C.blue);
    txt('RANGO ORIENTATIVO DE BECA', 70, 414, 20, bold, C.ink);
    block('La base de cálculo y los conceptos cubiertos se detallan en la orientación deportiva. El porcentaje definitivo se confirma con cada oferta.', 70, 470, 870, 630, 26);
  }

  slide(); photo(images.campus, 820, 0, 460, H, .4); heading('La carrera que quieres estudiar');
  const degreeHeight = fitText(s.form?.data.degree || 'Por decidir', 64, 227, 700, 150, 56, 28, C.blue, black);
  const academicRest = block(d.academicVerdict, 64, Math.max(355, 245 + degreeHeight), 700, 532, 25);
  rule(64, 554, 700); txt('TUS ESTUDIOS Y LA FECHA DE SALIDA', 64, 573, 14, bold, C.blue);
  const studyRest = block(d.currentStudies, 64, 603, 700, 660, 20);
  txt('Tu orientación académica', 865, 605, 23, bold, C.white);
  overflow(academicRest, 'Tu orientación académica');

  overflow(studyRest, 'Tus estudios y el año de salida');

  slide(); heading('Tu carrera y sus convalidaciones');
  [['ADMISIÓN', '¿Qué pide la universidad?'], ['ASIGNATURAS', '¿Qué créditos pueden contar?'], ['TÍTULO', '¿Cómo se reconoce en España?']].forEach(([label, question], i) => {
    const x = 64 + i * 388; txt(label, x, 232, 15, bold, C.blue); block(question, x, 269, 345, 352, 29, C.ink, bold);
  });
  rect(64, 383, 1152, 214, C.navy);
  const recognitionRest = block(d.recognitionScope, 93, 410, 1085, 578, 26, C.white);
  txt('Admisión, transferencia de asignaturas y reconocimiento del título se revisan por separado.', 64, 629, 17, regular, C.gray);
  overflow(recognitionRest, 'Convalidaciones y reconocimiento');

  slide(true); photo(images.english, 0, 0, W, H); rect(0, 0, W, H, C.navy, .82); brand(32, true); heading('El inglés para tu siguiente etapa', true);
  fitText(level, 64, 240, 450, 180, level === 'Sin nivel' || level === 'Por evaluar' ? 78 : 150, 60, C.white, black);
  txt('NIVEL DECLARADO', 70, 432, 17, bold, C.lightBlue);
  const englishRest = block(d.englishVerdict, 585, 247, 625, 595, 28, C.white);
  txt('Duolingo English Test: la universidad establece la puntuación y los requisitos de admisión.', 64, 634, 17, regular, C.light);
  overflow(englishRest, 'Tu preparación de inglés', true);

  slide(); heading('Hablemos de presupuesto');
  txt('PRESUPUESTO MÁXIMO DECLARADO', 64, 235, 16, bold, C.gray);
  fitText(euros(budget), 64, 270, 550, 95, 78, 42, C.blue, black); txt('al año', 70, 373, 24, regular, C.gray);
  txt('COSTE NETO ANUAL ESTIMADO', 690, 235, 16, bold, C.gray);
  if (d.annualCostMin === null) { txt('Por definir', 690, 280, 62, black, C.ink); }
  else {
    fitText(euros(d.annualCostMin), 690, 274, 500, 70, 62, 38, C.ink, black);
    txt('a', 690, 359, 24, regular, C.gray); fitText(euros(d.annualCostMax), 730, 345, 460, 75, 62, 38, C.ink, black);
  }
  rule(64, 452, 1150);
  const economicRest = block(d.budgetVerdict, 64, 486, 1100, 622, 27);
  overflow(economicRest, 'Nuestra orientación económica');

  slide(true); heading('Qué incluye tu presupuesto', true);
  ['Universidad', 'Vida en el campus', 'Viaje y trámites', 'Agencia'].forEach((label, i) => { const x = 64 + i * 288; rect(x, 245, 220, 4, C.blue); txt(label, x, 271, 24, bold, C.white); });
  const scopeRest = block(d.costIncludes, 64, 358, 1080, 520, 28, C.white);
  txt('PARA TOMAR UNA DECISIÓN REALISTA', 64, 568, 14, bold, C.lightBlue);
  const comparisonRest = block(budgetComparison(d, budget), 64, 600, 1100, 658, 20, C.light);
  overflow(scopeRest, 'Conceptos incluidos y gastos adicionales', true); overflow(comparisonRest, 'Presupuesto y coste anual', true);

  slide(true); heading(`Tu programa: ${programme(d.departureYear)}`, true);
  if (d.departureYear === '2027') {
    txt('PARA EMPEZAR', 64, 230, 17, bold, C.lightBlue); txt('1.996,50 €', 57, 275, 96, black, C.white);
    txt('Iniciamos la búsqueda de ofertas', 68, 409, 26, regular, C.white);
    rect(636, 234, 2, 245, color('#30415D'));
    txt('SI ACEPTAS UNA OFERTA', 704, 230, 17, bold, C.lightBlue); txt('1.996,50 €', 697, 275, 96, black, C.white);
    txt('Solo si decides dar ese paso', 708, 409, 26, regular, C.white);
    rect(64, 525, 1152, 94, C.blue);
    txt('Si ninguna oferta te encaja, no pagas nada más', 94, 545, 31, bold, C.white);
    txt('Total si aceptas una oferta: 3.993 €', 94, 589, 17, regular, C.white);
  } else {
    txt('PAGO INICIAL', 64, 230, 17, bold, C.lightBlue); txt('3.993 €', 55, 267, 140, black, C.white);
    txt('Premium', 726, 247, 53, black, C.lightBlue);
    block('Las condiciones universitarias que nos comprometemos a conseguir quedan recogidas en tu contrato.', 732, 337, 460, 590, 30, C.white);
  }
  txt('Honorarios de agencia. Se abonan aparte del coste anual de universidad y otros gastos.', 64, 650, 16, regular, C.light);

  if (d.contractConditions.trim()) {
    slide(); heading('Las condiciones de tu propuesta');
    const contractRest = block(d.contractConditions, 64, 247, 1090, 590, 30);
    txt('Las obligaciones y condiciones definitivas se formalizan en el contrato de agencia.', 64, 633, 17, regular, C.gray);
    overflow(contractRest, 'Condiciones de la propuesta');
  }

  // Close on a clear action plan, with the supplied agency mascot rather than a document signature page.
  slide(true); heading('Tu siguiente paso empieza aquí', true);
  rect(892, 118, 388, 602, C.blue);
  const scale = Math.min(490 / mascot.height, 370 / mascot.width);
  page.drawImage(mascot, { x: 875, y: 0, width: mascot.width * scale, height: mascot.height * scale });
  const stepsRest = block(d.nextSteps, 64, 250, 730, 574, 29, C.white);
  txt(`Revisado por ${d.reviewer}`, 64, 610, 17, regular, C.light);
  txt(date.charAt(0).toUpperCase() + date.slice(1), 64, 642, 16, regular, C.lightBlue);
  overflow(stepsRest, 'Tus próximos pasos', true);

  const pages = pdf.getPages();
  for (let i = 0; i < pages.length; i++) {
    page = pages[i]; const dark = themes.get(page);
    if (demo) txt('EJEMPLO FICTICIO', 1037, 38, 14, bold, dark ? C.lightBlue : C.blue);
    if (i > 0) { txt(s.player.name.length > 65 ? 'Propuesta individual USA' : s.player.name, 64, 688, 12, regular, dark ? C.light : C.gray); txt(String(i).padStart(2, '0'), 1183, 680, 18, bold, dark ? C.lightBlue : C.blue); }
  }
  return pdf.save();
}
// Graphics operators imported separately keep image clipping independent from layout state.
import { pushGraphicsState, popGraphicsState, rectangle, clip, endPath } from 'pdf-lib';
export async function downloadDossierPDF(record: DossierRecord, demo = false) {
  const bytes = await buildDossierPDF(record, demo), blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `Propuesta-USA-${record.source.player.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 80)}-${programme(record.data.departureYear)}${demo ? '-EJEMPLO' : ''}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
