import { useEffect, useState } from 'react';
import { LoaderCircle, Mail } from 'lucide-react';
import axios from 'axios';
import './GmailSettings.css';

export default function GmailSettings({api, company}) {
  const url = api + '/auth/gmail';
  const [config, setConfig] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const sender = config?.sender;
  useEffect(() => {
    const controller = new AbortController();
    axios.get(url, {signal:controller.signal})
      .then(({data}) => setConfig(data))
      .catch(() => { if (!controller.signal.aborted) setError('Unable to load Gmail settings. Reload this page to retry.'); });
    return () => controller.abort();
  }, [url]);

  async function update(event) {
    event?.preventDefault();
    if (busy) return;
    const form = event?.currentTarget;
    if (!form && !window.confirm('Disconnect '+sender+' for '+company+'?')) return;
    setBusy(form ? 'Verifying…' : 'Disconnecting…');
    setNotice('');
    setError('');
    try {
      const {data} = form
        ? await axios.put(url, Object.fromEntries(new FormData(form)))
        : await axios.delete(url);
      setConfig(data);
      setEditing(false);
      setNotice(form ? 'Gmail verified. You can now send from Candidate Rankings.' : 'Disconnected. Revoke the App Password in Google if no longer needed.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update Gmail. Check your connection.');
    } finally {
      if (form) form.elements.appPassword.value = '';
      setBusy('');
    }
  }

  return <section className="settings-card gmail-settings" id="gmail" aria-labelledby="gmail-heading">
    <div className="settings-ai-heading">
      <div><h2 id="gmail-heading"><Mail size={18}/> Company Gmail</h2>
        <p>Send applicant emails from one verified address for {company}.</p></div>
      {config && <span className={'settings-status '+(sender && config.available?'is-connected':'is-warning')}>
        <span/>{!config.available?'Unavailable':sender?'Connected':'Not connected'}
      </span>}
    </div>
    {!config && !error && <p role="status">Checking sender…</p>}
    {sender && <div className="gmail-actions">
      <strong>{sender}</strong>
      {config.available && !editing && <button onClick={()=>{setEditing(true);setNotice('');}}>Change Gmail</button>}
      <button disabled={!!busy} onClick={()=>update()}>Disconnect</button>
    </div>}
    {config && (!config.available || !window.isSecureContext) && <p role="alert">
      {!config.available?'Ask the server administrator to set GMAIL_ENCRYPTION_KEY.':'Open Settings over HTTPS or localhost to connect Gmail.'}
    </p>}
    {config?.available && window.isSecureContext && (!sender || editing) &&
      <form onSubmit={update} aria-busy={!!busy} autoComplete="off">
        <p>Enable 2-Step Verification, then <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">create a Google App Password</a> for CV Screening. Use the same Google account below.</p>
        <div className="gmail-inputs">
          <label>Gmail address<input type="email" name="sender" defaultValue={sender} maxLength={254} placeholder="hiring@gmail.com" disabled={!!busy} required/></label>
          <label>Google App Password<input type="password" name="appPassword" autoComplete="new-password" placeholder="16 characters" maxLength={32} disabled={!!busy} required/></label>
        </div>
        <p>Never enter your regular Google password. The server encrypts the App Password for this company.</p>
        <div className="gmail-actions">
          <button className="gmail-save" type="submit" disabled={!!busy}>{busy && <LoaderCircle className="animate-spin" size={16}/>}{busy || 'Verify & connect'}</button>
          {editing && <button type="button" disabled={!!busy} onClick={()=>{setEditing(false);setError('');}}>Cancel</button>}
        </div>
      </form>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
