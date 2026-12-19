import { useState } from 'react';
import { FileText, Mail, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import axios from 'axios';

function EmailForm({row, api, jobId, sender, demo}) {
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const email = row.email || '';
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    return <p className="cr-note">This applicant did not provide a valid email address.</p>;
  }
  async function send(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const subject = data.get('subject').trim();
    const message = data.get('message').trim();
    setNotice('');
    setError('');
    if (!subject || !message) return setError('Enter both a subject and a message.');
    if (demo) return setNotice('Preview only. No email was sent.');
    if (!sender) {
      const recipient = encodeURIComponent(email).replace('%40','@');
      window.location.href = 'mailto:'+recipient+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(message);
      return setNotice('Finish sending in your email app. If it did not open, copy the text into your email app.');
    }
    setBusy(true);
    try {
      const {data:result} = await axios.post(api+'/cvs/'+encodeURIComponent(jobId)+'/candidates/'+encodeURIComponent(row.cv_id)+'/email',{subject,message,sender});
      form.reset();
      setNotice(result.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Sending could not be confirmed. Check before retrying.');
    } finally { setBusy(false); }
  }
  return <form className="cr-email" onSubmit={send} aria-busy={busy} onChange={()=>{setNotice('');setError('');}}>
    {!demo && <div><small>From</small> {sender ? <strong>{sender}</strong> : <Link to="/settings#gmail">Connect company Gmail</Link>}</div>}
    <div><small>To</small> <strong>{email}</strong></div>
    <label>Subject<input name="subject" required disabled={busy} maxLength={180} placeholder="Interview invitation" /></label>
    <label>Message<textarea name="message" required disabled={busy} maxLength={10000} rows={4}
      placeholder={'Write to '+row.candidate_name+'…'} /></label>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <div className="cr-line">
      {demo ? <small>Preview only. No email will be sent.</small> : !sender && <small>No Gmail connected. Send from your email app.</small>}
      <button type="submit" disabled={busy}><Send size={15}/>{busy?'Sending…':demo?'Test message':sender?'Send email':'Open email app'}</button>
    </div>
  </form>;
}

export default function CandidateProfile({row,asset, ...mail}) {
  const contact = [
    ['Email',row.email],['Phone',row.phone],['City',row.city],['Address',row.address],['LinkedIn',row.linkedin],
    ['Applied',row.uploaded_at && new Date(row.uploaded_at).toLocaleString()],
    ['Status',({shortlisted:'Shortlisted',rejected:'Rejected'})[row.status] || 'Needs review'],
  ].filter(([,value])=>value && value!=='-');
  const answers = (row.application_responses || []).filter(x=>x.value!=null && x.value!==''
    && !(x.label==='Full name' && x.value===row.candidate_name)
    && !contact.some(([label,value])=>label===x.label && value===x.value));
  const files = [...Object.values(row.documents || {}), ...(row.application_documents || [])].filter(f=>f?.url);
  return <section className="cr-profile">
    <dl>{contact.map(([key,value])=><div key={key}><dt>{key}</dt>
      <dd>{key==='LinkedIn' && /^https?:\/\//i.test(value) ? <a href={value} target="_blank" rel="noreferrer">{value}</a> : value}</dd>
    </div>)}</dl>
    {!!answers.length && <><h3>Application answers</h3><dl>{answers.map((x,i)=>
      <div key={i}><dt>{x.label}</dt><dd>{Array.isArray(x.value)?x.value.join(', '):String(x.value)}</dd></div>)}</dl></>}
    {!!files.length && <><h3>Documents</h3>{files.map((file,i)=><a className="cr-file" key={i}
      href={asset(file.url)} target="_blank" rel="noreferrer"><FileText size={16}/>{file.label} {file.name}</a>)}</>}
    {row.notes && <><h3>Reviewer notes</h3><p>{row.notes}</p></>}
    <h3><Mail size={17}/> Email applicant</h3>
    <EmailForm row={row} {...mail}/>
  </section>;
}
