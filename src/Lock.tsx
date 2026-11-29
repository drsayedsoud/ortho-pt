import { useState, useEffect, type ReactNode } from 'react';

const KEY = 'ortho_pwd_hash';
const SESSION = 'ortho_unlocked';
const SALT = 'ortho-pt:';
const DEFAULT_PWD = '1153';

async function hash(p: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SALT + p));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function currentHash() {
  return localStorage.getItem(KEY) || (await hash(DEFAULT_PWD));
}

const box: React.CSSProperties = {
  minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'linear-gradient(135deg,#2563eb,#1e40af)', padding: 16, direction: 'rtl', fontFamily: 'inherit',
};
const card: React.CSSProperties = {
  background: '#fff', borderRadius: 20, padding: 24, width: '100%', maxWidth: 340,
  boxShadow: '0 10px 40px rgba(0,0,0,.3)', textAlign: 'center',
};
const input: React.CSSProperties = {
  width: '100%', padding: 12, fontSize: 22, textAlign: 'center', letterSpacing: 8,
  border: '2px solid #cbd5e1', borderRadius: 12, marginBottom: 10, boxSizing: 'border-box',
};
const btn: React.CSSProperties = {
  width: '100%', padding: 12, fontSize: 16, fontWeight: 700, color: '#fff',
  background: '#2563eb', border: 0, borderRadius: 12, cursor: 'pointer',
};

function ChangePassword({ onClose }: { onClose: () => void }) {
  const [oldP, setOldP] = useState('');
  const [newP, setNewP] = useState('');
  const [conf, setConf] = useState('');
  const [msg, setMsg] = useState('');
  const save = async () => {
    if ((await hash(oldP)) !== (await currentHash())) return setMsg('كلمة المرور الحالية غير صحيحة');
    if (newP.length < 4) return setMsg('كلمة المرور الجديدة لازم 4 أرقام أو أكتر');
    if (newP !== conf) return setMsg('التأكيد غير مطابق');
    localStorage.setItem(KEY, await hash(newP));
    setMsg('تم تغيير كلمة المرور ✓');
    setTimeout(onClose, 900);
  };
  return (
    <div style={{ ...box, position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,.85)' }}>
      <div style={card}>
        <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>تغيير كلمة المرور</h2>
        <input style={input} type="password" inputMode="numeric" placeholder="الحالية" value={oldP} onChange={e => setOldP(e.target.value)} />
        <input style={input} type="password" inputMode="numeric" placeholder="الجديدة" value={newP} onChange={e => setNewP(e.target.value)} />
        <input style={input} type="password" inputMode="numeric" placeholder="تأكيد الجديدة" value={conf} onChange={e => setConf(e.target.value)} />
        {msg && <div style={{ color: msg.includes('✓') ? '#16a34a' : '#dc2626', marginBottom: 10, fontSize: 14 }}>{msg}</div>}
        <button style={btn} onClick={save}>حفظ</button>
        <button style={{ ...btn, background: '#e2e8f0', color: '#334155', marginTop: 8 }} onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}

export default function Lock({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(SESSION) === '1');
  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState(false);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    const open = () => setChanging(true);
    window.addEventListener('ortho-change-password', open);
    return () => window.removeEventListener('ortho-change-password', open);
  }, []);

  const login = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((await hash(pwd)) === (await currentHash())) {
      sessionStorage.setItem(SESSION, '1');
      setUnlocked(true);
    } else {
      setErr(true);
      setPwd('');
    }
  };

  if (!unlocked) {
    return (
      <div style={box}>
        <form style={card} onSubmit={login}>
          <div style={{ fontSize: 40 }}>🔒</div>
          <h2 style={{ margin: '4px 0 14px', fontSize: 18 }}>عيادة التقويم</h2>
          <input style={input} type="password" inputMode="numeric" autoFocus placeholder="كلمة المرور"
            value={pwd} onChange={e => { setPwd(e.target.value); setErr(false); }} />
          {err && <div style={{ color: '#dc2626', marginBottom: 10, fontSize: 14 }}>كلمة المرور غير صحيحة</div>}
          <button style={btn} type="submit">دخول</button>
        </form>
      </div>
    );
  }
  return (<>{children}{changing && <ChangePassword onClose={() => setChanging(false)} />}</>);
}
