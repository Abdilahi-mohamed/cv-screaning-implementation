import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Brand } from './LandingPage';
import './PublicSite.css';

const api = import.meta.env.VITE_API_URL || '/api';

function Password({label,name,creating}) {
  const [show,setShow] = useState(false);
  const action = (show?'Hide ':'Show ')+label.toLowerCase();
  return <>
    <label htmlFor={name}>{label}</label>
    <div className="ps-password">
      <input id={name} name={name} type={show?'text':'password'} autoComplete={creating?'new-password':'current-password'}
        required minLength={creating?8:1} maxLength={256}/>
      <button type="button" aria-label={action} title={action} onClick={()=>setShow(!show)}>
        {show?<EyeOff size={19}/>:<Eye size={19}/>}
      </button>
    </div>
  </>;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const register = new URLSearchParams(location.search).get('register')==='owner';
  return <Access key={String(register)} {...{navigate,location,register}}/>;
}

function Access({navigate,location,register}) {
  const creating = register;
  const [error,setError] = useState(location.state?.error || '');
  const [busy,setBusy] = useState(false);
  const [offline,setOffline] = useState(false);
  const [restored,setRestored] = useState(false);
  useEffect(() => {
    if (!offline) return;
    const controller = new AbortController();
    let timer;
    async function checkConnection() {
      try {
        const { data } = await axios.get(api+'/health', { signal: controller.signal, timeout: 4000 });
        if (data.status === 'ok' && !controller.signal.aborted) {
          setOffline(false);
          setError('');
          setRestored(true);
          return;
        }
      } catch (error) {
        if (error.response?.data?.database === 'disconnected') setError(error.response.data.message);
      }
      if (!controller.signal.aborted) timer = setTimeout(checkConnection, 3000);
    }
    checkConnection();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [offline]);
  async function submit(e) {
    e.preventDefault();
    if(busy)return;
    const {username,password,confirm} = Object.fromEntries(new FormData(e.currentTarget));
    if(creating && password!==confirm)return setError('Passwords do not match.');
    setBusy(true);
    setRestored(false);
    setOffline(false);
    setError('');
    try {
      if(creating) {
        const {data} = await axios.post(api+'/owner/auth/register',{username:username.trim(),password,confirm},{withCredentials:true});
        return navigate('/login',{replace:true,state:{success:data.message}});
      }
      const {data} = await axios.post(api+'/auth/login',{username:username.trim(),password},{withCredentials:true});
      if(data.user.role==='owner')return navigate('/owner',{replace:true});
      const from = location.state?.from;
      navigate(typeof from==='string' && /^\/(?!\/|owner|apply|login|register)/.test(from)?from:'/dashboard',{replace:true});
    } catch(e) {
      const unavailable = (axios.isAxiosError(e) && !e.response)
        || [502, 503, 504].includes(e.response?.status)
        || (e.response?.status === 500 && !e.response.data?.message);
      setOffline(unavailable);
      setError(e.response?.data?.message || (unavailable
        ? 'Cannot reach the sign-in server. Checking the connection…'
        : 'Unexpected sign-in response. Please check the API configuration.'));
    } finally {setBusy(false);}
  }

  return <main className="ps ps-access">
    <div className="ps-login">
      <Brand/>
      <section>
        <div className="ps-kicker"><ShieldCheck size={16}/>{register?'Super Admin only':'Workspace access'}</div>
        <h1>{register?'Register Super Admin':'Welcome back'}</h1>
        <p>{register?'Super Admin access only. New public requests need approval from an existing administrator.':'Sign in with your company HR or Super Admin account.'}</p>
        <form onSubmit={submit}>
          <label htmlFor="username">Username</label>
          <input id="username" name="username" autoComplete="username" maxLength={40} required/>
          <Password name="password" label="Password" creating={creating}/>
          {creating && <><small>Use at least 8 characters.</small><Password name="confirm" label="Confirm password" creating/></>}
          <button className="ps-btn" disabled={busy}>{busy?'Please wait…':creating?'Register Super Admin':'Sign in'} <ArrowRight size={17}/></button>
        </form>
        {error && <p role="alert">{error}</p>}
        {restored && <p role="status">Connection restored. Please submit again.</p>}
        {location.state?.success && <p role="status">{location.state.success}</p>}
        <div className="ps-switch">{register?<Link to="/login">Back to sign in</Link>:<>Super Admin? <Link to="/login?register=owner">Register</Link></>}</div>
      </section>
      <Link to="/">← Back to home</Link>
    </div>
  </main>;
}
