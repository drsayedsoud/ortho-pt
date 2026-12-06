import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = 'prosth_install_dismissed';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as any).standalone === true;
}

function dismissedRecently() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return !!t && Date.now() - t < WEEK_MS;
  } catch {
    return false;
  }
}

export default function InstallButton() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(isStandalone);
  const [showSteps, setShowSteps] = useState(false);
  const [showAsk, setShowAsk] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setShowSteps(false);
      setShowAsk(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (isStandalone()) setInstalled(true);
    else if (!dismissedRecently()) {
      const t = window.setTimeout(() => setShowAsk(true), 600);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener('beforeinstallprompt', onPrompt);
        window.removeEventListener('appinstalled', onInstalled);
      };
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
    setShowAsk(false);
  };

  const install = async () => {
    setShowAsk(false);
    if (deferred) {
      try {
        await deferred.prompt();
        const choice = await deferred.userChoice?.catch(() => null);
        if (choice?.outcome === 'accepted') setInstalled(true);
      } catch {
        setShowSteps(true);
      }
      setDeferred(null);
      return;
    }
    setShowSteps(true);
  };

  if (installed) return null;

  return (
    <>
      <button
        onClick={() => setShowAsk(true)}
        className="ms-auto flex items-center gap-1.5 bg-white/25 hover:bg-white/35 text-white text-xs font-bold px-3 py-2 rounded-xl transition shadow"
      >
        <Download size={14} />
        ثبت التطبيق
      </button>

      {showAsk && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-5" onClick={dismiss}>
          <div
            className="w-full max-w-xs bg-white rounded-3xl p-6 text-center shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <img src="/prosth/icon.svg" alt="" className="w-16 h-16 rounded-2xl mx-auto mb-4 shadow" />
            <h3 className="font-extrabold text-gray-800 text-base">تحب تثبت التطبيق؟</h3>
            <p className="text-[12px] text-gray-500 mt-1.5 leading-relaxed">
              هتلاقي أيقونة التركيبات على شاشة الموبايل وتفتح على طول من غير متصفح.
            </p>
            <button
              onClick={install}
              className="w-full mt-5 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-3 rounded-2xl shadow"
            >
              <Download size={16} />
              ثبت التطبيق
            </button>
            <button
              onClick={dismiss}
              className="w-full mt-2 text-gray-500 font-bold text-xs py-2.5 rounded-2xl hover:bg-gray-100"
            >
              مش دلوقتي
            </button>
          </div>
        </div>
      )}

      {showSteps && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center"
          onClick={() => setShowSteps(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-3xl p-5 pb-8 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-extrabold text-gray-800 text-sm">تثبيت التطبيق على الموبايل</h3>
              <button onClick={() => setShowSteps(false)} className="text-gray-400 p-1" title="إغلاق">
                <X size={18} />
              </button>
            </div>
            <ol className="text-[13px] text-gray-700 space-y-2 list-decimal pr-5 leading-relaxed">
              <li>افتح الصفحة من متصفح Chrome على الموبايل.</li>
              <li>دوس على النقط التلاتة فوق (⋮).</li>
              <li>اختار "إضافة إلى الشاشة الرئيسية" أو "تثبيت التطبيق".</li>
              <li>هتلاقي أيقونة التركيبات على شاشة الموبايل.</li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
