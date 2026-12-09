import { createContext, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const SITE = 'Mofe Omolade';

export function useDocumentTitle() {
  useEffect(() => {
    document.title = SITE;
  }, []);
}

export const TransitionContext = createContext(null);

export function useTransformNavigate() {
  const ctx = useContext(TransitionContext);
  const fallback = useNavigate();
  return ctx || fallback;
}
