import { useState } from 'react';
import { ArrowUp, ArrowDown, Copy, Trash2, Type, AlignLeft, Hash, AtSign, Phone, Link, CloudUpload, Calendar, Clock, List, ListChecks, CircleDot, CheckSquare, Heading, Pencil, Plus, Image, Monitor, Smartphone } from 'lucide-react';
import './FormBuilder.css';

const types = {
  text: ['Short text', Type], textarea: ['Long text', AlignLeft], email: ['Email', AtSign],
  tel: ['Phone', Phone], number: ['Number', Hash], url: ['Website', Link],
  file: ['File upload', CloudUpload], image: ['Image', Image], date: ['Date', Calendar],
  time: ['Time', Clock], month: ['Month', Calendar], 'datetime-local': ['Date and time', Clock],
  select: ['Dropdown', List], radio: ['Single choice', CircleDot], multiselect: ['Multiple choice', ListChecks],
  checkbox: ['Consent', CheckSquare], section: ['Section heading', Heading],
};
import { accepted, formats } from './fileFormats.js';
const choices = ['select','radio','multiselect'];
const core = ['candidate_name','candidate_email','cv_file'];
const isUpload = f => ['file','image'].includes(f.type);

export function FormBuilder({ fields, setFields }) {
  const [active, open] = useState(null);
  const [picking, pick] = useState(false);
  const [removed, remember] = useState(null);
  const insert = (type, source) => {
    const id = 'field_' + crypto.randomUUID();
    const entry = { type, label: types[type][0], required: false, options: [], ...source, id, key: id };
    if (source) entry.label += ' copy';
    setFields([...fields, entry]);
    open(id);
    pick(false);
    requestAnimationFrame(() => document.getElementById('field-title-' + id)?.select());
  };
  const move = (index, offset) => {
    const next = fields.slice();
    next.splice(index + offset, 0, ...next.splice(index, 1));
    setFields(next);
  };
  return <section className="job-builder-card fb">
    <div className="fb-row"><div><h2>Form builder</h2><small>{fields.length} fields · {fields.filter(f => f.required).length} required</small></div>
      <button type="button" className="fb-main" onClick={() => { pick(!picking); open(null); }}><Plus size={16}/>{picking ? 'Close' : 'Add field'}</button></div>
    {picking && <div className="fb-menu">{Object.entries(types).map(([type,[label,Icon]]) => <button key={type} type="button" onClick={() => insert(type)}><Icon size={16}/>{label}</button>)}</div>}
    {!fields.length && <p>No fields. Applicants can submit without providing any information.</p>}
    {removed && <button type="button" onClick={() => { const next = fields.slice(); next.splice(removed.index,0,removed.field); setFields(next); remember(null); }}>Undo removal of {removed.field.label}</button>}
    <div>{fields.map((field,index) => {
      const [name, Icon] = types[field.type] || types.text;
      const locked = core.includes(field.key);
      const update = patch => setFields(fields.map(item => item === field ? {...item,...patch} : item));
      const selected = active === field.id;
      return <div key={field.id}>
        <div className="fb-field-row">
        <button className="fb-item" type="button" aria-expanded={selected} onClick={() => { open(selected ? null : field.id); pick(false); }}>
          <span><Icon size={17}/></span><b>{field.label || name}{field.required && <em> *</em>}</b><small>{name}</small><Pencil size={14}/>
        </button>
          {field.type !== 'section' && <select className="fb-requirement" aria-label={'Requirement for ' + (field.label || name)}
            value={field.required ? 'required' : 'optional'} onChange={e=>update({required:e.target.value==='required'})}>
            <option value="optional">Optional</option>
            <option value="required">Required</option>
          </select>}
          <button className="fb-delete" type="button" aria-label={'Delete ' + (field.label || name)}
            onClick={() => {
              remember({field,index});
              setFields(fields.filter(f => f !== field));
              if (selected) open(null);
            }}><Trash2 size={16}/><span>Delete</span></button>
        </div>
        {selected && <div className="fb-edit">
          <div className="fb-row"><b>Field settings</b><div className="fb-group">
            <button type="button" aria-label="Move up" disabled={!index} onClick={() => move(index,-1)}><ArrowUp size={15}/></button>
            <button type="button" aria-label="Move down" disabled={index===fields.length-1} onClick={() => move(index,1)}><ArrowDown size={15}/></button>
          </div></div>
          <label>Field title<input id={'field-title-'+field.id} value={field.label} onChange={e=>update({label:e.target.value})}/></label>
          <label>Field type<select disabled={locked || ['kur_file','certificate_file'].includes(field.key)} value={field.type} onChange={e=>update({type:e.target.value,options:[],accept:undefined,multiple:false,required:false,category:undefined})}>
            {Object.entries(types).map(([key,[label]])=><option value={key} key={key}>{label}</option>)}
          </select></label>
          {choices.includes(field.type) && <label>Options · one per line<textarea rows={3} value={(field.options || []).join('\n')} onChange={e=>update({options:e.target.value.split('\n')})}/></label>}
          {isUpload(field) && <>
            <label>Document category<select disabled={locked || field.key==='certificate_file'} value={field.category || (locked?'CV':field.key==='certificate_file'?'Certificate':'Other')} onChange={e=>update({category:e.target.value})}>
              {['CV','Certificate','Cover letter','Portfolio','Other'].map(x=><option key={x}>{x}</option>)}
            </select></label>
            <div className="fb-row"><b>Allowed formats</b><button type="button" onClick={()=>update({accept:formats(field)})}>Select all</button></div>
            <div className="fb-group">{formats(field).map(ext=>{
              const list=accepted(field), on=list.includes(ext);
              return <button key={ext} type="button" aria-pressed={on} disabled={on && list.length===1} onClick={()=>update({accept:on?list.filter(x=>x!==ext):[...list,ext]})}>{ext}</button>;
            })}</div>
            {!locked && <label><input type="checkbox" checked={!!field.multiple} onChange={e=>update({multiple:e.target.checked})}/> Allow multiple files</label>}
          </>}
          <label>Helper text<input placeholder="Optional instructions" value={field.hint || ''} onChange={e=>update({hint:e.target.value})}/></label>
          <div className="fb-row">
            <button type="button" onClick={()=>insert(field.type,field)}><Copy size={14}/> Duplicate</button>
            <button type="button" className="fb-main" onClick={()=>open(null)}>Done</button>
          </div>
        </div>}
      </div>;
    })}</div>
  </section>;
}

function SampleField({ field:f }) {
  const [files,setFiles]=useState('');
  const [checked,setChecked]=useState(false);
  const label=<>{f.label}{f.required && <em> *</em>}</>;
  if(f.type==='section') return <div><h2>{f.label}</h2><small>{f.hint}</small></div>;
  if(['multiselect','radio'].includes(f.type)) return <fieldset onChange={e=>setChecked(!!e.currentTarget.querySelector(':checked'))}><legend>{label}</legend><small>{f.hint}</small>{f.options.map((x,i)=><label key={i}><input type={f.type==='radio'?'radio':'checkbox'} name={f.id} required={f.required && i===0 && !checked}/> {x}</label>)}</fieldset>;
  if(f.type==='checkbox') return <label><input type="checkbox" required={f.required}/> {label}<small>{f.hint}</small></label>;
  return <label>{label}<small>{f.hint}</small>
    {isUpload(f) ? <span className="fb-upload"><CloudUpload size={22}/><span>{files || 'Choose '+(f.multiple?'files':'a file')}<small>{accepted(f).join(' · ')}</small></span>
      <input type="file" required={f.required} multiple={f.multiple} accept={accepted(f).map(x=>'.'+x.toLowerCase()).join(',')} onChange={e=>{
        const names=Array.from(e.target.files,file=>file.name);
        if(names.some(n=>!accepted(f).includes(n.split('.').pop().toUpperCase()))){e.target.value='';setFiles('Choose an allowed format');}
        else setFiles(names.join(', '));
      }}/>
    </span> : f.type==='select' ? <select required={f.required}><option value="">Select an option</option>{f.options.map((x,i)=><option key={i}>{x}</option>)}</select> : f.type==='textarea' ? <textarea rows={3} required={f.required}/> : <input type={f.type} required={f.required}/>}
  </label>;
}

export function JobPreview({fields,company,title,location,logo,color,description,requirements,showForm,onSwitch}) {
  const [phone,setPhone]=useState(false);
  const [tested,setTested]=useState(false);
  const brand=/^#[a-f0-9]{6}$/i.test(color)?color:'#5544cc';
  const luminance=brand.slice(1).match(/../g).reduce((sum,x,i)=>{
    const c=parseInt(x,16)/255;
    return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  },0);
  return <aside className="job-builder-card fb fb-preview" style={{'--brand':brand,'--contrast':luminance>.179?'black':'white'}}>
    <div className="fb-row"><h2>Live preview</h2><div className="fb-group">
      <button type="button" aria-label="Desktop preview" aria-pressed={!phone} onClick={()=>setPhone(false)}><Monitor size={16}/></button>
      <button type="button" aria-label="Phone preview" aria-pressed={phone} onClick={()=>setPhone(true)}><Smartphone size={16}/></button>
    </div></div>
    <div className={phone?'fb-sheet fb-phone':'fb-sheet'}>
      <div className="fb-cover"><div>{logo?<img alt="" src={logo}/>:<strong>{company.slice(0,2).toUpperCase()}</strong>}{company}</div><h2>{title || 'Job title'}</h2>{location}</div>
      {showForm ? <><div className="fb-row"><h2>Application form</h2><button type="button" onClick={onSwitch}>Job details</button></div>
        <form className="fb-check" onChange={()=>setTested(false)} onSubmit={event=>{event.preventDefault();setTested(true);}}>
          {fields.map(f=><SampleField key={f.id+f.type+f.accept+f.multiple} field={f}/>)}
          <small>Preview only · Answers and files are not submitted.</small>
          <button className="fb-apply" type="submit">Test application →</button>
          {tested && <p role="status">Form validated. No data was sent.</p>}
        </form></> :
        <><h2>About the role</h2><div className="fb-description">{description || 'Your job description will appear here.'}</div>
          <h2>Requirements</h2><ul>{requirements.filter(Boolean).map((x,i)=><li key={i}>{x}</li>)}</ul>
          <button type="button" className="fb-apply" onClick={onSwitch}>Apply now →</button></>}
    </div>
  </aside>;
}
