// « Le refuge » : jeu plein écran, ouvert à tous (pas de compte). Le jeu lui-même n'utilise pas React : voir interface.js.
import { useEffect, useRef } from 'react';
import { monter } from './interface.js';
import './refuge.css';

export default function Refuge({ aller }) {
  const boite = useRef(null);
  useEffect(() => {
    const page = document.documentElement, avant = page.style.overflow;
    page.style.overflow = 'hidden';
    const retirer = monter(boite.current, { quitter: () => aller('presentation') });
    return () => { page.style.overflow = avant; retirer(); };
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={boite} className="refuge" />;
}
