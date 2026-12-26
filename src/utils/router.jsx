import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const RouterContext = createContext({
  pathname: '/',
  navigate: () => {},
});

function normalizePath(path) {
  if (!path) return '/';
  const cleaned = path.split('#')[0].split('?')[0];
  if (!cleaned || cleaned === '/') return '/';
  return cleaned.startsWith('/') ? cleaned.replace(/\/+$/, '') || '/' : `/${cleaned.replace(/\/+$/, '')}`;
}

export function RouterProvider({ children }) {
  const [pathname, setPathname] = useState(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const handlePopState = () => {
      setPathname(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((to) => {
    const target = normalizePath(to);
    if (target !== normalizePath(window.location.pathname)) {
      window.history.pushState({}, '', target);
    }
    setPathname(target);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  return (
    <RouterContext.Provider value={{ pathname, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRouter() {
  return useContext(RouterContext);
}

export function Link({ to, onClick, className, children, ...rest }) {
  const { navigate } = useRouter();

  const handleClick = (e) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    e.preventDefault();
    onClick?.(e);
    navigate(to);
  };

  return (
    <a href={to} onClick={handleClick} className={className} {...rest}>
      {children}
    </a>
  );
}
