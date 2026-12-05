import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as any).standalone === true;
}

export default function InstallButton() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(isStandalone);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setShowSteps(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (isStandalone()) setInstalled(true);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;

  const click = async () => {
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

  return (
    <>
      <button
        onClick={click}
        className="ms-auto flex items-center gap-1.5 bg-white/25 hover:bg-white/35 text-white text-xs font-bold px-3 py-2 rounded-xl transition shadow"
      >
        <Download size={14} />
        تثبيت
      </button>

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
