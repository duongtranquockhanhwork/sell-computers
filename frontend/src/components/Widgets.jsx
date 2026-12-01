import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCart } from '../lib/cart';
import { useShopping } from '../lib/shopping';
import { plural, vnd } from '../lib/format';
import { AnimatedVnd } from '../lib/motion';

// Mini cart drawer
export function MiniCart() {
  const { miniCartOpen, setMiniCartOpen, quote, count } = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    setMiniCartOpen(false);
  }, [pathname, setMiniCartOpen]);
  if (!miniCartOpen) return null;
  const go = (to) => {
    setMiniCartOpen(false);
    navigate(to);
  };
  return (
    <>
      <div className="drawer-backdrop" onClick={() => setMiniCartOpen(false)} />
      <aside className="drawer" role="dialog" aria-label="Cart preview">
        <div className="d-flex align-items-center justify-content-between p-3 border-bottom">
          <h5 className="mb-0"><i className="bi bi-check-circle-fill text-success me-2" />Added to cart</h5>
          <button className="btn-close" onClick={() => setMiniCartOpen(false)} aria-label="Close" />
        </div>
        <div className="p-3 flex-grow-1 overflow-auto">
          {!quote && <div className="text-muted small">Updating...</div>}
          {quote?.lines.map((l) => (
            <div key={l.variantId} className="d-flex gap-2 mb-3">
              {l.image && <img src={l.image} alt="" className="rounded" width={64} height={48} style={{ objectFit: 'cover' }} />}
              <div className="small flex-grow-1 min-w-0">
                <div className="fw-semibold text-truncate">{l.productName}</div>
                <div className="text-muted">{l.variantName} × {l.quantity}</div>
              </div>
              <div className="small fw-semibold text-nowrap">{l.lineTotal ? vnd(l.lineTotal) : '-'}</div>
            </div>
          ))}
        </div>
        {quote && (
          <div className="p-3 border-top">
            <div className="d-flex justify-content-between mb-1"><span>{plural(count, 'item')} · Subtotal</span><b><AnimatedVnd value={quote.summary.subtotal} /></b></div>
            {quote.summary.shippingFee > 0 ? (
              <div className="small text-muted mb-3">Add {vnd(quote.freeShippingThreshold - quote.summary.subtotal)} more for free shipping</div>
            ) : <div className="small text-success mb-3"><i className="bi bi-truck me-1" />This order ships free</div>}
            <div className="d-grid gap-2">
              <button className="btn btn-primary" onClick={() => go('/checkout')}>Checkout</button>
              <button className="btn btn-outline-secondary" onClick={() => go('/cart')}>View cart</button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

// Bar listing the products selected for comparison.
export function CompareBar() {
  const { compare, removeCompare, clearCompare } = useShopping();
  const [items, setItems] = useState([]);
  const { pathname } = useLocation();
  useEffect(() => {
    if (!compare.length) return setItems([]);
    api.get(`/products/by-slugs?slugs=${compare.join(',')}`).then((r) => setItems(r.items)).catch(() => {});
  }, [compare]);
  if (!compare.length || pathname === '/compare' || pathname.startsWith('/admin')) return null;
  return (
    <div className="compare-bar shadow-lg">
      <div className="container d-flex align-items-center gap-2 flex-wrap py-2">
        <span className="fw-semibold small me-1"><i className="bi bi-arrow-left-right me-1" />Compare ({compare.length}/4)</span>
        {items.map((p) => (
          <span key={p.slug} className="compare-chip">
            <img src={p.image} alt="" />
            <span className="text-truncate">{p.name}</span>
            <button className="btn-close btn-close-sm" onClick={() => removeCompare(p.slug)} aria-label={`Remove ${p.name}`} />
          </span>
        ))}
        <div className="ms-auto d-flex gap-2">
          <button className="btn btn-sm btn-link text-white-50" onClick={clearCompare}>Clear</button>
          <Link to="/compare" className={`btn btn-sm btn-info ${compare.length < 2 ? 'disabled' : ''}`}>Compare now</Link>
        </div>
      </div>
    </div>
  );
}

// Shopping assistant chat
const WISHLIST_QUESTION = /wishs?-?list|yêu thích|yeu thich|danh sách mong|danh sach mong/i;

function ChatWidget({ onClose }) {
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Mình là trợ lý mua hàng của TechHaven. Cho mình biết bạn cần gì, ví dụ "laptop gaming dưới 30 triệu" hoặc "SSD 1TB giá rẻ".\nYou can also ask in English.', products: [] },
  ]);
  const { user } = useAuth();
  const { guestWish } = useShopping();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  const send = async (text) => {
    const message = (text ?? draft).trim();
    if (message.length < 2 || busy) return;
    setDraft('');
    const history = messages.slice(1).map((m) => ({ role: m.role, text: m.text, prices: (m.products || []).map((p) => Number(p.price)) }));
    setMessages((m) => [...m, { role: 'user', text: message }]);
    setBusy(true);
    try {
      // The wish list lives in the account (or the browser), not in the assistant service.
      if (WISHLIST_QUESTION.test(message)) {
        const r = user
          ? await api.get('/wishlist?limit=8')
          : guestWish.length ? await api.get(`/products/by-slugs?slugs=${guestWish.slice(0, 8).map((x) => x.slug).join(',')}`) : { items: [] };
        const total = user ? r.total : guestWish.length;
        const reply = total
          ? `Your wish list has ${total} product${total === 1 ? '' : 's'}${total > r.items.length ? ', here are the latest' : ''}:`
          : 'Your wish list is empty. Tap the heart on any product to save it here.';
        setMessages((m) => [...m, { role: 'assistant', text: reply, products: r.items }]);
        return;
      }
      const r = await api.post('/assistant/chat', { message, history });
      setMessages((m) => [...m, { role: 'assistant', text: r.reply, products: r.products, engine: r.engine }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', text: err.message, products: [] }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat-panel shadow-lg" role="dialog" aria-label="Shopping assistant">
      <div className="chat-head">
        <div><b>Shopping assistant</b><div className="small opacity-75">Suggests products from the TechHaven catalogue</div></div>
        <button className="btn-close btn-close-white" onClick={onClose} aria-label="Close chat" />
      </div>
      <div className="chat-body">
        {messages.map((m, i) => (
          <div key={i} className={`chat-msg ${m.role}`}>
            <div className="bubble">{m.text}</div>
            {m.products?.length > 0 && (
              <div className="chat-products">
                {m.products.map((p) => (
                  <Link key={p.id} to={`/products/${p.slug}`} className="chat-product" onClick={onClose}>
                    <img src={p.image} alt="" />
                    <span className="min-w-0"><span className="d-block text-truncate fw-semibold">{p.name}</span><span className="text-danger">{vnd(p.price)}</span></span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="chat-msg assistant"><div className="bubble"><span className="typing"><i /><i /><i /></span></div></div>}
        <div ref={end} />
      </div>
      <div className="chat-suggest">
        {['Laptop gaming dưới 30 triệu', 'Màn hình đồ họa', 'SSD 1TB giá rẻ', 'Phí giao hàng?'].map((q) => (
          <button key={q} className="btn btn-sm btn-outline-secondary" onClick={() => send(q)} disabled={busy}>{q}</button>
        ))}
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input className="form-control" placeholder="Ask about a product" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} aria-label="Message" />
        <button className="btn btn-primary" disabled={busy || draft.trim().length < 2} aria-label="Send"><i className="bi bi-send" /></button>
      </form>
    </div>
  );
}

// Assistant mascot: walks along the bottom edge and offers help now and then.
const MASCOT = 64;
const SPEED = 70; // px per second
const BUBBLE_KEY = 'techhaven.helpBubbles';
const MAX_BUBBLES = 3;

function bubbleCount() {
  try { return Number(sessionStorage.getItem(BUBBLE_KEY) || 0); } catch { return MAX_BUBBLES; }
}
function setBubbleCount(n) {
  try { sessionStorage.setItem(BUBBLE_KEY, String(n)); } catch { /* ignore */ }
}

function helpText(pathname) {
  if (pathname.startsWith('/products/')) return 'Questions about this product? Ask me about specs, variants or delivery.';
  if (pathname.startsWith('/cart')) return 'Not sure about your cart? I can suggest options in your budget.';
  return 'Tell me your budget and what you need, and I will find a match.';
}

function MascotSvg({ look }) {
  return (
    <svg viewBox="0 0 64 72" width={MASCOT} height={MASCOT * 1.125} aria-hidden="true" focusable="false">
      <line x1="32" y1="11" x2="32" y2="4" stroke="var(--ink)" strokeWidth="2.5" />
      <circle className="mascot-light" cx="32" cy="4" r="3.5" fill="var(--accent)" />
      <g className="mascot-legs" fill="var(--ink)">
        <rect className="leg-l" x="20" y="50" width="7" height="12" rx="2.5" />
        <rect className="leg-r" x="37" y="50" width="7" height="12" rx="2.5" />
      </g>
      <g fill="var(--ink)">
        {[20, 30, 40].map((y) => (
          <g key={y}>
            <rect x="4" y={y} width="7" height="4" rx="1" />
            <rect x="53" y={y} width="7" height="4" rx="1" />
          </g>
        ))}
        <rect x="10" y="10" width="44" height="42" rx="10" />
      </g>
      <rect x="16" y="17" width="32" height="22" rx="6" fill="#fff" />
      <g className="mascot-eyes">
        <circle cx={26 + look.x} cy={27 + look.y} r="3.6" fill="var(--ink)" />
        <circle cx={38 + look.x} cy={27 + look.y} r="3.6" fill="var(--ink)" />
      </g>
      <path d="M27 34 Q32 37.5 37 34" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function AssistantMascot({ open, onToggle }) {
  const { pathname } = useLocation();
  const reduced = useRef(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const holdStill = open || pathname.startsWith('/checkout');
  const maxX = () => Math.max(16, window.innerWidth - MASCOT - 84);
  const [x, setX] = useState(maxX);
  const [walk, setWalk] = useState({ on: false, seconds: 0, left: false });
  const [hover, setHover] = useState(false);
  const [bubble, setBubble] = useState(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const self = useRef(null);
  const xRef = useRef(x);
  xRef.current = x;

  // Wander: walk to a random spot, rest a few seconds, repeat.
  useEffect(() => {
    if (reduced.current) return undefined;
    let timer;
    const here = self.current ? self.current.getBoundingClientRect().left : xRef.current;
    if (holdStill) {
      // Go back to the corner next to the chat panel, then stand still.
      const home = maxX();
      const seconds = Math.abs(home - here) / (SPEED * 2);
      setWalk({ on: seconds > 0.1, seconds, left: home < here });
      setX(home);
      timer = setTimeout(() => setWalk((w) => ({ ...w, on: false })), seconds * 1000);
      return () => clearTimeout(timer);
    }
    if (hover || bubble) {
      // Stop where it is.
      setWalk((w) => ({ ...w, on: false, seconds: 0 }));
      setX(here);
      return undefined;
    }
    const step = () => {
      if (document.hidden) { timer = setTimeout(step, 3000); return; }
      const target = 16 + Math.random() * (maxX() - 16);
      const seconds = Math.abs(target - xRef.current) / SPEED;
      setWalk({ on: true, seconds, left: target < xRef.current });
      setX(target);
      timer = setTimeout(() => {
        setWalk((w) => ({ ...w, on: false }));
        timer = setTimeout(step, 3000 + Math.random() * 5000);
      }, seconds * 1000);
    };
    timer = setTimeout(step, 1500);
    return () => clearTimeout(timer);
  }, [holdStill, hover, bubble]); // eslint-disable-line react-hooks/exhaustive-deps

  // Offer help a few times per session, never during checkout or an open chat.
  useEffect(() => {
    if (holdStill || bubbleCount() >= MAX_BUBBLES) return undefined;
    const shown = bubbleCount();
    const show = setTimeout(() => {
      setBubble(helpText(pathname));
      setBubbleCount(shown + 1);
    }, shown === 0 ? 6000 : 45000);
    return () => clearTimeout(show);
  }, [pathname, holdStill]);

  useEffect(() => {
    if (!bubble) return undefined;
    const hide = setTimeout(() => setBubble(null), 12000);
    return () => clearTimeout(hide);
  }, [bubble]);

  useEffect(() => { if (open) setBubble(null); }, [open]);

  useEffect(() => {
    const keepInside = () => setX((v) => Math.min(v, maxX()));
    window.addEventListener('resize', keepInside);
    return () => window.removeEventListener('resize', keepInside);
  }, []);

  // The eyes follow the pointer.
  useEffect(() => {
    let frame = 0;
    const onMove = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = self.current?.getBoundingClientRect();
        if (!r) return;
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 3);
        const len = Math.hypot(dx, dy) || 1;
        setLook({ x: (dx / len) * 1.8 * (walk.left ? -1 : 1), y: (dy / len) * 1.5 });
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => { window.removeEventListener('mousemove', onMove); cancelAnimationFrame(frame); };
  }, [walk.left]);

  const dismiss = () => { setBubble(null); setBubbleCount(MAX_BUBBLES); };
  const onRight = x > window.innerWidth / 2;

  return (
    <div
      ref={self}
      className={`mascot ${walk.on ? 'walking' : ''} ${bubble ? 'talking' : ''}`}
      style={{ left: x, transitionDuration: `${walk.seconds}s` }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {bubble && !open && (
        <div className={`mascot-bubble ${onRight ? 'to-left' : ''}`} role="status">
          <button type="button" className="btn-close" onClick={dismiss} aria-label="Hide this message" />
          <b>Do you need help? I&apos;m always here for you.</b>
          <span>{bubble}</span>
          <button type="button" className="btn btn-sm btn-primary mt-2" onClick={() => { setBubble(null); onToggle(); }}>Chat with me</button>
        </div>
      )}
      <button
        type="button"
        className="mascot-body"
        onClick={() => { setBubble(null); onToggle(); }}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        aria-label="Open the shopping assistant"
        aria-expanded={open}
        title="Ask our shopping assistant"
      >
        <span className={`mascot-flip ${walk.left ? 'left' : ''}`}><MascotSvg look={look} /></span>
      </button>
    </div>
  );
}

// Floating buttons: assistant mascot, hotline and back to top.
export function FloatingWidgets() {
  const [chat, setChat] = useState(false);
  const [top, setTop] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    const onScroll = () => setTop(window.scrollY > 600);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (pathname.startsWith('/admin')) return null;
  return (
    <>
      {chat && <ChatWidget onClose={() => setChat(false)} />}
      <AssistantMascot open={chat} onToggle={() => setChat((c) => !c)} />
      <div className="floating-stack">
        {top && <button className="fab fab-light" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top"><i className="bi bi-arrow-up" /></button>}
        <a className="fab fab-green" href="tel:19000000" aria-label="Call hotline 1900 0000" title="Hotline 1900 0000"><i className="bi bi-telephone" /></a>
      </div>
    </>
  );
}

// Image lightbox
export function Lightbox({ images, index, onIndex, onClose, alt }) {
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onIndex((index + 1) % images.length);
      if (e.key === 'ArrowLeft') onIndex((index - 1 + images.length) % images.length);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [index, images.length, onIndex, onClose]);
  return (
    <div className="lightbox" role="dialog" aria-label="Image viewer" onClick={onClose}>
      <img src={images[index]} alt={alt} onClick={(e) => e.stopPropagation()} />
      {images.length > 1 && (
        <>
          <button className="gallery-nav prev" onClick={(e) => { e.stopPropagation(); onIndex((index - 1 + images.length) % images.length); }} aria-label="Previous image"><i className="bi bi-chevron-left" /></button>
          <button className="gallery-nav next" onClick={(e) => { e.stopPropagation(); onIndex((index + 1) % images.length); }} aria-label="Next image"><i className="bi bi-chevron-right" /></button>
        </>
      )}
      <span className="gallery-count">{index + 1} / {images.length}</span>
      <button className="btn-close btn-close-white lightbox-close" onClick={onClose} aria-label="Close" />
    </div>
  );
}
