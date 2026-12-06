import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
import { PDFDocument } from 'pdf-lib';
const compile=code=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString('base64');
const exitURL=compile(readFileSync('lib/exit-form.ts','utf8'));
const dossierURL=compile(readFileSync('lib/dossier.ts','utf8').replace("from './exit-form'",`from '${exitURL}'`));
const {initialDossier,dossierIssues}=await import(dossierURL);
const pdfURL=compile(readFileSync('lib/dossier-pdf.ts','utf8').replace("from './dossier'",`from '${dossierURL}'`).replace("from './exit-form'",`from '${exitURL}'`).replace("from 'pdf-lib'",`from '${import.meta.resolve('pdf-lib')}'`));
const {buildDossierPDF}=await import(pdfURL);
const {emptyExitAnswers}=await import(exitURL);
const source={player:{id:'fictional',name:'Álex Ejemplo García',position:'MC',birthyear:'2008',club:'Club de ejemplo',attendance:'present',version:1},event:{id:'demo',name:'Evento de ejemplo · Madrid',date:'2026-12-06'},evaluation:{scores:[7,7,8,7],category:'Preferente juvenil',comment:'PRIVATE COMMENT NEVER AUTOMATICALLY PUBLISHED',version:1,updated:1},form:{data:{...emptyExitAnswers('Club de ejemplo','Primera juvenil'),currentStudies:'2.º Bachillerato',expectedGraduationYear:2027,degree:'Business Administration',english:'b2',budgetAnnualEUR:12000},status:'submitted',version:1,updated:1,submittedAt:1}};
const data={...initialDossier(source),eventFeedback:'En el evento mostraste buen control y lectura del juego. Para seguir progresando, trabaja la continuidad en los esfuerzos y la rapidez al decidir bajo presión.',sportsVerdict:'Buen criterio con balón y capacidad para asociarse. Conviene mejorar la continuidad en esfuerzos y preparar un vídeo que muestre acciones completas.',targetLeagues:'Explorar NAIA y NJCAA tras revisar vídeo, expediente y elegibilidad. Es una orientación, sujeta al interés de los entrenadores.',academicVerdict:'La familia desea estudiar Business Administration. Debemos confirmar la admisión y el plan de estudios con cada universidad de destino.',budgetVerdict:'El presupuesto cubre el rango orientativo. La decisión final dependerá de la oferta y de los conceptos incluidos.',annualCostMin:8000,annualCostMax:12000,costIncludes:'Estimación ficticia con matrícula, alojamiento y manutención. Vuelos, seguro, visado y honorarios de agencia se presupuestan por separado.',finalVerdict:'Proponemos preparar la salida en agosto de 2027 con el programa Performance, sujeto a revisar la documentación y las ofertas que recibamos.',nextSteps:'1. Revisar expediente oficial y fecha de graduación.\n2. Hacer una prueba de práctica de inglés.\n3. Preparar vídeo deportivo.\n4. Comparar ofertas y decidir en familia.',reviewer:'Antonio · ejemplo ficticio'};
assert.equal(dossierIssues(data,source).length,0);
const record={data,source,status:'reviewed',version:1,updated:Date.UTC(2026,11,6,12)};
mkdirSync('outputs/dossiers',{recursive:true});
for(const year of ['2027','2028']) {
 const candidate={...record,data:{...data,departureYear:year,contractConditions:year==='2028'?'Ejemplo: definir en el contrato el coste anual máximo y los conceptos cubiertos, las condiciones académicas y deportivas y los plazos. Este texto de ejemplo no acredita un compromiso real.':'',finalVerdict:year==='2028'?'Propuesta ficticia de Premium para agosto de 2028. Confirmar fecha de finalización y condiciones universitarias antes de formalizar el contrato.':data.finalVerdict}};
 const bytes=await buildDossierPDF(candidate,true); const doc=await PDFDocument.load(bytes);
 assert.equal(doc.getPageCount(),3,'Compact sample has three pages');
 assert.ok(bytes.length<100000,'Text PDF stays lightweight');
 writeFileSync('outputs/dossiers/Ejemplo-'+(year==='2027'?'Performance':'Premium')+'.pdf',bytes);
}
const long={...record,data:{...data,finalVerdict:'Texto largo para comprobar ajuste y saltos de página. '.repeat(30),sportsVerdict:'Áéíóú ñ € y caracteres no latinos 安全 ⚽. '.repeat(30)}};
assert.ok((await PDFDocument.load(await buildDossierPDF(long,true))).getPageCount()>3,'Long content paginates without truncation');
await assert.rejects(()=>buildDossierPDF({...record,status:'draft'}),'Draft cannot produce final PDF');
console.log('Dossier PDF checks passed: both programmes, 3-page samples, overflow, Unicode and draft guard.');
