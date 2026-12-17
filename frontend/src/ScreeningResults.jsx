import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Check, ClipboardCheck, FileText, Search, Sparkles, X } from 'lucide-react';
import { Explanation, Evidence } from './CandidateRankings';
import './ScanWorkspace.css';
import './ScreeningResults.css';

const labels = {pending_decision:'Needs review', shortlisted:'Shortlisted', rejected:'Rejected'};
const statusOf = row => labels[row.status] ? row.status : 'pending_decision';
const initials = row => row.candidate_name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();

function Application({row,asset}) {
  const files = [...Object.values(row.documents || {}), ...(row.application_documents || [])].filter(Boolean);
  const scan = row.scan_report;
  const sources = scan ? [scan.form,scan.cv,...scan.certificates] : [];
  return <>
    <h3>Application details</h3>
    <dl>{[['Email',row.email],['Phone',row.phone],['City',row.city],['Address',row.address],
      ['Submitted',row.uploaded_at && new Date(row.uploaded_at).toLocaleString()],
      ...(row.application_responses || []).map(x=>[x.label,x.value])]
      .filter(([,v])=>v!=null && v!=='' && v!=='-').map(([name,value],i)=>
        <div key={i}><dt>{name}</dt><dd>{Array.isArray(value)?value.join(', '):String(value)}</dd></div>)}</dl>
    {!row.application_responses?.length && <small>No additional form answers available.</small>}
    <h3>Documents and scan sources</h3>
    {files.map((f,i)=>f.url && <a key={i} href={asset(f.url)} target="_blank" rel="noreferrer"><FileText size={16}/>{f.label} {f.name}</a>)}
    {sources.map((s,i)=><div key={i} className="sr-source">
      <b>{s.name || 'Application form'}</b>
      <small>{s.readable ? s.matches.join(' · ') || 'No direct matches' : 'Text unavailable'}</small>
    </div>)}
    {!sources.length && !files.length && <small>No saved files or scan details.</small>}
    {scan?.certificates.length>0 && <small>Certificate text matches do not verify credentials.</small>}
  </>;
}

function Summary({row}) {
  const matched = row.matched_requirements || [];
  const missing = row.missing_requirements || [];
  const engine = row.score_breakdown?.engine || row.scan_report?.engine;
  return <>
    <div className="sr-summary">
      <div className="sc-label"><Sparkles size={16}/>Screening summary {engine && ' · '+engine}</div>
      <p>{row.feedback || (matched.length+missing.length ?
        `The application matched ${matched.length} of ${matched.length+missing.length} criteria. `+
        (missing.length?'Ask for evidence of '+missing.join(', ')+'.':'Confirm the matches against the original documents.') :
        'No evaluation summary was saved.')}</p>
    </div>
    <div className="sr-pair">{[['Matched requirements',matched],['Needs clarification',missing]].map(([title,items],i)=>
      <div key={title}><h3>{title}</h3><div className={'sr-tags '+(i?'gap':'')}>
        {items.map(x=><span key={x}>{x}</span>)}{!items.length && <small>None recorded</small>}
      </div></div>)}</div>
    <small>Missing evidence can mean incomplete or unreadable documents. Check the application before deciding.</small>
  </>;
}

export default function ScreeningResults({jobs=[],selectedJobId,setSelectedJobId,saveFeedback,api,asset,preview,candidateId,openView,onDecision}) {
  const navigate = useNavigate();
  const {state} = useLocation();
  const jobId = selectedJobId || jobs[0]?.job_id;
  const [data,setData] = useState([]);
  const [loading,setLoading] = useState(!preview && !!jobId);
  const [error,setError] = useState('');
  const [selected,setSelected] = useState(candidateId || (jobId===state?.jobId && state?.candidateId));
  const [filter,setFilter] = useState('all');
  const [search,setSearch] = useState('');
  const [tab,setTab] = useState('Overview');
  const [decision,setDecision] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  useEffect(()=>{
    if (preview || !jobId) return;
    const controller = new AbortController();
    setLoading(true);
    axios.get(api+'/jobs/'+jobId+'/ranking',{signal:controller.signal})
      .then(({data})=>setData(data.ranking || []))
      .catch(e=>{if(!controller.signal.aborted)setError(e.response?.data?.message || 'Unable to load results.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[jobId,api,preview]);

  const rows = (preview || data).filter(r=>Number.isFinite(r.score));
  const visible = rows.filter(r=>(filter==='all'||statusOf(r)===filter) &&
    [r.candidate_name,r.email].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const row = visible.find(r=>r.cv_id===selected) || visible[0];
  const locked = !!decision || busy;
  function reset() {
    setNotice('');
    setTab('Overview');
    setError('');
  }
  function go(view) {
    if (preview) openView(view,row?.cv_id);
    else navigate(view==='rank'?'/rankings':'/interview-questions',{state:{jobId,candidateId:row?.cv_id}});
  }
  async function confirm(event) {
    event.preventDefault();
    if(busy || !decision || !row)return;
    const notes = event.currentTarget.elements.notes.value.trim();
    const status = decision==='shortlist'?'shortlisted':'rejected';
    setBusy(true);
    setError('');
    try {
      if(preview) onDecision(row.cv_id,status,notes);
      else {
        await saveFeedback({cv_id:row.cv_id,job_id:jobId,decision,notes});
        setData(prev=>prev.map(r=>r.cv_id===row.cv_id?{...r,status,notes}:r));
      }
      setSelected(row.cv_id);
      setFilter('all');
      setNotice(row.candidate_name+' · '+labels[status]+(preview?' · Preview only':' · Decision saved'));
      setDecision('');
    } catch(e) {
      setError(e.response?.data?.message || 'Decision could not be saved. Try again.');
    } finally {setBusy(false);}
  }
  return <div className={'sc sr '+(preview?'sc-demo':'app-page')}>
    <header className="sc-row">
      <div><div className="sc-label"><ClipboardCheck size={17}/>{preview?'LOCAL PREVIEW · DECISIONS RESET ON REFRESH':'HR WORKSPACE'}</div>
        <h1>Screening results</h1></div>
      <button disabled={locked} onClick={()=>go('rank')}><ArrowLeft size={16}/>Candidate rankings</button>
    </header>
    <div className="sc-row sc-context">
      {preview?<strong>Cloud Engineer</strong>:<select aria-label="Job" disabled={locked || !jobs.length} value={jobId || ''} onChange={e=>setSelectedJobId(e.target.value)}>
        {!jobs.length && <option>No jobs available</option>}
        {jobs.map(j=><option key={j.job_id} value={j.job_id}>{j.title}</option>)}</select>}
      <small>{rows.length} completed evaluations</small>
    </div>
    <div className="sr-filters">{Object.entries({all:'All results',...labels}).map(([key,label])=>
      <button key={key} disabled={locked} aria-pressed={filter===key} onClick={()=>{reset();setFilter(key);}}>
        <i className={key}/>{label}<b>{key==='all'?rows.length:rows.filter(r=>statusOf(r)===key).length}</b>
      </button>)}</div>
    {error && !decision && <p role="alert">{error}</p>}
    <div className="sr-grid">
      <aside className="sc-card">
        <label><Search size={16}/><input type="search" aria-label="Search candidates" placeholder="Search candidates" disabled={locked} value={search} onChange={e=>{reset();setSearch(e.target.value);}}/></label>
        <div className="sr-list">{visible.map(r=><button key={r.cv_id} disabled={locked} aria-current={row===r} onClick={()=>{reset();setSelected(r.cv_id);}}>
          <span className="sc-avatar">{initials(r)}</span>
          <span>{r.candidate_name}<small><i className={statusOf(r)}/>{labels[statusOf(r)]}</small></span>
          <b>{r.score}</b>
        </button>)}</div>
        {!visible.length && <small>{loading?'Loading…':'No matching candidates'}</small>}
      </aside>
      {!row?<div className="sc-card">{loading?'Loading evaluations…':rows.length?'Try another filter or search.':'No completed evaluations available.'}</div>:
      <section>
        <div className="sc-card">
          <div className="sc-row sr-identity">
            <div><div className="sc-actions"><span className={'sr-badge '+statusOf(row)}>{labels[statusOf(row)]}</span>
              <small>Rank #{1+rows.filter(x=>x.score>row.score).length} of {rows.length}</small></div>
              <h2>{row.candidate_name}</h2>
              <small>{[row.email,row.phone,row.city].filter(x=>x && x!=='-').join(' · ') || row.scan_report?.cv?.name}</small></div>
            <div className="sr-score" style={{'--value':row.score+'%'}}><div>{row.score}<small>of 100</small></div></div>
          </div>
          <div className="sc-actions sr-tabs">{['Overview','Application','Score breakdown','Evidence'].map(t=>
            <button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
          {tab==='Overview'?<Summary row={row}/>:tab==='Application'?<Application row={row} asset={asset}/>:
            <div className="cr">{tab==='Evidence'?<Evidence row={row}/>:<Explanation row={row}/>}</div>}
        </div>
        <div className="sc-card sr-action">
          {notice && <p role="status">{notice}</p>}
          {row.notes && !decision && <p><b>Reviewer notes</b> · {row.notes}</p>}
          {!decision?<div className="sc-row">
            <button onClick={()=>go('questions')}><Sparkles size={16}/>Interview questions</button>
            <div className="sc-actions">{['reject','shortlist'].map(d=>
              <button className={'sr-'+d} key={d} disabled={statusOf(row)===(d==='reject'?'rejected':'shortlisted')}
                onClick={()=>{setNotice('');setDecision(d);}}>
                {d==='reject'?<><X size={16}/>Reject</>:<><Check size={16}/>Shortlist</>}
              </button>)}</div>
          </div>:<form onSubmit={confirm}>
            <h3>{decision==='shortlist'?'Shortlist':'Reject'} {row.candidate_name}?</h3>
            <label>Reviewer notes (optional)<textarea name="notes" rows={2} disabled={busy} defaultValue={row.notes || ''} placeholder="Record the job-related reasons for this decision."/></label>
            {error && <p role="alert">{error}</p>}
            <div className="sc-actions"><button type="button" disabled={busy} onClick={()=>{setDecision('');setError('');}}>Cancel</button>
              <button className={'sr-'+decision} disabled={busy}>{busy?'Saving…':decision==='reject'?'Confirm rejection':'Confirm shortlist'}</button></div>
          </form>}
        </div>
      </section>}
    </div>
  </div>;
}
