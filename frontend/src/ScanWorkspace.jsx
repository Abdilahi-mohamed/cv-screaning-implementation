import ScreeningResults from './ScreeningResults';
import InterviewQuestions from './InterviewQuestions';
import CandidateRankings from './CandidateRankings';
import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import axios from 'axios';
import {ScanLine, ClipboardList, FileText, Award, ListChecks, ArrowRight, ArrowLeft, ChartNoAxesColumn, RefreshCw, Check, Pause, Play, Upload, CircleAlert} from 'lucide-react';
import examples from './scanExamples.json';
import './ScanWorkspace.css';

const stages=[
  [ClipboardList,'Application form','Read job-related answers'],
  [FileText,'CV analysis','Extract skills and experience'],
  [Award,'Certificates','Read supporting documents'],
  [ListChecks,'Job match','Compare with requirements'],
  [ChartNoAxesColumn,'Ranking','Order scores for HR review'],
];
const initials=name=>name.split(' ').slice(0,2).map(x=>x[0]).join('');
const tagList=(items,kind='')=><div className={'sc-tags '+kind}>{items.map((item,i)=><span key={i}>{item}</span>)}</div>;
const statusText=(r,n)=>{
  if(!r)return stages[n][2];
  if(n===0)return r.form.answers+' answers received';
  if(n===1)return r.cv.name;
  if(n===2)return r.certificates.length ? r.certificates.length+' attached · not verified':'None attached';
  if(n===3)return r.criteria.length+' role criteria';
  return r.engine;
};

function Readout({row,index,playing}) {
  const r=row.scan_report;
  const [Icon,title]=stages[index];
  const sources=index===0?[r.form]:index===1?[r.cv]:index===2?r.certificates:[];
  return <div className="sc-readout">
    <div className="sc-row"><strong><Icon size={19}/>{title}</strong><small>{playing?'Replaying':'Scan record'} · {index+1}/5</small></div>
    {index<3 && <div className={'sc-bed '+(playing?'sc-motion':'')}>
      <div className="sc-paper">
        <div className="sc-row"><b>{index===0?'APPLICATION':index===1?'CURRICULUM VITAE':'CERTIFICATE'}</b><Icon size={24}/></div>
        {sources.length===0 && <p>No certificate attached.</p>}
        {sources.map((s,i)=><div key={i} className="sc-source">
          <h3>{s.name || row.candidate_name}</h3>
          <small>{index===0?s.answers+' answers · job criteria only':s.readable?s.words+' words extracted':'No usable text · review manually'}</small>
          <small className="sc-caption">Requirements mentioned</small>
          {s.matches.length ? tagList(s.matches) : <p>No direct matches recorded.</p>}
        </div>)}
        <div className="sc-lines" aria-hidden="true"><i/><i/><i/></div>
      </div>
    </div>}
    {index===3 && <div className="sc-evidence">
      <h3>Evidence by requirement</h3>
      {r.criteria.map(c=>{
        const found=[...new Set([r.form,r.cv,...r.certificates].filter(x=>x.matches.includes(c)).map(x=>x.kind))];
        return <div className="sc-row sc-rule" key={c}><span>{c}</span><b>{found.join(' · ') || (row.matched_requirements.includes(c)?'Related terms':'Check manually')}</b></div>;
      })}
      {!r.criteria.length && <p>No structured criteria specified.</p>}
    </div>}
    {index===4 && <div className="sc-evidence">
      <div className="sc-row"><h3>Screening score</h3><strong className="sc-score">{row.score ?? '—'}<small>/100</small></strong></div>
      {['skills','experience','education','communication'].map(key=>{
        if(r.engine==='Local rules' && r.weights?.[key]===0)return null;
        const value=row.details?.[key+'_score'];
        return value==null?null:<div key={key} className="sc-metric"><div className="sc-row"><span>{key==='education'?'Qualifications':key}</span><b>{Math.round(value)}</b></div><progress max="100" value={value}/></div>;
      })}
      <small>{r.engine} · HR makes the final decision.</small>
    </div>}
    <p className="sc-note">{index===0?'Names and contact fields are excluded from form matching.':index===1?'Highlighted terms correspond to the role requirements.':index===2?'Text extraction does not verify the issuing institution or credential.':index===3?'A missing match can mean incomplete evidence. Check the original documents.':'Rankings use the overall score for this vacancy.'}</p>
  </div>;
}

function TestForm({onResult,onClose}) {
  const [stage,setStage]=useState(-1);
  const [error,setError]=useState('');
  const submit=async event=>{
    event.preventDefault();
    const body=new FormData(event.currentTarget);
    if(!body.get('certificate_file')?.size)body.delete('certificate_file');
    setError('');setStage(0);
    try{
      const response=await fetch('/_scan',{method:'POST',headers:{'X-Local-Scan':'1'},body});
      if(!response.ok || response.headers.get('content-type')?.includes('html'))throw new Error('Start the local scanner with npm run preview:scan in frontend.');
      const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer='';
      while(true){
        const {value,done}=await reader.read();
        if(done)throw new Error('The scan ended before a score was returned.');
        buffer+=value;
        const lines=buffer.split('\n');buffer=lines.pop();
        for(const line of lines){
          const data=JSON.parse(line);
          if(data.error)throw new Error(data.error);
          if(data.row){onResult(data.row);return;}
          setStage(data.stage);
        }
      }
    }catch(e){setStage(-1);setError(e.message);}
  };
  return <form className="sc-card sc-test" onSubmit={submit}>
    <h2>Scan a test application</h2>
    <p>Local rules only. Use test documents up to 5 MB each. Temporary files are removed after processing.</p>
    <label>Applicant name<input name="name" defaultValue="Test applicant" required/></label>
    <label>Years of experience<input type="number" min="0" name="experience" defaultValue="4" required/></label>
    <label>Project experience<textarea name="project" defaultValue="Deployed AWS services using Terraform." rows={2}/></label>
    <label>CV · PDF or Word<input type="file" required name="cv_file" accept=".pdf,.doc,.docx"/></label>
    <label>Certificates · up to 3<input type="file" name="certificate_file" multiple accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"/></label>
    {error && <p role="alert">{error}</p>}
    <div className="sc-row"><button type="button" disabled={stage>=0} onClick={onClose}>Cancel</button><button className="sc-primary" disabled={stage>=0}><ScanLine size={17}/>{stage<0?'Start scan':stages[stage][1]+'…'}</button></div>
  </form>;
}

export default function ScanWorkspace({demo=false,startResults=false,startQuestions=false,startRanked=false,jobs=[],jobId,selectJob,api,offline=false}) {
  const navigate=useNavigate();
  const [rows,setRows]=useState(()=>demo?examples.map(r=>({
    ...r,email:r.cv_id.toLowerCase()+'@example.com',
    application_responses:[
      {label:'Years of experience',value:r.scan_report.form.matches.includes('3 years')?'3':'2'},
      {label:'Project experience',value:{
        Amina:'Provisioned environments with Terraform.',
        Omar:'Maintained CI/CD pipelines for deployments.',
        Fartun:'Managed Linux servers.',
        Ali:'Provided infrastructure support.',
      }[r.cv_id]},
    ],
  })):[]);
  const [pending,setPending]=useState([]);
  const [selected,setSelected]=useState('');
  const [view,setView]=useState(startResults?'results':startQuestions?'questions':startRanked?'rank':'scan');
  const [index,setIndex]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(!demo && !!jobId);
  const [revision,setRevision]=useState(0);
  const ranked=[...rows].sort((a,b)=>(b.score??-1)-(a.score??-1));
  const row=rows.find(x=>x.cv_id===selected)||rows.find(x=>x.scan_report)||rows[0];
  const title=demo?'Cloud Engineer':jobs.find(x=>x.job_id===jobId)?.title;
  const showRankings=()=>{setPlaying(false);if(demo)setView('rank');else navigate('/rankings');};
  const replay=id=>{setSelected(id);setView('scan');setIndex(0);setPlaying(true);};
  useEffect(()=>{
    if(!playing)return;
    const timer=setTimeout(()=>{
      if(index<4)setIndex(index+1);
      else {setPlaying(false);if(demo)setView('rank');}
    },2400);
    return ()=>clearTimeout(timer);
  },[playing,index,selected,demo]);
  useEffect(()=>{
    if(demo||!jobId)return;
    const controller=new AbortController();
    let timer;
    async function load(){
      try{
        const {data}=await axios.get(api+'/jobs/'+encodeURIComponent(jobId)+'/ranking',{signal:controller.signal});
        if(controller.signal.aborted)return;
        setRows(data.ranking);setPending(data.scanning||[]);setError('');
        timer=setTimeout(load,data.scanning?.length?1500:12000);
      }catch(e){
        if(!controller.signal.aborted)setError(e.response?.data?.message || 'Cannot load scans. Refresh to retry.');
      }finally{if(!controller.signal.aborted)setLoading(false);}
    }
    load();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[demo,jobId,api,revision]);
  const openView=(name,id)=>{setSelected(id);setView(name);};
  if(view==='results')return <ScreeningResults preview={ranked} candidateId={selected} openView={openView}
    onDecision={(id,status,notes)=>setRows(prev=>prev.map(r=>r.cv_id===id?{...r,status,notes}:r))}/>;
  if(view==='questions')return <InterviewQuestions openView={openView} preview={ranked} candidateId={selected}
    onBack={id=>{setSelected(id);setView('rank');}} onSave={(id,questions)=>setRows(prev=>prev.map(r=>r.cv_id===id?{...r,questions}:r))}/>;
  return <div className={'sc '+(demo?'sc-demo':'')}>
    <header className="sc-row"><div><div className="sc-label"><ScanLine size={19}/> {demo?'LOCAL TEST · HR WORKSPACE':'HR WORKSPACE'}</div><h1>{view==='rank'?'Candidate rankings':'AI Scanning'}</h1></div>
      <div className="sc-actions">
        {!demo && <button onClick={()=>setRevision(x=>x+1)}><RefreshCw size={16}/>Refresh</button>}
        {demo && !offline && view!=='test' && <button onClick={()=>{setPlaying(false);setView('test');}}><Upload size={16}/>Test your files</button>}
        {view==='scan' && <button className="sc-primary" disabled={!rows.length} onClick={showRankings}>Rankings <ArrowRight size={16}/></button>}
        {view==='rank' && <button onClick={()=>setView('scan')}><ArrowLeft size={16}/>Scan report</button>}
      </div>
    </header>
    <div className="sc-row sc-context">
      {demo?<strong>{title}</strong>:<select aria-label="Vacancy" value={jobId || ''} onChange={e=>{setRows([]);setPending([]);setPlaying(false);setIndex(0);setLoading(true);selectJob(e.target.value);}}>{jobs.map(j=><option key={j.job_id} value={j.job_id}>{j.title}</option>)}</select>}
      <small>{demo?'Sample vacancy · Local rules':pending.length+' processing'} · {rows.length} applications</small>
    </div>
    {error && <p role="alert">{error}</p>}
    {pending.map(item=><div key={item.cv_id} className="sc-card sc-row"><b>{item.candidate_name}</b><span>Live · {stages[item.stage][1]}</span><progress max={5} value={item.stage+1}/></div>)}
    {view==='test'?<TestForm onClose={()=>setView('scan')} onResult={result=>{setRows([result,...rows]);replay(result.cv_id);}}/>:
      !row?<div className="sc-card">{loading?'Loading applications…':'No completed applications yet. Scans start when applicants submit the public form.'}</div>:
      view==='rank'?<CandidateRankings onResults={id=>openView('results',id)} onQuestions={id=>{setSelected(id);setView('questions');}} demo rows={ranked} selectedId={selected} onSelect={setSelected} onOpen={replay}/>:
      <section className="sc-card">
        <div className="sc-row sc-applicant">
          <div className="sc-actions"><span className="sc-avatar">{initials(row.candidate_name)}</span>
            <select aria-label="Applicant" value={row.cv_id} onChange={e=>replay(e.target.value)}>{rows.map(x=><option key={x.cv_id} value={x.cv_id}>{x.candidate_name}</option>)}</select></div>
          {row.scan_report && row.scan_report.engine !== 'Manual review' && <div className="sc-actions">
            <button className="sc-primary" onClick={()=>{if(index===4 && !playing)setIndex(0);setPlaying(!playing);}}>{playing?<Pause size={15}/>:<Play size={15}/>}{playing?'Pause':index===4?'Replay':'Play scan'}</button>
            <button onClick={()=>{setPlaying(false);setIndex(4);}}>See score</button></div>}
        </div>
        {row.scan_report?.engine === 'Manual review' ? <p>No CV was submitted. Review this application in Candidate Rankings.</p> : !row.scan_report?<p>Source details are unavailable for this earlier or CV-only application. Its existing score remains in Rankings.</p>:
        <><div className="sc-progress"><progress max={5} value={index+1}/><small>{playing?'Scan replay':'Step'} {index+1} / 5</small></div>
          <div className="sc-body">
            <div className="sc-stages">{stages.map(([Icon,label],n)=><button key={label} aria-current={n===index?'step':undefined} onClick={()=>{setIndex(n);setPlaying(false);}}>
              <span>{n<index?<Check size={18}/>:<Icon size={18}/>}</span><div><b>{label}</b><small>{statusText(row.scan_report,n)}</small></div>
            </button>)}</div>
            <Readout row={row} index={index} playing={playing}/>
          </div>
          {row.scan_report.certificates.some(c=>!c.readable) && <p className="sc-note"><CircleAlert size={16}/> Certificate text unavailable. Review the original document.</p>}
          <div className="sc-row sc-bottom"><small>{row.scan_report.engine} · {demo?'Test results only':'Recorded evidence'}</small>
            <button className="sc-primary" onClick={()=>{setPlaying(false);if(index<4)setIndex(index+1);else showRankings();}}>{index<4?'Next step':'View rankings'}<ArrowRight size={16}/></button></div>
        </>}
      </section>}
  </div>;
}
