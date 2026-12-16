'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeftRight, Building2, FlaskConical, Gift, Home, LayoutDashboard, Menu, PieChart, Sparkles, Tag, TrendingUp, Wallet, X, Zap } from 'lucide-react';
// A line of its own rather than an edit of the one above: this change only adds to the file.
import { Plane } from 'lucide-react';
// TR1a, the same way: its own line, so the change only adds to the file.
import { Luggage } from 'lucide-react';
// PL1, the same way: its own line, so the change only adds to the file.
import { MapPin } from 'lucide-react';
import type { Me } from '@b8/contracts/auth';
import { mayInvite } from '@/lib/invitationLink';
import InviteControl from './InviteControl';

// The order is the owner's: Budget directly under Dashboard, Accounts directly under Budget, Net
// Worth directly above Properties.
const NAV = [
  { href: '/dashboard',    label: 'Dashboard',    icon: LayoutDashboard },
  { href: '/budget',       label: 'Budget',        icon: PieChart },
  { href: '/accounts',     label: 'Accounts',      icon: Building2 },
  { href: '/profit-loss',  label: 'Profit & Loss', icon: TrendingUp },
  // Receipts opens from the Transactions header rather than its own nav line, so it lights this one.
  { href: '/transactions', label: 'Transactions',  icon: ArrowLeftRight, also: ['/receipts'] },
  { href: '/net-worth',    label: 'Net Worth',     icon: Wallet },
  { href: '/properties',   label: 'Properties',    icon: Home },
  // P8-42a. Loyalty balances sit beside the household's other holdings but are never money in the
  // ledger's sense, so the page is its own entry rather than a section of Net Worth or Accounts.
  { href: '/travel',       label: 'Nights & Miles', icon: Plane },
  // P7-41b. A constant entry, the same for both people whether or not either has marked a gift: a
  // badge or a count here would tell the recipient a gift exists.
  { href: '/gifts',        label: 'Gifts',         icon: Gift },
  // TR1a. Planning trips against the Travel budget. Its own entry, not a tab of Nights & Miles: that
  // page is loyalty and stays as it is, and its order is pinned (/travel between Properties and Gifts).
  { href: '/trips',        label: 'Trips',         icon: Luggage },
  // PL1. Which household member has visited which country, US state and national park. Last, after
  // Trips: it shares no data with the pages above and the /travel position stays pinned.
  { href: '/places',       label: 'Places',        icon: MapPin },
];

// WHAT SHAPES THE LEDGER, not places you go to read it — so these sit under their own
// heading instead of among the pages above. Accounts left this list for the one above once its
// page became a place to read balances rather than only to set accounts up.
const CONFIGURATION = [
  { href: '/rules',        label: 'Rules',         icon: Zap },
  { href: '/categories',   label: 'Categories',    icon: Tag },
];

function NavItem({ href, label, icon: Icon, pathname, onNavigate, also = [] }: {
  href: string; label: string; icon: React.ElementType; pathname: string; onNavigate?: () => void;
  /** Pages reached from this one instead of from the nav, which keep it highlighted. */
  also?: string[];
}) {
  const matches = (h: string) => pathname === h || (h !== '/' && pathname.startsWith(h));
  const active = matches(href) || also.some(matches);
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      // `py-2.5` rather than `py-2`: with the icon this is a 40px row, which is close enough to the
      // 44px touch target iOS asks for. The desktop sidebar inherits the change and is no worse for
      // it — a pointer does not mind a taller row.
      // INK RE-DERIVED FOR THE CYAN GROUND, not carried over. `text-slate-400` scored 7.03:1 on the
      // old slate-900 and scores 2.11:1 on cyan-700 — it would have been illegible, and a colour
      // swap that keeps the foreground is how that happens quietly.
      //
      // The legible band here is narrow: at 14px the floor is 4.5:1, which admits white (5.36) down
      // to cyan-100 (4.79) and nothing dimmer. That is not enough range to say "active" with
      // lightness alone, so the state is carried by the WASH and the WEIGHT instead — which is the
      // stronger signal anyway, and the pattern this file already used for the active row.
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
        active
          ? 'bg-white/15 text-white font-medium'
          : 'text-cyan-100 hover:text-white hover:bg-white/10'
      }`}
    >
      <Icon size={16} className="shrink-0" />
      {label}
    </Link>
  );
}

/**
 * Who is signed in, from `GET /api/v1/auth/me` — P7-41a, now that there can be two people.
 *
 * NOTHING, NOT "OWNER", WHEN THE ANSWER IS MISSING. A failed request, a 401 on the login screen, or
 * a body that does not look like `Me` all render no line at all. Showing the owner's name for want
 * of an answer is the one wrong thing this can do: it tells the second user they are someone they
 * are not, or tells anybody that a session exists when it does not.
 *
 * Checked structurally rather than with `MeResponseSchema`, because this component ships on every
 * page and the schema would pull the validation library into the shell bundle for one string. The
 * TYPE is the contract's; only the runtime check is the cheap one.
 */
function useSignedInUser(active: boolean): Me | null {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    fetch('/api/v1/auth/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { success?: boolean; data?: Me } | null) => {
        if (cancelled) return;
        const data = body?.success === true ? body.data : undefined;
        setMe(data && typeof data.displayName === 'string' && data.displayName.length > 0 ? data : null);
      })
      .catch(() => { if (!cancelled) setMe(null); });
    return () => { cancelled = true; };
  }, [active]);
  // Stale state from a previous page is not shown on the login screen: `active` false means no line.
  return active ? me : null;
}

/** The "signed in as" line, at the foot of the sidebar and the drawer. Renders nothing without a user. */
function SignedInAs({ me }: { me: Me | null }) {
  if (!me) return null;
  return (
    // Solid cyan-100 on cyan-700, NOT the /80 this line first shipped with: at 12px the floor is
    // 4.5:1, solid cyan-100 clears it (4.79:1) and any alpha on it falls below. The file's own
    // palette rather than the app's slate, so the line reads as part of the nav and not as a stray
    // row from a page.
    <div className="px-5 py-4 border-t border-white/20 text-xs text-cyan-100">
      Signed in as <span className="font-medium text-white">{me.displayName}</span>
    </div>
  );
}

/**
 * The owner's invite control (P7-41a2), above the "signed in as" line in the sidebar and in the
 * drawer — one component, rendered in both, for `NavList`'s reason.
 *
 * Only when `me` says `isOwner` strictly `true` (`mayInvite`); a missing, failed or second-user `me`
 * renders nothing, exactly as `SignedInAs` does. KEYED BY PATHNAME so navigating away remounts it
 * and drops any code the panel was showing — the desktop sidebar otherwise survives every page
 * change, and "shown once" would quietly become "shown until you close the tab".
 */
function OwnerInvite({ me, pathname }: { me: Me | null; pathname: string }) {
  if (!mayInvite(me)) return null;
  return <InviteControl key={pathname} />;
}

/**
 * Everything below the wordmark, in ONE scroll area: the nav, then the invite control and the
 * "signed in as" line. Those two used to be pinned beneath a separately scrolling list, so on a
 * short window the menu slid under a footer that stayed put. The nav still grows (`flex-1`), so
 * when everything fits the footer sits at the bottom as before; when it does not, it scrolls with
 * the menu. `min-h-0` lets this column shrink inside the full-height flex parent at all.
 */
function NavBody({ me, pathname, onNavigate }: { me: Me | null; pathname: string; onNavigate?: () => void }) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
      <NavList pathname={pathname} onNavigate={onNavigate} />
      <OwnerInvite me={me} pathname={pathname} />
      <SignedInAs me={me} />
    </div>
  );
}

/** The nav itself, identical in the sidebar and in the drawer — one list, rendered twice. */
function NavList({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    // ONE LIST, INTELLIGENCE INCLUDED. That group used to sit in a footer pinned below the scroll
    // area; it now follows Configuration, so every group reads in one top-to-bottom order. The
    // scrolling itself is `NavBody`'s, so the footer below the list moves with it.
    <nav className="flex-1 px-3 pb-6 space-y-0.5">
      {NAV.map((item) => <NavItem key={item.href} {...item} pathname={pathname} onNavigate={onNavigate} />)}
      <div className="border-t border-white/20 mt-3 mb-3" />
      <p className="px-3 text-[10px] font-semibold uppercase tracking-widest text-cyan-100/70 mb-2">
        Configuration
      </p>
      {CONFIGURATION.map((item) => <NavItem key={item.href} {...item} pathname={pathname} onNavigate={onNavigate} />)}
      <div className="border-t border-white/20 mt-3 mb-3" />
      <p className="px-3 text-[10px] font-semibold uppercase tracking-widest text-cyan-100/70 mb-2">
        Intelligence
      </p>
      <NavItem href="/insights" label="Insights" icon={Sparkles} pathname={pathname} onNavigate={onNavigate} />
      {/* BELOW THE LINE WITH INSIGHTS, not up in the ledger's own list. The pages above are the
          app: an account, a budget, the transactions. This is a holding bay for a widget whose
          home is undecided, and putting it beside Balances would say it is a place you go for an
          answer. A route nothing links to is a route nobody visits, though — which is the only
          reason it is in the nav at all rather than being a URL to remember. */}
      <NavItem href="/sandbox" label="Sandbox" icon={FlaskConical} pathname={pathname} onNavigate={onNavigate} />
    </nav>
  );
}

/**
 * The nav: a fixed column on a desktop, a drawer behind a header button on a phone — §5 step 26b.
 *
 * ─── Why the sidebar could not simply stay ────────────────────────────────────────────────────
 *
 * 220px of a 390px screen is 56% of it. Nothing else on the page could be made to fit while this
 * was in the flow, which is why the shell is the first thing step 26b touches rather than the last.
 *
 * ONE NAV LIST, RENDERED TWICE. The drawer is not a second menu that has to be kept in step with
 * the first — `NAV` and `NavList` are shared, and a link added to the desktop sidebar appears in
 * the drawer without anybody remembering to add it. That is the same rule the rest of this repo
 * applies to figures, applied to navigation.
 */
export default function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Not asked on the login screen, where the answer is a 401 by construction. Re-asked when the
  // reader leaves it, because the layout — and this component — survive the navigation that
  // follows a sign-in.
  const me = useSignedInUser(pathname !== '/login');

  // NO EFFECT CLOSING THIS ON `pathname`. That was the first version and the lint rule was right to
  // refuse it: setting state synchronously in an effect cascades a render for something an event
  // handler already does. Every link in the drawer carries `onNavigate`, so it closes on the tap
  // that navigates rather than on the render that follows.

  // The page behind a full-screen drawer must not scroll under it — on iOS that is the difference
  // between a drawer and a drawer with the dashboard sliding around beneath it.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  return (
    <>
      {/* DESKTOP: unchanged, and deliberately so. `md:` up keeps the layout that works. */}
      <aside className="hidden md:flex w-[220px] shrink-0 bg-cyan-700 flex-col h-full">
        <div className="px-5 pt-7 pb-6">
          <div className="text-[#f0dfae] font-bold text-xl tracking-tight">B8</div>
          {/* cyan-100, NOT champagne: at 12px the mark colour is 4.05:1 and the floor is 4.5:1. */}
          <div className="text-cyan-100 text-xs mt-0.5 font-medium tracking-wider uppercase">Finance</div>
        </div>
        <NavBody me={me} pathname={pathname} />
      </aside>

      {/* MOBILE: a header bar that stays put, carrying the one control the page needs.
          `pt-[env(safe-area-inset-top)]` is what keeps it out from under the Dynamic Island — it
          reports a real number only because `viewport-fit=cover` is set in layout.tsx, and the two
          have to travel together or this is either zero or a gap on every device. */}
      <header className="md:hidden fixed top-0 inset-x-0 z-40 bg-cyan-700 pt-[env(safe-area-inset-top)]">
        {/* NAVIGATION LEFT, NOTIFICATIONS RIGHT — the owner's arrangement, and the conventional
            one: the menu is where you go, the bell is what wants you, and putting both in one
            corner made them compete for the same glance. The logo moves to sit beside the menu
            rather than leading the bar, because a wordmark between two controls reads as a third
            control. */}
        <div className="flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
              aria-expanded={open}
              className="p-2 -ml-2 text-cyan-100 hover:text-white"
            >
              <Menu size={22} />
            </button>
            <Link href="/dashboard" className="text-[#f0dfae] font-bold text-lg tracking-tight">
              B8<span className="text-cyan-100 font-medium text-xs ml-1.5 uppercase tracking-wider">Finance</span>
            </Link>
          </div>
          {/* WHERE THE WARNINGS GO ON A PHONE. The bell is rendered by whichever page HAS
              warnings — it needs their content, and the shell has no business fetching it — so
              this is an empty landing site rather than a component. `AlertBell` portals into it
              when it finds it and renders in place when it does not, which is what keeps a page
              without alerts from paying anything for this and keeps the layout free of a query
              that every route, including the login screen, would otherwise run.

              `-mr-2` cancels the button's own padding so the glyph lands the same 16px from the
              edge the bar is padded by — the trick the menu button uses on the other side. It
              collapses to nothing on a page with no warnings, because the slot is empty. */}
          <div id="alert-slot" className="flex items-center -mr-2" />
        </div>
      </header>

      {/* THE DRAWER COMES FROM THE SIDE ITS BUTTON IS ON. That is the rule; which side is the
          owner's call, and it has now been both. It slid from the left while the button sat on the
          right, which is the confusion that got it moved; it was packed to the end for as long as
          the button was there; and it is back at the start now that the button is.

          Worth keeping as a rule rather than a value, because the two are edited in different
          places — the button is in the header above, this is the overlay below — and nothing but
          a reader connects them. A panel that opens across the screen from the finger that
          summoned it makes the eye cross the whole width to find what it just opened. */}
      {open && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* The dimmed area closes it, which is the gesture people try first. */}
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-slate-950/60"
          />
          <div className="relative flex flex-col w-[270px] max-w-[80%] h-full bg-cyan-700 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-start justify-between px-5 pt-6 pb-5">
              <div>
                <div className="text-[#f0dfae] font-bold text-xl tracking-tight">B8</div>
                <div className="text-cyan-100 text-xs mt-0.5 font-medium tracking-wider uppercase">Finance</div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="p-2 -mr-2 -mt-1 text-cyan-100 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>
            <NavBody me={me} pathname={pathname} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}