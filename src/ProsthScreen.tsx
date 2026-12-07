import { useEffect, useRef, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { normalizeArabic, parseProsthVoice, phoneLooksValid, WORK_TYPES } from './prosthParser';
import {
  CheckCircle2, ListTodo, MessageCircle, Mic, Phone, Plus, Search, Trash2, X,
} from 'lucide-react';
import InstallButton from './InstallButton';

interface ProsthCase {
  id: string;
  name: string;
  phone: string;
  workType: string;
  lab: string;
  createdAt: number;
  done: boolean;
  doneAt?: number | null;
}

const COLLECTION = 'prosthetics';

// Soft, elegant card colours - one per case, picked from the id so it never changes.
const PALETTE = [
  { bg: '#F7F4F0', border: '#B39B7D' },
  { bg: '#F1F4F8', border: '#7C93B0' },
  { bg: '#F5F2F7', border: '#9482AE' },
  { bg: '#F0F6F3', border: '#7BA894' },
  { bg: '#FAF3F0', border: '#C08C74' },
  { bg: '#F1F5F7', border: '#7BA0AC' },
  { bg: '#F8F2F4', border: '#B08898' },
  { bg: '#F3F4F8', border: '#8A8FA8' },
];

function paletteFor(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return PALETTE[Math.abs(h) % PALETTE.length];
}

function newId() {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  } catch { /* ignore */ }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatDate(ts: number) {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      timeZone: 'Africa/Cairo', day: 'numeric', month: 'numeric', year: 'numeric',
    }).format(new Date(ts));
  } catch {
    const d = new Date(ts);
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }
}

// رسالة جاهزة بتتبعت للمريض لما التركيبة تبقى موجودة في العيادة
// اسم المريض وسطر وجود التركيبة بخط عريض، وسطر البرنامج في الآخر بخط عادي صغير
function readyMessage(name: string) {
  const n = (name || '').trim();
  const head = n ? `*أهلاً وسهلاً أ. ${n}،*` : '*أهلاً وسهلاً،*';
  return `${head}\nمركز الحكمة لطب وجراحة الفم والأسنان (دكتور السيد أبو السعود)\n*نحيطكم علماً بأن تركيبة الأسنان موجودة، ويمكنكم الحضور غداً لاستلامها.*\n(يسعدنا زيارتكم دائماً)\nتم الإرسال آلياً من برنامج العيادة`;
}

function waLink(phone: string, name?: string) {
  let p = phone.replace(/[^\d]/g, '');
  if (p.startsWith('002')) p = '20' + p.slice(3);
  else if (p.startsWith('0')) p = '2' + p;
  else if (!p.startsWith('20')) p = '20' + p;
  const text = name === undefined ? '' : `?text=${encodeURIComponent(readyMessage(name))}`;
  return `https://wa.me/${p}${text}`;
}

const OVERDUE_MS = 5 * 24 * 60 * 60 * 1000;

export default function ProsthScreen({ onBack }: { onBack?: () => void }) {
  const [cases, setCases] = useState<ProsthCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [view, setView] = useState<'list' | 'search' | 'results'>('list');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [labQuery, setLabQuery] = useState('');
  const [results, setResults] = useState<ProsthCase[]>([]);
  const [queryLabel, setQueryLabel] = useState('');
  const [searchMsg, setSearchMsg] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [confirmDoneId, setConfirmDoneId] = useState<string | null>(null);
  const [undo, setUndo] = useState<ProsthCase | null>(null);

  // add form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [workType, setWorkType] = useState('');
  const [lab, setLab] = useState('');
  const [heard, setHeard] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const recRef = useRef<any>(null);
  const undoTimer = useRef<number | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, COLLECTION),
      snap => {
        const rows: ProsthCase[] = snap.docs.map(d => {
          const data: any = d.data();
          return {
            id: d.id,
            name: data.name || '',
            phone: data.phone || '',
            workType: data.workType || '',
            lab: data.lab || '',
            createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
            done: !!data.done,
            doneAt: data.doneAt ?? null,
          };
        });
        setCases(rows);
        setLoading(false);
      },
      err => {
        console.error('prosthetics listen error', err);
        setLoading(false);
      },
    );
    return () => unsub();
  }, []);

  useEffect(() => () => {
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    if (recRef.current) { try { recRef.current.stop(); } catch { /* ignore */ } }
  }, []);

  const active = cases.filter(c => !c.done).sort((a, b) => b.createdAt - a.createdAt);
  const finished = cases.filter(c => c.done).sort((a, b) => (b.doneAt || b.createdAt) - (a.doneAt || a.createdAt));
  const knownLabs = Array.from(new Set(cases.map(c => c.lab).filter(Boolean))).slice(0, 12);

  const resetForm = () => {
    setName(''); setPhone(''); setWorkType(''); setLab('');
    setHeard(''); setVoiceMsg('');
  };

  const startListening = async () => {
    setVoiceMsg('');
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setVoiceMsg('المتصفح ده ما بيدعمش الإدخال بالصوت. اكتب البيانات.');
      return;
    }
    try {
      // Prefer on-device recognition when the phone has the Arabic language pack.
      if (typeof SR.available === 'function') {
        const status = await SR.available({ langs: ['ar-EG'], processLocally: true });
        if (status === 'available' || status === 'downloading') {
          // handled below by setting processLocally on the instance
        } else if (status === 'downloadable' && typeof SR.install === 'function') {
          SR.install({ langs: ['ar-EG'], processLocally: true }).catch(() => {});
        }
        if (status === 'available' || status === 'downloading') {
          (SR as any)._onDeviceOk = true;
        }
      }
    } catch { /* not supported - use the normal path */ }

    const rec = new SR();
    rec.lang = 'ar-EG';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    try {
      if ((SR as any)._onDeviceOk) rec.processLocally = true;
    } catch { /* ignore */ }

    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setHeard(transcript);
      const parsed = parseProsthVoice(transcript);
      if (parsed.name) setName(parsed.name);
      if (parsed.phone) setPhone(parsed.phone);
      if (parsed.workType) setWorkType(parsed.workType);
      if (parsed.lab) setLab(parsed.lab);
      setVoiceMsg(
        parsed.missing.length
          ? `ما سمعتش: ${parsed.missing.join('، ')} — صحّحها فوق`
          : 'تمام، راجع البيانات واحفظ',
      );
      setListening(false);
    };
    rec.onerror = (e: any) => {
      setListening(false);
      const code = e?.error;
      setVoiceMsg(
        code === 'not-allowed'
          ? 'لازم تسمح للميكروفون من إعدادات المتصفح'
          : code === 'no-speech'
            ? 'ما سمعتش صوت، جرّب تاني'
            : 'حصلت مشكلة في الميكروفون، جرّب تاني أو اكتب',
      );
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setVoiceMsg('ما قدرتش أفتح الميكروفون');
    }
  };

  const save = async () => {
    if (!name.trim()) { setVoiceMsg('الاسم مطلوب'); return; }
    setSaving(true);
    const id = newId();
    try {
      await setDoc(doc(db, COLLECTION, id), {
        name: name.trim(),
        phone: phone.trim(),
        workType: workType.trim(),
        lab: lab.trim(),
        createdAt: Date.now(),
        done: false,
        doneAt: null,
      });
      setShowAdd(false);
      resetForm();
    } catch (e) {
      console.error(e);
      setVoiceMsg('ما قدرتش أحفظ. اتأكد من الإنترنت وجرّب تاني.');
    }
    setSaving(false);
  };

  const markDone = async (c: ProsthCase) => {
    setConfirmDoneId(null);
    try {
      await updateDoc(doc(db, COLLECTION, c.id), { done: true, doneAt: Date.now() });
      setUndo(c);
      if (undoTimer.current) window.clearTimeout(undoTimer.current);
      undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
    } catch (e) { console.error(e); }
  };

  const undoDone = async () => {
    if (!undo) return;
    try {
      await updateDoc(doc(db, COLLECTION, undo.id), { done: false, doneAt: null });
    } catch (e) { console.error(e); }
    setUndo(null);
  };

  const remove = async (id: string) => {
    setDeleteId(null);
    try { await deleteDoc(doc(db, COLLECTION, id)); } catch (e) { console.error(e); }
  };

  const runSearch = () => {
    const hasDates = !!fromDate || !!toDate;
    const labNorm = normalizeArabic(labQuery.trim());
    if (!hasDates && !labNorm) {
      setSearchMsg('اختار تاريخ أو اكتب اسم معمل الأول');
      return;
    }
    let from = fromDate ? new Date(fromDate + 'T00:00:00').getTime() : null;
    let to = toDate ? new Date(toDate + 'T23:59:59.999').getTime() : null;
    if (from !== null && to !== null && from > to) {
      const t = from; from = to; to = t;
    }
    const found = cases.filter(c => {
      if (from !== null && c.createdAt < from) return false;
      if (to !== null && c.createdAt > to) return false;
      if (labNorm && !normalizeArabic(c.lab).includes(labNorm)) return false;
      return true;
    });
    found.sort((a, b) => b.createdAt - a.createdAt);
    setResults(found);
    const parts: string[] = [];
    if (fromDate) parts.push('من ' + fromDate);
    if (toDate) parts.push('إلى ' + toDate);
    if (labQuery.trim()) parts.push('معمل: ' + labQuery.trim());
    setQueryLabel(parts.join(' · '));
    setSearchMsg('');
    setView('results');
  };

  const phoneWarning = phone.trim() && !phoneLooksValid(phone) ? 'الرقم مش 11 رقم — اتأكد منه' : '';

  const undoDoneFrom = async (c: ProsthCase) => {
    try { await updateDoc(doc(db, COLLECTION, c.id), { done: false, doneAt: null }); } catch (e) { console.error(e); }
  };

  return (
    <div className="min-h-screen pb-24 max-w-md mx-auto shadow-2xl relative bg-[#FBFBF9]">
      <header className="sticky top-0 z-10 bg-gradient-to-l from-teal-900 to-emerald-600 shadow-lg">
        <div className="flex items-center gap-2.5 px-4 pt-3 pb-2">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/20 shadow flex-shrink-0">
            <CheckCircle2 size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-white leading-tight tracking-wide">التركيبات</h1>
            <p className="text-[10px] text-white/70 leading-none">إدارة حالات التركيبات</p>
          </div>
          {!onBack && <InstallButton />}
          {onBack && (
            <button
              onClick={onBack}
              className="mr-auto flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
            >
              <ListTodo size={14} />
              العيادة
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
          <button
            onClick={() => { resetForm(); setShowAdd(true); }}
            className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
          >
            <Plus size={15} />
            إضافة حالة
          </button>
          <button
            onClick={() => { resetForm(); setShowAdd(true); setTimeout(startListening, 400); }}
            className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
          >
            <Mic size={15} />
            إضافة بالصوت
          </button>
          <button
            onClick={() => { setSearchMsg(''); setView('search'); }}
            className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
          >
            <Search size={15} />
            بحث
          </button>
        </div>

        <div className="px-4 pb-3">
          <div className="flex items-center gap-2 bg-white/15 rounded-xl px-3 py-2">
            <span className="text-white text-xs font-semibold">الإجمالي:</span>
            <span className="text-white font-extrabold text-sm">{cases.length}</span>
            <span className="text-white/50 text-xs">·</span>
            <span className="text-white text-xs font-semibold">نشط:</span>
            <span className="text-white font-extrabold text-sm">{active.length}</span>
            <span className="text-white/50 text-xs">·</span>
            <span className="text-white text-xs font-semibold">تم:</span>
            <span className="text-white font-extrabold text-sm">{finished.length}</span>
          </div>
        </div>
      </header>

      {view === 'search' && (
        <main className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-gray-800">بحث في حالات التركيبات</h2>
            <button onClick={() => setView('list')} className="text-gray-400 p-1"><X size={18} /></button>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
            <p className="text-[11px] font-bold text-gray-500">بالتاريخ (بترجع المنتهية واللي لسه)</p>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="block text-[11px] text-gray-400 mb-1">من</label>
                <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="w-full border-2 border-gray-200 rounded-xl px-2.5 py-2 text-xs focus:border-emerald-500 outline-none" />
              </div>
              <div className="flex-1">
                <label className="block text-[11px] text-gray-400 mb-1">إلى</label>
                <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="w-full border-2 border-gray-200 rounded-xl px-2.5 py-2 text-xs focus:border-emerald-500 outline-none" />
              </div>
            </div>

            <div className="pt-1">
              <p className="text-[11px] font-bold text-gray-500 mb-2">أو باسم المعمل</p>
              <input value={labQuery} onChange={e => setLabQuery(e.target.value)} list="search-labs" placeholder="معمل النور" className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-emerald-500 outline-none" />
              <datalist id="search-labs">
                {knownLabs.map(l => <option key={l} value={l} />)}
              </datalist>
            </div>

            {searchMsg && <p className="text-xs text-amber-600">{searchMsg}</p>}

            <div className="flex gap-2 pt-1">
              <button onClick={() => { setFromDate(''); setToDate(''); setLabQuery(''); setSearchMsg(''); }} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl p-3 font-bold text-sm">مسح</button>
              <button onClick={runSearch} className="flex-[2] flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl p-3 font-bold text-sm shadow-md">
                <Search size={16} />
                ابحث
              </button>
            </div>
          </div>
          <p className="text-[11px] text-gray-400 leading-relaxed text-center">اكتب تاريخ البداية والنهاية، أو اسم المعمل، أو الاتنين مع بعض.</p>
        </main>
      )}

      {view === 'results' && (
        <main className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <button onClick={() => setView('search')} className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
              <Search size={14} /> تعديل البحث
            </button>
            <button onClick={() => setView('list')} className="mr-auto text-gray-400 p-1"><X size={18} /></button>
          </div>
          <div className="bg-white rounded-xl px-3 py-2 shadow-sm">
            <p className="text-[11px] text-gray-500">{queryLabel || 'كل الحالات'}</p>
            <p className="text-xs font-extrabold text-gray-800 mt-0.5">النتائج: {results.length}</p>
          </div>

          {results.length === 0 && (
            <p className="text-center text-gray-400 text-sm py-10">مفيش حالات مطابقة للبحث</p>
          )}

          {results.map(c => {
            const p = paletteFor(c.id);
            const overdue = !c.done && Date.now() - c.createdAt > OVERDUE_MS;
            return (
              <div key={c.id} className={`rounded-2xl shadow-sm p-3.5 ${overdue ? 'prosth-overdue' : ''}`} style={{ background: p.bg, borderRight: `4px solid ${p.border}` }}>
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <p className={`font-bold text-[15px] truncate ${c.done ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{c.name}</p>
                    <p className={`text-xs mt-0.5 ${c.done ? 'text-gray-400 line-through' : 'text-gray-500'}`} dir="ltr" style={{ textAlign: 'right' }}>{c.phone || '—'}</p>
                  </div>
                  <div className="text-left">
                    <span className="text-[10px] text-gray-400 whitespace-nowrap block">{formatDate(c.createdAt)}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg inline-block mt-1 ${c.done ? 'bg-emerald-100 text-emerald-700' : 'bg-white/80 text-gray-600'}`}>
                      {c.done ? 'تم' : 'نشط'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {c.workType && <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-white/70 text-gray-700">{c.workType}</span>}
                  {c.lab && <span className="text-[11px] px-2 py-1 rounded-lg bg-white/70 text-gray-600">معمل: {c.lab}</span>}
                  {overdue && <span className="text-[10px] font-extrabold px-2 py-1 rounded-lg bg-red-100 text-red-700">اكتر من 5 ايام</span>}
                  <a href={waLink(c.phone, c.done ? undefined : c.name)} target="_blank" rel="noreferrer" className="mr-auto flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-green-600 text-white">
                    <MessageCircle size={12} /> واتساب
                  </a>
                  <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-blue-600 text-white">
                    <Phone size={12} /> اتصال
                  </a>
                </div>
              </div>
            );
          })}
        </main>
      )}

      {view === 'list' && (
      <main className="p-4 space-y-3">
        {loading && <p className="text-center text-gray-400 text-sm py-8">جاري التحميل…</p>}
        {!loading && cases.length === 0 && (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 size={30} />
            </div>
            <p className="text-gray-700 font-bold">مفيش حالات تركيبات لسه</p>
            <p className="text-gray-400 text-sm mt-1">اضغط "إضافة حالة" أو "إضافة بالصوت"</p>
          </div>
        )}

        {active.map(c => {
          const p = paletteFor(c.id);
          const overdue = Date.now() - c.createdAt > OVERDUE_MS;
          return (
            <div key={c.id} className={`rounded-2xl shadow-sm p-3.5 ${overdue ? 'prosth-overdue' : ''}`} style={{ background: p.bg, borderRight: `4px solid ${p.border}` }}>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-800 text-[15px] truncate">{c.name}</p>
                  <p className="text-gray-500 text-xs mt-0.5" dir="ltr" style={{ textAlign: 'right' }}>{c.phone || '—'}</p>
                </div>
                <span className="text-[10px] text-gray-400 whitespace-nowrap mt-1">{formatDate(c.createdAt)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {c.workType && (
                  <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-white/70 text-gray-700">{c.workType}</span>
                )}
                {c.lab && (
                  <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-white/70 text-gray-600">معمل: {c.lab}</span>
                )}
                {overdue && (
                  <span className="text-[10px] font-extrabold px-2 py-1 rounded-lg bg-red-100 text-red-700">اكتر من 5 ايام</span>
                )}
              </div>

              <div className="flex items-center gap-2 mt-3">
                <a
                  href={waLink(c.phone, c.name)}
                  target="_blank"
                  rel="noreferrer"
                  className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-2 rounded-xl text-white ${c.phone ? 'bg-green-600 hover:bg-green-700' : 'bg-gray-300 pointer-events-none'}`}
                >
                  <MessageCircle size={13} /> واتساب
                </a>
                <a
                  href={`tel:${c.phone}`}
                  className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-2 rounded-xl text-white ${c.phone ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gray-300 pointer-events-none'}`}
                >
                  <Phone size={13} /> اتصال
                </a>
                <button
                  onClick={() => setConfirmDoneId(c.id)}
                  className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 size={13} /> تم
                </button>
                <button
                  onClick={() => setDeleteId(c.id)}
                  className="mr-auto text-red-500 hover:text-red-700 p-2"
                  title="حذف"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          );
        })}

        {finished.length > 0 && (
          <div className="pt-2">
            <button
              onClick={() => setShowDone(v => !v)}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 transition"
            >
              <span className="text-xs font-bold text-gray-600">تم ({finished.length})</span>
              <span className="text-[11px] text-gray-400">{showDone ? 'إخفاء' : 'عرض'}</span>
            </button>

            {showDone && (
              <div className="space-y-2 mt-2">
                {finished.map(c => {
                  const p = paletteFor(c.id);
                  return (
                    <div key={c.id} className="rounded-2xl p-3 opacity-70" style={{ background: p.bg, borderRight: `4px solid ${p.border}` }}>
                      <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-gray-500 text-[14px] line-through truncate">{c.name}</p>
                          <p className="text-gray-400 text-xs mt-0.5 line-through" dir="ltr" style={{ textAlign: 'right' }}>{c.phone || '—'}</p>
                        </div>
                        <span className="text-[10px] text-gray-400 whitespace-nowrap mt-1">{formatDate(c.createdAt)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {c.workType && <span className="text-[11px] px-2 py-1 rounded-lg bg-white/70 text-gray-500 line-through">{c.workType}</span>}
                        {c.lab && <span className="text-[11px] px-2 py-1 rounded-lg bg-white/70 text-gray-500 line-through">معمل: {c.lab}</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <a href={waLink(c.phone)} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-gray-200 text-gray-500">
                          <MessageCircle size={12} /> واتساب
                        </a>
                        <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-gray-200 text-gray-500">
                          <Phone size={12} /> اتصال
                        </a>
                        <button onClick={() => undoDoneFrom(c)} className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-white text-emerald-700">
                          رجّع
                        </button>
                        <button onClick={() => setDeleteId(c.id)} className="mr-auto text-red-400 hover:text-red-600 p-1.5" title="حذف">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
      )}

      {/* Undo bar */}
      {undo && (
        <div className="fixed bottom-4 left-0 right-0 px-4 z-30">
          <div className="max-w-md mx-auto bg-gray-900 text-white rounded-xl px-4 py-3 flex items-center gap-3 shadow-2xl">
            <span className="text-xs">تم وسم "{undo.name}" كمنتهية</span>
            <button onClick={undoDone} className="mr-auto text-emerald-400 font-bold text-xs">رجّع</button>
            <button onClick={() => setUndo(null)} className="text-white/50"><X size={14} /></button>
          </div>
        </div>
      )}

      {/* Add sheet */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/60 z-40 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-extrabold text-gray-800">حالة تركيبات جديدة</h2>
              <button onClick={() => { setShowAdd(false); if (recRef.current) { try { recRef.current.stop(); } catch { /* ignore */ } } }} className="text-gray-400 p-1">
                <X size={18} />
              </button>
            </div>

            <button
              onClick={startListening}
              disabled={listening}
              className={`w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 font-bold text-sm text-white mb-2 ${listening ? 'bg-red-500 animate-pulse' : 'bg-emerald-600'}`}
            >
              <Mic size={18} />
              {listening ? 'بسمع… اتكلم' : 'اتكلم وأنا أملأ البيانات'}
            </button>
            <p className="text-[11px] text-gray-400 text-center mb-3 leading-relaxed">
              مثال: "اعمل كارت لمحمد علي تاج زيركونيا معمل النور رقم 01066415005"
            </p>

            {heard && (
              <div className="bg-gray-50 rounded-xl p-2.5 mb-3">
                <p className="text-[10px] text-gray-400 mb-1">اللي سمعته:</p>
                <p className="text-xs text-gray-700 leading-relaxed">{heard}</p>
              </div>
            )}
            {voiceMsg && (
              <p className={`text-xs mb-3 ${voiceMsg.startsWith('تمام') ? 'text-emerald-600' : 'text-amber-600'}`}>{voiceMsg}</p>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">الاسم</label>
                <input value={name} onChange={e => setName(e.target.value)} placeholder="محمد أحمد" className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-emerald-500 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">رقم الهاتف</label>
                <input value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" placeholder="01012345678" dir="ltr" className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-emerald-500 outline-none" />
                {phoneWarning && <p className="text-[11px] text-amber-600 mt-1">{phoneWarning}</p>}
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">نوع التركيبة</label>
                <input value={workType} onChange={e => setWorkType(e.target.value)} list="prosth-types" placeholder="تاج / كوبري / طقم…" className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-emerald-500 outline-none" />
                <datalist id="prosth-types">
                  {WORK_TYPES.map(t => <option key={t} value={t} />)}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">المعمل</label>
                <input value={lab} onChange={e => setLab(e.target.value)} list="prosth-labs" placeholder="معمل النور" className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-emerald-500 outline-none" />
                <datalist id="prosth-labs">
                  {knownLabs.map(l => <option key={l} value={l} />)}
                </datalist>
              </div>
            </div>

            <div className="flex gap-3 mt-5">
              <button onClick={() => { setShowAdd(false); resetForm(); }} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl p-3 font-bold text-sm">إلغاء</button>
              <button onClick={save} disabled={saving} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl p-3 font-bold text-sm shadow-md disabled:opacity-60">
                {saving ? 'جاري الحفظ…' : 'حفظ الحالة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Done confirmation */}
      {confirmDoneId && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-2xl">
            <div className="p-6 text-center space-y-4">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 size={28} />
              </div>
              <h2 className="text-lg font-bold text-gray-800">خلصت الحالة؟</h2>
              <p className="text-gray-500 text-sm">هتنزل تحت في قائمة "تم" وتقدر ترجّعها في أي وقت.</p>
              <div className="flex gap-3">
                <button onClick={() => setConfirmDoneId(null)} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl p-2.5 font-bold text-sm">إلغاء</button>
                <button
                  onClick={() => { const c = cases.find(x => x.id === confirmDoneId); if (c) markDone(c); }}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl p-2.5 font-bold text-sm shadow-md"
                >
                  تم
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteId && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-2xl">
            <div className="p-6 text-center space-y-4">
              <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={28} />
              </div>
              <h2 className="text-lg font-bold text-gray-800">تأكيد الحذف</h2>
              <p className="text-gray-500 text-sm">هتتشال خالص ومش هتقدر ترجعها.</p>
              <div className="flex gap-3">
                <button onClick={() => setDeleteId(null)} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl p-2.5 font-bold text-sm">إلغاء</button>
                <button onClick={() => remove(deleteId)} className="flex-1 bg-red-600 hover:bg-red-700 text-white rounded-xl p-2.5 font-bold text-sm shadow-md">حذف</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

}
