import { useEffect, useState, type ReactNode } from 'react';

export type Account = {id:string;name:string;role:'Student'|'Teacher'};
export async function authRequest(path:string,body?:unknown) {
  const response=await fetch('/api/auth/'+path,{
    method:body===undefined?'GET':'POST',credentials:'same-origin',
    headers:body===undefined?{}:{'Content-Type':'application/json'},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000),
  });
  const result=await response.json();
  if(!response.ok)throw new Error(result.message??result.error??'Unable to authenticate. Please try again.');
  return result;
}

export function AuthGate({children}:{children:(user:Account,logout:()=>Promise<void>)=>ReactNode}) {
  const [user,setUser]=useState<Account|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  async function loadAccount(signal?:AbortSignal) {
    const response=await fetch('/api/workspace',{credentials:'same-origin',signal:signal??AbortSignal.timeout(15000)});
    if(response.status===401){setUser(null);return;}
    if(!response.ok)throw new Error('Unable to load your account. Please try again.');
    const workspace=await response.json();
    setUser(workspace.user);
  }
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');
    void loadAccount(AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]))
      .catch(()=>{if(!controller.signal.aborted)setError('Cannot connect to Scholarly. Check the server and try again.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    const expired=()=>{setUser(null);location.hash='Login';};
    window.addEventListener('scholarly:unauthorized',expired);
    return()=>{controller.abort();window.removeEventListener('scholarly:unauthorized',expired);};
  },[attempt]);
  const logout=async()=>{await authRequest('sign-out',{});setUser(null);location.hash='Login';};
  if(loading||error)return <div className="auth-loading"><a className="auth-brand" href="#Login">✦ scholarly.</a><h1>{loading?'Verifying your session…':'Connection unavailable'}</h1><p role="status">{loading?'Getting your workspace ready.':error}</p>{error&&<button onClick={()=>setAttempt(value=>value+1)}>Try again</button>}</div>;
  if(user)return children(user,logout);
  return <AuthPage onAuthenticated={async()=>{await loadAccount();}}/>;
}

function AuthPage({onAuthenticated}:{onAuthenticated:()=>Promise<void>}) {
  const [signup,setSignup]=useState(location.hash==='#Signup');
  const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    const route=()=>{if(!['#Login','#Signup'].includes(location.hash))history.replaceState(null,'','#Login');setSignup(location.hash==='#Signup');setError('');window.scrollTo(0,0);};
    window.scrollTo(0,0);
    if(!['#Login','#Signup'].includes(location.hash))history.replaceState(null,'','#Login');
    window.addEventListener('hashchange',route);
    return()=>window.removeEventListener('hashchange',route);
  },[]);
  useEffect(()=>{document.title=(signup?'Create account':'Log in')+' | scholarly.';},[signup]);
  return <main className="auth-page">
    <section className="auth-story" aria-label="Welcome to Scholarly">
      <a className="auth-brand" href="#Login"><span>✦</span> scholarly.</a>
      <div className="auth-story-content"><span className="auth-eyebrow">YOUR NEXT CHAPTER STARTS HERE</span><h1>A little more clarity.<br/>A lot more possibility.</h1><p>One place for your classes, deadlines, and the progress you make every day.</p>
        <div className="auth-preview" aria-hidden="true"><div className="auth-preview-top"><span>YOUR ACADEMIC WORKSPACE</span><span>✦</span></div><h2>Ready for what’s next.</h2><div className="auth-preview-task"><i>✓</i><div><strong>Keep your goals in sight</strong><small>Deadlines, organized around you</small></div></div><div className="auth-preview-task"><i>↗</i><div><strong>See your progress clearly</strong><small>Marks and attendance, together</small></div></div><div className="auth-preview-bars">{[42,65,53,80,72,95].map((height,index)=><i key={index} style={{height}}/>)}</div><p>Small steps. Meaningful progress.</p></div>
      </div><small className="auth-story-footer">Built for students. Connected with teachers.</small>
    </section>
    <section className="auth-form-section"><div className="auth-form-card">
      <span className="auth-form-icon" aria-hidden="true">{signup?'✦':'↗'}</span><p className="eyebrow">{signup?'MAKE ROOM FOR WHAT’S NEXT':'YOUR WORKSPACE AWAITS'}</p>
      <h2>{signup?'Create your account':'Welcome back.'}</h2><p className="auth-subtitle">{signup?'Start bringing your academic life together.':'Log in to pick up where you left off.'}</p>
      <form key={signup?'signup':'login'} onSubmit={async event=>{
        event.preventDefault();if(busy)return;setError('');
        const form=new FormData(event.currentTarget);
        const password=String(form.get('password'));
        if(signup&&password!==form.get('confirmPassword')){setError('Your passwords do not match.');return;}
        setBusy(true);
        try{
          await authRequest(signup?'sign-up/email':'sign-in/email',{
            email:String(form.get('email')).trim().toLowerCase(),password,
            ...(signup?{name:String(form.get('name')).trim(),invitationCode:String(form.get('invitationCode')).trim()}:{}),
          });
          await onAuthenticated();
        }catch(problem){setError(problem instanceof Error?problem.message:'Unable to connect. Please try again.');}
        finally{setBusy(false);}
      }}>
        <fieldset disabled={busy}>
          {signup&&<label>Full name<input name="name" autoComplete="name" placeholder="Your full name" required maxLength={100}/></label>}
          <label>Email address<input type="email" name="email" autoComplete="email" placeholder="you@college.edu" required maxLength={254}/></label>
          <label>Password<div className="auth-password"><input type={showPassword?'text':'password'} name="password" autoComplete={signup?'new-password':'current-password'} placeholder={signup?'At least 12 characters':'Enter your password'} required minLength={signup?12:1} maxLength={128} aria-describedby={signup?'password-help':undefined}/><button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword(value=>!value)}>{showPassword?'Hide':'Show'}</button></div></label>
          {signup&&<><small id="password-help" className="auth-field-hint">Use at least 12 characters. A long, unique passphrase works well.</small><label>Confirm password<input name="confirmPassword" type={showPassword?'text':'password'} autoComplete="new-password" placeholder="Enter your password again" required maxLength={128}/></label><label>Invitation code <span className="auth-optional">(optional)</span><input name="invitationCode" autoComplete="off" placeholder="From your college administrator" maxLength={128}/></label><p className="auth-field-hint">An invitation connects your existing student or teacher records. Without one, you’ll start with a new student workspace.</p></>}
          {error&&<div className="auth-error" role="alert">{error}</div>}
          <button className="primary auth-submit" type="submit">{busy?'Please wait…':signup?'Create account':'Log in'}<span aria-hidden="true">→</span></button>
        </fieldset>
      </form>
      <p className="auth-switch">{signup?'Already have an account?':'New to Scholarly?'} <a href={signup?'#Login':'#Signup'} aria-disabled={busy} onClick={event=>{if(busy)event.preventDefault();}}>{signup?'Log in':'Create an account'}</a></p>
      <p className="auth-note">Your workspace is private to your account.</p>
    </div><small className="auth-copyright">scholarly. · A clearer way to move forward.</small></section>
  </main>;
}
