import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BriefcaseBusiness, MapPin, Clock3, Check, CircleCheck, Copy, CloudUpload, FileText, Paperclip, X, Pencil, Send, Layers } from 'lucide-react';
import { accepted } from './fileFormats';
import { jobResponsibilities } from './jobText.js';
import './PublicApplication.css';

const example = {
  title: 'Cloud Engineer', company_name: 'Hilaac Tech', location: 'Hargeisa, Somaliland',
  job_type: 'Full time', required_experience: '3 years', brand_color: '#503cc7',
  description: '<p>Join our platform team to build the cloud infrastructure behind our customer applications. You’ll work with developers to make releases safer and keep services online.</p><h3>What you’ll do</h3><ul><li>Build and maintain AWS environments with Terraform.</li><li>Automate deployments and improve monitoring.</li><li>Investigate incidents and document recovery steps.</li></ul>',
  required_skills: ['AWS', 'Linux', 'Terraform', 'CI/CD'],
  required_qualifications: ['AWS Solutions Architect certification or equivalent training'],
  other_requirements: ['Experience supporting production services and responding to incidents'],
  application_fields: [
    ['candidate_name','Full name','text'], ['candidate_email','Email address','email'],
    ['candidate_phone','Phone number','tel'], ['experience','Years of experience','number'],
    ['tools','Which tools have you used?','multiselect',{options:['AWS','Linux','Terraform','Docker']}],
    ['project','Describe a cloud project you worked on','textarea',{required:false}],
    ['cv_file','CV or resume','file'],
    ['certificate_file','Certificates','file',{multiple:true,accept:['PDF','DOC','DOCX','PNG','JPG','JPEG']}],
    ['accuracy','I confirm the information provided is accurate.','checkbox'],
  ].map(([key,label,type,settings])=>({key,label,type,required:true,...settings})),
};

const upload = f => f.type === 'file' || f.type === 'image';
const readable = color => {
  const luminance = color.slice(1).match(/../g).reduce((sum,hex,i)=>{
    const c = parseInt(hex,16)/255;
    return sum + [.2126,.7152,.0722][i]*(c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
  },0);
  return luminance > .179 ? '#000' : '#fff';
};

function UploadBox({field,files,setFiles}) {
  const [error, setError] = useState('');
  const allowed = accepted(field);
  function add(list) {
    if (!list.length) return;
    const incoming = Array.from(list);
    const invalid = incoming.find(file=> !file.size || !allowed.includes(file.name.split('.').pop().toUpperCase()));
    if (invalid || (!field.multiple && incoming.length>1)) {
      setError(invalid ? 'Choose a non-empty file in an allowed format.' : 'Choose one file.');
      return;
    }
    setFiles(field.multiple ? [...files,...incoming] : incoming);
    setError('');
  }
  return <div>
    <label className="pa-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();add(e.dataTransfer.files);}}>
      <CloudUpload/><span>{field.multiple?'Choose files':'Choose a file'} or drop here<small>{allowed.join(' · ')}</small></span>
      <input aria-label={field.label} type="file" accept={allowed.map(x=>'.'+x.toLowerCase()).join(',')}
        multiple={field.multiple} required={field.required && !files.length}
        onChange={e=>{add(e.target.files);e.target.value='';}}/>
    </label>
    {error && <small role="alert">{error}</small>}
    {files.map((file,i)=><div className="pa-file" key={i}><FileText size={17}/><span>{file.name} · {Math.ceil(file.size/1024)} KB</span>
      <button aria-label={'Remove '+file.name} type="button" onClick={()=>setFiles(files.filter((_,n)=>n!==i))}><X size={16}/></button></div>)}
  </div>;
}

function Question({field:f,files,setFiles}) {
  const [checked,setChecked]=useState(false);
  const label=<>{f.label}{f.required && <i> *</i>}</>;
  const attrs={id:'pa-'+f.key,name:f.key,required:f.required};
  if(f.type==='section')return <div className="pa-wide"><h2>{f.label}</h2><small>{f.hint}</small></div>;
  if(f.type==='checkbox')return <label className="pa-wide"><input {...attrs} type="checkbox" value="Yes"/> {label}<small>{f.hint}</small></label>;
  if(['radio','multiselect'].includes(f.type))return <fieldset className="pa-wide" onChange={e=>setChecked(!!e.currentTarget.querySelector(':checked'))}>
    <legend>{label}</legend><small>{f.hint}</small><div className="pa-options">{f.options.map((x,i)=>
      <label key={i}><input type={f.type==='radio'?'radio':'checkbox'} name={f.key} value={x} required={f.required && i===0 && !checked}/> {x}</label>)}</div>
  </fieldset>;
  return <div className={upload(f)||f.type==='textarea'?'pa-wide':''}>
    <label htmlFor={upload(f)?undefined:attrs.id}>{label}</label><small>{f.hint}</small>
    {upload(f)?<UploadBox field={f} files={files} setFiles={setFiles}/>:
      f.type==='select'?<select {...attrs}><option value="">Select an option</option>{f.options.map((x,i)=><option key={i}>{x}</option>)}</select>:
      f.type==='textarea'?<textarea {...attrs} rows={4}/>:
      <input {...attrs} type={f.type} pattern={f.type==='text' && f.required?'.*\\S.*':undefined} />}
  </div>;
}

export default function PublicApplication({job=example,defaults=[],startOnForm=false,sanitize,demo=false,onSubmit}) {
  const [step,setStep]=useState(startOnForm?1:0);
  const [files,setFiles]=useState({});
  const [review,setReview]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(false);
  const form=useRef(null);
  const top=useRef(null);
  const fields=job.application_fields ?? defaults;
  const color=/^#[\da-f]{6}$/i.test(job.brand_color)?job.brand_color:'#503cc7';
  const company=job.company_name || 'Careers';
  const skills=job.required_skills?.length?job.required_skills:job.rubric?.must_have || [];
  const requirements=[...(job.required_qualifications||[]),...(job.education_requirements||[]),...(job.other_requirements||[])];
  const documents=fields.filter(upload);
  const [sample,setSample]=useState(false);
  const move=n=>{setStep(n);setError('');window.scrollTo(0,0);top.current?.focus({preventScroll:true});};
  const prepare=event=>{
    event.preventDefault();
    const data=new FormData(form.current);
    let count=0;
    for(const f of fields){
      if(upload(f))for(const file of files[f.key] || []){ data.append(f.key,file);count++; }
      if(f.required && f.type!=='section' && !data.getAll(f.key).some(v=>typeof v==='string'?v.trim():v.size)){
        setError('Please complete '+f.label+'.');return;
      }
    }
    if(count>20){setError('Attach at most 20 files in total.');return;}
    setReview(data);move(2);
  };
  const send=async()=>{
    if(busy)return;
    setBusy(true);
    try{
      if(!demo)await onSubmit(review);
      setFiles({});setReview(null);move(3);
    }catch(err){setError(err.response?.data?.message || 'Unable to submit. Check your connection and try again.');}
    finally{setBusy(false);}
  };
  const copy=async()=>{
    try{await navigator.clipboard.writeText(window.location.href);setCopied(true);}
    catch{setError('Copy the link from your browser address bar.');}
  };
  return <main className="pa" style={{'--pa-brand':color,'--pa-on':readable(color)}}>
    <div className="pa-wrap">
      <header className="pa-top"><div>{job.brand_logo_url?<img src={job.brand_logo_url} alt=""/>:<span className="pa-logo"><Layers/></span>} {company}</div>
        {demo && <a href={window.location.hash.startsWith('#job/')?'#builder':'/preview/create-job'}>Job builder ↗</a>}
        <button onClick={copy}><Copy size={15}/>{copied?'Copied':demo?'Copy local link':'Copy link'}</button></header>
      <section className="pa-hero">
        <svg viewBox="0 0 480 260" aria-hidden="true">{Array.from({length:24},(_,i)=><path key={i} d={'M '+(i*10)+' 300 C 170 180 270 '+(330-i*14)+' 530 '+(78-i*9)}/>)}</svg>
        <span>{demo?'LOCAL PREVIEW':'CAREERS'}　 /　 {step===0?'OPEN POSITION':'APPLICATION'}</span>
        <h1 ref={top} tabIndex={-1}>{job.title}</h1>
        <div>{[[MapPin,job.location],[BriefcaseBusiness,job.job_type],[Clock3,job.required_experience]].map(([Icon,x],i)=>x&&<span key={i}><Icon size={16}/>{x}{i===2?' experience':''}</span>)}</div>
      </section>
      {step<3 && <ol className="pa-steps">{['Job details','Application','Review'].map((x,i)=><li key={x} aria-current={i===step?'step':undefined}><span>{i<step?<Check size={14}/>:i+1}</span>{x}</li>)}</ol>}
      {error && <p role="alert">{error}</p>}
      {step===0 && <div className="pa-layout">
        <article className="pa-panel">
          {job.image_url && <img className="pa-banner" src={job.image_url} alt=""/>}
          <h2>About the role</h2><div className="pa-desc" dangerouslySetInnerHTML={{__html:sanitize(job.description || job.responsibilities || '')}}/>
          {job.description && jobResponsibilities(job) && <>
            <h2>Responsibilities</h2><div className="pa-desc" dangerouslySetInnerHTML={{__html:sanitize(job.responsibilities)}}/>
          </>}
          {skills.length>0 && <><h3>Required skills</h3><div className="pa-options">{skills.map((s,i)=><span key={i}>{s}</span>)}</div></>}
          {requirements.length>0 && <><h3>Requirements</h3><ul>{requirements.map((r,i)=><li key={i}>{r}</li>)}</ul></>}
        </article>
        <aside className="pa-panel"><h2>Before you apply</h2><p>{documents.length ? 'You can attach the following documents.' : 'No documents needed.'}</p>
          {documents.map(f=><div className="pa-doc" key={f.key}><Paperclip size={17}/><div>{f.label}{!f.required && ' (optional)'}<small>{accepted(f).join(' · ')}</small></div></div>)}
          <button className="pa-primary" onClick={()=>move(1)}>Apply now <ArrowRight size={18}/></button>
          {demo && <small>Practice only. Nothing will be sent.</small>}
        </aside>
      </div>}
      {step<3 && <form ref={form} hidden={step!==1} className="pa-panel" onSubmit={prepare}>
        <h2>Application form</h2><p>{fields.some(f=>f.required) ? <>Fields marked <i>*</i> are required.</> : fields.length ? 'All fields are optional.' : 'No information is required to apply.'}{demo?' Use sample data for this local test.':''}</p>
        {demo && job===example && !sample && <button type="button" className="pa-sample" onClick={()=>{
          const inputs=form.current.elements;
          for(const [key,value] of Object.entries({candidate_name:'Amina Hassan',candidate_email:'amina@example.com',candidate_phone:'+252 63 0000000',experience:'4',project:'Automated AWS releases with Terraform.'})) {
            if(!inputs[key].value) inputs[key].value=value;
          }
          form.current.querySelectorAll('input[type=checkbox]').forEach(input=>{
            if(!input.checked && ['AWS','Terraform'].includes(input.value)) input.click();
          });
          setFiles(old=>({...old,
            cv_file:old.cv_file?.length?old.cv_file:[new File(['Demo CV'],'Example-CV.pdf')],
            certificate_file:old.certificate_file?.length?old.certificate_file:[new File(['Demo certificate'],'Example-Certificate.pdf')],
          }));
          setSample(true);
        }}>Fill with sample answers &amp; file placeholders</button>}
        <div className="pa-fields">{fields.map(f=><Question key={f.key+f.type} field={f} files={files[f.key] || []} setFiles={list=>setFiles(old=>({...old,[f.key]:list}))}/>)}</div>
        <div className="pa-bottom"><button type="button" onClick={()=>move(0)}><ArrowLeft size={16}/>Job details</button><button className="pa-primary">Review application <ArrowRight size={16}/></button></div>
      </form>}
      {step===2 && <section className="pa-panel"><h2>Review your application</h2><p>{demo?'This test stays on your device.':'Check your answers before sending them to '+company+'.'}</p>
        <dl>{fields.filter(f=>f.type!=='section').map(f=><div key={f.key}><dt>{f.label}</dt><dd>{review.getAll(f.key).map(x=>typeof x==='string'?x:x.name).join(', ')||'—'}</dd></div>)}</dl>
        <div className="pa-bottom"><button disabled={busy} onClick={()=>move(1)}><Pencil size={16}/>Edit answers</button><button disabled={busy} className="pa-primary" onClick={send}>{busy?'Submitting…':demo?'Test submission':'Submit application'}<Send size={16}/></button></div>
      </section>}
      {step===3 && <section role="status" className="pa-panel pa-done"><CircleCheck size={48}/><h2>{demo?'Test completed':'Application received'}</h2>
        <p>{demo?'No answers or documents were sent.':'Thank you for applying to '+company+'.'}</p>
        {demo && <button onClick={()=>{setSample(false);move(0);}}>Start again</button>}</section>}
    </div>
  </main>;
}
