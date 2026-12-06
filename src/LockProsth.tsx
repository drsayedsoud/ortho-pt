import { useState, type ReactNode, type CSSProperties } from 'react';

const KEY = 'ortho_pwd_hash';
const SESSION = 'ortho_unlocked';
const SALT = 'ortho-pt:';
const DEFAULT_PWD = '1153';

const APP_TITLE = 'عيادة التركيبات';
const APP_SUBTITLE = 'متابعة حالات التركيبات والمعامل';

async function hash(p: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SALT + p));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function currentHash() {
  return localStorage.getItem(KEY) || (await hash(DEFAULT_PWD));
}

const page: CSSProperties = {
  minHeight: '100vh', position: 'relative', overflow: 'hidden',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'linear-gradient(165deg,#052e26 0%,#0b4f45 45%,#0f766e 100%)',
  padding: 16, direction: 'rtl', fontFamily: 'inherit',
};
const glowA: CSSProperties = {
  position: 'absolute', width: 320, height: 320, borderRadius: '50%',
  top: -120, left: -90, background: 'radial-gradient(circle,rgba(16,185,129,.45),transparent 70%)',
};
const glowB: CSSProperties = {
  position: 'absolute', width: 280, height: 280, borderRadius: '50%',
  bottom: -110, right: -70, background: 'radial-gradient(circle,rgba(45,212,191,.35),transparent 70%)',
};
const card: CSSProperties = {
  position: 'relative', background: 'rgba(255,255,255,.98)', borderRadius: 26,
  padding: '30px 22px 22px', width: '100%', maxWidth: 330, textAlign: 'center',
  boxShadow: '0 26px 60px rgba(2,32,26,.45)', border: '1px solid rgba(255,255,255,.6)',
};
const logo: CSSProperties = {
  width: 74, height: 74, borderRadius: 20, display: 'block', margin: '0 auto 14px',
  boxShadow: '0 12px 26px rgba(6,78,59,.35)',
};
const title: CSSProperties = { margin: 0, fontSize: 21, fontWeight: 800, color: '#064e3b', letterSpacing: 0 };
const sub: CSSProperties = { margin: '5px 0 0', fontSize: 11.5, color: '#0f766e', opacity: .85 };
const divider: CSSProperties = {
  height: 1, margin: '18px 0 16px',
  background: 'linear-gradient(90deg,transparent,#a7f3d0,transparent)',
};
const label: CSSProperties = {
  display: 'block', fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 7, textAlign: 'right',
};
const input: CSSProperties = {
  width: '100%', padding: '13px 12px', fontSize: 22, fontWeight: 700, textAlign: 'center',
  letterSpacing: 10, color: '#064e3b', background: '#f6fdfa',
  border: '2px solid #d1fae5', borderRadius: 14, marginBottom: 12, boxSizing: 'border-box', outline: 'none',
};
const errText: CSSProperties = { color: '#dc2626', marginBottom: 10, fontSize: 13, fontWeight: 600 };
const btn: CSSProperties = {
  width: '100%', padding: 13, fontSize: 16, fontWeight: 800, color: '#fff',
  background: 'linear-gradient(90deg,#059669,#0f766e)', border: 0, borderRadius: 14,
  cursor: 'pointer', boxShadow: '0 10px 22px rgba(5,150,105,.35)',
};
const foot: CSSProperties = { margin: '16px 0 0', fontSize: 10, color: '#94a3b8' };

export default function LockProsth({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(SESSION) === '1');
  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);

  const login = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!pwd) return;
    setBusy(true);
    const ok = (await hash(pwd)) === (await currentHash());
    setBusy(false);
    if (ok) {
      sessionStorage.setItem(SESSION, '1');
      setUnlocked(true);
    } else {
      setErr(true);
      setPwd('');
    }
  };

  if (unlocked) return <>{children}</>;

  return (
    <div style={page}>
      <div style={glowA} />
      <div style={glowB} />
      <form style={card} onSubmit={login}>
        <img src="/prosth/icon-192.png" alt="" style={logo} />
        <h1 style={title}>{APP_TITLE}</h1>
        <p style={sub}>{APP_SUBTITLE}</p>
        <div style={divider} />
        <label style={label} htmlFor="prosth-pin">رقم الدخول</label>
        <input
          id="prosth-pin"
          style={input}
          type="password"
          inputMode="numeric"
          autoFocus
          placeholder="••••"
          value={pwd}
          onChange={e => { setPwd(e.target.value); setErr(false); }}
        />
        {err && <div style={errText}>الرقم غير صحيح، جرّب تاني</div>}
        <button style={btn} type="submit" disabled={busy || !pwd}>{busy ? '...' : 'دخول'}</button>
        <p style={foot}>التطبيق خاص بحالات التركيبات</p>
      </form>
    </div>
  );
}
