import { PDFDocument, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { dossierIssues, type DossierRecord, type DossierData } from './dossier';
import { commonCopy, sourceDegree, sourceEnglish, assessViability } from './dossier-auto';
export const dossierAssetFiles = ['Barlow-Regular.ttf','Barlow-Bold.ttf','Barlow-Black.ttf','united-symbol.png','football.jpg'] as const;
export type DossierAssets = Record<typeof dossierAssetFiles[number], Uint8Array>;
async function loadAssets(): Promise<DossierAssets> {
  return Object.fromEntries(await Promise.all(dossierAssetFiles.map(async name => { const r = await fetch('/dossier/' + name); if (!r.ok) throw Error('No se han podido cargar los recursos de la ficha. Revisa la conexión.'); return [name, new Uint8Array(await r.arrayBuffer())]; }))) as DossierAssets;
}
const W=595.28,H=841.89;
const color=(h:string)=>rgb(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);
const C={navy:color('#091727'),blue:color('#0058EB'),ice:color('#EAF1FC'),white:rgb(1,1,1),ink:color('#182A40'),muted:color('#53657A'),line:color('#D8E2ED'),pale:color('#F3F6FA'),accent:color('#A9C9FF')};
export function costComparison(d: DossierData) {
  const low = d.departureYear === '2028' ? d.annualCostMin! : 8000, high = d.departureYear === '2028' ? d.annualCostMax! : 12000;
  return { low, high, base: 30000, spainHome: 6900, spainAway: 12300, scale: Math.max(30000, high), reductionMin: Math.max(0, Math.floor((30000-high)/30000*100)), reductionMax: Math.max(0, Math.round((30000-low)/30000*100)) };
}
export async function buildDossierPDF(record:DossierRecord,demo=false,providedAssets?:DossierAssets):Promise<Uint8Array>{
  if(record.data.finalReviewVersion===1)return buildFinalReportPDF(record,demo,providedAssets);
  const d=record.data,s=record.source;
  if(d.formatVersion!==2||record.status!=='reviewed'||dossierIssues(d,s).length)throw Error('Completa las decisiones y guarda la ficha automática antes de descargar.');
  const assets=providedAssets||await loadAssets(),pdf=await PDFDocument.create(); pdf.registerFontkit(fontkit);
  pdf.setTitle('Tu propuesta USA - '+s.player.name);pdf.setAuthor('United Sports Agency');pdf.setSubject('Orientación individual de fútbol y universidad en USA');
  const normal=await pdf.embedFont(assets['Barlow-Regular.ttf'],{subset:true}),bold=await pdf.embedFont(assets['Barlow-Bold.ttf'],{subset:true}),heavy=await pdf.embedFont(assets['Barlow-Black.ttf'],{subset:true});
  const logo=await pdf.embedPng(assets['united-symbol.png']),photo=await pdf.embedJpg(assets['football.jpg']);
  const page=pdf.addPage([W,H]),chars=new Set(normal.getCharacterSet());
  const safe=(v:string)=>Array.from(v.normalize('NFC').replace(/[\x00-\x08\x0b-\x1f]/g,'').replace(/\t/g,' ')).map(c=>c==='\n'||chars.has(c.codePointAt(0)!)?c:'?').join('');
  const rect=(x:number,y:number,w:number,h:number,c=C.blue,opacity=1)=>page.drawRectangle({x,y:H-y-h,width:w,height:h,color:c,opacity});
  const text=(v:string,x:number,y:number,size:number=10,font:PDFFont=normal,c=C.ink)=>page.drawText(safe(v),{x,y:H-y-size,size,font,color:c});
  function wrap(v:string,w:number,size:number,font:PDFFont=normal){const out:string[]=[];for(const p of safe(v).split('\n')){let line='';for(const word of p.split(/\s+/).filter(Boolean)){if(font.widthOfTextAtSize(word,size)>w){if(line){out.push(line);line='';}let part='';for(const ch of word){if(font.widthOfTextAtSize(part+ch,size)>w){out.push(part);part='';}part+=ch;}line=part;}else if(line&&font.widthOfTextAtSize(line+' '+word,size)>w){out.push(line);line=word;}else line+=(line?' ':'')+word;}out.push(line);}return out;}
  const paragraph=(v:string,x:number,y:number,w:number,size:number,c=C.ink,font:PDFFont=normal)=>{const lines=wrap(v,w,size,font);lines.forEach((line,i)=>text(line,x,y+i*size*1.24,size,font,c));return lines.length*size*1.24;};
  // One editorial page: personal header, clearly qualified annual cost, two reading columns and Spain comparison.
  rect(0,0,W,H,C.white);rect(0,0,W,132,C.navy);
  page.pushOperators(pushGraphicsState(),rectangle(360,H-132,235,132),clip(),endPath());
  page.drawImage(photo,{x:355,y:H-132,width:245,height:138});page.pushOperators(popGraphicsState());rect(350,0,245,132,C.navy,.60);
  for(let i=0;i<35;i++)rect(340+i*2,0,2,132,C.navy,1-i/35);
  page.drawImage(logo,{x:28,y:H-48,width:28,height:28});text('UNITED SPORTS AGENCY',65,23,9.3,bold,C.white);text('YOUR PATH TO USA',65,38,6.6,normal,C.accent);
  let ns=26,lines=wrap(s.player.name,363,ns,heavy);while(lines.length*ns*1.07>62&&ns>12){ns-=.5;lines=wrap(s.player.name,363,ns,heavy);}lines.forEach((line,i)=>text(line,28,64+i*ns*1.07,ns,heavy,C.white));
  text('SALIDA PREVISTA',443,63,7.3,bold,C.accent);text('AGOSTO',443,79,10,bold,C.white);text(d.departureYear,439,91,27,heavy,C.white);
  const amount=(n:number)=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:2,useGrouping:'always'}).format(n)+' €';
  const cost=d.departureYear==='2028'?`${amount(d.annualCostMin!)} – ${amount(d.annualCostMax!)}`:'8.000–12.000 €';
  const viability=assessViability(d,s), viabilityColor=color(viability.status==='viable'?'#216743':viability.status==='not_viable'?'#993F34':'#85641B');
  rect(28,145,539,70,viabilityColor);text('VIABILIDAD DE TU PROYECTO · REVISIÓN DE LA AGENCIA',43,154,8,bold,C.white);
  text(viability.status==='viable'?'Un proyecto con encaje':viability.status==='not_viable'?'Tu proyecto necesita ajustes':'Primero, confirmar tu encaje',42,168,22,heavy,C.white);
  paragraph(viability.summary,43,195,505,8.1,C.white);
  const fees=d.departureYear==='2028'?'3.993 € al inicio. Las condiciones universitarias que nos comprometemos a conseguir se recogen en el contrato. Si no se consiguen las condiciones pactadas, devolución íntegra conforme al contrato.':'1.996,50 € para iniciar la búsqueda de ofertas. Otros 1.996,50 € solo si aceptas una. Si ninguna encaja, no pagas nada más. Total si aceptas: 3.993 €.';
  type Section={title:string;body:string;extra?:string};
  const budgetLine=viability.budgetMissing?'Presupuesto anual: pendiente de confirmar.':`Tu presupuesto anual: ${amount(viability.budget!)}.`;
  const costLine=d.departureYear==='2028'?`Horquilla anual después de beca: ${cost}. Condiciones acordadas en el contrato.`:'Referencia general de agencia: 8.000–12.000 €/año después de beca. No asegura una oferta ni un coste individual.';
  const next=viability.budgetMissing?'Confírmanos el presupuesto anual disponible para terminar de revisar tu proyecto.':viability.status==='not_viable'?'Valoremos si puedes ajustar el presupuesto o considerar una alternativa académica.':viability.status==='doubt'?'Completemos los datos pendientes antes de decidir cómo avanzar.':'Revisa esta orientación con tu familia y confírmanos si quieres avanzar con el proceso.';
  const left:Section[]=[
    {title:'Carrera y convalidación',body:d.academicVerdict},
    {title:'Presupuesto y nivel deportivo',body:budgetLine+' '+viability.economic,extra:costLine},
    {title:'Tu fútbol universitario',body:'Orientaremos la búsqueda hacia NJCAA, NCAA DII y NAIA, según tu perfil y el interés de los entrenadores. '+d.eventFeedback},
    {title:'Inglés · Preparación para el examen',body:d.englishVerdict,extra:'El inglés no determina esta valoración de viabilidad.'},
  ];
  const right:Section[]=[
    {title:'Plan de pagos de la agencia',body:fees+' Es un coste único de agencia, separado del coste anual.',extra:commonCopy.services},
    {title:'Alojamiento, comidas y seguro',body:commonCopy.housing+' '+commonCopy.insurance},
    {title:'Los tiempos de tu proceso',body:d.nextSteps},
    {title:'Trabajo durante la experiencia',body:'Podrás optar a empleo en el campus, según disponibilidad y autorización. Con visado F-1, hasta 20 h/semana durante las clases. El empleo y los ingresos no están garantizados.'},
    {title:'Tu siguiente paso',body:next},
  ];
  const colW=256, top=239, bottom=627;
  const height=(sections:Section[],size:number)=>sections.reduce((sum,a)=>sum+16+wrap(a.body,colW,size).length*size*1.24+(a.extra?wrap(a.extra,colW,size-.45).length*(size-.45)*1.24+5:0)+9,0);
  let bodySize=10.4;while(Math.max(height(left,bodySize),height(right,bodySize))>bottom-top&&bodySize>8.6)bodySize-=.1;
  if(Math.max(height(left,bodySize),height(right,bodySize))>bottom-top)throw Error('La información no cabe con buena legibilidad. Revisa la extensión de la carrera o las observaciones originales.');
  function column(sections:Section[],x:number){let y=top;for(const section of sections){rect(x,y+3,3,10,C.blue);text(section.title,x+9,y,11.1,bold,C.ink);y+=16;y+=paragraph(section.body,x,y,colW,bodySize);if(section.extra){y+=5;y+=paragraph(section.extra,x,y,colW,bodySize-.45,C.muted);}y+=9;}}
  column(left,28);column(right,311);
  // All four bars share a zero baseline and the same annual EUR scale.
  const compare=costComparison(d),chartX=204,chartW=237,unit=chartW/compare.scale;
  rect(28,642,539,167,C.pale);text('Costes anuales de referencia',41,651,13,heavy,C.ink);
  const reduction=compare.reductionMin>0?`Entre ${compare.reductionMin}% y ${compare.reductionMax}% menos que la referencia sin beca`:'Compara el coste anual de tus opciones';
  text(reduction,41,670,8.5,bold,C.blue);
  const chartRows=[{label:'Universidad USA sin beca',min:30000,max:30000,value:'≈ 30.000 €',fill:C.muted},{label:d.departureYear==='2028'?'Tu coste USA después de beca':'USA después de beca (ref.)',min:compare.low,max:compare.high,value:`${amount(compare.low)} – ${amount(compare.high)}`,fill:C.blue},{label:'España viviendo en casa',min:6900,max:6900,value:'6.900 €',fill:C.ink},{label:'España con habitación',min:12300,max:12300,value:'12.300 €',fill:C.muted}];
  [0,10000,20000,30000].filter(n=>n<=compare.scale).forEach(n=>{rect(chartX+n*unit,690,.4,81,C.line);});
  chartRows.forEach((row,i)=>{const y=691+i*21;text(row.label,41,y,8.2,i===1?bold:normal,C.ink);rect(chartX,y+2,chartW,10,C.ice);rect(chartX,y+2,row.max*unit,10,row.fill,i===1?.26:1);rect(chartX,y+2,row.min*unit,10,row.fill);if(row.max!==row.min)rect(chartX+row.max*unit-1,y,2,14,row.fill);let size=9;while(bold.widthOfTextAtSize(row.value,size)>103&&size>6)size-=.25;text(row.value,450,y,size,bold,i===1?C.blue:C.ink);});
  text('0',chartX,775,6.8,normal,C.muted);text(`${new Intl.NumberFormat('es-ES',{maximumFractionDigits:0}).format(compare.scale)} €/año`,chartX+chartW-63,775,6.8,normal,C.muted);
  paragraph('Referencias anuales orientativas. España: universidad 1.200 € + fútbol 700 € + inglés 1.000 € + transporte 400 € + comida 3.600 €; habitación +5.400 €. Conceptos no idénticos. Vuelos, visado y agencia aparte.',41,787,510,6.8,C.muted);
  text('Orientación individual. Admisión, beca y coberturas dependen de la oferta y del contrato.',28,817,7.1,normal,C.muted);
  text(demo?'EJEMPLO FICTICIO':new Date(record.updated).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}),451,817,7.1,bold,C.blue);
  return pdf.save();
}
export async function downloadDossierPDF(record:DossierRecord,demo=false){const bytes=await buildDossierPDF(record,demo),url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=`Informe-final-${record.source.player.name.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,80)}-${record.data.departureYear}${demo?'-EJEMPLO':''}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}

async function buildFinalReportPDF(record:DossierRecord,demo:boolean,providedAssets?:DossierAssets):Promise<Uint8Array>{
 const d=record.data,s=record.source,hundra=s.event.company==='hundra';
 if(record.status!=='reviewed'||dossierIssues(d,s).length||d.reportCompany!==(hundra?'hundra':'united'))throw Error('Completa y revisa el informe final antes de descargar.');
 const assets=providedAssets||await loadAssets(),pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const regular=await pdf.embedFont(assets['Barlow-Regular.ttf'],{subset:true}),bold=await pdf.embedFont(assets['Barlow-Bold.ttf'],{subset:true}),heavy=await pdf.embedFont(assets['Barlow-Black.ttf'],{subset:true});
 const page=pdf.addPage([W,H]),navy=color('#102C27'),brand=color(hundra?'#D8EF54':'#0964E8'),ink=color('#17352E'),muted=color('#66786F'),pale=color('#F0F5F2'),white=rgb(1,1,1);
 const chars=new Set(regular.getCharacterSet()),safe=(v:string)=>Array.from(String(v).normalize('NFC').replace(/[\x00-\x1f]/g,' ')).map(c=>chars.has(c.codePointAt(0)!)?c:'').join('');
 const rect=(x:number,y:number,w:number,h:number,c=navy)=>page.drawRectangle({x,y:H-y-h,width:w,height:h,color:c});
 const text=(v:string,x:number,y:number,size=10,font=regular,c=ink)=>page.drawText(safe(v),{x,y:H-y-size,size,font,color:c});
 const wrap=(v:string,w:number,size:number,font=regular)=>{const lines:string[]=[];let line='';for(const word of safe(v).split(/\s+/).filter(Boolean)){if(font.widthOfTextAtSize(word,size)>w){if(line){lines.push(line);line='';}let part='';for(const ch of word){if(font.widthOfTextAtSize(part+ch,size)>w){lines.push(part);part='';}part+=ch;}line=part;}else if(line&&font.widthOfTextAtSize(line+' '+word,size)>w){lines.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)lines.push(line);return lines;};
 const paragraph=(v:string,x:number,y:number,w:number,size=10,c=ink)=>{const lines=wrap(v,w,size);lines.forEach((line,i)=>text(line,x,y+i*size*1.35,size,regular,c));return lines.length*size*1.35;};
 pdf.setTitle('Informe final - '+s.player.name);pdf.setAuthor(hundra?'Hundra':'United Sports Agency');
 rect(0,0,W,110);rect(0,0,8,110,brand);
 if(hundra)text('HUNDRA',28,19,21,heavy,brand);else{const logo=await pdf.embedPng(assets['united-symbol.png']);page.drawImage(logo,{x:28,y:H-46,width:25,height:25});text('UNITED SPORTS AGENCY',64,25,11,bold,white);}
 text('INFORME FINAL DEL EVENTO',hundra?365:370,26,8,bold,white);
 let nameSize=25;if(wrap(s.player.name,539,nameSize,heavy).length>1)nameSize=17;while(wrap(s.player.name,539,nameSize,heavy).length>2&&nameSize>10)nameSize-=.5;
 wrap(s.player.name,539,nameSize,heavy).forEach((line,i)=>text(line,28,55+i*nameSize*1.05,nameSize,heavy,white));
 text([s.player.position,s.player.birthyear,s.player.club].filter(Boolean).join('  ·  '),28,91,9,regular,color('#C9DDD1'));
 const label:Record<string,string>={apto:'APTO',no_apto:'NO APTO',viable:'VIABLE',no_viable:'NO VIABLE',duda:'EN DUDA'};
 const stateColor=color(['apto','viable'].includes(d.decision||'')?'#23674A':['no_apto','no_viable'].includes(d.decision||'')?'#A24238':'#9B6C1D');
 rect(28,125,539,44,stateColor);text(label[d.decision||'']||'PENDIENTE',42,135,18,heavy,white);text('CONCLUSIÓN DE ANTONIO',362,143,8,bold,white);
 const columnWidth=hundra?539:254,sections=[['MOTIVO DE LA DECISIÓN',d.finalReason||''],...(d.decision==='duda'?[['QUÉ FALTA POR VERIFICAR',d.pendingChecks||'']]:[]),['FEEDBACK DE TU PARTICIPACIÓN',d.eventFeedback]];
 let size=hundra?11:10;
 const sportsHeight=0;
 const total=(fontSize:number)=>sections.reduce((height,[,body])=>height+25+wrap(body,columnWidth,fontSize).length*fontSize*1.35+18,0)+sportsHeight;
 while(total(size)>588&&size>8)size-=.2;
 if(total(size)>588)throw Error('El texto supera el espacio de una hoja. Acorta el motivo o los datos pendientes antes de descargar.');
 let y=190;
 for(const [heading,body] of sections){text(heading,28,y,9,bold,muted);y+=21;y+=paragraph(body,28,y,columnWidth,size);y+=22;}
 if(!hundra){
  const x=313,w=254;let rightY=190;
  const blocks:[string,string][]=[];const block=(title:string,body:string)=>{blocks.push([title,body]);};
  block('TU PERFIL ACADÉMICO',`Estudios actuales: ${s.form?.data.currentStudies||s.player.currentStudies||'Por confirmar'}. Carrera: ${sourceDegree(s)||'Por confirmar'}. ${d.careerRecommended===true?'La carrera se convalida en España.':d.careerRecommended===false?'La carrera no se convalida en España.':'Convalidación pendiente de verificar.'}`);
  block('INGLÉS · DUOLINGO ENGLISH TEST',`Nivel declarado: ${sourceEnglish(s).toUpperCase()||'sin indicar'}. ${d.englishReady===true?'Antonio considera tu nivel actual apto para afrontar el Duolingo English Test.':d.englishReady===false?'Tu nivel actual no es apto: necesitas preparación antes de presentarte.':'Aptitud pendiente de verificar por Antonio.'} La admisión requiere la puntuación oficial exigida.`);
  const amount=(n:number)=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:2,useGrouping:'always'}).format(n)+' €';
  const budget=s.form?.data.budgetAnnualEUR??s.player.budgetAnnualEUR;
  const cost=d.departureYear==='2028'?(d.analysisCostMin!=null&&d.analysisCostMax!=null?`${amount(d.analysisCostMin)}–${amount(d.analysisCostMax)} al año después de beca, según la estimación de Antonio.`:'Coste después de beca pendiente de concretar.'):d.departureYear==='2027'?'Referencia media actual: 8.000–12.000 € anuales después de beca. No asegura una oferta ni un coste individual.':'Fecha de salida y coste pendientes de concretar.';
  block('PRESUPUESTO Y COSTE EN USA',`Presupuesto declarado: ${budget!=null&&budget>0?amount(budget)+' / año':'por confirmar'}. ${cost}`);
  block('FÚTBOL UNIVERSITARIO',`Orientamos tu perfil hacia NJCAA, NCAA DII y NAIA. NCAA DI tiene una exigencia muy alta en esta fase. El encaje final dependerá de las ofertas de los entrenadores.`);
  block('VIDA EN EL CAMPUS',`Alojamiento y plan de comidas en el campus. Seguro médico deportivo y extradeportivo incluido en todas las ofertas. ${commonCopy.work}`);
  const fee=d.departureYear==='2027'?'Primer pago de 1.996,50 € para buscar ofertas. Solo si aceptas una oferta, segundo pago de 1.996,50 €. Si no aceptas ninguna, no pagas nada más.':d.departureYear==='2028'?'Pago inicial de 3.993 €. Las condiciones universitarias aseguradas quedan recogidas en el contrato.':'Calendario y plan de pagos pendientes de confirmar con los estudios actuales.';
  block('HONORARIOS Y PLAZOS',fee+(d.departureYear==='2027'?' Salida: agosto de 2027. Necesitamos vídeo y examen de inglés cuanto antes.':d.departureYear==='2028'?' Salida: agosto de 2028. Disponemos de más tiempo para preparar el vídeo, el inglés y las candidaturas.':''));
  let rightSize=9.3;const rightHeight=(size:number)=>blocks.reduce((sum,[,body])=>sum+40+wrap(body,w,size).length*size*1.35,0);while(rightHeight(rightSize)+94>608&&rightSize>8)rightSize-=.2;
  for(const [title,body] of blocks){text(title,x,rightY,9,bold,muted);rightY+=20;rightY+=paragraph(body,x,rightY,w,rightSize);rightY+=20;}
  if(rightY + 94 > 798)throw Error('El contenido supera el espacio de una hoja. Acorta los datos académicos antes de descargar.');
  text('REFERENCIA DE COSTES ANUALES',x,rightY,9,bold,muted);rightY+=20;
  const usaMin=d.departureYear==='2028'?d.analysisCostMin:d.departureYear==='2027'?8000:null,usaMax=d.departureYear==='2028'?d.analysisCostMax:d.departureYear==='2027'?12000:null;
  const scale=Math.max(30000,usaMax||0),bars:[string,number|null,string][]=[['Universidad USA · base',30000,'30.000 €'],['USA · después de beca',usaMax??null,usaMin!=null&&usaMax!=null?amount(usaMin)+'–'+amount(usaMax):'Por confirmar'],['España · referencia',12300,'6.900–12.300 €']];
  bars.forEach(([label,value,amountLabel],i)=>{const yy=rightY+i*19;text(label,x,yy,7.8,regular);text(amountLabel,x+130,yy,7.8,bold);rect(x,yy+12,w,3,color('#DEE8E1'));if(value!==null)rect(x,yy+12,w*value/scale,3,i===1?brand:color('#799589'));});
  text('España: en casa / con habitación. Comparación orientativa.',x,rightY+62,7.1,regular,muted);
 }
 rect(28,810,539,1,color('#DCE5DF'));
 const eventLabel=s.event.name.length>78?s.event.name.slice(0,75)+'…':s.event.name;
 text(eventLabel,28,820,8,regular,muted);text(s.event.date||'',460,820,8,regular,muted);
 if(demo)text('EJEMPLO FICTICIO',430,5,8,bold,brand);
 return pdf.save();
}
