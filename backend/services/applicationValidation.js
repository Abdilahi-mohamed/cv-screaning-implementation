const path = require('node:path');

const images = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', gif:'image/gif' };
const documents = ['pdf','doc','docx'];
const supporting = [...documents, ...Object.keys(images), 'txt','rtf','odt','xls','xlsx','csv','ppt','pptx'];
const isUploadField = field => ['file','image'].includes(field.type);

const defaultApplicationFields = [
  { id: 'candidate_name', key: 'candidate_name', label: 'Full name', type: 'text', required: true },
  { id: 'candidate_email', key: 'candidate_email', label: 'Email address', type: 'email', required: true },
  { id: 'candidate_phone', key: 'candidate_phone', label: 'Phone number', type: 'tel', required: true },
  { id: 'candidate_linkedin', key: 'candidate_linkedin', label: 'LinkedIn profile', type: 'url', required: false },
  { id: 'cv_file', key: 'cv_file', label: 'CV or resume', type: 'file', required: true },
  { id: 'certificate_file', key: 'certificate_file', label: 'Certificate', type: 'file', required: true },
  { id: 'kur_file', key: 'kur_file', label: 'KUR image', type: 'file', required: true },
];

// Legacy jobs used [] to request the standard form. An explicit empty form stays empty.
function applicationFieldsFor(job) {
  return job.application_fields_configured || job.application_fields?.length
    ? job.application_fields : defaultApplicationFields;
}

function validateApplication(fields, body, files) {
  for (const file of files) {
    const f = fields.find(item=>item.key===file.fieldname);
    if (!f || !isUploadField(f)) return 'Unexpected file upload.';
    const ext = path.extname(file.originalname).slice(1).toLowerCase();
    const image = f.type==='image' || f.key==='kur_file';
    const allowed = f.key==='cv_file' ? documents : image ? Object.keys(images) : supporting;
    const defaults = f.key==='certificate_file' ? ['pdf'] : allowed.slice(0,5);
    const selected = f.accept?.length ? f.accept.map(x=>x.toLowerCase()) : defaults;
    if (!file.size || !allowed.includes(ext) || !selected.includes(ext) || (images[ext] && images[ext]!==file.mimetype)) {
      return 'Invalid file for '+f.label+'. Check the format and file size.';
    }
  }
  for (const f of fields) {
    if (f.type==='section') continue;
    if (isUploadField(f)) {
      const count = files.filter(file=>file.fieldname===f.key).length;
      if (!count && f.required) return f.label+' is required.';
      if (count>1 && (!f.multiple || f.key==='cv_file')) return 'Only one file is allowed for '+f.label+'.';
      continue;
    }
    const value=body[f.key];
    const values=Array.isArray(value)?value:[value ?? ''];
    if ((values.length>1 && f.type!=='multiselect') || values.some(x=>typeof x!=='string')) return 'Invalid response for '+f.label+'.';
    const answers=values.map(x=>x.trim()).filter(Boolean);
    if (!answers.length && f.required) return f.label+' is required.';
    for(const answer of answers){
      if (['multiselect','select','radio'].includes(f.type) && !f.options?.includes(answer)) return 'Invalid option for '+f.label+'.';
      if (f.type==='number' && !Number.isFinite(Number(answer))) return 'Enter a number for '+f.label+'.';
      if (f.type==='email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer)) return 'Invalid email for '+f.label+'.';
      if (f.type==='checkbox' && !['Yes','on','true'].includes(answer)) return 'Please confirm '+f.label+'.';
    }
  }
  return '';
}
module.exports = { applicationFieldsFor, validateApplication, supporting, isUploadField };
