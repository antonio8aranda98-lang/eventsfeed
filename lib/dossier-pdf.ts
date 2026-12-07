import { PDFDocument, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { dossierIssues, euros, type DossierRecord } from './dossier';
import { commonCopy, sourceDegree, sourceEnglish } from './dossier-auto';
export const dossierAssetFiles = ['Barlow-Regular.ttf','Barlow-Bold.ttf','Barlow-Black.ttf','united-symbol.png','football.jpg'] as const;
export type DossierAssets = Record<typeof dossierAssetFiles[number], Uint8Array>;
async function loadAssets(): Promise<DossierAssets> {
  return Object.fromEntries(await Promise.all(dossierAssetFiles.map(async name => { const r = await fetch('/dossier/' + name); if (!r.ok) throw Error('No se han podido cargar los recursos de la ficha. Revisa la conexión.'); return [name, new Uint8Array(await r.arrayBuffer())]; }))) as DossierAssets;
}
const W=595.28,H=841.89;
const color=(h:string)=>rgb(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);
const C={navy:color('#091727'),blue:color('#0058EB'),ice:color('#EAF1FC'),white:rgb(1,1,1),ink:color('#182A40'),muted:color('#53657A'),line:color('#D8E2ED'),pale:color('#F3F6FA'),accent:color('#A9C9FF')};
export async function buildDossierPDF(record:DossierRecord,demo=false,providedAssets?:DossierAssets):Promise<Uint8Array>{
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
  rect(28,145,539,76,C.blue);text('COSTE ANUAL DESPUÉS DE BECA',43,155,8,bold,C.white);
  let priceSize=25;while(heavy.widthOfTextAtSize(cost,priceSize)>505)priceSize-=.5;text(cost,42,170,priceSize,heavy,C.white);
  text(d.departureYear==='2028'?'Horquilla individual. Condiciones acordadas en el contrato.':'Referencia general de agencia. No garantiza una oferta ni un coste individual.',43,204,8.2,normal,C.white);
  const fees=d.departureYear==='2028'?'3.993 € al inicio. Las condiciones universitarias que nos comprometemos a conseguir se recogen en el contrato. Si no se consiguen las condiciones pactadas, devolución íntegra conforme al contrato.':'1.996,50 € para iniciar la búsqueda de ofertas. Otros 1.996,50 € solo si aceptas una. Si ninguna encaja, no pagas nada más. Total si aceptas: 3.993 €.';
  const scores=(s.evaluation?.scores||[]).map((n,i)=>`${['Físico','Imagen','Técnico','Táctico'][i]} ${n??'—'}/10`).join('   ');
  type Section={title:string;body:string;extra?:string};
  const left:Section[]=[
    {title:'Lo que vimos en el evento',body:d.eventFeedback,extra:s.evaluation?.category?`Nivel observado: ${s.evaluation.category}`:''},
    {title:'Tu fútbol en USA',body:d.sportsVerdict},
    {title:'Tu carrera: '+(d.careerRecommended?'recomendada':'revisar alternativas'),body:d.academicVerdict},
    {title:'Tu inglés y el Duolingo English Test',body:d.englishVerdict},
    {title:'Los tiempos de tu proceso',body:d.nextSteps},
  ];
  const right:Section[]=[
    {title:'Honorarios de agencia',body:fees+' Es un coste único de agencia, separado del coste anual.',extra:commonCopy.services},
    {title:'Alojamiento y comida',body:commonCopy.housing},
    {title:'Seguro médico',body:commonCopy.insurance},
    {title:'Trabajar durante la experiencia',body:commonCopy.work},
    {title:'Qué revisar en cada oferta',body:d.costIncludes},
  ];
  const colW=256, top=240, bottom=718;
  const height=(sections:Section[],size:number)=>sections.reduce((sum,a)=>sum+18+wrap(a.body,colW,size).length*size*1.24+(a.extra?wrap(a.extra,colW,size-.45).length*(size-.45)*1.24+5:0)+12,0);
  let bodySize=10.4;while(Math.max(height(left,bodySize),height(right,bodySize))>bottom-top&&bodySize>8.6)bodySize-=.1;
  if(Math.max(height(left,bodySize),height(right,bodySize))>bottom-top)throw Error('La información no cabe con buena legibilidad. Revisa la extensión de la carrera o las observaciones originales.');
  function column(sections:Section[],x:number){let y=top;for(const section of sections){rect(x,y+3,3,10,C.blue);text(section.title,x+9,y,11.1,bold,C.ink);y+=18;y+=paragraph(section.body,x,y,colW,bodySize);if(section.extra){y+=5;y+=paragraph(section.extra,x,y,colW,bodySize-.45,C.muted);}y+=12;}}
  column(left,28);column(right,311);
  // Coach scores stay compact, connected to the feedback, and preserve missing values explicitly.
  text(scores,28,225,7.5,bold,C.muted);
  rect(28,733,539,76,C.ice);text('¿Y SI LO COMPARAS CON ESPAÑA?',41,742,8,bold,C.blue);
  text('6.900 €',41,755,19,heavy,C.ink);text('viviendo en casa',132,763,8.5,normal,C.muted);
  text('12.300 €',327,755,19,heavy,C.ink);text('con habitación',428,763,8.5,normal,C.muted);
  paragraph('Universidad 1.200 € + fútbol 700 € + inglés 1.000 € + transporte 400 € + comida 3.600 €. Habitación: +5.400 €. Referencia anual orientativa de la agencia, variable según familia y ciudad.',41,782,510,7.6,C.muted);
  text('Orientación individual. Admisión, beca y coberturas dependen de la oferta y del contrato.',28,817,7.1,normal,C.muted);
  text(demo?'EJEMPLO FICTICIO':new Date(record.updated).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}),451,817,7.1,bold,C.blue);
  return pdf.save();
}
export async function downloadDossierPDF(record:DossierRecord,demo=false){const bytes=await buildDossierPDF(record,demo),url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=`Ficha-USA-${record.source.player.name.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,80)}-${record.data.departureYear}${demo?'-EJEMPLO':''}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
