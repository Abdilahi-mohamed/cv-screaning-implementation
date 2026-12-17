import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronRight, FileSearch, ListOrdered, MessagesSquare, BriefcaseBusiness, ClipboardList, UserCheck, ArrowLeft, Sparkles, Mail, MessageCircle, ScanText } from 'lucide-react';
import './PublicSite.css';

function LinkedInIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#0A66C2" aria-hidden="true">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12Zm1.78 13.02H3.56V9h3.56v11.45ZM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.73V1.73C24 .77 23.21 0 22.23 0Z"/>
    </svg>
  );
}

function GitHubIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5A12 12 0 0 0 8.2 23.88c.6.11.82-.26.82-.58v-2.23c-3.34.73-4.04-1.42-4.04-1.42-.55-1.38-1.33-1.75-1.33-1.75-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.66 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.21.69.82.58A12 12 0 0 0 12 .5Z"/>
    </svg>
  );
}

const pages = [
  [BriefcaseBusiness,'Create job','Define the role, choose screening criteria and publish a branded application link.',['Job title','Cloud Engineer'],['Required skills','AWS · Linux · Terraform · CI/CD'],['Experience','3+ years']],
  [ClipboardList,'Application','Applicants submit their answers and documents in one form.',['Applicant','Amina Hassan'],['CV','Amina_CV.docx'],['Certificate','AWS Solutions Architect']],
  [FileSearch,'AI scanning','Review where each requirement appears in the application.',['CV','AWS · Linux'],['Application','Terraform · 3 years'],['Certificate','AWS Solutions Architect']],
  [ListOrdered,'Rankings','Compare scores and check the evidence for each applicant.',['Amina Hassan',88],['Omar Ahmed',75],['Ali Nur',50]],
  [UserCheck,'Results','Review the score breakdown before shortlisting or rejecting a candidate.',['Skills','37.5 / 50'],['Experience','25 / 25'],['Qualifications','25 / 25']],
  [MessagesSquare,'Interview','Explore personalised questions and what to listen for.',['Topic','CI/CD'],['Question','How would you roll back a failed deployment?'],['Listen for','Health checks and a safe recovery plan']],
];

function Tour() {
  const [index,setIndex] = useState(0);
  const [Icon,title,description,...rows] = pages[index];
  return <section id="how" className="ps-wrap ps-tour" aria-label="Workspace tour">
    <div className="ps-row ps-between"><div><div className="ps-kicker">Workspace tour</div><h2>From job post to interview</h2></div>
      <div className="ps-row"><button aria-label="Previous page" onClick={()=>setIndex((index+pages.length-1)%pages.length)}><ArrowLeft size={16}/></button>
      <small>{index+1} / {pages.length}</small><button aria-label="Next page" onClick={()=>setIndex((index+1)%pages.length)}><ArrowRight size={16}/></button></div>
    </div>
    <div className="ps-strip">{pages.map(([Symbol,label],i)=><button key={label} aria-pressed={i===index} onClick={()=>setIndex(i)}>
      <Symbol size={17}/>{label}</button>)}</div>
    <div className="ps-panel" aria-live="polite">
      <div><Icon size={26}/><h3>{title}</h3><p>{description}</p><small>Read-only · Sample data</small></div>
      <div className="ps-sheet">
        <div className="ps-row ps-between"><b>Cloud Engineer</b><small>{index===4?'88 / 100':title}</small></div>
        {rows.map(([key,value])=><div className="ps-row ps-between" key={key}><span>{key}</span>
          {typeof value==='number' && <progress max="100" value={value}/>}<b>{value}</b></div>)}
      </div>
    </div>
  </section>;
}

const candidates = [
  ['AH','Amina Hassan',88,'AWS, Linux','CI/CD','How would you roll back a failed deployment?'],
  ['OA','Omar Ahmed',75,'AWS, Terraform, Linux','AWS certification','What training prepared you to design AWS architectures?'],
  ['AN','Ali Nur',50,'Terraform, Linux','AWS','How would you move a service from a Linux server to AWS?'],
];

export function Brand() {
  return <Link className="ps-brand" to="/"><span><ScanText size={23}/></span>CV Screening</Link>;
}

function Preview({step,setStep}) {
  const [id,setId] = useState(0);
  const [initials,name,score,skills,gap,question] = candidates[id];
  return <div className="ps-stage" id="preview">
    <div className="ps-window">
      <div className="ps-row ps-top"><strong>Cloud Engineer</strong><small>Sample job</small></div>
      <div className="ps-steps">{['Screening','Rankings','Interview'].map((title,i)=>
        <button key={title} aria-pressed={step===i} onClick={()=>setStep(i)}>{title}</button>)}</div>
      <div className="ps-body">
        {step===1? candidates.map(([letters,person,points],i)=>
          <button className="ps-row ps-person" key={person} onClick={()=>{setId(i);setStep(0);}}>
            <span className="ps-avatar">{letters}</span><b>{person}</b><strong>{points}</strong><ChevronRight size={16}/>
          </button>) : <>
          <div className="ps-row ps-person">
            <span className="ps-avatar">{initials}</span>
            <div><b>{name}</b><small>Candidate profile</small></div>
            <div className="ps-ring" style={{'--score':score+'%'}}><b>{score}<small>/100</small></b></div>
          </div>
          {step===0 ? <>
            <div className="ps-row ps-proof"><Check size={17}/>CV matches<b>{skills}</b></div>
            <div className="ps-row ps-proof"><Check size={17}/>Application<b>3 years</b></div>
            <div className="ps-insight"><Sparkles size={17}/>Ask about {gap}</div>
          </> : <div className="ps-question"><strong>Follow-up · {gap}</strong><p>{question}</p></div>}
        </>}
      </div>
    </div>
  </div>;
}

export default function LandingPage() {
  const [step,setStep] = useState(0);
  return <main className="ps">
    <header className="ps-wrap ps-row"><Brand/>
      <nav><a href="#how">Product tour</a><a href="#contact">Contact</a></nav>
      <div className="ps-row ps-auth-links">
        <Link to="/login">Login</Link>
        <Link className="ps-btn" to="/register">Create Account</Link>
      </div>
    </header>
    <section className="ps-wrap ps-hero">
      <div>
        <div className="ps-kicker"><Sparkles size={16}/>AI-assisted hiring</div>
        <h1>Find the right fit<br/><em>with every CV.</em></h1>
        <p>Share a job link, compare applicants against your requirements and prepare for interviews. Your team makes the final call.</p>
        <div className="ps-row"><Link className="ps-btn" to="/login">Open workspace <ArrowRight size={18}/></Link>
          <a href="#how">Explore pages <ChevronRight size={16}/></a></div>
      </div>
      <Preview step={step} setStep={setStep}/>
    </section>
    <Tour/>
    <footer id="contact" className="ps-wrap ps-row"><span>© 2026 CV Screening</span>
      <div className="ps-row">
        <a href="mailto:abdilahimohamed459@gmail.com"><Mail size={17}/>Contact</a>
        <a aria-label="WhatsApp" href="https://wa.me/252634594307"><MessageCircle size={18}/></a>
        <a aria-label="LinkedIn" href="https://www.linkedin.com/in/abdilahi-mohamed-564317393"><LinkedInIcon size={18}/></a>
        <a aria-label="GitHub" href="https://github.com/Abdilahi-mohamed"><GitHubIcon size={18}/></a>
      </div>
    </footer>
  </main>;
}
