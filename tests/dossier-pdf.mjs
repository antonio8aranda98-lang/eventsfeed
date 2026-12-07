import assert from 'node:assert/strict';
import { readFileSync,mkdirSync,writeFileSync } from 'node:fs';
import ts from 'typescript';
import { PDFDocument } from 'pdf-lib';
const compile=code=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString('base64');
const exitURL=compile(readFileSync('lib/exit-form.ts','utf8')),autoURL=compile(readFileSync('lib/dossier-auto.ts','utf8'));
const dossierURL=compile(readFileSync('lib/dossier.ts','utf8').replace("from './dossier-auto'",`from '${autoURL}'`).replace("from './exit-form'",`from '${exitURL}'`));
const pdfURL=compile(readFileSync('lib/dossier-pdf.ts','utf8').replace("from './dossier-auto'",`from '${autoURL}'`).replace("from './dossier'",`from '${dossierURL}'`).replaceAll("from 'pdf-lib'",`from '${import.meta.resolve('pdf-lib')}'`).replace("from '@pdf-lib/fontkit'",`from '${import.meta.resolve('@pdf-lib/fontkit')}'`));
const {buildDossierPDF,dossierAssetFiles,costComparison}=await import(pdfURL),{autoDossier}=await import(autoURL),{emptyExitAnswers}=await import(exitURL);
const assets=Object.fromEntries(dossierAssetFiles.map(name=>[name,new Uint8Array(readFileSync('public/dossier/'+name))]));
mkdirSync('outputs/onepage',{recursive:true});
const source={player:{id:'example',name:'Álex García · Ejemplo',position:'MC',birthyear:'2008',club:'Club de ejemplo',attendance:'present',version:1},event:{id:'demo',name:'Evento de ejemplo',date:'2026-12-05'},evaluation:{scores:[7,8,8,7],category:'Preferente juvenil',comment:'Buen control y lectura del juego. Aporta intensidad y ofrece líneas de pase. Debe mejorar la continuidad.',version:1},form:{data:{...emptyExitAnswers('Club de ejemplo','Primera juvenil'),currentStudies:'2.º Bachillerato',degree:'Business Administration',english:'b2',budgetAnnualEUR:12000},status:'submitted',version:1,updated:1,submittedAt:1}};
for(const year of ['2027','2028'])for(const recommend of [true,false]){
 const s={...source,form:{...source.form,data:{...source.form.data,currentStudies:year==='2028'?'1.º FP grado medio':'2.º Bachillerato',english:recommend?'b2':'b1',degree:recommend?'Business Administration':'Fisioterapia'}}};
 const data=autoDossier(s,{careerRecommended:recommend,annualCostMin:9000,annualCostMax:14000,analysisCostMin:8000,analysisCostMax:12000});
 const comparison=costComparison(data);
 assert.equal(comparison.base,30000);assert.equal(comparison.spainHome,6900);assert.equal(comparison.spainAway,12300);
 assert.equal(comparison.low,year==='2028'?9000:8000);assert.equal(comparison.high,year==='2028'?14000:12000);
 assert.ok(data.academicVerdict.includes(recommend?'se convalida':'no se convalida'));
 const record={data,source:s,status:'reviewed',version:1,updated:Date.UTC(2026,11,7,10)};
 const bytes=await buildDossierPDF(record,true,assets),doc=await PDFDocument.load(bytes);
 assert.equal(doc.getPageCount(),1,'Exactly one A4 page');assert.ok(Math.abs(doc.getPages()[0].getWidth()-595.28)<.1,'Portrait A4');assert.ok(bytes.length<500000,'Compact handout');
 writeFileSync(`outputs/onepage/Ficha-USA-${year}-${recommend?'recomendada':'alternativas'}.pdf`,bytes);
}
for(const [label,budget] of [['doute-budget',0],['non-viable-budget',1000],['viable-budget',8000]]){
 const s={...source,form:{...source.form,data:{...source.form.data,budgetAnnualEUR:budget}}};
 const data=autoDossier(s,{careerRecommended:true,annualCostMin:null,annualCostMax:null,analysisCostMin:8000,analysisCostMax:12000,meetingPriority:true});
 const bytes=await buildDossierPDF({source:s,data,status:'reviewed',version:1,updated:1},true,assets);
 assert.equal((await PDFDocument.load(bytes)).getPageCount(),1,'Viability case fits one sheet: '+label);
 writeFileSync(`outputs/onepage/Viabilidad-${label}.pdf`,bytes);
}
const s={...source,player:{...source.player,name:'María de los Ángeles Fernández de Córdoba y Rodríguez'},evaluation:{...source.evaluation,comment:'Observaciones largas para comprobar el resumen sin inventar. '.repeat(60)},form:{...source.form,data:{...source.form.data,currentStudies:'1 bachiller',degree:'Ingeniería en Sistemas de Telecomunicación y Gestión de Tecnologías de la Información',english:'none'}}};
const d=autoDossier(s,{careerRecommended:false,annualCostMin:850000,annualCostMax:1000000});
assert.equal((await PDFDocument.load(await buildDossierPDF({source:s,data:d,status:'reviewed',version:1,updated:1},true,assets))).getPageCount(),1,'Extreme content remains one page');
assert.equal(costComparison(d).reductionMin,0,'No savings headline above base university cost');assert.equal(costComparison(d).scale,1000000,'All chart bars retain a common scale for large ranges');
const previous=autoDossier(source,{careerRecommended:true,annualCostMin:null,annualCostMax:null});delete previous.academicDecisionVersion;
await assert.rejects(()=>buildDossierPDF({source,data:previous,status:'reviewed',version:1,updated:1},true,assets),'Old recommendation must be reconfirmed as convalidation');
await assert.rejects(()=>buildDossierPDF({source,data:autoDossier(source,{careerRecommended:null,annualCostMin:null,annualCostMax:null}),status:'reviewed',version:1,updated:1},true,assets),'Career recommendation required');
console.log('PASS: one-page PDF checks — both years, both career decisions, assets, extremes and missing decision.');

const {makeFinalReview}=await import(dossierURL);
for (const company of ['hundra','united']) for(const decision of company==='hundra'?['apto','no_apto']:['viable','no_viable','duda']) {
 const s={...source,event:{...source.event,company},player:{...source.player,currentStudies:'1 Bachiller',desiredDegree:'Business Administration',englishLevel:'b2',budgetAnnualEUR:12000},form:null};
 const d=makeFinalReview(s,{decision,finalReason:company==='hundra'?'La observación del evento sitúa tu perfil deportivo en la categoría indicada por el entrenador. La decisión de Antonio tiene en cuenta el nivel mostrado y los objetivos deportivos de esta convocatoria.':'La valoración del evento refleja un nivel deportivo compatible con el proyecto planteado. El presupuesto alcanza las opciones estimadas y la revisión académica permite avanzar.',pendingChecks:decision==='duda'?'Confirmar el presupuesto anual disponible y la elección definitiva de estudios.':'',careerRecommended:true,englishReady:false,analysisCostMin:8000,analysisCostMax:12000});
 const bytes=await buildDossierPDF({source:s,data:d,status:'reviewed',version:1,updated:1},true,assets);
 assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
 writeFileSync(`outputs/onepage/final-${company}-${decision}.pdf`,bytes);
}
console.log('PASS: final reports for both brands and all five manual decisions, without exit forms.');

for(const budget of [null,0,1000]) {
 const sourceOverride={...source,event:{...source.event,company:'united'},player:{...source.player,currentStudies:'',desiredDegree:'',englishLevel:'',budgetAnnualEUR:budget},evaluation:null,form:null};
 const dataOverride=makeFinalReview(sourceOverride,{decision:'viable',finalReason:'Antonio confirma la viabilidad por las circunstancias particulares de este caso.',eventFeedback:'La observación del evento sirve de base para orientar la preparación del jugador.',careerRecommended:null,englishReady:null,analysisCostMin:budget===null?null:15000,analysisCostMax:budget===null?null:18000});
 const bytes=await buildDossierPDF({source:sourceOverride,data:dataOverride,status:'reviewed',version:1,updated:1},true,assets);
 assert.equal((await PDFDocument.load(bytes)).getPageCount(),1,'Manual viable report remains downloadable with missing checks or insufficient budget');
 writeFileSync(`outputs/onepage/manual-viable-${budget===null?'missing':budget}.pdf`,bytes);
}
console.log('PASS: manual viable PDFs with missing data, zero budget and insufficient budget.');
