import { useState } from 'react';
import { ArrowRight, Check, CircleHelp, GitCompareArrows, ListOrdered, Search, ScanLine, FileText } from 'lucide-react';
import './CandidateRankings.css';
import CandidateProfile from './CandidateProfile';

const labels = {
  skills:'Skills',experience:'Experience',education:'Qualifications',communication:'Communication',
  responsibilities:'Responsibilities',other:'Other criteria',preferred:'Preferred skills bonus',
};
const statuses = {shortlisted:'Shortlisted',pending_decision:'Needs review',rejected:'Rejected'};
const fmt = n => Number(n.toFixed(2)).toString();
const initials = name => name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
const scored = row => Number.isFinite(row.score);
const parts = row => row.score_breakdown?.parts || [];

function sources(report,criterion) {
  if (!report) return [];
  return [report.form,report.cv,...report.certificates]
    .filter(s=>s.matches.includes(criterion)).map(s=>s.name || s.kind);
}

export function Evidence({row}) {
  const records = parts(row);
  const matched = new Set(row.matched_requirements || []);
  const criteria = [...new Set([...matched,...(row.missing_requirements || [])])];
  return <div className="cr-evidence">
    <h3>Evidence by requirement</h3>
    {criteria.map(c=>{
      const where = sources(row.scan_report,c);
      return <div className="cr-proof" key={c}>
        {matched.has(c)?<Check size={16}/>:<CircleHelp size={16}/>}
        <b>{c}</b><span>{matched.has(c)?where.join(' · ') || 'Related terms matched':'Not evidenced'}</span>
      </div>;
    })}
    {!criteria.length && <p>No requirement matches were saved for this application.</p>}
    {row.scan_report?.certificates.some(c=>!c.readable) && <p>Some certificate text could not be read. Check the original documents.</p>}
    {row.feedback && <><h3>Evaluation notes</h3><p>{row.feedback}</p></>}
    {records.length>0 && <small>Matches are based on terms in the application. Review the original documents to confirm them.</small>}
  </div>;
}

export function Explanation({row}) {
  const records=parts(row);
  if (!records.length) return <>
    <p className="cr-note">{row.feedback || 'This evaluation has no saved point calculation.'}</p>
    {Object.entries(labels).map(([key,label])=>{
      const value=row.details?.[key+'_score'];
      return Number.isFinite(value)?<div key={key} className="cr-factor">
        <div className="cr-line"><b>{label}</b><b>{fmt(value)} / 100</b></div>
        <progress value={value} max="100"/>
      </div>:null;
    })}
    <small>Category ratings are shown separately. Exact contributions to the overall score are unavailable.</small>
  </>;
  const total=row.score_breakdown.total;
  return <>
    {records.map(part=><div key={part.key} className="cr-factor">
      <div className="cr-line"><b>{labels[part.key]}</b><strong>{fmt(part.points)} <small>/ {fmt(part.maximum)} pts</small></strong></div>
      <progress max={part.maximum} value={part.points}/>
      {part.matched.length>0 && <div className="cr-reason"><Check size={14}/><span>{part.matched.join(' · ')}</span></div>}
      {part.missing.length>0 && <div className="cr-reason cr-missing"><CircleHelp size={14}/><span>Not evidenced · {part.missing.join(', ')}</span></div>}
      {part.reason && <small>{part.reason}</small>}
    </div>)}
    <div className="cr-math"><b>Score calculation</b>
      <div>{records.map(part=>fmt(part.points)).join(' + ')} = {fmt(total)}{total!==row.score && (total>100?' · capped at 100':' · rounded to '+row.score)}</div>
      {records.some(p=>Number(fmt(p.points))!==p.points) && <small>Displayed points are rounded. The total uses full precision.</small>}
    </div>
  </>;
}

function Compare({row,others}) {
  const [otherId,setOtherId]=useState('');
  const other=others.find(x=>x.cv_id===otherId) || others[0];
  if(!other)return <p>No other scored candidates in this view.</p>;
  const difference=row.score-other.score;
  const sameWeights=parts(row).length>0 && parts(row).length===parts(other).length &&
    parts(row).every(p=>parts(other).some(q=>q.key===p.key && p.maximum===q.maximum));
  const keys=sameWeights?parts(row).map(p=>p.key):Object.keys(labels).filter(k=>
    Number.isFinite(row.details?.[k+'_score']) && Number.isFinite(other.details?.[k+'_score']));
  const points=(candidate,key)=>sameWeights?parts(candidate).find(x=>x.key===key).points:candidate.details[key+'_score'];
  return <div className="cr-compare">
    <label>Compare with<select value={other.cv_id} onChange={e=>setOtherId(e.target.value)}>
      {others.map(x=><option key={x.cv_id} value={x.cv_id}>{x.candidate_name} · {fmt(x.score)}</option>)}
    </select></label>
    <p className="cr-note">{difference===0?'Both candidates share this rank.':row.candidate_name+' scored '+fmt(Math.abs(difference))+' points '+(difference>0?'above ':'below ')+other.candidate_name+'.'}</p>
    <table><thead><tr><th>{sameWeights?'Points earned':'Ratings / 100'}</th><th>{row.candidate_name}</th><th>{other.candidate_name}</th></tr></thead>
      <tbody>{keys.map(k=><tr key={k}><td>{labels[k]}</td>{[row,other].map(x=><td key={x.cv_id}>{fmt(points(x,k))}</td>)}</tr>)}
        <tr><th>Final score</th><th>{fmt(row.score)}</th><th>{fmt(other.score)}</th></tr>
      </tbody>
    </table>
    {!sameWeights && <small>Exact points with identical weights are unavailable for this pair.</small>}
  </div>;
}

export default function CandidateRankings({rows,allRows=rows,selectedId,onSelect,onOpen,onQuestions,onResults,demo=false,api,jobId,asset=url=>url,emailConfigured}) {
  const [tab,setTab]=useState('Profile');
  const [query,setQuery]=useState('');
  const visible=demo?rows.filter(x=>[x.candidate_name,...x.matched_requirements].join(' ').toLowerCase().includes(query.toLowerCase().trim())):rows;
  const row=visible.find(x=>x.cv_id===selectedId) || visible[0];
  const ranked=[...allRows].filter(scored).sort((a,b)=>b.score-a.score);
  const rank=new Map();
  ranked.forEach((x,i)=>{if(!rank.has(x.score))rank.set(x.score,i+1);});
  const others=visible.filter(x=>scored(x)&&x!==row);
  const section=tab==='Compare'&&!others.length?'Score':tab;
  return <div className="cr">
    <div className="cr-layout">
      <div className="cr-card cr-roster">
        <div className="cr-line"><h2><ListOrdered size={19}/> Candidates</h2><span className="cr-count">{visible.length}</span></div>
        {demo && <label className="cr-search"><Search size={16}/><input type="search" placeholder="Search name or matched skill" aria-label="Search candidates" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
        <div className="cr-list">
          {visible.map(x=><button key={x.cv_id} type="button" aria-pressed={x===row} onClick={()=>{setTab('Profile');onSelect(x.cv_id);}}>
            <span className="cr-pos">{scored(x)?'#'+rank.get(x.score):'—'}</span>
            <span className="cr-badge">{initials(x.candidate_name)}</span>
            <span className="cr-name"><b>{x.candidate_name}</b><small>{!scored(x)?(x.scan_report?.engine==='Manual review'?'Manual review':'Awaiting score'):demo&&!x.status?x.matched_requirements.length+' criteria matched':statuses[x.status] || 'Needs review'}</small></span>
            <strong>{scored(x)?fmt(x.score):'—'}</strong>
          </button>)}
        </div>
        {!visible.length && <p className="cr-note">{allRows.length?'No matches. Try another filter.':'No applications for this job yet.'}</p>}
        <small className="cr-foot">Scores are out of 100. Equal scores share a rank. Unscored applications have no rank.</small>
      </div>
      {row && <div className="cr-card cr-detail">
        <div className="cr-line">
          <div><span className="cr-kicker">{scored(row)?'Rank #'+rank.get(row.score):'Pending'}{row.score_breakdown?.engine?'  ·  '+row.score_breakdown.engine:''}</span>
            <h2>{row.candidate_name}</h2><small>{demo?'Cloud Engineer':row.email}{row.uploaded_at?' · '+new Date(row.uploaded_at).toLocaleDateString():''}</small></div>
          {scored(row) && <div className="cr-ring" style={{'--score':row.score+'%'}}><strong>{fmt(row.score)}</strong></div>}
        </div>
        {scored(row) && <div className="cr-tabs">{['Profile','Score','Evidence','Compare'].map(name=><button type="button" key={name} disabled={name==='Compare'&&!others.length} aria-pressed={section===name} onClick={()=>setTab(name)}>
            {name==='Compare' && <GitCompareArrows size={15}/>}{name==='Score'?'Why '+fmt(row.score)+'?':name}
          </button>)}</div>}
        {!scored(row) && <p className="cr-note">{row.scan_report?.engine==='Manual review' ? 'No CV was submitted. Review this application manually.' : 'No score yet. Run the evaluation to include this applicant in the ranking.'}</p>}
        <div hidden={scored(row) && section!=='Profile'}>
          <CandidateProfile key={row.cv_id} {...{row,asset,demo,api,jobId,emailConfigured}}/>
        </div>
        {scored(row) && section!=='Profile' && (section==='Score'?<Explanation row={row}/>:section==='Evidence'?<Evidence row={row}/>:<Compare row={row} others={others}/>)}
        <div className="cr-line cr-end">{scored(row) && <button type="button" onClick={()=>onResults(row.cv_id)}>Screening results</button>}{scored(row) && <button className="cr-open" type="button" onClick={()=>onQuestions(row.cv_id)}>Interview questions <ArrowRight size={15}/></button>}
          <button type="button" onClick={()=>onOpen(row.cv_id)}>{demo?<ScanLine size={16}/>:<FileText size={16}/>}{demo?'Replay scan':'Review application'}<ArrowRight size={15}/></button>
        </div>
      </div>}
    </div>
  </div>;
}
