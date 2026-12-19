const path = require('node:path');
const { extractTextFromFile } = require('./cvExtractionService');
const { analyzeRequirements, getRequirements } = require('./requirements');
const { openRouterConfigured } = require('./openRouterService');
const { isUploadField } = require('./applicationValidation');

// Transient progress is HR-only. Completed evidence is saved with the application.
const active = new Map();
const activeScans = jobId => [...active.values()].filter(item => item.job_id === jobId);
function beginScan(jobId, id, name) {
  const scan = { job_id:jobId, cv_id:id, candidate_name:name, stage:0 };
  active.set(id,scan);
  return { advance:stage=>{scan.stage=stage;}, finish:()=>active.delete(id) };
}

let readingImage = false;
async function readCertificate(file) {
  const ext = path.extname(file.path).toLowerCase();
  if (['.pdf','.doc','.docx'].includes(ext)) return extractTextFromFile(file.path);
  // Bound CPU and memory per server. Flag other files for HR if OCR is busy.
  if (readingImage || !['.png','.jpeg','.jpg'].includes(ext)) return '';
  readingImage = true;
  let worker, timer;
  try {
    const {createWorker} = require('tesseract.js');
    const {langPath} = require('@tesseract.js-data/eng');
    worker = await createWorker('eng',1,{langPath,cacheMethod:'none',errorHandler:()=>{}});
    const result = await Promise.race([
      worker.recognize(file.path),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),15000);}),
    ]);
    return result?.data.confidence >= 55 ? result.data.text : '';
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
    readingImage = false;
    if(worker) await worker.terminate().catch(()=>{});
  }
}

function screeningText(candidate) {
  const report = candidate.scan_report;
  if (!report) return candidate.cv_text;
  const extra = [report.form,...report.certificates].flatMap(source=>
    source.matches.length ? [source.kind+' (unverified mentions): '+source.matches.join(', ')] : []);
  return [...extra,candidate.cv_text].join('\n');
}

async function scanApplication({job,fields,body,files,advance}) {
  const requirements = getRequirements(job);
  const criteria = analyzeRequirements('',requirements).missing_requirements;
  function evidence(kind,text,name) {
    const normalized=text.toLowerCase().replace(/\s+/g,' ');
    const matches=criteria.filter(criterion=>{
      const value=criterion.toLowerCase();
      const years=value.match(/^(\d+)\+?\s*years?$/);
      if(years) return [...normalized.matchAll(/\b(\d+)\+?\s*years?\b/g)].some(m=>Number(m[1])>=Number(years[1]));
      return normalized.includes(value);
    });
    return {kind,name,matches,readable:Boolean(text.trim()),words:text.trim().split(/\s+/).filter(Boolean).length};
  }
  const answers = fields.filter(f=>!isUploadField(f) && f.type!=='section' && String(body[f.key]??'').trim());
  const relevant = answers.filter(f=>!['email','url','tel','checkbox','date','time','datetime-local','month'].includes(f.type)
    && !/^candidate_/.test(f.key));
  const form = evidence('Form', relevant.map(f=>{
    const answer=String(body[f.key]);
    return f.type==='number' && /years?.*experience|experience.*years?/i.test(f.label) ? answer+' years' : answer;
  }).join('\n'));
  form.answers=answers.length;
  advance(1);
  const cvFile=files.find(file=>file.fieldname==='cv_file');
  const cv_text=cvFile ? await extractTextFromFile(path.resolve(cvFile.path)) : '';
  const cv=evidence('CV',cv_text,cvFile?.originalname || '');
  advance(2);
  const certificates=[];
  for (const file of files) {
    const field=fields.find(f=>f.key===file.fieldname);
    if (file.fieldname!=='certificate_file' && field?.category!=='Certificate') continue;
    const text=await readCertificate(file);
    certificates.push(evidence('Certificate',text,file.originalname));
  }
  advance(3);
  const scan_report={form,cv,certificates,criteria,weights:requirements.weights,engine:!cvFile?'Manual review':openRouterConfigured?'OpenRouter':'Local rules'};
  const text=screeningText({cv_text,scan_report});
  return {cv_text,scan_report,text,requirements,match:analyzeRequirements(text,requirements)};
}

module.exports={scanApplication,screeningText,activeScans,beginScan};
