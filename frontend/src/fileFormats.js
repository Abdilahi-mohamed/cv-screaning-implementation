const images = ['PNG','JPG','JPEG','WEBP','GIF'];
const docs = ['PDF','DOC','DOCX'];
export const formats = field => field.key === 'cv_file' ? docs : field.type === 'image' || field.key === 'kur_file' ? images : [...docs,...images,'TXT','RTF','ODT','XLS','XLSX','CSV','PPT','PPTX'];
export const accepted = field => field.accept?.length ? field.accept : field.key === 'certificate_file' ? ['PDF'] : formats(field).slice(0,5);
