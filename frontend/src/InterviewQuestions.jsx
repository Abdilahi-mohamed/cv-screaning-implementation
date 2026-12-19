import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles, Download, CalendarDays, Plus, FileText, BriefcaseBusiness, ChevronDown, Check, Copy } from 'lucide-react';
import axios from 'axios';
import './ScanWorkspace.css';
import './InterviewQuestions.css';

function previewQuestions(row, alternate) {
  const report = row.scan_report;
  const topics = report.cv.matches;
  const skill = topics[0] || 'cloud infrastructure';
  const second = topics[1] || skill;
  const evidence = topics.length ? report.cv.name + ' mentions ' + topics.join(', ') : 'No direct skill match in the CV';
  const gap = row.missing_requirements?.[0];
  const items = [
    ['Experience', alternate ? `How did you measure the impact of a change you made to ${skill}?` : `Walk me through a project involving ${skill}. What did you own and how did you measure success?`,
      evidence, 'Clarify the scope of the candidate’s hands-on work.', 'Listen for personal decisions, constraints and a measurable outcome.'],
    ['Technical', alternate ? `How would you test a risky ${second} change before rolling it out?` : `A production service fails after a ${second} change. How would you isolate the cause and decide whether to roll back?`,
      evidence, 'Check troubleshooting under pressure.', 'Look for logs, a safe rollback plan and verification of recovery.', 'hard'],
    ...(gap ? [['Gap to probe', gap === '3 years' ? 'What period of your work involved cloud engineering, and how did your responsibilities evolve?' :
      gap === 'AWS Solutions Architect' ? 'What training or practical work prepared you to design AWS architectures? What credentials can you share?' :
      `What experience, if any, do you have with ${gap}? How would you approach using it in a cloud deployment?`,
      'Job requirement · ' + gap + ' was not confirmed in the application.', 'Clarify missing evidence without assuming a lack of experience.', 'Ask for a concrete example or transferable skills.']] : []),
    ['Technical', 'How would you design a CI/CD pipeline that prevents a failed deployment from affecting customers?',
      'Job requirement · CI/CD', 'Assess release safety.', 'Look for staged deployment, health checks and automated recovery.', 'hard'],
    ['Behavioural', `How would you explain a ${skill} outage to a customer while the cause is still unknown?`,
      'Cloud Engineer · incident scenario', 'Assess communication during an incident.', 'Look for a clear impact statement, honest uncertainty and a time for the next update.']
  ];
  return items.map(([category,question,related_evidence,reason,evaluation_guidance,difficulty]) =>
    ({category,question,related_evidence,reason,evaluation_guidance,difficulty}));
}

function group(q) {
  const category = q.category || '';
  if (/gap|missing|probe/i.test(category)) return 'Gaps';
  if (/behavio|team|communication|leadership/i.test(category)) return 'Behavioural';
  if (/experience|project|career/i.test(category)) return 'Experience';
  if (category === 'Custom') return category;
  return 'Technical';
}

export default function InterviewQuestions({jobs=[],selectedJobId,setSelectedJobId,api,preview,candidateId,openView,onBack,onSave}) {
  const navigate = useNavigate();
  const {state} = useLocation();
  const jobId = selectedJobId || jobs[0]?.job_id;
  const title = preview ? 'Cloud Engineer' : jobs.find(j=>j.job_id===jobId)?.title;
  const [rows,setRows] = useState([]);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  const [selected,setSelected] = useState(candidateId || (state?.jobId===jobId && state?.candidateId));
  useEffect(()=>{
    if (preview || !jobId) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    axios.get(api+'/jobs/'+jobId+'/ranking',{signal:controller.signal})
      .then(({data})=>setRows(data.ranking || []))
      .catch(e=>{if(!controller.signal.aborted)setError(e.response?.data?.message || 'Unable to load applicants.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[api,jobId,preview]);
  const people = preview || rows;
  const row = people.find(r=>r.cv_id===selected) || people[0];
  const [busy,setBusy] = useState(false);

  async function generate() {
    if (busy || !row) return;
    setError('');
    setBusy(true);
    try {
      if (preview) await new Promise(resolve=>setTimeout(resolve,800));
      const questions = preview ? previewQuestions(row,row.questions?.[0]?.question?.startsWith('Walk me')) :
        (await axios.post(api+'/evaluations/'+jobId+'/candidates/'+row.cv_id+'/questions')).data.questions;
      if (!questions?.length) throw new Error();
      if (preview) onSave(row.cv_id,questions);
      else setRows(prev=>prev.map(r=>r.cv_id===row.cv_id?{...r,questions}:r));
    } catch(e) {
      setError(e.response?.data?.message || 'Could not generate questions. Try again.');
    } finally { setBusy(false); }
  }

  return <div className={'sc iq '+(preview?'sc-demo':'app-page')}>
    <header className="sc-row">
      <div><div className="sc-label"><Sparkles size={16}/>{preview?'LOCAL PREVIEW · RULE-BASED QUESTIONS':'HR WORKSPACE'}</div>
        <h1>AI Interview Questions</h1></div>
      <button onClick={()=>preview?onBack(row?.cv_id):navigate('/rankings',{state:{jobId,candidateId:row?.cv_id}})}><ArrowLeft size={16}/>Rankings</button>
    </header>
    <div className="sc-row sc-context">
      {preview?<strong>{title}</strong>:<select disabled={busy} aria-label="Job" value={jobId || ''} onChange={e=>setSelectedJobId(e.target.value)}>
        {jobs.map(j=><option key={j.job_id} value={j.job_id}>{j.title}</option>)}</select>}
      <small>{people.length} applicants</small>
    </div>
    {error && <p role="alert">{error}</p>}
    {!row ? <div className="sc-card">{loading?'Loading applicants…':'No applications for this job yet.'}</div> :
      <div className="iq-grid">
        <aside>
          <div className="sc-card"><h3>Candidates</h3>
            {people.map(r=><button key={r.cv_id} className="iq-person" disabled={busy} aria-pressed={row===r} onClick={()=>{setError('');setSelected(r.cv_id);}}>
              <span className="sc-avatar">{r.candidate_name.split(' ').slice(0,2).map(x=>x[0]).join('')}</span>
              <span>{r.candidate_name}<small>{r.questions?.length ? r.questions.length+' questions':'No questions yet'}</small></span>
              <b>{r.score ?? '–'}</b>
            </button>)}
          </div>
          <div className="sc-card iq-sources">
            <h3><FileText size={17}/>CV matches</h3>
            <div className="sc-tags">{row.scan_report?.cv?.matches?.map(x=><span key={x}>{x}</span>)}</div>
            {!row.scan_report?.cv?.matches?.length && <small>No saved CV matches</small>}
            <h3><BriefcaseBusiness size={17}/>Job requirements</h3>
            {(row.scan_report?.criteria || [...(row.matched_requirements||[]),...(row.missing_requirements||[])]).map(x=>
              <div className="sc-row" key={x}>{x}{row.missing_requirements?.includes(x)?<em>Clarify</em>:row.matched_requirements?.includes(x)?<Check size={15}/>:null}</div>)}
            {<button onClick={()=>preview?openView('results',row.cv_id):navigate('/results',{state:{jobId,candidateId:row.cv_id}})}>Open screening result</button>}
          </div>
        </aside>
        <Guide key={jobId+':'+row.cv_id} {...{row,title,busy,generate}} scheduleKey={'interview-date:'+(preview?'preview':jobId)+':'+row.cv_id}/>
      </div>}
  </div>;
}

function Guide({row,title,busy,generate,scheduleKey}) {
  const [filter,setFilter] = useState('All');
  const [custom,setCustom] = useState([]);
  const [panel,setPanel] = useState('');
  const [date,setDate] = useState(()=>localStorage.getItem(scheduleKey));
  const [notice,setNotice] = useState('');
  const questions = [...(row.questions || []).map(q=>typeof q==='string'?{question:q}:q),...custom];
  const groups = ['All',...new Set(questions.map(group))];
  const documentText = [title,row.candidate_name,date,...questions.map((q,i)=>
    [`${i+1}. ${q.question}`,q.category,q.related_evidence,q.reason,q.evaluation_guidance].filter(Boolean).join('\n'))].filter(Boolean).join('\n\n');
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([documentText],{type:'text/plain;charset=utf-8'}));
    link.download = row.candidate_name+' - Interview.txt';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <section>
    <div className="sc-card iq-head">
      <div className="sc-row"><div><div className="sc-label">INTERVIEW GUIDE</div><h2>{row.candidate_name}</h2></div>
        <button className="sc-primary" disabled={busy} onClick={()=>{setFilter('All');setNotice('');generate();}}>
          <Sparkles size={17}/>{busy?'Generating…':row.questions?.length?'Regenerate questions':'Generate questions'}</button>
      </div>
      <div className="sc-actions">
        <button onClick={()=>setPanel(panel==='add'?'':'add')}><Plus size={15}/>Add question</button>
        <button onClick={()=>setPanel(panel==='date'?'':'date')}><CalendarDays size={15}/>{date?new Date(date).toLocaleString():'Set date'}</button>
        {!!questions.length && <>
          <button onClick={async()=>{try{await navigator.clipboard.writeText(documentText);setNotice('Guide copied');}catch{setNotice('Clipboard unavailable. Download the guide instead.');}}}><Copy size={15}/>Copy</button>
          <button onClick={download}><Download size={15}/>Download</button></>}
      </div>
      {notice && <small role="status">{notice}</small>}
      {panel && <form key={panel} onSubmit={e=>{
        e.preventDefault();
        const value = e.currentTarget.elements.entry.value.trim();
        if(!value)return;
        if(panel==='date'){localStorage.setItem(scheduleKey,value);setDate(value);}
        else {setCustom([...custom,{category:'Custom',question:value}]);setFilter('All');}
        setPanel('');
      }}>
        <small>{panel==='date'?'Saved on this device only. No invitation will be sent.':'Custom questions last until you switch candidates or leave. Download to keep them.'}</small>
        <input name="entry" aria-label={panel==='date'?'Interview date':'Your question'} type={panel==='date'?'datetime-local':'text'} placeholder="Write a question…" required/>
        <button>Save</button>
      </form>}
    </div>
    {busy ? <QuestionLoading name={row.candidate_name}/> : !questions.length ? <div className="sc-card iq-empty"><Sparkles size={30}/><h2>Build a tailored interview</h2>
      <p>Use the CV and {title} requirements to explore practical skills, clarify gaps and plan follow-up questions.</p></div> :
      <>
        <div className="sc-actions iq-tabs">{groups.map(g=><button key={g} aria-pressed={filter===g} onClick={()=>setFilter(g)}>{g} {questions.filter(q=>g==='All'||group(q)===g).length}</button>)}</div>
        {questions.map((q,i)=>(filter==='All'||filter===group(q)) &&
          <article key={i+q.question} className="sc-card">
            <div className="sc-label">Q{String(i+1).padStart(2,'0')} · {q.category || group(q)} {q.difficulty==='hard' && <em>Advanced</em>}</div>
            <h3>{q.question}</h3>
            {q.related_evidence && <p><FileText size={15}/>{q.related_evidence}</p>}
            {(q.reason || q.evaluation_guidance) && <details open={i===0}>
              <summary>Interviewer notes <ChevronDown size={16}/></summary>
              {q.reason && <div><b>Why ask</b>{q.reason}</div>}
              {q.evaluation_guidance && <div><b>Listen for</b>{q.evaluation_guidance}</div>}
            </details>}
          </article>)}
      </>}
  </section>;
}

export function QuestionLoading({name}) {
  return <div role="status" className="iq-generating">
    <span aria-hidden="true"/> Generating interview questions for {name}…
  </div>;
}
