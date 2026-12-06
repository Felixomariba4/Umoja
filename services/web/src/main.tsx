import React, { FormEvent, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CAMPAIGN_CATEGORIES, CATEGORY_GROUPS, CategoryLocale, getCategoryInfo, getCategoryLabel } from "../../../src/domain/categories.js";
import { UMOJA_RULES_VERSION, UMOJA_RULE_SECTIONS } from "../../../src/domain/rules.js";
import "./style.css";

type PaymentGateway = "intasend" | "paypal" | "paystack";
type CurrencyCode = "KES" | "USD";
type PayoutChannel = "mpesa" | "bank" | "card_subaccount" | "intasend_wallet" | "paypal_email";
type PayoutMethodPreference = {
  provider?: PaymentGateway;
  channel: PayoutChannel;
  accountLabel?: string;
  settlementCurrency: CurrencyCode;
  subaccountCode?: string;
  businessName?: string;
  settlementBank?: string;
  intasendWalletId?: string;
  paypalEmail?: string;
  verificationStatus?: "pending_api_check" | "verified" | "failed";
  updatedAt: string;
};
type ProviderInfo = {
  configured: boolean;
  mode: string;
  currency: CurrencyCode;
  label: string;
};
type ProviderStatusMap = Record<PaymentGateway, ProviderInfo>;
type User = {
  id: string; name: string; email: string; phone?: string; gender?: string;
  roles: string[]; emailVerified: boolean; phoneVerified: boolean;
  acceptedRulesVersion?: string; acceptedRulesAt?: string;
  defaultAnonymous?: boolean; payoutMethod?: PayoutMethodPreference;
};
type PledgeEntry = { id: string; displayName: string; amountMinor: number; note: string; createdAt: string };
type Campaign = {
  id: string; canManage?: boolean; title: string; description: string; category: string; customCategory?: string; targetMinor: number;
  currency: "KES"; startsOn: string; endsOn: string; eventDate?: string; eventLocation?: string; coverImage?: string;
  recipientType: string; recipientName: string; access: "public" | "unlisted"; status: string;
  raisedMinor: number; raisedUsdMinor?: number; contributionCount: number; pledgedMinor: number; pledgeCount: number;
  updates: { id: string; message: string; createdAt: string }[];
  photos: { id: string; url: string; caption: string }[];
  comments: { id: string; displayName: string; message: string; createdAt: string }[];
};
type Screen = "dashboard" | "payouts" | "settings" | "account" | "support" | "login" | "signup" | "create" | "campaign";
function screenFromPath(path: string): Screen {
  if (path === "/payouts") return "payouts";
  if (path === "/settings") return "settings";
  if (path === "/account") return "account";
  if (path === "/support" || path === "/about" || path === "/rules") return "support";
  if (path === "/login" || path === "/signin") return "login";
  if (path === "/signup" || path === "/register") return "signup";
  if (path === "/create") return "create";
  return "dashboard";
}
const filterCategories = ["All", ...CAMPAIGN_CATEGORIES] as const;
const copy = {
  en: {
    explore: "Explore", dashboard: "Dashboard", payouts: "Payouts", settings: "Settings", myAccount: "My account", supportHelp: "Support / Help",
    start: "Start a fundraiser", signIn: "Sign in",
    eyebrow: "COMMUNITY, CLOSER", hero: "Big moments are better, together.", intro: "Create a celebration fundraiser and bring the people who care together — one contribution, one kind word, one shared moment at a time.",
    discover: "Find a fundraiser", trust: "A more human way to show up for each other", active: "Community fundraisers",
    noCampaigns: "Your community stories will live here.", noCampaignsSub: "Be the first to start a fundraiser and bring people together.",
    create: "Create your fundraiser", raised: "raised", goal: "goal", supporters: "supporters", daysLeft: "days left",
    loading: "Loading community fundraisers…", empty: "No fundraisers in this category yet.", donor: "Support this fundraiser",
    story: "The story", updates: "Updates", photos: "Photos", messages: "Messages", give: "Contribute", pledge: "Make a pledge",
    donate: "Continue to secure checkout", pledgeSubmit: "Record my pledge", guest: "Continue as guest", anonymous: "Show my gift anonymously",
    name: "Your name", email: "Email address", amount: "Contribution (KES)", message: "Leave a message", signOut: "Sign out",
    loginTitle: "Welcome back", registerTitle: "Create your account", password: "Password (12+ characters)", emailPlaceholder: "you@example.com",
    register: "Create account", login: "Sign in", createTitle: "Start something meaningful", target: "Fundraising goal (KES)", endDate: "Fundraiser end date",
    eventDate: "Celebration date", location: "Location (optional)", category: "Cause or celebration", selectCategory: "Choose a cause or celebration",
    customCategoryLabel: "Custom cause or celebration name", customCategoryPlaceholder: "e.g. Borehole project or family thanksgiving",
    title: "Fundraiser title", description: "Tell the story",
    recipient: "Who will receive the support? (kept private)", cover: "Cover image URL (optional)", visibility: "Who can find this fundraiser?",
    privateBeneficiary: "Verified community cause", privateAccountNote: "Private account · Personal details hidden",
    umojaRules: "Umoja Rules", rulesTitle: "Umoja community & payment rules",
    rulesIntro: "To protect Kenyan celebrations, comply with Paystack Kenya rules, and keep personal data private, every organizer and member agrees to the rules below.",
    agreeRulesLabel: "I have read and agree to the Umoja Rules (Kenyan celebrations, Paystack terms, and zero personal data exposure).",
    agreeRulesError: "Please read and agree to the Umoja Rules before creating your account.",
    menuOpen: "Open navigation menu", menuClose: "Close navigation menu", home: "Home", aboutContact: "Support / Help",
    backToDashboard: "Back to dashboard",
    public: "Public — listed for everyone", unlisted: "Unlisted — only people with the link", saveDraft: "Save fundraiser",
    draftNotice: "Your draft is saved. Email and phone verification are required before publishing.",
    report: "Report fundraiser", reportReason: "Tell us why you are reporting this fundraiser", sendReport: "Send report",
    back: "Back to explore", copyLink: "Copy link", copied: "Link copied", noUpdates: "Updates from the organizer will appear here.",
    photoUrl: "Or add a photo by URL", uploadPhoto: "Upload from your device", photoUploadHelp: "JPEG, PNG, or WebP · up to 5 MB · local preview only",
    choosePhoto: "Choose an image", uploadPhotoAction: "Upload photo", photoUploaded: "Photo uploaded.", photoTooLarge: "Choose an image that is 5 MB or smaller.",
    photoTypeInvalid: "Choose a JPEG, PNG, or WebP image.",
    amountOnly: "This is a non-payment pledge. It does not count towards money raised.", liveOff: "Secure giving is not available yet. We’re confirming payment and organizer payout eligibility before accepting money.",
    latest: "Latest from the community", learn: "Every contribution matters", createSuccess: "Fundraiser saved as a draft.",
  },
  sw: {
    explore: "Gundua", dashboard: "Dashibodi", payouts: "Malipo", settings: "Mipangilio", myAccount: "Akaunti yangu", supportHelp: "Msaada",
    start: "Anzisha mchango", signIn: "Ingia",
    eyebrow: "JAMII, PAMOJA", hero: "Nyakati muhimu ni bora tukiwa pamoja.", intro: "Anzisha mchango wa sherehe na uwalete pamoja watu wanaojali — mchango mmoja, neno la faraja, na wakati mmoja wa pamoja.",
    discover: "Tafuta mchango", trust: "Njia ya kibinadamu zaidi ya kusaidiana", active: "Michango ya jamii",
    noCampaigns: "Hadithi za jamii yako zitaonekana hapa.", noCampaignsSub: "Anzisha mchango wa kwanza na uwaunganishe watu.",
    create: "Anzisha mchango wako", raised: "imekusanywa", goal: "lengo", supporters: "wachangiaji", daysLeft: "siku zimesalia",
    loading: "Inapakia michango ya jamii…", empty: "Hakuna michango katika kundi hili bado.", donor: "Changia",
    story: "Hadithi", updates: "Taarifa", photos: "Picha", messages: "Ujumbe", give: "Changia", pledge: "Ahidi kuchangia",
    donate: "Endelea kwa malipo salama", pledgeSubmit: "Rekodi ahadi yangu", guest: "Endelea kama mgeni", anonymous: "Ficha jina langu",
    name: "Jina lako", email: "Barua pepe", amount: "Mchango (KES)", message: "Acha ujumbe", signOut: "Toka",
    loginTitle: "Karibu tena", registerTitle: "Fungua akaunti", password: "Nenosiri (herufi 12+)", emailPlaceholder: "wewe@example.com",
    register: "Fungua akaunti", login: "Ingia", createTitle: "Anzisha jambo lenye maana", target: "Lengo la mchango (KES)", endDate: "Tarehe ya mwisho",
    eventDate: "Tarehe ya sherehe", location: "Mahali (si lazima)", category: "Sababu au sherehe", selectCategory: "Chagua sababu au sherehe",
    customCategoryLabel: "Jina la sababu au sherehe", customCategoryPlaceholder: "mf. Mradi wa maji au shukrani ya familia",
    title: "Jina la mchango", description: "Eleza hadithi",
    recipient: "Nani atapokea msaada? (huhifadhiwa kwa siri)", cover: "Kiungo cha picha (si lazima)", visibility: "Nani anaweza kupata mchango huu?",
    privateBeneficiary: "Sababu ya jamii iliyothibitishwa", privateAccountNote: "Akaunti ya faragha · Maelezo binafsi yamefichwa",
    umojaRules: "Kanuni za Umoja", rulesTitle: "Kanuni za jamii na malipo ya Umoja",
    rulesIntro: "Kulinda sherehe za Kenya, kufuata masharti ya Paystack Kenya, na kuweka data za kibinafsi kwa siri, kila mwanachama anakubali kanuni zifuatazo.",
    agreeRulesLabel: "Nimesoma na nakubali Kanuni za Umoja (sherehe za Kenya, masharti ya Paystack, na ulinzi wa faragha).",
    agreeRulesError: "Tafadhali soma na ukubali Kanuni za Umoja kabla ya kufungua akaunti.",
    menuOpen: "Fungua menyu", menuClose: "Funga menyu", home: "Nyumbani", aboutContact: "Msaada",
    backToDashboard: "Rudi dashibodini",
    public: "Wazi — kila mtu anaweza kuona", unlisted: "Kiungo pekee — wasio na kiungo hawawezi kuona", saveDraft: "Hifadhi rasimu",
    draftNotice: "Rasimu imehifadhiwa. Thibitisha barua pepe na simu kabla ya kuchapisha.",
    report: "Ripoti mchango", reportReason: "Eleza sababu ya kuripoti", sendReport: "Tuma ripoti",
    back: "Rudi kutafuta", copyLink: "Nakili kiungo", copied: "Kiungo kimenakiliwa", noUpdates: "Taarifa za mwandalizi zitaonekana hapa.",
    photoUrl: "Au ongeza picha kwa kiungo", uploadPhoto: "Pakia kutoka kwenye kifaa chako", photoUploadHelp: "JPEG, PNG au WebP · hadi MB 5 · hakikisho la ndani pekee",
    choosePhoto: "Chagua picha", uploadPhotoAction: "Pakia picha", photoUploaded: "Picha imepakiwa.", photoTooLarge: "Chagua picha yenye ukubwa usiozidi MB 5.",
    photoTypeInvalid: "Chagua picha ya JPEG, PNG au WebP.",
    amountOnly: "Hii ni ahadi tu, si malipo. Haihesabiwi kwenye jumla iliyokusanywa.", liveOff: "Malipo salama hayapatikani bado. Tunathibitisha ustahiki wa malipo na akaunti za waandalizi.",
    latest: "Habari za hivi karibuni", learn: "Kila mchango una maana", createSuccess: "Rasimu imehifadhiwa.",
  },
};
type Locale = CategoryLocale;
const money = (minor: number, currency: CurrencyCode = "KES") => new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-KE", {
  style: "currency",
  currency,
  maximumFractionDigits: currency === "USD" ? 2 : 0,
}).format(currency === "USD" ? minor / 100 : Math.floor(minor / 100));
const dateLabel = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });

async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(url, { credentials: "include", ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? "Could not complete the request.");
  return body as T;
}
function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const t = copy[locale];
  const [user, setUser] = useState<User | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selected, setSelected] = useState<Campaign | null>(null);
  const [filter, setFilter] = useState("All");
  const [screen, setScreen] = useState<Screen>(() => screenFromPath(window.location.pathname));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [authError, setAuthError] = useState("");
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [devOtpPreview, setDevOtpPreview] = useState("");
  const [devPhoneOtpPreview, setDevPhoneOtpPreview] = useState("");
  const [defaultAnonymousPref, setDefaultAnonymousPref] = useState(true);
  const [createCategory, setCreateCategory] = useState("");
  const [createCustomCategory, setCreateCustomCategory] = useState("");
  const [providers, setProviders] = useState<ProviderStatusMap | null>(null);
  const [requirePhoneVerification, setRequirePhoneVerification] = useState(true);

  const closeMenu = () => {
    const drawer = document.getElementById("umoja-side-drawer");
    if (drawer && document.activeElement instanceof HTMLElement && drawer.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    setMenuOpen(false);
  };

  const refresh = async () => {
    try {
      const [{ campaigns: all }, authMe, providerRes] = await Promise.all([
        api<{ campaigns: Campaign[] }>("/api/campaigns"),
        api<{ user: User | null; requirePhoneVerification?: boolean }>("/api/auth/me"),
        api<{ providers: ProviderStatusMap }>("/api/payments/providers").catch(() => ({ providers: null })),
      ]);
      setCampaigns(all);
      setUser(authMe.user);
      if (authMe.requirePhoneVerification !== undefined) setRequirePhoneVerification(authMe.requirePhoneVerification);
      if (providerRes.providers) setProviders(providerRes.providers);
      if (authMe.user?.defaultAnonymous !== undefined) setDefaultAnonymousPref(authMe.user.defaultAnonymous);
    } catch (e) { setError(e instanceof Error ? e.message : "API is unavailable."); }
  };
  useEffect(() => {
    void refresh();
    const path = window.location.pathname;
    if (path.startsWith("/campaign/")) {
      const id = decodeURIComponent(path.slice("/campaign/".length));
      const params = new URLSearchParams(window.location.search);
      const loadDetail = () => api<{ campaign: Campaign }>(`/api/campaigns/${encodeURIComponent(id)}`)
        .then((res) => setSelected(res.campaign))
        .catch((e) => setError(e.message));
      const paypalToken = params.get("token");
      if (params.get("paypal_return") === "1" && paypalToken) {
        api<{ ok: boolean }>("/api/payments/paypal/capture", { method: "POST", body: JSON.stringify({ orderId: paypalToken }) })
          .then(() => setNotice("PayPal USD contribution confirmed. Asante!"))
          .catch((e) => setError(e instanceof Error ? e.message : "Could not capture PayPal order."))
          .finally(() => {
            window.history.replaceState({}, "", path);
            void loadDetail();
          });
      } else {
        if (params.get("paypal_cancelled") === "1") {
          setNotice("PayPal checkout was cancelled.");
          window.history.replaceState({}, "", path);
        } else if (params.get("payment") === "intasend") {
          setNotice("Returned from IntaSend checkout. Confirmed contributions update automatically via webhook.");
          window.history.replaceState({}, "", path);
        }
        void loadDetail();
      }
      setScreen("campaign");
    }
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js");
  }, []);
  const navigate = (to: string) => {
    window.history.pushState({}, "", to);
    const path = new URL(to, window.location.origin).pathname;
    setScreen(screenFromPath(path));
    closeMenu();
    setSelected(null); setNotice(""); setError(""); setAuthError("");
    if (path === "/" || path === "/dashboard") void refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname;
      setMenuOpen(false);
      if (path.startsWith("/campaign/")) {
        setScreen("campaign");
        api<{ campaign: Campaign }>(`/api/campaigns/${encodeURIComponent(path.slice("/campaign/".length))}`).then((r) => setSelected(r.campaign)).catch((e) => setError(e.message));
      } else setScreen(screenFromPath(path));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
  const openCampaign = async (id: string) => {
    try {
      const { campaign } = await api<{ campaign: Campaign }>(`/api/campaigns/${encodeURIComponent(id)}`);
      setSelected(campaign); setScreen("campaign"); window.history.pushState({}, "", `/campaign/${encodeURIComponent(id)}`); window.scrollTo(0, 0);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open fundraiser."); }
  };
  const visibleCampaigns = useMemo(() => campaigns.filter((c) => filter === "All" || c.category === filter), [campaigns, filter]);
  const alertMessage = (message: string, isError = false) => { setNotice(isError ? "" : message); setError(isError ? message : ""); };

  const submitAuth = async (event: FormEvent<HTMLFormElement>, mode: "login" | "signup") => {
    event.preventDefault(); setError(""); setNotice(""); setAuthError("");
    const fd = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(fd.entries());
    if (mode === "signup") {
      const nameVal = String(payload.name ?? "").trim();
      const emailVal = String(payload.email ?? "").trim();
      const passVal = String(payload.password ?? "");
      if (nameVal.length < 2) {
        setAuthError("Please enter your full name (at least 2 characters).");
        return;
      }
      if (!emailVal || !emailVal.includes("@")) {
        setAuthError("Please enter a valid email address.");
        return;
      }
      if (passVal.length < 12) {
        setAuthError("Password must be at least 12 characters long.");
        return;
      }
      if (!acceptedRules) {
        setAuthError(t.agreeRulesError);
        setError(t.agreeRulesError);
        return;
      }
      payload.acceptRules = acceptedRules;
    }
    setBusy(true);
    for (const key of ["phone", "gender"]) if (!payload[key]) delete payload[key];
    try {
      const path = mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const response = await api<{
        user: User;
        requirePhoneVerification?: boolean;
        verification?: string;
        otp?: { sent: boolean; mode: string; devCode?: string };
        phoneOtp?: { sent: boolean; mode: string; devCode?: string; error?: string };
      }>(path, { method: "POST", body: JSON.stringify(payload) });
      setUser(response.user);
      if (response.requirePhoneVerification !== undefined) setRequirePhoneVerification(response.requirePhoneVerification);
      if (response.user.defaultAnonymous !== undefined) setDefaultAnonymousPref(response.user.defaultAnonymous);
      setAcceptedRules(false);
      setDevOtpPreview(response.otp?.devCode ?? "");
      setDevPhoneOtpPreview(response.phoneOtp?.devCode ?? "");
      const needsVerify = !response.user.emailVerified || ((response.requirePhoneVerification ?? requirePhoneVerification) && !response.user.phoneVerified);
      navigate(mode === "signup" && needsVerify ? "/account" : "/");
      alertMessage(response.verification || "You are signed in.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Sign-in failed.";
      setAuthError(msg);
      setError(msg);
    } finally {
      setBusy(false);
    }
  };
  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setNotice("");
    const fd = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(fd.entries());
    if (!payload.category) {
      setError(t.selectCategory);
      return;
    }
    setBusy(true);
    payload.targetMinor = Math.round(Number(payload.targetMinor) * 100);
    payload.access = fd.get("access") === "public" ? "public" : "unlisted";
    payload.recipientType = "beneficiary";
    payload.startsOn = new Date().toISOString().slice(0, 10);
    if (payload.category !== "Other") delete payload.customCategory;
    for (const key of ["eventDate", "coverImage", "eventLocation", "customCategory"]) if (!payload[key]) delete payload[key];
    try {
      const response = await api<{ campaign: Campaign; message: string }>("/api/campaigns", { method: "POST", body: JSON.stringify(payload) });
      setCreateCategory(""); setCreateCustomCategory("");
      alertMessage(response.message); setScreen("dashboard"); window.history.pushState({}, "", "/");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save your fundraiser."); }
    finally { setBusy(false); }
  };
  const logout = async () => { await api("/api/auth/logout", { method: "POST" }).catch(() => undefined); setUser(null); setDevOtpPreview(""); setDevPhoneOtpPreview(""); void refresh(); };

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }} aria-label="Umoja home"><span className="brand-mark">u</span><span>Umo<em>ja</em></span></a>
      <div className="top-actions">
        {user ? <button className="avatar-button" onClick={() => navigate("/account")} aria-label={t.myAccount}>{user.name.slice(0, 1).toUpperCase()}</button> : <button className="signin-link" onClick={() => navigate("/login")}>{t.signIn}</button>}
        <button className="button button-dark header-cta" onClick={() => navigate(user ? "/create" : "/signup")}>{t.start}<span aria-hidden="true">↗</span></button>
      </div>
    </header>
    <button
      type="button"
      className="left-menu-fab"
      onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
      aria-label={menuOpen ? t.menuClose : t.menuOpen}
      aria-expanded={menuOpen}
      aria-controls="umoja-side-drawer"
    >
      <span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span>
    </button>
    {menuOpen && <div className="side-drawer-backdrop" onClick={closeMenu} aria-hidden="true" />}
    <aside id="umoja-side-drawer" className={`side-drawer ${menuOpen ? "open" : ""}`} aria-label="Site navigation menu" aria-hidden={!menuOpen}>
      <div className="side-drawer-head">
        <span className="brand"><span className="brand-mark">u</span><span>umoja</span></span>
        <button type="button" className="side-drawer-close" onClick={closeMenu} aria-label={t.menuClose}>×</button>
      </div>
      <nav className="side-drawer-nav" aria-label="Main menu">
        <button className={`side-drawer-link ${screen === "dashboard" ? "active" : ""}`} onClick={() => navigate("/")}>{t.dashboard}</button>
        <button className={`side-drawer-link ${screen === "payouts" ? "active" : ""}`} onClick={() => navigate("/payouts")}>{t.payouts}</button>
        <button className={`side-drawer-link ${screen === "settings" ? "active" : ""}`} onClick={() => navigate("/settings")}>{t.settings}</button>
        <button className={`side-drawer-link ${screen === "account" ? "active" : ""}`} onClick={() => navigate("/account")}>{t.myAccount}</button>
        <button className={`side-drawer-link ${screen === "support" ? "active" : ""}`} onClick={() => navigate("/support")}>{t.supportHelp}</button>
      </nav>
    </aside>
    {(notice || error) && <div className={`flash ${error ? "flash-error" : ""}`} role="status">{error || notice}<button onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss">×</button></div>}

    {screen === "dashboard" && <main className="content-page">
      <div className="page-heading vow-hero-band">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot"></span>UMOJA · WHERE CELEBRATIONS CONNECT</div>
          <h1>{t.dashboard} <em>&amp; Celebrations.</em></h1>
          <p className="muted">{user ? `Karibu, ${user.name}. Manage your fundraisers and explore community stories across Kenya.` : "Receive love and support from family, friends and community across Kenya — every celebration in one dignified space."}</p>
        </div>
        <div className="heading-actions">
          <button className="button button-green" onClick={() => navigate(user ? "/create" : "/signup")}>{t.start}<span>↗</span></button>
        </div>
      </div>
      {user ? (
        <Dashboard user={user} locale={locale} t={t} onCreate={() => navigate("/create")} onOpen={openCampaign} onVerifyOtp={() => navigate("/account")} onNotice={alertMessage} />
      ) : (
        <div className="verification-callout dashboard-guest-callout">
          <span className="callout-symbol">✳</span>
          <p>Sign in or create an account to launch and manage your own celebration or harambee fundraiser.</p>
          <div className="guest-cta-actions">
            <button className="button button-outline" onClick={() => navigate("/login")}>{t.login}</button>
            <button className="button button-green" onClick={() => navigate("/signup")}>{t.register}</button>
          </div>
        </div>
      )}
      <section className="celebration-showcase" aria-labelledby="celebrations-heading">
        <div className="section-top">
          <div>
            <div className="eyebrow">ALL CELEBRATIONS WELCOME</div>
            <h2 id="celebrations-heading">Every moment <em>that matters.</em></h2>
          </div>
        </div>
        <div className="celebration-gallery">
          {CAMPAIGN_CATEGORIES.map((category) => {
            const info = getCategoryInfo(category, locale);
            const label = getCategoryLabel(category, locale);
            return (
              <button
                type="button"
                key={category}
                className={`celebration-photo-card ${filter === category ? "selected" : ""}`}
                onClick={() => {
                  setFilter(category);
                  document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <img src={info.image} alt={label} loading="lazy" />
                <span className="celebration-photo-scrim" aria-hidden="true" />
                <span className="celebration-photo-meta">
                  <b>{label}</b>
                  <small>{info.description}</small>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="discover-section unified-discover" id="discover">
        <div className="section-top">
          <div><div className="eyebrow"><span className="eyebrow-dot"></span>LIVE &amp; UPCOMING</div><h2>Celebrations Unfolding <em>Now.</em></h2></div>
        </div>
        <div className="filter-row" role="group" aria-label="Filter by cause or celebration">{filterCategories.map((category) => {
          const info = getCategoryInfo(category, locale);
          return (
            <button key={category} className={`filter-chip ${filter === category ? "selected" : ""}`} title={info.description} onClick={() => setFilter(category)}>
              <img className="filter-chip-img" src={info.image} alt="" />
              <span>{getCategoryLabel(category, locale)}</span>
            </button>
          );
        })}</div>
        <div className="filter-info-strip">
          <img className="category-thumb" src={getCategoryInfo(filter, locale).image} alt="" />
          <div style={{ flex: 1 }}><b>{getCategoryLabel(filter, locale)}</b><small>{getCategoryInfo(filter, locale).description}</small></div>
          {filter !== "All" && (
            <button
              type="button"
              className="button button-outline"
              onClick={() => {
                setCreateCategory(filter);
                if (filter !== "Other") setCreateCustomCategory("");
                navigate(user ? "/create" : "/signup");
              }}
            >
              Start {getCategoryLabel(filter, locale)} ↗
            </button>
          )}
        </div>
        {campaigns.length === 0 ? <div className="empty-community"><div className="empty-symbol">✳</div><div><h3>{t.noCampaigns}</h3><p>{t.noCampaignsSub}</p><button className="button button-green" onClick={() => navigate(user ? "/create" : "/signup")}>{t.start}<span>↗</span></button></div><div className="empty-side">YOUR<br />COMMUNITY<br />STARTS HERE</div></div> :
          <div className="campaign-grid">{visibleCampaigns.map((campaign, index) => <CampaignCard key={campaign.id} campaign={campaign} index={index} locale={locale} t={t} onOpen={() => void openCampaign(campaign.id)} />)}
            {visibleCampaigns.length === 0 && <div className="empty-filter">{t.empty}</div>}</div>}
      </section>
    </main>}

    {screen === "login" && <main className="form-page">
      <div className="form-aside">
        <div className="eyebrow">A COMMUNITY IS WAITING</div>
        <h1>{t.loginTitle}<em>.</em></h1>
        <p>Sign in privately to manage your celebrations and harambees.</p>
        <div className="aside-scribble">pamoja<br /><span>together</span></div>
      </div>
      <form className="panel-form" onSubmit={(e) => void submitAuth(e, "login")}>
        <h2>{t.loginTitle}</h2>
        <p className="muted">Your account stays private. Personal details are never visible publicly.</p>
        <label>{t.email}<input name="email" type="email" placeholder={t.emailPlaceholder} required autoComplete="email" /></label>
        <label>{t.password}<input name="password" type="password" required minLength={1} autoComplete="current-password" /></label>
        {authError && <div className="form-inline-error" role="alert">{authError}</div>}
        <button className="button button-green full-width" disabled={busy}>{busy ? "Signing in…" : t.login}<span>↗</span></button>
        <p className="form-switch">New to Umoja? <button type="button" onClick={() => navigate("/signup")}>{t.register}</button></p>
        <p className="privacy-note">Personal emails, phone numbers, and identities are never exposed on public Umoja pages.</p>
      </form>
    </main>}

    {screen === "signup" && <main className="form-page">
      <div className="form-aside">
        <div className="eyebrow">A COMMUNITY IS WAITING</div>
        <h1>{t.registerTitle}<em>.</em></h1>
        <p>Join Umoja under clear Kenyan celebration, Paystack compliance, and personal privacy rules.</p>
        <div className="aside-scribble">pamoja<br /><span>together</span></div>
      </div>
      <form className="panel-form signup-form" noValidate onSubmit={(e) => void submitAuth(e, "signup")}>
        <h2>{t.registerTitle}</h2>
        <p className="muted">Your account is private. Your personal data stays hidden from public views.</p>
        <label>{t.name}<input name="name" required minLength={2} maxLength={100} autoComplete="name" /></label>
        <label>{t.email}<input name="email" type="email" placeholder={t.emailPlaceholder} required autoComplete="email" /></label>
        <label>Phone number (for SMS verification · optional)<input name="phone" type="tel" autoComplete="tel" placeholder="0712 345 678 or +254712345678" /></label>
        <label>Gender (optional)<select name="gender" defaultValue=""><option value="">Prefer not to say</option><option value="woman">Woman</option><option value="man">Man</option><option value="non_binary">Non-binary</option><option value="self_described">Self-described</option></select></label>
        <label>{t.password}<input name="password" type="password" required minLength={12} autoComplete="new-password" /></label>
        <div className="rules-embed-label"><span>{t.umojaRules}</span><small>v{UMOJA_RULES_VERSION}</small></div>
        <div className="rules-scroll-box" tabIndex={0} aria-label={t.rulesTitle}>
          <RulesAgreementList locale={locale} />
        </div>
        <label className="checkbox-line rules-accept-line">
          <input type="checkbox" checked={acceptedRules} onChange={(e) => { setAcceptedRules(e.target.checked); if (e.target.checked) setAuthError(""); }} />
          <span>{t.agreeRulesLabel}</span>
        </label>
        {authError && <div className="form-inline-error" role="alert">{authError}</div>}
        <button type="submit" className="button button-green full-width" disabled={busy}>{busy ? "Creating account…" : t.register}<span>↗</span></button>
        <p className="form-switch">Already have an account? <button type="button" onClick={() => navigate("/login")}>{t.login}</button></p>
        <p className="privacy-note">We never ask for identity document images on Umoja, and no personal data is visible publicly.</p>
      </form>
    </main>}

    {screen === "payouts" && <PayoutsPage user={user} locale={locale} providers={providers} t={t} onNavigate={navigate} onUserUpdated={setUser} onNotice={alertMessage} />}

    {screen === "settings" && <SettingsPage user={user} locale={locale} defaultAnonymous={defaultAnonymousPref} t={t} onLocaleChange={setLocale} onDefaultAnonymousChange={(val) => {
      setDefaultAnonymousPref(val);
      if (user) void api<{ user: User }>("/api/account", { method: "PATCH", body: JSON.stringify({ defaultAnonymous: val }) }).then((r) => setUser(r.user)).catch((e) => alertMessage(e.message, true));
    }} onNotice={alertMessage} />}

    {screen === "account" && <MyAccountPage user={user} requirePhoneVerification={requirePhoneVerification} devOtpPreview={devOtpPreview} onDevOtpPreview={setDevOtpPreview} devPhoneOtpPreview={devPhoneOtpPreview} onDevPhoneOtpPreview={setDevPhoneOtpPreview} t={t} onNavigate={navigate} onUserUpdated={setUser} onLogout={logout} onNotice={alertMessage} />}

    {screen === "create" && <main className="content-page narrow-page"><button className="back-link" onClick={() => navigate("/")}>← {t.dashboard}</button><div className="eyebrow">A GOOD THING STARTS HERE</div><h1>{t.createTitle}<span className="heading-period">.</span></h1><p className="muted">Share your occasion, set a clear goal, and invite your people in.</p>
      {!user ? <div className="verification-callout"><b>Sign in first</b><p>Create an organizer account and agree to Umoja rules to save your fundraiser.</p><button className="button button-green" onClick={() => navigate("/signup")}>{t.register}<span>↗</span></button></div> :
        <form className="create-form" onSubmit={(e) => void submitCreate(e)}>
          <div className="form-section-label"><span>01</span> YOUR STORY</div>
          <label>{t.title}<input name="title" required minLength={5} maxLength={120} placeholder="e.g. Celebrating Amina & Brian" /></label>
          <CategorySelectFields locale={locale} t={t} category={createCategory} customCategory={createCustomCategory} onCategoryChange={setCreateCategory} onCustomCategoryChange={setCreateCustomCategory} />
          <label>{t.target}<div className="input-prefix"><span>KES</span><input name="targetMinor" type="number" min="1" step="1" required placeholder="250,000" /></div></label>
          <label>{t.description}<textarea name="description" required minLength={20} maxLength={5000} rows={5} placeholder="Tell people who this is for and why this moment matters…" /></label>
          <div className="form-section-label"><span>02</span> THE DETAILS</div>
          <div className="field-pair"><label>{t.eventDate}<input name="eventDate" type="date" /></label><label>{t.endDate}<input name="endsOn" type="date" min={new Date().toISOString().slice(0, 10)} required /></label></div>
          <label>{t.location}<input name="eventLocation" maxLength={200} placeholder="Town, county" /></label>
          <label>{t.cover}<input name="coverImage" type="url" placeholder="https://…" /></label>
          <label>{t.recipient}<input name="recipientName" required minLength={2} maxLength={120} placeholder="Person, family or group" /></label>
          <div className="form-section-label"><span>03</span> SHARE WITH YOUR COMMUNITY</div>
          <fieldset><legend>{t.visibility}</legend><label className="radio-line"><input type="radio" name="access" value="public" defaultChecked />{t.public}</label><label className="radio-line"><input type="radio" name="access" value="unlisted" />{t.unlisted}</label></fieldset>
          <div className="verification-callout"><span className="callout-symbol">i</span><p>{requirePhoneVerification ? "Campaigns are saved as drafts. Verify both your email and phone number in My account before publishing." : "Campaigns are saved as drafts. Verify your email address in My account before publishing."}</p></div>
          <button className="button button-green full-width" disabled={busy}>{busy ? "Saving…" : t.saveDraft}<span>↗</span></button>
        </form>}
    </main>}

    {screen === "support" && <main className="content-page about-page">
      <div className="eyebrow">WE'RE HERE TO HELP</div>
      <h1>{t.supportHelp}<span className="heading-period">.</span></h1>
      <p className="about-intro">Umoja brings people together around Kenyan celebrations and harambees while keeping personal data private and preparing Paystack Kenya–compliant payouts.</p>
      <section className="about-contact" aria-labelledby="contact-heading">
        <div><div className="eyebrow">DIRECT SUPPORT</div><h2 id="contact-heading">Get in touch</h2><p className="muted">Have a question, payout inquiry, or moderation concern? Reach our team by email or WhatsApp.</p></div>
        <div className="contact-options">
          <a className="contact-option" href="mailto:omariba336@gmail.com"><span aria-hidden="true">✉</span><span><small>Email us</small><b>omariba336@gmail.com</b></span><span aria-hidden="true">↗</span></a>
          <a className="contact-option" href="https://wa.me/254142286012" target="_blank" rel="noreferrer"><span aria-hidden="true">◉</span><span><small>WhatsApp us</small><b>0142286012</b></span><span aria-hidden="true">↗</span></a>
        </div>
      </section>
      <section className="faq-section">
        <div className="eyebrow">HOW UMOJA WORKS</div>
        <h2>Frequently asked questions</h2>
        <div className="faq-list">
          <article className="faq-item"><h3>How do pledges differ from paid contributions?</h3><p>Pledges are non-payment commitments tracked separately for the organizer. Only verified Paystack checkout payments count toward money raised.</p></article>
          <article className="faq-item"><h3>When will Paystack Kenya live payments open?</h3><p>Live checkout and payouts remain gated until Paystack Kenya/KES merchant onboarding and direct-to-organizer payout eligibility are verified. Umoja never holds or pools campaign funds.</p></article>
          <article className="faq-item"><h3>Who can see my personal account details?</h3><p>Only you, inside your signed-in My account screen. Public campaign pages and APIs hide organizer IDs, emails, phone numbers, and beneficiary personal names.</p></article>
        </div>
      </section>
      <section className="rules-card">
        <div className="eyebrow">UMOJA RULES · v{UMOJA_RULES_VERSION}</div>
        <h2>{t.rulesTitle}</h2>
        <RulesAgreementList locale={locale} />
      </section>
    </main>}

    {screen === "campaign" && selected && <CampaignDetail campaign={selected} viewer={user} providers={providers} defaultAnonymous={defaultAnonymousPref} locale={locale} t={t} onBack={() => navigate("/")} onRefresh={() => void api<{ campaign: Campaign }>(`/api/campaigns/${selected.id}`).then((r) => setSelected(r.campaign)).catch(() => undefined)} onNotice={alertMessage} />}
    <footer><a className="brand footer-brand" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }}><span className="brand-mark">u</span><span>umoja</span></a><span>Rooted in community. Made for everyone.</span><div><button className="footer-link" onClick={() => navigate("/support")}>{t.supportHelp}</button><span>© Umoja 2026</span></div></footer>
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <button onClick={() => navigate("/")} className={screen === "dashboard" ? "mobile-active" : ""}><span aria-hidden="true">⌂</span>{t.dashboard}</button>
      <button onClick={() => navigate("/payouts")} className={screen === "payouts" ? "mobile-active" : ""}><span aria-hidden="true">⌁</span>{t.payouts}</button>
      <button onClick={() => navigate("/account")} className={screen === "account" || screen === "login" || screen === "signup" ? "mobile-active" : ""}><span aria-hidden="true">◉</span>{t.myAccount}</button>
    </nav>
  </div>;
}

function RulesAgreementList({ locale }: { locale: Locale }) {
  return <div className="rules-sections">
    {UMOJA_RULE_SECTIONS.map((section) => (
      <section className="rules-section-block" key={section.id}>
        <h3>{section.title[locale]}</h3>
        <ul>
          {section.items.map((item, idx) => <li key={idx}>{item[locale]}</li>)}
        </ul>
      </section>
    ))}
  </div>;
}

function CategorySelectFields({
  locale, t, category, customCategory, onCategoryChange, onCustomCategoryChange,
}: {
  locale: Locale; t: typeof copy.en; category: string; customCategory: string;
  onCategoryChange: (value: string) => void; onCustomCategoryChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedInfo = category ? getCategoryInfo(category, locale) : null;
  const pick = (next: string) => {
    onCategoryChange(next);
    if (next !== "Other") onCustomCategoryChange("");
    setOpen(false);
  };
  const renderOption = (cat: string) => {
    const info = getCategoryInfo(cat, locale);
    const active = category === cat;
    return (
      <button
        type="button"
        key={cat}
        role="option"
        aria-selected={active}
        className={`category-menu-option ${active ? "active" : ""}`}
        onClick={() => pick(cat)}
      >
        <img className="category-thumb" src={info.image} alt="" />
        <span className="category-option-copy">
          <b>{getCategoryLabel(cat, locale)}</b>
          <small>{info.description}</small>
        </span>
        {active && <span className="category-option-check" aria-hidden="true">✓</span>}
      </button>
    );
  };

  return <div className="category-picker-field">
    <span className="category-picker-label">{t.category}</span>
    <input type="hidden" name="category" value={category} />
    <button
      type="button"
      className="category-menu-trigger"
      aria-haspopup="listbox"
      aria-expanded={open}
      onClick={() => setOpen((prev) => !prev)}
    >
      {selectedInfo ? (
        <>
          <img className="category-thumb" src={selectedInfo.image} alt="" />
          <span className="category-option-copy">
            <b>{getCategoryLabel(category, locale)}</b>
            <small>{selectedInfo.description}</small>
          </span>
        </>
      ) : (
        <span className="category-option-copy">
          <b>{t.selectCategory}</b>
          <small>{locale === "sw" ? "Chagua kundi linalofaa harambee au sherehe yako" : "Select the category that best describes your celebration or cause"}</small>
        </span>
      )}
      <span className="category-trigger-arrow" aria-hidden="true">{open ? "▲" : "▼"}</span>
    </button>
    {open && (
      <div className="category-menu-dropdown" role="listbox" aria-label={t.category}>
        {CATEGORY_GROUPS.map((group) => (
          <div className="category-menu-group" key={group.label.en}>
            <div className="category-menu-group-label">{group.label[locale]}</div>
            {group.categories.map((cat) => renderOption(cat))}
          </div>
        ))}
        <div className="category-menu-group">
          <div className="category-menu-group-label">{locale === "sw" ? "Maalumu" : "Custom"}</div>
          {renderOption("Other")}
        </div>
      </div>
    )}
    {category === "Other" && (
      <label className="custom-category-field">{t.customCategoryLabel}
        <input
          name="customCategory"
          value={customCategory}
          onChange={(e) => onCustomCategoryChange(e.target.value)}
          required
          minLength={2}
          maxLength={80}
          placeholder={t.customCategoryPlaceholder}
        />
      </label>
    )}
  </div>;
}

function CampaignCard({ campaign, index, locale, t, onOpen }: { campaign: Campaign; index: number; locale: Locale; t: typeof copy.en; onOpen: () => void }) {
  const percent = Math.min(100, Math.round(campaign.raisedMinor / campaign.targetMinor * 100));
  const categoryLabel = getCategoryLabel(campaign.category, locale, campaign.customCategory);
  const categoryInfo = getCategoryInfo(campaign.category, locale);
  return <article className={`campaign-card card-${index % 3}`} onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onOpen()}>
    <div className="card-image" style={campaign.coverImage ? { backgroundImage: `url("${campaign.coverImage}")` } : undefined}>
      {!campaign.coverImage && <img className="card-cover-photo" src={categoryInfo.image} alt={categoryLabel} />}
      <span className="category-tag">{categoryLabel}</span><button className="card-arrow" aria-label={`Open ${campaign.title}`}>↗</button>
    </div>
    <div className="card-body"><div className="organizer-line"><span className="organizer-dot" aria-hidden="true">✳</span><span>{t.privateBeneficiary}</span><span className="verified-mini">✦</span></div><h3>{campaign.title}</h3><p className="card-description">{campaign.description}</p>
      <div className="progress-meta"><b>{money(campaign.raisedMinor)}</b><span>{t.raised}</span><span className="progress-goal">{t.goal} {money(campaign.targetMinor)}</span></div><div className="progress-track"><span style={{ width: `${percent}%` }} /></div>
      {campaign.pledgedMinor > 0 && <div className="pledged-summary">{money(campaign.pledgedMinor)} pledged separately · not included in amount raised</div>}
      <div className="card-bottom"><span><b>{percent}%</b> {t.goal}</span><span>{campaign.contributionCount} {t.supporters}</span><span>Until {dateLabel(campaign.endsOn)}</span></div>
    </div>
  </article>;
}

function Dashboard({ user, locale, onCreate, onOpen, onVerifyOtp, onNotice }: { user: User; locale: Locale; t: typeof copy.en; onCreate: () => void; onOpen: (id: string) => void; onVerifyOtp: () => void; onNotice: (message: string, isError?: boolean) => void }) {
  const [items, setItems] = useState<Campaign[]>([]);
  const [verified, setVerified] = useState(false);
  const [requirePhone, setRequirePhone] = useState(true);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api<{ campaigns: Campaign[]; verified: boolean; requirePhoneVerification?: boolean }>("/api/dashboard/campaigns")
      .then((r) => {
        setItems(r.campaigns);
        setVerified(r.verified);
        if (r.requirePhoneVerification !== undefined) setRequirePhone(r.requirePhoneVerification);
      })
      .catch((e) => onNotice(e.message, true))
      .finally(() => setLoading(false));
  }, []);
  return <div className="dashboard-body">
    {!verified && (
      <div className="verification-callout dashboard-guest-callout">
        <span className="callout-symbol">!</span>
        <p>
          {!requirePhone
            ? "Verify your email via 6-digit OTP in My account before publishing."
            : !user.emailVerified && !user.phoneVerified
              ? "Verify both your email OTP and phone SMS OTP in My account before publishing."
              : !user.emailVerified
                ? "Phone verified. Verify your email via 6-digit OTP to enable publishing."
                : "Email verified. Verify your phone number via 6-digit SMS OTP to enable publishing."}
        </p>
        <button className="button button-outline" onClick={onVerifyOtp}>Verify on My account</button>
      </div>
    )}
    <div className="dashboard-section-heading"><div><h2>Your fundraisers</h2><p className="muted">Pledges and confirmed payments are shown separately.</p></div><button className="button button-outline" onClick={onCreate}>＋ Start a fundraiser</button></div>
    {loading ? <p className="muted">Loading your fundraisers…</p> : items.length ? <div className="dashboard-list">{items.map((c) => <button className="dashboard-row" key={c.id} onClick={() => onOpen(c.id)}><span className="row-category">{getCategoryLabel(c.category, locale, c.customCategory).slice(0, 1).toUpperCase()}</span><span className="row-title"><b>{c.title}</b><small>Ends {dateLabel(c.endsOn)} · {c.access === "unlisted" ? "Unlisted" : "Public"}</small></span><span className={`status-pill status-${c.status}`}>{c.status}</span><span className="row-raised">{money(c.raisedMinor)}<small>confirmed paid</small>{c.pledgedMinor > 0 && <small>{money(c.pledgedMinor)} pledged separately</small>}</span><span>↗</span></button>)}</div> :
      <div className="empty-state"><div className="empty-symbol">✳</div><h2>Your first fundraiser starts with a story.</h2><p>Bring your people together around a moment that matters.</p><button className="button button-green" onClick={onCreate}>Create a fundraiser<span>↗</span></button></div>}
  </div>;
}

function MyAccountPage({
  user, requirePhoneVerification, devOtpPreview, onDevOtpPreview, devPhoneOtpPreview, onDevPhoneOtpPreview, t, onNavigate, onUserUpdated, onLogout, onNotice,
}: {
  user: User | null; requirePhoneVerification: boolean; devOtpPreview: string; onDevOtpPreview: (code: string) => void;
  devPhoneOtpPreview: string; onDevPhoneOtpPreview: (code: string) => void;
  t: typeof copy.en; onNavigate: (to: string) => void;
  onUserUpdated: (user: User) => void; onLogout: () => Promise<void>; onNotice: (message: string, isError?: boolean) => void;
}) {
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [gender, setGender] = useState(user?.gender ?? "");
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [phoneVerifyInput, setPhoneVerifyInput] = useState(user?.phone ?? "");
  const [phoneOtpCode, setPhoneOtpCode] = useState("");
  const [phoneOtpBusy, setPhoneOtpBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user?.name ?? "");
    setPhone(user?.phone ?? "");
    setPhoneVerifyInput(user?.phone ?? "");
    setGender(user?.gender ?? "");
  }, [user]);

  const sendOtp = async () => {
    setOtpBusy(true);
    try {
      const response = await api<{ ok: boolean; alreadyVerified?: boolean; devCode?: string; message: string }>("/api/auth/otp/send", { method: "POST" });
      onDevOtpPreview(response.devCode ?? "");
      onNotice(response.message);
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not send OTP code.", true);
    } finally {
      setOtpBusy(false);
    }
  };

  const sendPhoneOtp = async () => {
    setPhoneOtpBusy(true);
    try {
      const response = await api<{ ok: boolean; alreadyVerified?: boolean; devCode?: string; user: User; message: string }>("/api/auth/phone-otp/send", {
        method: "POST",
        body: JSON.stringify({ phone: phoneVerifyInput.trim() || undefined }),
      });
      onUserUpdated(response.user);
      onDevPhoneOtpPreview(response.devCode ?? "");
      onNotice(response.message);
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not send phone OTP.", true);
    } finally {
      setPhoneOtpBusy(false);
    }
  };

  const verifyPhoneOtp = async (event: FormEvent) => {
    event.preventDefault();
    setPhoneOtpBusy(true);
    try {
      const response = await api<{ ok: boolean; user: User; message: string }>("/api/auth/phone-otp/verify", {
        method: "POST",
        body: JSON.stringify({ code: phoneOtpCode.trim() }),
      });
      onUserUpdated(response.user);
      onDevPhoneOtpPreview("");
      setPhoneOtpCode("");
      onNotice(response.message);
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not verify phone OTP.", true);
    } finally {
      setPhoneOtpBusy(false);
    }
  };

  const verifyOtp = async (event: FormEvent) => {
    event.preventDefault();
    setOtpBusy(true);
    try {
      const response = await api<{ ok: boolean; user: User; message: string }>("/api/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ code: otpCode.trim() }),
      });
      onUserUpdated(response.user);
      onDevOtpPreview("");
      setOtpCode("");
      onNotice(response.message);
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not verify OTP code.", true);
    } finally {
      setOtpBusy(false);
    }
  };

  const saveAccount = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await api<{ user: User }>("/api/account", {
        method: "PATCH",
        body: JSON.stringify({ name, phone, gender }),
      });
      onUserUpdated(response.user);
      onNotice("Account details updated.");
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not update account details.", true);
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return <main className="content-page narrow-page">
      <div className="eyebrow">PRIVATE TO ACCOUNT CREATOR</div>
      <h1>{t.myAccount}<span className="heading-period">.</span></h1>
      <div className="empty-state">
        <div className="empty-symbol">✳</div>
        <h2>Sign in to view your account details.</h2>
        <p>Every personal detail here is private and visible only to you when signed in.</p>
        <div className="guest-cta-actions" style={{ justifyContent: "center", marginTop: 18 }}>
          <button className="button button-outline" onClick={() => onNavigate("/login")}>{t.login}</button>
          <button className="button button-green" onClick={() => onNavigate("/signup")}>{t.register}</button>
        </div>
      </div>
    </main>;
  }

  return <main className="content-page narrow-page">
    <div className="page-heading">
      <div>
        <div className="eyebrow">VISIBLE ONLY TO YOU</div>
        <h1>{t.myAccount}<span className="heading-period">.</span></h1>
        <p className="muted">Your full profile details are private to your session and hidden from public views.</p>
      </div>
      <div className="heading-actions">
        <button className="button button-outline" onClick={() => void onLogout()}>{t.signOut}</button>
      </div>
    </div>

    <div className="account-details-grid">
      <div className="account-detail-item"><small>Full name</small><b>{user.name}</b></div>
      <div className="account-detail-item"><small>Email address</small><b>{user.email}</b><span>{user.emailVerified ? "Verified" : "Verification pending"}</span></div>
      <div className="account-detail-item"><small>Phone number</small><b>{user.phone || "Not set"}</b><span>{user.phoneVerified ? "Verified" : "Verification pending"}</span></div>
      <div className="account-detail-item"><small>Gender</small><b>{user.gender || "Prefer not to say"}</b></div>
      <div className="account-detail-item"><small>Account roles</small><b>{user.roles.join(", ")}</b></div>
      <div className="account-detail-item"><small>Umoja rules accepted</small><b>{user.acceptedRulesVersion ? `v${user.acceptedRulesVersion}` : "Accepted"}</b><span>{user.acceptedRulesAt ? dateLabel(user.acceptedRulesAt) : "Recorded"}</span></div>
      <div className="account-detail-item"><small>Default giving privacy</small><b>{user.defaultAnonymous ?? true ? "Anonymous by default" : "Display name enabled"}</b></div>
      <div className="account-detail-item"><small>Payout connection</small><b>{user.payoutMethod?.provider ? user.payoutMethod.provider.toUpperCase() : "Not linked yet"}</b><span>{user.payoutMethod?.subaccountCode || user.payoutMethod?.paypalEmail || user.payoutMethod?.intasendWalletId || "Configure on Payouts"}</span></div>
    </div>

    {!user.emailVerified && (
      <section className="create-form otp-box" aria-label="Email OTP verification">
        <div className="form-section-label"><span>OTP</span> VERIFY YOUR EMAIL ({user.email})</div>
        <p className="muted">Enter the 6-digit verification code sent to your email address, or send a fresh code below.</p>
        {devOtpPreview && (
          <div className="verification-callout">
            <span className="callout-symbol">i</span>
            <p><b>Dev preview OTP</b> (add your Gmail App Password to <code>SMTP_PASS</code> in <code>.env</code> for live inbox delivery): <b>{devOtpPreview}</b></p>
          </div>
        )}
        <form className="otp-form-row" onSubmit={(e) => void verifyOtp(e)}>
          <input
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value)}
            placeholder="6-digit OTP code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
          />
          <button type="submit" className="button button-green" disabled={otpBusy}>{otpBusy ? "Checking…" : "Verify OTP"}</button>
          <button type="button" className="button button-outline" disabled={otpBusy} onClick={() => void sendOtp()}>Resend OTP</button>
        </form>
      </section>
    )}

    {!user.phoneVerified && (
      <section className="create-form otp-box" aria-label="Phone OTP verification">
        <div className="form-section-label"><span>SMS</span> VERIFY YOUR PHONE NUMBER {user.phone ? `(${user.phone})` : ""}</div>
        <p className="muted">
          {requirePhoneVerification
            ? <>Enter your Kenyan or international mobile number (<code>0712…</code> or <code>+254…</code>), send a 6-digit SMS code, and confirm it below.</>
            : <>Optional while full Kenyan bulk Sender ID SMS awaits business registration — verifying your <b>Email OTP</b> above already lets you publish fundraisers.</>}
        </p>
        <div className="otp-form-row" style={{ marginBottom: 12 }}>
          <input
            type="tel"
            value={phoneVerifyInput}
            onChange={(e) => setPhoneVerifyInput(e.target.value)}
            placeholder="0712 345 678 or +254712345678"
            aria-label="Phone number for SMS verification"
          />
          <button type="button" className="button button-outline" disabled={phoneOtpBusy} onClick={() => void sendPhoneOtp()}>
            {phoneOtpBusy ? "Sending…" : user.phone ? "Send / Resend SMS OTP" : "Send SMS OTP"}
          </button>
        </div>
        {devPhoneOtpPreview && (
          <div className="verification-callout">
            <span className="callout-symbol">i</span>
            <p><b>Dev preview Phone OTP</b> (add Africa's Talking or Twilio keys in <code>.env</code> for live SMS): <b>{devPhoneOtpPreview}</b></p>
          </div>
        )}
        <form className="otp-form-row" onSubmit={(e) => void verifyPhoneOtp(e)}>
          <input
            value={phoneOtpCode}
            onChange={(e) => setPhoneOtpCode(e.target.value)}
            placeholder="6-digit SMS OTP"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
          />
          <button type="submit" className="button button-green" disabled={phoneOtpBusy || !user.phone}>
            {phoneOtpBusy ? "Checking…" : "Verify Phone OTP"}
          </button>
        </form>
      </section>
    )}

    <form className="create-form" onSubmit={(e) => void saveAccount(e)}>
      <div className="form-section-label"><span>01</span> EDIT YOUR ACCOUNT DETAILS</div>
      <label>{t.name}<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} /></label>
      <div className="field-pair">
        <label>Phone number (optional)<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254…" /></label>
        <label>Gender (optional)
          <select value={gender} onChange={(e) => setGender(e.target.value)}>
            <option value="">Prefer not to say</option>
            <option value="woman">Woman</option>
            <option value="man">Man</option>
            <option value="non_binary">Non-binary</option>
            <option value="self_described">Self-described</option>
          </select>
        </label>
      </div>
      <button className="button button-green" disabled={saving}>{saving ? "Saving…" : "Save account details"}<span>↗</span></button>
    </form>

    {user.roles.includes("admin") && <AdminTools onNotice={onNotice} />}
  </main>;
}

function PayoutsPage({
  user, providers, t, onNavigate, onUserUpdated, onNotice,
}: {
  user: User | null; locale: Locale; providers: ProviderStatusMap | null; t: typeof copy.en; onNavigate: (to: string) => void;
  onUserUpdated: (user: User) => void; onNotice: (message: string, isError?: boolean) => void;
}) {
  const [items, setItems] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [activeProvider, setActiveProvider] = useState<PaymentGateway>(user?.payoutMethod?.provider ?? "intasend");
  const [channel, setChannel] = useState<PayoutChannel>(user?.payoutMethod?.channel ?? "mpesa");
  const [accountLabel, setAccountLabel] = useState(user?.payoutMethod?.accountLabel ?? "");
  const [subaccountCode, setSubaccountCode] = useState(user?.payoutMethod?.subaccountCode ?? "");
  const [intasendWalletId, setIntasendWalletId] = useState(user?.payoutMethod?.intasendWalletId ?? "");
  const [paypalEmail, setPaypalEmail] = useState(user?.payoutMethod?.paypalEmail ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.payoutMethod?.provider) setActiveProvider(user.payoutMethod.provider);
    setChannel(user?.payoutMethod?.channel ?? "mpesa");
    setAccountLabel(user?.payoutMethod?.accountLabel ?? "");
    setSubaccountCode(user?.payoutMethod?.subaccountCode ?? "");
    setIntasendWalletId(user?.payoutMethod?.intasendWalletId ?? "");
    setPaypalEmail(user?.payoutMethod?.paypalEmail ?? "");
    if (!user) { setLoading(false); return; }
    setLoading(true);
    api<{ campaigns: Campaign[] }>("/api/dashboard/campaigns")
      .then((r) => setItems(r.campaigns))
      .catch((e) => onNotice(e.message, true))
      .finally(() => setLoading(false));
  }, [user]);

  const totalPaid = useMemo(() => items.reduce((sum, item) => sum + item.raisedMinor, 0), [items]);
  const totalPaidUsd = useMemo(() => items.reduce((sum, item) => sum + (item.raisedUsdMinor ?? 0), 0), [items]);
  const totalPledged = useMemo(() => items.reduce((sum, item) => sum + item.pledgedMinor, 0), [items]);

  const linkIntaSend = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await api<{ user: User; message: string }>("/api/payout/intasend/link", {
        method: "POST",
        body: JSON.stringify({ intasendWalletId: intasendWalletId.trim(), accountLabel }),
      });
      onUserUpdated(response.user);
      onNotice(response.message);
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not link IntaSend payout preference.", true);
    } finally {
      setSaving(false);
    }
  };

  const linkPayPal = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await api<{ user: User; message: string }>("/api/payout/paypal/link", {
        method: "POST",
        body: JSON.stringify({ paypalEmail: paypalEmail.trim(), accountLabel }),
      });
      onUserUpdated(response.user);
      onNotice(response.message);
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not link PayPal payout email.", true);
    } finally {
      setSaving(false);
    }
  };

  const linkPaystackSubaccount = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await api<{ user: User; verification: { message: string } }>("/api/payout/paystack/link", {
        method: "POST",
        body: JSON.stringify({ subaccountCode: subaccountCode.trim(), channel, accountLabel }),
      });
      onUserUpdated(response.user);
      onNotice(response.verification.message);
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not link Paystack subaccount.", true);
    } finally {
      setSaving(false);
    }
  };

  const unlinkPayout = async () => {
    setSaving(true);
    try {
      const response = await api<{ user: User }>("/api/payout/link", { method: "DELETE" });
      onUserUpdated(response.user);
      setSubaccountCode("");
      setIntasendWalletId("");
      setPaypalEmail("");
      onNotice("Payout connection unlinked.");
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Could not unlink payout connection.", true);
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return <main className="content-page narrow-page">
      <div className="eyebrow">INTASEND · PAYPAL · PAYSTACK</div>
      <h1>{t.payouts}<span className="heading-period">.</span></h1>
      <div className="empty-state">
        <h2>Sign in to connect payouts &amp; payment gateways.</h2>
        <p>Support local M-Pesa/cards with IntaSend (no company registration needed), international USD with PayPal, or Paystack Kenya subaccounts.</p>
        <div className="guest-cta-actions" style={{ justifyContent: "center", marginTop: 18 }}>
          <button className="button button-outline" onClick={() => onNavigate("/login")}>{t.login}</button>
          <button className="button button-green" onClick={() => onNavigate("/signup")}>{t.register}</button>
        </div>
      </div>
    </main>;
  }

  const linkedProvider = user.payoutMethod?.provider ?? (user.payoutMethod?.subaccountCode ? "paystack" : undefined);
  const subaccountStatus = user.payoutMethod?.verificationStatus;
  const statusLabel = subaccountStatus === "verified"
    ? "API Ready & Linked"
    : subaccountStatus === "pending_api_check"
      ? "Saved (Pending .env API keys)"
      : "Not linked yet";

  return <main className="content-page narrow-page">
    <div className="eyebrow">INTASEND (KES) · PAYPAL (USD) · PAYSTACK (KES)</div>
    <h1>{t.payouts}<span className="heading-period">.</span></h1>
    <p className="muted">Choose how you accept contributions and keep personal identities private. Individuals without a registered business can start immediately with IntaSend or PayPal.</p>

    <div className="payout-summary-grid">
      <div className="payout-status-card">
        <small>Active payout link</small>
        <b>{linkedProvider ? `${linkedProvider.toUpperCase()} · ${statusLabel}` : "Not linked yet"}</b>
        <span>{user.payoutMethod?.subaccountCode || user.payoutMethod?.paypalEmail || user.payoutMethod?.intasendWalletId || "Optional for IntaSend, required for Paystack"}</span>
      </div>
      <div className="payout-status-card">
        <small>Confirmed paid</small>
        <b>{money(totalPaid, "KES")}</b>
        <span>{totalPaidUsd > 0 ? `+ ${money(totalPaidUsd, "USD")} diaspora USD` : "KES verified settlements"}</span>
      </div>
      <div className="payout-status-card"><small>Pledged separately (KES)</small><b>{money(totalPledged)}</b><span>Non-payment commitments only</span></div>
    </div>

    <div className="gateway-tabs" role="tablist" aria-label="Payment gateway setup">
      <button type="button" role="tab" aria-selected={activeProvider === "intasend"} className={`gateway-tab ${activeProvider === "intasend" ? "active" : ""}`} onClick={() => setActiveProvider("intasend")}>
        <b>IntaSend · KES</b>
        <small>{providers?.intasend.configured ? `Ready (${providers.intasend.mode})` : "No company papers needed"}</small>
      </button>
      <button type="button" role="tab" aria-selected={activeProvider === "paypal"} className={`gateway-tab ${activeProvider === "paypal" ? "active" : ""}`} onClick={() => setActiveProvider("paypal")}>
        <b>PayPal · USD</b>
        <small>{providers?.paypal.configured ? `Ready (${providers.paypal.mode})` : "Diaspora USD checkout"}</small>
      </button>
      <button type="button" role="tab" aria-selected={activeProvider === "paystack"} className={`gateway-tab ${activeProvider === "paystack" ? "active" : ""}`} onClick={() => setActiveProvider("paystack")}>
        <b>Paystack · KES</b>
        <small>{providers?.paystack.configured ? `Ready (${providers.paystack.mode})` : "Requires ACCT_ subaccount"}</small>
      </button>
    </div>

    {activeProvider === "intasend" && (
      <form className="create-form" onSubmit={(e) => void linkIntaSend(e)}>
        <div className="form-section-label"><span>01</span> INTASEND (M-PESA &amp; CARDS FOR KENYAN INDIVIDUALS)</div>
        <ol className="paystack-step-list">
          <li><b>Sign up on IntaSend as an individual:</b> Verify with National ID &amp; personal M-Pesa/bank on <code>intasend.com</code> — no corporate registration certificate required.</li>
          <li><b>Copy keys into <code>.env</code>:</b> Add <code>INTASEND_PUBLIC_KEY</code>, <code>INTASEND_SECRET_KEY</code>, and <code>INTASEND_WEBHOOK_CHALLENGE</code>, and point webhooks to <code>/api/payments/intasend/webhook</code>.</li>
          <li><b>Optional Wallet ID:</b> Paste an IntaSend Wallet ID below or leave blank to use your main IntaSend settlement wallet.</li>
        </ol>
        <div className="guest-cta-actions" style={{ marginBottom: 14 }}>
          <a className="button button-outline" href="https://sandbox.intasend.com/register/" target="_blank" rel="noreferrer">Open IntaSend Sandbox ↗</a>
          <a className="button button-outline" href="https://payment.intasend.com/register/" target="_blank" rel="noreferrer">Open IntaSend Live ↗</a>
        </div>
        <div className="field-pair">
          <label>IntaSend Wallet ID (optional)
            <input value={intasendWalletId} onChange={(e) => setIntasendWalletId(e.target.value)} pattern="^[A-Za-z0-9_-]{4,64}$" placeholder="Optional wallet ID (leave blank for default)" />
          </label>
          <label>Internal label (optional, private)
            <input value={accountLabel} onChange={(e) => setAccountLabel(e.target.value)} maxLength={80} placeholder="e.g. M-Pesa individual wallet" />
          </label>
        </div>
        <div className="guest-cta-actions" style={{ marginTop: 14 }}>
          <button className="button button-green" disabled={saving}>{saving ? "Saving…" : "Save IntaSend payout preference"}<span>↗</span></button>
          {user.payoutMethod && <button type="button" className="button button-outline" disabled={saving} onClick={() => void unlinkPayout()}>Unlink</button>}
        </div>
      </form>
    )}

    {activeProvider === "paypal" && (
      <form className="create-form" onSubmit={(e) => void linkPayPal(e)}>
        <div className="form-section-label"><span>01</span> PAYPAL (INTERNATIONAL &amp; DIASPORA USD)</div>
        <ol className="paystack-step-list">
          <li><b>Create a PayPal Developer App:</b> Visit <code>developer.paypal.com</code> → Apps &amp; Credentials → copy <b>Client ID</b> and <b>Secret</b>.</li>
          <li><b>Configure <code>.env</code>:</b> Set <code>PAYPAL_CLIENT_ID</code>, <code>PAYPAL_CLIENT_SECRET</code>, <code>PAYPAL_WEBHOOK_ID</code>, and <code>PAYPAL_ENV=sandbox</code> (or <code>live</code>).</li>
          <li><b>Kenyan USD rule:</b> Kenyan PayPal accounts hold balances in <b>USD</b> and withdraw to M-Pesa or Equity/local bank. Your PayPal email below stays strictly private.</li>
        </ol>
        <div className="guest-cta-actions" style={{ marginBottom: 14 }}>
          <a className="button button-outline" href="https://developer.paypal.com/dashboard/" target="_blank" rel="noreferrer">Open PayPal Developer Dashboard ↗</a>
        </div>
        <div className="field-pair">
          <label>Private PayPal payout email (USD)
            <input type="email" value={paypalEmail} onChange={(e) => setPaypalEmail(e.target.value)} required placeholder="you@example.com" />
          </label>
          <label>Internal label (optional, private)
            <input value={accountLabel} onChange={(e) => setAccountLabel(e.target.value)} maxLength={80} placeholder="e.g. Diaspora USD account" />
          </label>
        </div>
        <div className="guest-cta-actions" style={{ marginTop: 14 }}>
          <button className="button button-green" disabled={saving}>{saving ? "Saving…" : "Link PayPal USD email"}<span>↗</span></button>
          {user.payoutMethod && <button type="button" className="button button-outline" disabled={saving} onClick={() => void unlinkPayout()}>Unlink</button>}
        </div>
      </form>
    )}

    {activeProvider === "paystack" && (
      <>
        <section className="create-form paystack-steps-card">
          <div className="form-section-label"><span>01</span> ONBOARD ON PAYSTACK KENYA</div>
          <ol className="paystack-step-list">
            <li><b>Starter or Registered Paystack Kenya:</b> Complete KYC directly on Paystack and configure Kenyan M-Pesa or bank settlement (never upload ID documents to Umoja).</li>
            <li><b>Copy your Subaccount Code:</b> In Paystack Dashboard → <i>Subaccounts</i>, copy your code starting with <code>ACCT_</code>.</li>
            <li><b>Configure <code>.env</code>:</b> Set <code>PAYSTACK_SECRET_KEY</code>, <code>PAYSTACK_WEBHOOK_SECRET</code>, and <code>PAYSTACK_KENYA_VERIFIED=true</code> when ready.</li>
          </ol>
          <div className="guest-cta-actions">
            <a className="button button-outline" href="https://dashboard.paystack.com/#/signup" target="_blank" rel="noreferrer">Open Paystack Dashboard ↗</a>
          </div>
        </section>

        <form className="create-form" onSubmit={(e) => void linkPaystackSubaccount(e)}>
          <div className="form-section-label"><span>02</span> LINK &amp; VERIFY PAYSTACK SUBACCOUNT</div>
          <label>Paystack Subaccount Code (ACCT_...)
            <input value={subaccountCode} onChange={(e) => setSubaccountCode(e.target.value)} required pattern="^ACCT_[A-Za-z0-9]+$" placeholder="ACCT_xxxxxxxxxxxx" />
          </label>
          <div className="field-pair">
            <label>Settlement channel
              <select value={channel} onChange={(e) => setChannel(e.target.value as PayoutChannel)}>
                <option value="mpesa">M-Pesa mobile money (KES)</option>
                <option value="bank">Kenyan bank transfer (KES)</option>
                <option value="card_subaccount">Paystack Subaccount / Card settlement</option>
              </select>
            </label>
            <label>Internal label (optional, private)
              <input value={accountLabel} onChange={(e) => setAccountLabel(e.target.value)} maxLength={80} placeholder="e.g. Family wedding M-Pesa" />
            </label>
          </div>
          <div className="guest-cta-actions" style={{ marginTop: 14 }}>
            <button className="button button-green" disabled={saving}>{saving ? "Verifying…" : "Verify & link Paystack subaccount"}<span>↗</span></button>
            {user.payoutMethod && <button type="button" className="button button-outline" disabled={saving} onClick={() => void unlinkPayout()}>Unlink</button>}
          </div>
        </form>
      </>
    )}

    <section className="detail-section">
      <h2>Fundraiser payout ledger</h2>
      {loading ? <p className="muted">Loading ledger…</p> : items.length ? (
        <div className="dashboard-list">
          {items.map((c) => (
            <div className="dashboard-row" key={c.id}>
              <span className="row-title"><b>{c.title}</b><small>{c.status} · Ends {dateLabel(c.endsOn)}</small></span>
              <span className="row-raised">{money(c.raisedMinor)}{(c.raisedUsdMinor ?? 0) > 0 && <small>+ {money(c.raisedUsdMinor!, "USD")} USD</small>}<small>{money(c.pledgedMinor)} pledged</small></span>
            </div>
          ))}
        </div>
      ) : <p className="muted">No fundraisers created yet.</p>}
    </section>
  </main>;
}

function SettingsPage({
  user, locale, defaultAnonymous, t, onLocaleChange, onDefaultAnonymousChange,
}: {
  user: User | null; locale: Locale; defaultAnonymous: boolean; t: typeof copy.en;
  onLocaleChange: (next: Locale) => void; onDefaultAnonymousChange: (next: boolean) => void;
  onNotice: (message: string, isError?: boolean) => void;
}) {
  return <main className="content-page narrow-page">
    <div className="eyebrow">PREFERENCES &amp; RULES</div>
    <h1>{t.settings}<span className="heading-period">.</span></h1>
    <p className="muted">Control your language, privacy defaults, and review the Umoja Rules.</p>

    <section className="settings-card">
      <div className="form-section-label"><span>01</span> LANGUAGE</div>
      <div className="guest-cta-actions" style={{ marginTop: 14 }}>
        <button type="button" className={`button ${locale === "en" ? "button-green" : "button-outline"}`} onClick={() => onLocaleChange("en")}>English (EN)</button>
        <button type="button" className={`button ${locale === "sw" ? "button-green" : "button-outline"}`} onClick={() => onLocaleChange("sw")}>Kiswahili (SW)</button>
      </div>

      <div className="form-section-label"><span>02</span> PRIVACY DEFAULTS</div>
      <label className="checkbox-line rules-accept-line">
        <input type="checkbox" checked={defaultAnonymous} onChange={(e) => onDefaultAnonymousChange(e.target.checked)} />
        <span>Contribute anonymously by default when supporting community fundraisers {user ? "(synced to your account)" : "(this device)"}</span>
      </label>
    </section>

    <section className="rules-card">
      <div className="eyebrow">UMOJA RULES · v{UMOJA_RULES_VERSION}</div>
      <h2>{t.rulesTitle}</h2>
      <RulesAgreementList locale={locale} />
    </section>
  </main>;
}

function AdminTools({ onNotice }: { onNotice: (message: string, isError?: boolean) => void }) {
  const [reports, setReports] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [tab, setTab] = useState("reports");
  const load = () => Promise.all([
    api<{ reports: any[] }>("/api/admin/reports"), api<{ users: any[] }>("/api/admin/users"),
    api<{ contributions: any[] }>("/api/admin/payments"), api<{ entries: any[] }>("/api/admin/audit"),
  ]).then(([r, u, p, a]) => { setReports(r.reports); setUsers(u.users); setPayments(p.contributions); setAudit(a.entries); })
    .catch((e) => onNotice(e.message, true));
  useEffect(() => { void load(); }, []);
  const review = async (id: string, action: string) => {
    try { await api(`/api/admin/reports/${id}/review`, { method: "POST", body: JSON.stringify({ action }) }); await load(); onNotice("Moderation action recorded."); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Could not update report.", true); }
  };
  const suspend = async (id: string) => {
    if (!window.confirm("Suspend this organizer and hide their campaigns?")) return;
    try { await api(`/api/admin/users/${id}/suspend`, { method: "POST" }); await load(); onNotice("Organizer suspended."); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Could not suspend organizer.", true); }
  };
  return <section className="admin-panel"><div className="eyebrow">RESTRICTED ADMIN AREA</div><h2>Trust & safety</h2><div className="admin-tabs">{["reports", "organizers", "payments", "audit"].map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</div>
    {tab === "reports" && (reports.length ? reports.map((r) => <article className="admin-row" key={r.id}><b>{r.campaign || "Removed campaign"}</b><span>{r.reason}</span><small>{r.status} · {dateLabel(r.createdAt)}</small><div><button onClick={() => void review(r.id, "reviewed")}>Mark reviewed</button><button onClick={() => void review(r.id, "dismissed")}>Dismiss</button><button className="danger-text" onClick={() => void review(r.id, "hide")}>Hide campaign</button></div></article>) : <p className="muted">No reports to review.</p>)}
    {tab === "organizers" && users.map((u) => <article className="admin-row admin-user" key={u.id}><b>{u.name}</b><span>{u.email}</span><small>{u.roles.join(", ")} · {u.suspended ? "Suspended" : "Active"}</small>{!u.suspended && !u.roles.includes("admin") && <button className="danger-text" onClick={() => void suspend(u.id)}>Suspend organizer</button>}</article>)}
    {tab === "payments" && <><p className="muted">Checkout is disabled pending approval of Kenya/KES eligibility and direct-to-organizer payout. These are development records only.</p>{payments.length ? payments.map((p) => <article className="admin-row" key={p.id}><b>{money(p.amountMinor)} · {p.status}</b><span>{p.anonymous ? "Anonymous" : p.displayName || "Guest"} · {p.reference}</span><small>{dateLabel(p.createdAt)}</small></article>) : <p className="muted">No payment attempts recorded.</p>}</>}
    {tab === "audit" && (audit.length ? audit.map((entry) => <article className="admin-row" key={entry.id}><b>{entry.action}</b><span>{entry.targetType} · {entry.targetId}</span><small>{dateLabel(entry.createdAt)}</small></article>) : <p className="muted">No audit activity recorded.</p>)}
  </section>;
}

function CampaignDetail({ campaign, viewer, providers, defaultAnonymous, locale, t, onBack, onRefresh, onNotice }: { campaign: Campaign; viewer: User | null; providers: ProviderStatusMap | null; defaultAnonymous: boolean; locale: Locale; t: typeof copy.en; onBack: () => void; onRefresh: () => void; onNotice: (message: string, isError?: boolean) => void }) {
  const [amount, setAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentGateway>("intasend");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [anonymous, setAnonymous] = useState(defaultAnonymous);
  const [tribute, setTribute] = useState("");
  const [commentName, setCommentName] = useState("");
  const [comment, setComment] = useState("");
  const [showReport, setShowReport] = useState(false);
  const [pledging, setPledging] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [updateText, setUpdateText] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [editTitle, setEditTitle] = useState(campaign.title);
  const [editDescription, setEditDescription] = useState(campaign.description);
  const [editTarget, setEditTarget] = useState(String(Math.round(campaign.targetMinor / 100)));
  const [editEndsOn, setEditEndsOn] = useState(campaign.endsOn.slice(0, 10));
  const [editAccess, setEditAccess] = useState(campaign.access);
  const [editCategory, setEditCategory] = useState(campaign.category);
  const [editCustomCategory, setEditCustomCategory] = useState(campaign.customCategory ?? "");
  const [pledgeEntries, setPledgeEntries] = useState<PledgeEntry[]>([]);
  const isOrganizer = Boolean(campaign.canManage || viewer?.roles.includes("admin"));
  const categoryLabel = getCategoryLabel(campaign.category, locale, campaign.customCategory);
  const percent = Math.min(100, Math.round(campaign.raisedMinor / campaign.targetMinor * 100));
  useEffect(() => {
    if (isOrganizer) void api<{ pledges: PledgeEntry[] }>(`/api/campaigns/${campaign.id}/pledges`).then((r) => setPledgeEntries(r.pledges)).catch(() => undefined);
  }, [campaign.id, isOrganizer]);

  const selectedGatewayInfo = providers?.[payMethod];
  const donateCurrency: CurrencyCode = payMethod === "paypal" ? "USD" : "KES";
  const presets = payMethod === "paypal" ? [10, 25, 50] : [500, 1000, 2500];

  const donate = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const response = await api<{ status: string; authorizationUrl?: string }>(`/api/campaigns/${campaign.id}/contributions/checkout`, {
        method: "POST",
        body: JSON.stringify({
          amountMinor: Math.round(Number(amount) * 100),
          email,
          displayName,
          anonymous,
          tribute,
          provider: payMethod,
          currency: donateCurrency,
          phoneNumber: payMethod === "intasend" ? phoneNumber.trim() : undefined,
        }),
      });
      if (response.authorizationUrl) {
        window.location.assign(response.authorizationUrl);
        return;
      }
      onNotice("Checkout started."); onRefresh();
    } catch (e) { onNotice(e instanceof Error ? e.message : t.liveOff, true); }
  };
  const pledge = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const response = await api<{ message: string }>(`/api/campaigns/${campaign.id}/pledges`, { method: "POST", body: JSON.stringify({ displayName: displayName || "Community supporter", amountMinor: Math.round(Number(amount) * 100), note: tribute }) });
      onNotice(response.message); setPledging(false); onRefresh();
      if (isOrganizer) void api<{ pledges: PledgeEntry[] }>(`/api/campaigns/${campaign.id}/pledges`).then((r) => setPledgeEntries(r.pledges)).catch(() => undefined);
    } catch (e) { onNotice(e instanceof Error ? e.message : "Could not record pledge.", true); }
  };
  const addComment = async (event: FormEvent) => {
    event.preventDefault();
    try { await api(`/api/campaigns/${campaign.id}/comments`, { method: "POST", body: JSON.stringify({ displayName: commentName, message: comment }) }); setComment(""); onRefresh(); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Could not add message.", true); }
  };
  const report = async (event: FormEvent) => {
    event.preventDefault();
    try { const r = await api<{ message: string }>(`/api/campaigns/${campaign.id}/reports`, { method: "POST", body: JSON.stringify({ reason: reportReason }) }); setShowReport(false); onNotice(r.message); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Could not send report.", true); }
  };
  const addPhoto = async (event: FormEvent) => {
    event.preventDefault();
    try { await api(`/api/campaigns/${campaign.id}/photos`, { method: "POST", body: JSON.stringify({ url: photoUrl }) }); setPhotoUrl(""); onRefresh(); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Only the organizer can add photos.", true); }
  };
  const uploadPhoto = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!photoFile) return onNotice(t.choosePhoto, true);
    if (photoFile.size > 5 * 1024 * 1024) return onNotice(t.photoTooLarge, true);
    if (!["image/jpeg", "image/png", "image/webp"].includes(photoFile.type)) return onNotice(t.photoTypeInvalid, true);
    const data = new FormData();
    data.append("photo", photoFile);
    try {
      await api(`/api/campaigns/${campaign.id}/photos/upload`, { method: "POST", body: data });
      form.reset();
      setPhotoFile(null);
      onRefresh();
      onNotice(t.photoUploaded);
    } catch (e) { onNotice(e instanceof Error ? e.message : "Could not upload photo.", true); }
  };
  const addUpdate = async (event: FormEvent) => {
    event.preventDefault();
    try { await api(`/api/campaigns/${campaign.id}/updates`, { method: "POST", body: JSON.stringify({ message: updateText }) }); setUpdateText(""); onRefresh(); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Could not post update.", true); }
  };
  const saveCampaign = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await api(`/api/campaigns/${campaign.id}`, { method: "PATCH", body: JSON.stringify({
        title: editTitle, description: editDescription, targetMinor: Math.round(Number(editTarget) * 100),
        endsOn: editEndsOn, access: editAccess,
        category: editCategory,
        customCategory: editCategory === "Other" ? editCustomCategory.trim() : undefined,
      }) });
      setEditMode(false); onRefresh(); onNotice("Fundraiser details updated.");
    } catch (e) { onNotice(e instanceof Error ? e.message : "Could not update fundraiser.", true); }
  };
  const publishCampaign = async () => {
    try { await api(`/api/campaigns/${campaign.id}/publish`, { method: "POST" }); onRefresh(); onNotice("Fundraiser published."); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Could not publish fundraiser.", true); }
  };
  return <main className="content-page campaign-detail">
    <button className="back-link" onClick={onBack}>← {t.back}</button>
    {campaign.status !== "published" && <div className="verification-callout"><span className="callout-symbol">i</span><p>This fundraiser is <b>{campaign.status}</b> and is not visible to contributors. Verify organizer email and phone before publishing.</p></div>}
    <div className="detail-layout">
      <div className="detail-main">
        <div className="detail-cover" style={campaign.coverImage ? { backgroundImage: `url("${campaign.coverImage}")` } : undefined}>{!campaign.coverImage && <img className="card-cover-photo" src={getCategoryInfo(campaign.category, locale).image} alt={categoryLabel} />}<span className="detail-cover-scrim" aria-hidden="true" /><span className="category-tag">{categoryLabel}</span><span className="detail-cover-caption">WHERE CELEBRATIONS CONNECT</span></div>
        <div className="organizer-line detail-organizer"><span className="organizer-dot" aria-hidden="true">✳</span><span>{isOrganizer ? <>Private beneficiary: <b>{campaign.recipientName}</b></> : t.privateBeneficiary}</span></div>
        <h1>{campaign.title}</h1><p className="detail-subtitle">{categoryLabel}{campaign.eventDate ? ` · ${dateLabel(campaign.eventDate)}` : ""}{campaign.eventLocation ? ` · ${campaign.eventLocation}` : ""}</p>
        {isOrganizer && <div className="campaign-manage-actions"><button className="button button-outline" onClick={() => setEditMode(!editMode)}>{editMode ? "Cancel editing" : "Edit fundraiser"}</button>{campaign.status === "draft" && <button className="button button-green" onClick={() => void publishCampaign()}>Publish fundraiser ↗</button>}</div>}
        {isOrganizer && editMode && <form className="edit-campaign-form" onSubmit={(e) => void saveCampaign(e)}><label>Title<input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} minLength={5} maxLength={120} required /></label><CategorySelectFields locale={locale} t={t} category={editCategory} customCategory={editCustomCategory} onCategoryChange={setEditCategory} onCustomCategoryChange={setEditCustomCategory} /><label>Story<textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} minLength={20} maxLength={5000} rows={4} required /></label><div className="field-pair"><label>Goal (KES)<input type="number" min="1" value={editTarget} onChange={(e) => setEditTarget(e.target.value)} required /></label><label>End date<input type="date" value={editEndsOn} onChange={(e) => setEditEndsOn(e.target.value)} required /></label></div><label>Visibility<select value={editAccess} onChange={(e) => setEditAccess(e.target.value as "public" | "unlisted")}><option value="public">Public</option><option value="unlisted">Unlisted</option></select></label><button className="button button-green">Save changes</button></form>}
        <div className="detail-tabs"><a href="#story">{t.story}</a><a href="#updates">{t.updates}</a><a href="#photos">{t.photos}</a><a href="#messages">{t.messages}</a></div>
        <section className="detail-section" id="story"><h2>The story behind this moment</h2><p className="story-copy">{campaign.description}</p><div className="recipient-card"><span>✳</span><div><small>THIS FUNDRAISER SUPPORTS</small><b>{isOrganizer ? `${campaign.recipientName} (hidden publicly)` : t.privateBeneficiary}</b></div></div></section>
        <section className="detail-section" id="updates"><div className="section-title-row"><h2>{t.updates}</h2><span className="count-chip">{campaign.updates.length}</span></div>{campaign.updates.length ? campaign.updates.map((u) => <article className="update-card" key={u.id}><time>{dateLabel(u.createdAt)}</time><p>{u.message}</p></article>) : <p className="muted">{t.noUpdates}</p>}{isOrganizer && <form className="inline-add" onSubmit={(e) => void addUpdate(e)}><input value={updateText} onChange={(e) => setUpdateText(e.target.value)} placeholder="Write an update for your community…" required minLength={5} maxLength={2000} /><button className="button button-outline">Post update</button></form>}
          {isOrganizer && <div className="pledge-ledger"><h3>Recorded pledges <span>{pledgeEntries.length}</span></h3>{pledgeEntries.length ? pledgeEntries.map((entry) => <div className="pledge-entry" key={entry.id}><b>{entry.displayName}</b><span>{money(entry.amountMinor)}</span><small>{entry.note || "No note"} · {dateLabel(entry.createdAt)}</small></div>) : <p className="muted">No pledges recorded yet. Pledges stay separate from confirmed payments.</p>}</div>}
        </section>
        <section className="detail-section" id="photos"><div className="section-title-row"><h2>{t.photos}</h2><span className="count-chip">{campaign.photos.length}</span></div>
          {campaign.photos.length ? <div className="photo-grid">{campaign.photos.map((p) => <figure key={p.id}><img src={p.url} alt={p.caption || "Campaign update"} /><figcaption>{p.caption}</figcaption></figure>)}</div> : <p className="muted">Photos shared by the organizer will appear here.</p>}
          {isOrganizer && <>
            <form className="inline-add" onSubmit={(e) => void addPhoto(e)}><input type="url" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder={t.photoUrl} required /><button className="button button-outline">Add photo</button></form>
            <form className="photo-upload-form" onSubmit={(e) => void uploadPhoto(e)}>
              <label htmlFor={`photo-upload-${campaign.id}`}>{t.uploadPhoto}<input id={`photo-upload-${campaign.id}`} type="file" accept="image/jpeg,image/png,image/webp" required onChange={(e) => setPhotoFile(e.currentTarget.files?.[0] ?? null)} /></label>
              <small>{photoFile?.name ?? t.photoUploadHelp}</small>
              <button className="button button-outline">{t.uploadPhotoAction}</button>
            </form>
          </>}
        </section>
        {campaign.status === "published" && <section className="detail-section" id="messages"><div className="section-title-row"><h2>{t.messages}</h2><span className="count-chip">{campaign.comments.length}</span></div>
          {campaign.comments.map((item) => <article className="comment-card" key={item.id}><span className="comment-avatar">{item.displayName.slice(0, 1).toUpperCase()}</span><div><b>{item.displayName}</b><time>{dateLabel(item.createdAt)}</time><p>{item.message}</p></div></article>)}
          <form className="comment-form" onSubmit={(e) => void addComment(e)}><h3>Leave a kind word</h3><div className="field-pair"><input aria-label={t.name} value={commentName} onChange={(e) => setCommentName(e.target.value)} placeholder={t.name} required /><input aria-label="Message" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a message…" required /></div><button className="button button-outline">Share message</button></form>
        </section>}
      </div>
      {campaign.status === "published" ? <aside className="give-card"><div className="eyebrow">BE PART OF THIS MOMENT</div><h2>{money(campaign.raisedMinor)} <span>raised</span></h2>{(campaign.raisedUsdMinor ?? 0) > 0 && <div className="pledged-summary">+ {money(campaign.raisedUsdMinor!, "USD")} USD from diaspora PayPal</div>}<div className="progress-track large"><span style={{ width: `${percent}%` }} /></div><div className="give-meta"><span><b>{percent}%</b> of {money(campaign.targetMinor)}</span><span>{campaign.contributionCount} supporters</span></div>
          {campaign.pledgeCount > 0 && <div className="pledged-summary">{money(campaign.pledgedMinor)} pledged ({campaign.pledgeCount}) — tracked separately</div>}
        <p className="payment-note">
          {selectedGatewayInfo?.configured
            ? `${selectedGatewayInfo.label} (${selectedGatewayInfo.mode}) is active in ${donateCurrency}.`
            : `${selectedGatewayInfo?.label ?? payMethod.toUpperCase()} checkout requires its API keys in .env before accepting real payments.`}
        </p>
        <form onSubmit={(e) => void (pledging ? pledge(e) : donate(e))}>
          {!pledging && (
            <div className="gateway-choice-row" role="group" aria-label="Payment method">
              {(["intasend", "paypal", "paystack"] as PaymentGateway[]).map((gw) => (
                <button
                  type="button"
                  key={gw}
                  className={`gateway-pill ${payMethod === gw ? "picked" : ""}`}
                  onClick={() => setPayMethod(gw)}
                >
                  {gw === "intasend" ? "IntaSend · KES" : gw === "paypal" ? "PayPal · USD" : "Paystack · KES"}
                </button>
              ))}
            </div>
          )}
          <div className="amount-choices">{presets.map((value) => <button type="button" key={value} className={`amount-chip ${Number(amount) === value ? "picked" : ""}`} onClick={() => setAmount(String(value))}>{money(value * 100, pledging ? "KES" : donateCurrency)}</button>)}</div>
          <label className="compact-label">{pledging ? t.amount : `Contribution (${donateCurrency})`}<div className="input-prefix"><span>{pledging ? "KES" : donateCurrency}</span><input type="number" min="1" step={donateCurrency === "USD" && !pledging ? "0.01" : "1"} required value={amount} onChange={(e) => setAmount(e.target.value)} /></div></label>
          {!pledging && payMethod === "intasend" && <label className="compact-label">M-Pesa number (optional, 2547...)<input type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="254712345678" /></label>}
          <label className="compact-label">{t.name}<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Name to display" /></label>
          {!pledging && <label className="compact-label">{t.email}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} /></label>}
          <label className="compact-label">{t.message}<textarea rows={2} value={tribute} onChange={(e) => setTribute(e.target.value)} placeholder="Share a kind word…" /></label>
          {!pledging && <label className="checkbox-line"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />{t.anonymous}</label>}
          <button className="button button-green full-width">{pledging ? t.pledgeSubmit : `Continue with ${payMethod === "intasend" ? "IntaSend" : payMethod === "paypal" ? "PayPal (USD)" : "Paystack"}`}<span>↗</span></button>
          <button type="button" className="pledge-link" onClick={() => setPledging(!pledging)}>{pledging ? "Give money instead" : "Can't give now? Make a non-payment pledge"}</button>
          {pledging && <p className="pledge-disclaimer">{t.amountOnly}</p>}
        </form>
        <div className="give-foot"><span>♧</span> {selectedGatewayInfo?.configured ? "Protected checkout powered by verified gateway webhooks." : "Non-payment pledges work now; configure gateway keys in .env to enable checkout."}</div>
        <button className="share-link" onClick={() => { void navigator.clipboard?.writeText(window.location.href); onNotice(t.copied); }}>{t.copyLink}　↗</button>
        <button className="report-link" onClick={() => setShowReport(!showReport)}>{t.report}</button>
        {showReport && <form className="report-form" onSubmit={(e) => void report(e)}><textarea value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder={t.reportReason} required minLength={10} rows={3} /><button className="button button-outline full-width">{t.sendReport}</button></form>}
      </aside> : <aside className="give-card"><div className="eyebrow">ORGANIZER PREVIEW</div><h2>{money(campaign.targetMinor)} <span>fundraising goal</span></h2><p className="muted">Organizer verification and publishing controls are not connected in this MVP. This page is not accepting contributions.</p><div className="pledged-summary">{money(campaign.pledgedMinor)} pledged · {money(campaign.raisedMinor)} confirmed paid</div></aside>}
    </div>
  </main>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
