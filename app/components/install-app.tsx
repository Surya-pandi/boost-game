'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, ArrowDownToLine, X } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallApp() {
  const prompt = useRef<InstallPrompt | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [installed, setInstalled] = useState(false);
  const [pending, setPending] = useState(false);
  const [ios, setIos] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)');
    const update = () => setInstalled(standalone.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    update();
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    const available = (event: Event) => { event.preventDefault(); prompt.current = event as InstallPrompt; };
    const complete = () => { prompt.current = null; setInstalled(true); dialog.current?.close(); };
    window.addEventListener('beforeinstallprompt', available);
    window.addEventListener('appinstalled', complete);
    standalone.addEventListener('change', update);
    return () => {
      window.removeEventListener('beforeinstallprompt', available);
      window.removeEventListener('appinstalled', complete);
      standalone.removeEventListener('change', update);
    };
  }, []);

  async function install() {
    const event = prompt.current;
    if (!event) { dialog.current?.showModal(); return; }
    prompt.current = null;
    setPending(true);
    try {
      await event.prompt();
      await event.userChoice;
    } catch { dialog.current?.showModal(); }
    finally { setPending(false); }
  }

  if (installed) return null;
  return <div className="install-app">
    <motion.button type="button" className="install-button" onClick={install} disabled={pending} whileHover={reduce ? undefined : { y: -3 }} whileTap={reduce ? undefined : { scale: .97 }}>
      <span className="install-icon" aria-hidden="true"><ArrowDownToLine size={19}/></span>
      <span>{pending ? 'Opening installer…' : 'Install BOOST'}<small>Your game. One tap away.</small></span>
      <Download size={15} aria-hidden="true"/>
    </motion.button>
    <dialog ref={dialog} className="modal install-dialog" aria-labelledby="install-title" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="modal-content">
        <button className="modal-close" aria-label="Close install instructions" onClick={() => dialog.current?.close()}><X size={20}/></button>
        <div className="eyebrow">KEEP BOOST CLOSE</div>
        <h2 id="install-title">Add it to your apps.</h2>
        {ios ? <p>Open BOOST in Safari, tap Share, then choose Add to Home Screen and tap Add.</p> : <p>Open your browser menu and look for Install BOOST, Install app, or Add to Home Screen. On Safari for Mac, choose File → Add to Dock.</p>}
        <p className="install-note">If no install option appears, try Chrome or Edge, or keep playing in this browser. Multiplayer needs an internet connection.</p>
        <button className="button primary full" onClick={() => dialog.current?.close()}>Got it</button>
      </div>
    </dialog>
  </div>;
}
