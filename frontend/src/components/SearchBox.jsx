import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { vnd } from '../lib/format';

const RECENT_KEY = 'techhaven.recentSearches';
const POPULAR = ['RTX 4070', 'Gaming laptop', 'SSD 1TB', 'DDR5 32GB', '27 inch monitor', 'Ryzen 7'];

function readRecent() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').slice(0, 6); } catch { return []; }
}
function saveRecent(q) {
  const list = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  return list;
}

// Bold the parts of the name that match the typed words.
function Highlight({ text, query }) {
  const words = query.trim().split(/\s+/).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return text;
  const parts = text.split(new RegExp(`(${words.join('|')})`, 'gi'));
  return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

export default function SearchBox() {
  const navigate = useNavigate();
  const location = useLocation();
  const listId = useId();
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState(readRecent);
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const term = q.trim();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setQ(location.pathname === '/products' ? params.get('q') || '' : '');
    setOpen(false);
  }, [location]);

  useEffect(() => {
    setActive(-1);
    if (term.length < 2) { setData(null); setLoading(false); return undefined; }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/search/suggest?q=${encodeURIComponent(term)}`, { signal: ctrl.signal, credentials: 'include' })
        .then((r) => r.json())
        .then((r) => { setData(r); setLoading(false); })
        .catch((e) => { if (e.name !== 'AbortError') setLoading(false); });
    }, 180);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [term]);

  useEffect(() => {
    const close = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // "/" focuses the visible search box, as on many shopping sites.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      if (!inputRef.current || inputRef.current.offsetParent === null) return;
      e.preventDefault();
      inputRef.current.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Everything the keyboard can move through, in display order.
  const options = useMemo(() => {
    if (term.length < 2) {
      return [
        ...recent.map((r) => ({ kind: 'recent', label: r, go: () => search(r) })),
        ...POPULAR.map((p) => ({ kind: 'popular', label: p, go: () => search(p) })),
      ];
    }
    if (!data) return [];
    return [
      ...data.products.map((p) => ({ kind: 'product', item: p, go: () => openProduct(p) })),
      ...data.categories.map((c) => ({ kind: 'category', item: c, go: () => openCategory(c) })),
      ...(data.total > 0 ? [{ kind: 'all', go: () => search(term) }] : []),
    ];
  }, [term, data, recent]); // eslint-disable-line react-hooks/exhaustive-deps

  function search(text) {
    const value = text.trim();
    if (!value) return;
    setRecent(saveRecent(value));
    setOpen(false);
    inputRef.current?.blur();
    navigate(`/products?q=${encodeURIComponent(value)}`);
  }
  function openProduct(p) {
    if (term) setRecent(saveRecent(term));
    setOpen(false);
    navigate(`/products/${p.slug}`);
  }
  function openCategory(c) {
    setOpen(false);
    navigate(`/products?q=${encodeURIComponent(term)}&category=${c.slug}`);
  }
  const clearRecent = () => { try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ } setRecent([]); };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => (options.length ? (i + 1) % options.length : -1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (options.length ? (i <= 0 ? options.length - 1 : i - 1) : -1)); }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); setOpen(false); setActive(-1); } else inputRef.current?.blur(); }
    else if (e.key === 'Enter' && open && active >= 0 && options[active]) { e.preventDefault(); options[active].go(); }
  };

  const optId = (i) => `${listId}-opt-${i}`;
  const optProps = (i) => ({
    id: optId(i),
    role: 'option',
    'aria-selected': active === i,
    className: `suggest-item ${active === i ? 'active' : ''}`,
    onMouseEnter: () => setActive(i),
    onMouseDown: (e) => e.preventDefault(),
    onClick: () => options[i].go(),
  });

  const showPanel = open && (term.length >= 2 ? Boolean(data) || loading : options.length > 0);
  let index = -1;

  return (
    <form className="search-box position-relative flex-grow-1" onSubmit={(e) => { e.preventDefault(); search(q); }} ref={boxRef} role="search">
      <div className="input-group search-group">
        <span className="search-icon" aria-hidden="true">{loading ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-search" />}</span>
        <input
          ref={inputRef}
          className="form-control"
          type="text"
          inputMode="search"
          autoComplete="off"
          spellCheck="false"
          placeholder="Search laptops, GPUs, SSDs..."
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          aria-label="Search products"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? optId(active) : undefined}
          maxLength={100}
        />
        {q ? (
          <button type="button" className="search-clear" onClick={() => { setQ(''); inputRef.current?.focus(); }} aria-label="Clear search"><i className="bi bi-x-lg" /></button>
        ) : (
          <kbd className="search-kbd d-none d-lg-inline" aria-hidden="true">/</kbd>
        )}
        <button className="btn btn-primary" type="submit" aria-label="Search"><span className="d-none d-xl-inline">Search</span><i className="bi bi-arrow-right d-xl-none" /></button>
      </div>

      {showPanel && (
        <div className="suggest-panel" id={listId} role="listbox" aria-label="Search suggestions">
          {term.length < 2 && (
            <>
              {recent.length > 0 && (
                <div className="suggest-section">
                  <div className="suggest-head"><span>Recent searches</span><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={clearRecent}>Clear</button></div>
                  <div className="suggest-chips">
                    {recent.map((r) => { index += 1; return <div key={`r-${r}`} {...optProps(index)} className={`suggest-chip ${active === index ? 'active' : ''}`}><i className="bi bi-clock-history" />{r}</div>; })}
                  </div>
                </div>
              )}
              <div className="suggest-section">
                <div className="suggest-head"><span>Popular searches</span></div>
                <div className="suggest-chips">
                  {POPULAR.map((p) => { index += 1; return <div key={`p-${p}`} {...optProps(index)} className={`suggest-chip ${active === index ? 'active' : ''}`}><i className="bi bi-graph-up-arrow" />{p}</div>; })}
                </div>
              </div>
            </>
          )}

          {term.length >= 2 && !data && <div className="suggest-empty">Searching&hellip;</div>}
          {term.length >= 2 && data && (
            <>
              {data.products.length === 0 ? (
                <div className="suggest-empty">
                  No products match <b>&ldquo;{term}&rdquo;</b>. Try a brand, a model number or a category.
                </div>
              ) : (
                <div className="suggest-section">
                  <div className="suggest-head"><span>Products</span></div>
                  {data.products.map((p) => {
                    index += 1;
                    return (
                      <div key={p.id} {...optProps(index)}>
                        <img src={p.image} alt="" loading="lazy" />
                        <span className="suggest-text">
                          <span className="suggest-name"><Highlight text={p.name} query={term} /></span>
                          <span className="suggest-meta">{p.brand} · {p.category.name}{!p.inStock && <span className="text-danger"> · out of stock</span>}</span>
                        </span>
                        <span className="suggest-price">
                          {p.discountPercent > 0 && <span className="badge text-bg-danger">-{p.discountPercent}%</span>}
                          <b>{vnd(p.price)}</b>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              {data.categories.length > 0 && (
                <div className="suggest-section">
                  <div className="suggest-head"><span>In categories</span></div>
                  {data.categories.map((c) => {
                    index += 1;
                    return (
                      <div key={c.slug} {...optProps(index)}>
                        <i className="bi bi-folder2 suggest-cat-icon" />
                        <span className="suggest-text"><span className="suggest-name">&ldquo;{term}&rdquo; in {c.name}</span></span>
                        {c.count != null && <span className="suggest-count">{c.count}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
              {data.total > 0 && (() => {
                index += 1;
                return (
                  <div {...optProps(index)} className={`suggest-all ${active === index ? 'active' : ''}`}>
                    See all {data.total} result{data.total === 1 ? '' : 's'} for &ldquo;{term}&rdquo; <i className="bi bi-arrow-right" />
                  </div>
                );
              })()}
            </>
          )}
          <div className="suggest-foot d-none d-lg-flex" aria-hidden="true">
            <span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span>
          </div>
        </div>
      )}
    </form>
  );
}
