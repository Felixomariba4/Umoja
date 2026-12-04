import React, { FormEvent, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type User = { id: string; name: string; email: string; roles: string[]; emailVerified: boolean; phoneVerified: boolean };
type PledgeEntry = { id: string; displayName: string; amountMinor: number; note: string; createdAt: string };
type Campaign = {
  id: string; organizerId: string; title: string; description: string; category: string; targetMinor: number;
  currency: "KES"; startsOn: string; endsOn: string; eventDate?: string; eventLocation?: string; coverImage?: string;
  recipientType: string; recipientName: string; access: "public" | "unlisted"; status: string;
  raisedMinor: number; contributionCount: number; pledgedMinor: number; pledgeCount: number;
  updates: { id: string; message: string; createdAt: string }[];
  photos: { id: string; url: string; caption: string }[];
  comments: { id: string; displayName: string; message: string; createdAt: string }[];
};
const categories = ["All", "Funeral & burial", "Wedding", "Initiation", "Graduation", "Birthday", "Anniversary", "Retirement", "Other"];
const copy = {
  en: {
    explore: "Explore", dashboard: "My dashboard", start: "Start a fundraiser", signIn: "Sign in",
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
    eventDate: "Celebration date", location: "Location (optional)", category: "Celebration", title: "Fundraiser title", description: "Tell the story",
    recipient: "Who will receive the support?", cover: "Cover image URL (optional)", visibility: "Who can find this fundraiser?",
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
    explore: "Gundua", dashboard: "Dashibodi yangu", start: "Anzisha mchango", signIn: "Ingia",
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
    eventDate: "Tarehe ya sherehe", location: "Mahali (si lazima)", category: "Sherehe", title: "Jina la mchango", description: "Eleza hadithi",
    recipient: "Nani atapokea msaada?", cover: "Kiungo cha picha (si lazima)", visibility: "Nani anaweza kupata mchango huu?",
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
type Locale = keyof typeof copy;
const money = (minor: number) => new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Math.floor(minor / 100));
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
  const [screen, setScreen] = useState(window.location.pathname === "/dashboard" ? "dashboard" : window.location.pathname === "/create" ? "create" : window.location.pathname === "/signin" ? "signin" : window.location.pathname === "/about" ? "about" : "home");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");

  const refresh = async () => {
    try {
      const [{ campaigns: all }, { user: account }] = await Promise.all([
        api<{ campaigns: Campaign[] }>("/api/campaigns"),
        api<{ user: User | null }>("/api/auth/me"),
      ]);
      setCampaigns(all);
      setUser(account);
    } catch (e) { setError(e instanceof Error ? e.message : "API is unavailable."); }
  };
  useEffect(() => {
    void refresh();
    const path = window.location.pathname;
    if (path.startsWith("/campaign/")) {
      const id = decodeURIComponent(path.slice("/campaign/".length));
      api<{ campaign: Campaign }>(`/api/campaigns/${encodeURIComponent(id)}`).then((res) => setSelected(res.campaign)).catch((e) => setError(e.message));
      setScreen("campaign");
    }
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js");
  }, []);
  const navigate = (to: string) => {
    window.history.pushState({}, "", to);
    const path = new URL(to, window.location.origin).pathname;
    setScreen(path === "/create" ? "create" : path === "/dashboard" ? "dashboard" : path === "/signin" ? "signin" : path === "/about" ? "about" : "home");
    setSelected(null); setNotice(""); setError("");
    if (path === "/") void refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname;
      if (path.startsWith("/campaign/")) {
        setScreen("campaign");
        api<{ campaign: Campaign }>(`/api/campaigns/${encodeURIComponent(path.slice("/campaign/".length))}`).then((r) => setSelected(r.campaign)).catch((e) => setError(e.message));
      } else setScreen(path === "/create" ? "create" : path === "/dashboard" ? "dashboard" : path === "/signin" ? "signin" : path === "/about" ? "about" : "home");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const openCampaign = async (id: string) => {
    try {
      const { campaign } = await api<{ campaign: Campaign }>(`/api/campaigns/${encodeURIComponent(id)}`);
      setSelected(campaign); setScreen("campaign"); window.history.pushState({}, "", `/campaign/${encodeURIComponent(id)}`); window.scrollTo(0, 0);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open fundraiser."); }
  };
  const visibleCampaigns = useMemo(() => campaigns.filter((c) => filter === "All" || c.category === filter), [campaigns, filter]);
  const alertMessage = (message: string, isError = false) => { setNotice(isError ? "" : message); setError(isError ? message : ""); };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const fd = new FormData(event.currentTarget);
    const payload = Object.fromEntries(fd.entries());
    for (const key of ["phone", "gender"]) if (!payload[key]) delete payload[key];
    try {
      const path = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const response = await api<{ user: User; verification?: string }>(path, { method: "POST", body: JSON.stringify(payload) });
      setUser(response.user); navigate("/");
      alertMessage(response.verification || "You are signed in.");
    } catch (e) { setError(e instanceof Error ? e.message : "Sign-in failed."); }
    finally { setBusy(false); }
  };
  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const fd = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(fd.entries());
    payload.targetMinor = Math.round(Number(payload.targetMinor) * 100);
    payload.access = fd.get("access") === "public" ? "public" : "unlisted";
    payload.recipientType = "beneficiary";
    payload.startsOn = new Date().toISOString().slice(0, 10);
    for (const key of ["eventDate", "coverImage", "eventLocation", "customCategory"]) if (!payload[key]) delete payload[key];
    try {
      const response = await api<{ campaign: Campaign; message: string }>("/api/campaigns", { method: "POST", body: JSON.stringify(payload) });
      alertMessage(response.message); setScreen("dashboard"); window.history.pushState({}, "", "/dashboard");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save your fundraiser."); }
    finally { setBusy(false); }
  };
  const logout = async () => { await api("/api/auth/logout", { method: "POST" }).catch(() => undefined); setUser(null); void refresh(); };

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }} aria-label="Umoja home"><span className="brand-mark">u</span><span>umoja</span></a>
      <nav className="desktop-nav" aria-label="Main navigation">
        <button className={`nav-link ${screen === "home" ? "active" : ""}`} onClick={() => { navigate("/#discover"); window.setTimeout(() => document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" }), 0); }}>{t.explore}</button>
        {user && <button className="nav-link" onClick={() => navigate("/dashboard")}>{t.dashboard}</button>}
      </nav>
      <div className="top-actions">
        <button className="language-toggle" onClick={() => setLocale(locale === "en" ? "sw" : "en")} aria-label="Change language">{locale === "en" ? "EN" : "SW"} <span>⌄</span></button>
        {user ? <button className="avatar-button" onClick={() => navigate("/dashboard")} aria-label="Open dashboard">{user.name.slice(0, 1).toUpperCase()}</button> : <button className="signin-link" onClick={() => { setAuthMode("login"); navigate("/signin"); }}>{t.signIn}</button>}
        <button className="button button-dark header-cta" onClick={() => user ? navigate("/create") : (setAuthMode("register"), navigate("/signin"))}>{t.start}<span aria-hidden="true">↗</span></button>
      </div>
    </header>
    {(notice || error) && <div className={`flash ${error ? "flash-error" : ""}`} role="status">{error || notice}<button onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss">×</button></div>}

    {screen === "home" && <main>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot"></span>{t.eyebrow}</div>
          <h1>{t.hero}</h1>
          <p>{t.intro}</p>
          <div className="hero-actions"><button className="button button-green" onClick={() => document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" })}>{t.discover}<span>↓</span></button><button className="button button-text" onClick={() => user ? navigate("/create") : (setAuthMode("register"), navigate("/signin"))}>{t.create}<span>↗</span></button></div>
          <div className="hero-note"><span className="note-icon">✳</span><span><b>Built on harambee.</b><br />Together, we make it possible.</span></div>
        </div>
        <div className="hero-art" aria-label="A joyful community gathered together">
          <div className="art-sun"></div><div className="art-label"><span>01 — 08</span><span>FOR EVERY MOMENT</span></div>
          <div className="art-quote">“It takes a<br /><em>community.</em>”</div>
          <div className="art-people"><span className="person person-a">●</span><span className="person person-b">●</span><span className="person person-c">●</span><span className="person person-d">●</span><span className="person person-e">●</span><span className="person person-f">●</span></div>
          <div className="art-sticker">A little from<br />many, means<br /><b>a lot.</b></div>
        </div>
      </section>
      <section className="trust-strip"><div><span className="strip-icon">♡</span><span><b>Made for community</b><small>For life's important moments</small></span></div><div><span className="strip-icon">⌁</span><span><b>Clear by design</b><small>Know what is pledged and paid</small></span></div><div><span className="strip-icon">✦</span><span><b>People-first always</b><small>Give in your own way</small></span></div></section>
      <section className="discover-section" id="discover">
        <div className="section-top"><div><div className="eyebrow">A REASON TO COME TOGETHER</div><h2>{t.active}<span className="heading-period">.</span></h2></div><button className="button button-outline" onClick={() => user ? navigate("/create") : (setAuthMode("register"), navigate("/signin"))}>{t.create}<span>↗</span></button></div>
        <div className="filter-row" role="group" aria-label="Filter by celebration">{categories.map((category) => <button key={category} className={`filter-chip ${filter === category ? "selected" : ""}`} onClick={() => setFilter(category)}>{category}</button>)}</div>
        {campaigns.length === 0 ? <div className="empty-community"><div className="empty-symbol">✳</div><div><h3>{t.noCampaigns}</h3><p>{t.noCampaignsSub}</p><button className="button button-green" onClick={() => user ? navigate("/create") : (setAuthMode("register"), navigate("/signin"))}>{t.start}<span>↗</span></button></div><div className="empty-side">YOUR<br />COMMUNITY<br />STARTS HERE</div></div> :
          <div className="campaign-grid">{visibleCampaigns.map((campaign, index) => <CampaignCard key={campaign.id} campaign={campaign} index={index} t={t} onOpen={() => void openCampaign(campaign.id)} />)}
            {visibleCampaigns.length === 0 && <div className="empty-filter">{t.empty}</div>}</div>}
      </section>
      <section className="closing-band"><div className="closing-star">✳</div><div><div className="eyebrow">UMOJA MEANS TOGETHER</div><h2>{t.learn}<br /><em>And that's everything.</em></h2></div><button className="button button-cream" onClick={() => user ? navigate("/create") : (setAuthMode("register"), navigate("/signin"))}>{t.start}<span>↗</span></button></section>
    </main>}

    {screen === "signin" && <main className="form-page"><div className="form-aside"><div className="eyebrow">A COMMUNITY IS WAITING</div><h1>{authMode === "login" ? t.loginTitle : t.registerTitle}<em>.</em></h1><p>Bring people together around the moments that matter.</p><div className="aside-scribble">pamoja<br /><span>together</span></div></div><form className="panel-form" onSubmit={(e) => void submitAuth(e)}><h2>{authMode === "login" ? t.loginTitle : t.registerTitle}</h2><p className="muted">Your account is yours. Your community is welcome.</p>
      {authMode === "register" && <label>{t.name}<input name="name" required minLength={2} maxLength={100} autoComplete="name" /></label>}
      <label>{t.email}<input name="email" type="email" placeholder={t.emailPlaceholder} required autoComplete="email" /></label>
      {authMode === "register" && <label>Phone number (optional)<input name="phone" type="tel" autoComplete="tel" placeholder="+254…" /></label>}
      {authMode === "register" && <label>Gender (optional)<select name="gender" defaultValue=""><option value="">Prefer not to say</option><option value="woman">Woman</option><option value="man">Man</option><option value="non_binary">Non-binary</option><option value="self_described">Self-described</option></select></label>}
      <label>{t.password}<input name="password" type="password" required minLength={authMode === "register" ? 12 : 1} autoComplete={authMode === "register" ? "new-password" : "current-password"} /></label>
      <button className="button button-green full-width" disabled={busy}>{busy ? "…" : authMode === "login" ? t.login : t.register}<span>↗</span></button>
      <p className="form-switch">{authMode === "login" ? "New to Umoja?" : "Already have an account?"} <button type="button" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>{authMode === "login" ? t.register : t.login}</button></p>
      <p className="privacy-note">By continuing, you agree to treat every community with dignity. We never ask for identity document images.</p>
    </form></main>}

    {screen === "dashboard" && <main className="content-page"><div className="page-heading"><div><div className="eyebrow">YOUR UMOJA SPACE</div><h1>{t.dashboard}<span className="heading-period">.</span></h1><p className="muted">{user ? `Karibu, ${user.name}.` : "Sign in to manage your fundraisers."}</p></div><div className="heading-actions">{user && <button className="button button-outline" onClick={() => void logout()}>{t.signOut}</button>}<button className="button button-green" onClick={() => user ? navigate("/create") : (setAuthMode("login"), navigate("/signin"))}>{t.start}<span>↗</span></button></div></div>
      {!user ? <div className="empty-state"><h2>Sign in to see your fundraisers.</h2><button className="button button-green" onClick={() => { setAuthMode("login"); navigate("/signin"); }}>{t.signIn}</button></div> :
        <Dashboard user={user} onCreate={() => navigate("/create")} onOpen={openCampaign} onNotice={alertMessage} />}
    </main>}

    {screen === "create" && <main className="content-page narrow-page"><button className="back-link" onClick={() => navigate("/dashboard")}>← {t.dashboard}</button><div className="eyebrow">A GOOD THING STARTS HERE</div><h1>{t.createTitle}<span className="heading-period">.</span></h1><p className="muted">Share your occasion, set a clear goal, and invite your people in.</p>
      {!user ? <div className="verification-callout"><b>Sign in first</b><p>Create an organizer account to save your fundraiser.</p><button className="button button-green" onClick={() => { setAuthMode("register"); navigate("/signin"); }}>{t.register}<span>↗</span></button></div> :
        <form className="create-form" onSubmit={(e) => void submitCreate(e)}>
          <div className="form-section-label"><span>01</span> YOUR STORY</div>
          <label>{t.title}<input name="title" required minLength={5} maxLength={120} placeholder="e.g. Celebrating Amina & Brian" /></label>
          <div className="field-pair"><label>{t.category}<select name="category" required>{categories.slice(1).map((cat) => <option key={cat} value={cat}>{cat}</option>)}</select></label><label>{t.target}<div className="input-prefix"><span>KES</span><input name="targetMinor" type="number" min="1" step="1" required placeholder="250,000" /></div></label></div>
          <label>{t.description}<textarea name="description" required minLength={20} maxLength={5000} rows={5} placeholder="Tell people who this is for and why this moment matters…" /></label>
          <div className="form-section-label"><span>02</span> THE DETAILS</div>
          <div className="field-pair"><label>{t.eventDate}<input name="eventDate" type="date" /></label><label>{t.endDate}<input name="endsOn" type="date" min={new Date().toISOString().slice(0, 10)} required /></label></div>
          <label>{t.location}<input name="eventLocation" maxLength={200} placeholder="Town, county" /></label>
          <label>{t.cover}<input name="coverImage" type="url" placeholder="https://…" /></label>
          <label>Custom celebration name (optional)<input name="customCategory" maxLength={80} placeholder="Name your celebration" /></label>
          <label>{t.recipient}<input name="recipientName" required minLength={2} maxLength={120} placeholder="Person, family or group" /></label>
          <div className="form-section-label"><span>03</span> SHARE WITH YOUR COMMUNITY</div>
          <fieldset><legend>{t.visibility}</legend><label className="radio-line"><input type="radio" name="access" value="public" defaultChecked />{t.public}</label><label className="radio-line"><input type="radio" name="access" value="unlisted" />{t.unlisted}</label></fieldset>
          <div className="verification-callout"><span className="callout-symbol">i</span><p>Campaigns are saved as drafts. Verified email and phone are required to publish; verification delivery is not configured in this MVP.</p></div>
          <button className="button button-green full-width" disabled={busy}>{busy ? "Saving…" : t.saveDraft}<span>↗</span></button>
        </form>}
    </main>}

    {screen === "about" && <main className="content-page about-page">
      <div className="eyebrow">ROOTED IN COMMUNITY</div>
      <h1>About Umoja<span className="heading-period">.</span></h1>
      <p className="about-intro">Umoja brings people together around life's important moments. We make it easier for communities to share stories, offer support, and celebrate together.</p>
      <section className="about-contact" aria-labelledby="contact-heading">
        <div><div className="eyebrow">WE'RE HERE TO HELP</div><h2 id="contact-heading">Get in touch</h2><p className="muted">Have a question or want to reach our team? Contact us by email or WhatsApp.</p></div>
        <div className="contact-options">
          <a className="contact-option" href="mailto:omariba336@gmail.com"><span aria-hidden="true">✉</span><span><small>Email us</small><b>omariba336@gmail.com</b></span><span aria-hidden="true">↗</span></a>
          <a className="contact-option" href="https://wa.me/254142286012" target="_blank" rel="noreferrer"><span aria-hidden="true">◉</span><span><small>WhatsApp us</small><b>0142286012</b></span><span aria-hidden="true">↗</span></a>
        </div>
      </section>
    </main>}

    {screen === "campaign" && selected && <CampaignDetail campaign={selected} viewer={user} t={t} onBack={() => navigate("/")} onRefresh={() => void api<{ campaign: Campaign }>(`/api/campaigns/${selected.id}`).then((r) => setSelected(r.campaign)).catch(() => undefined)} onNotice={alertMessage} />}
    <footer><a className="brand footer-brand" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }}><span className="brand-mark">u</span><span>umoja</span></a><span>Rooted in community. Made for everyone.</span><div><a href="#discover" onClick={(e) => { e.preventDefault(); navigate("/#discover"); window.setTimeout(() => document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" }), 0); }}>Explore</a><button className="footer-link" onClick={() => navigate("/about")}>About &amp; contact</button><span>© Umoja 2026</span></div></footer>
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <button onClick={() => navigate("/")} className={screen === "home" && window.location.hash !== "#discover" ? "mobile-active" : ""}><span aria-hidden="true">⌂</span>Home</button>
      <button onClick={() => { navigate("/#discover"); window.setTimeout(() => document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" }), 0); }} className={screen === "home" && window.location.hash === "#discover" ? "mobile-active" : ""}><span aria-hidden="true">⌕</span>Explore</button>
      <button onClick={() => user ? navigate("/dashboard") : (setAuthMode("login"), navigate("/signin"))} className={screen === "dashboard" || screen === "signin" ? "mobile-active" : ""}><span aria-hidden="true">◉</span>My account</button>
    </nav>
  </div>;
}

function CampaignCard({ campaign, index, t, onOpen }: { campaign: Campaign; index: number; t: typeof copy.en; onOpen: () => void }) {
  const percent = Math.min(100, Math.round(campaign.raisedMinor / campaign.targetMinor * 100));
  return <article className={`campaign-card card-${index % 3}`} onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onOpen()}>
    <div className="card-image" style={campaign.coverImage ? { backgroundImage: `url("${campaign.coverImage}")` } : undefined}>
      {!campaign.coverImage && <div className={`card-art card-art-${index % 3}`}><span className="card-art-shape">✳</span><span className="card-art-type">{campaign.category.toUpperCase()}</span></div>}
      <span className="category-tag">{campaign.category}</span><button className="card-arrow" aria-label={`Open ${campaign.title}`}>↗</button>
    </div>
    <div className="card-body"><div className="organizer-line"><span className="organizer-dot">{campaign.recipientName.slice(0, 1).toUpperCase()}</span><span>For {campaign.recipientName}</span><span className="verified-mini">✦</span></div><h3>{campaign.title}</h3><p className="card-description">{campaign.description}</p>
      <div className="progress-meta"><b>{money(campaign.raisedMinor)}</b><span>{t.raised}</span><span className="progress-goal">{t.goal} {money(campaign.targetMinor)}</span></div><div className="progress-track"><span style={{ width: `${percent}%` }} /></div>
      {campaign.pledgedMinor > 0 && <div className="pledged-summary">{money(campaign.pledgedMinor)} pledged separately · not included in amount raised</div>}
      <div className="card-bottom"><span><b>{percent}%</b> {t.goal}</span><span>{campaign.contributionCount} {t.supporters}</span><span>Until {dateLabel(campaign.endsOn)}</span></div>
    </div>
  </article>;
}

function Dashboard({ user, onCreate, onOpen, onNotice }: { user: User; onCreate: () => void; onOpen: (id: string) => void; onNotice: (message: string, isError?: boolean) => void }) {
  const [items, setItems] = useState<Campaign[]>([]);
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api<{ campaigns: Campaign[]; verified: boolean }>("/api/dashboard/campaigns").then((r) => { setItems(r.campaigns); setVerified(r.verified); }).catch((e) => onNotice(e.message, true)).finally(() => setLoading(false)); }, []);
  return <div className="dashboard-body">
    <div className="dashboard-welcome"><div className="welcome-avatar">{user.name.slice(0, 1).toUpperCase()}</div><div><b>Welcome to your community space</b><span>{user.email}</span></div><span className="verification-state">○ Contact verification pending</span></div>
    {!verified && <div className="verification-callout"><span className="callout-symbol">!</span><p>Verify your email and phone before publishing. Delivery of verification codes is not connected yet. You can save drafts in the meantime.</p></div>}
    <div className="dashboard-section-heading"><div><h2>Your fundraisers</h2><p className="muted">Pledges and payments are shown separately.</p></div><button className="button button-green" onClick={onCreate}>＋ Start a fundraiser</button></div>
    {loading ? <p className="muted">Loading your fundraisers…</p> : items.length ? <div className="dashboard-list">{items.map((c) => <button className="dashboard-row" key={c.id} onClick={() => onOpen(c.id)}><span className="row-category">{c.category.slice(0, 1)}</span><span className="row-title"><b>{c.title}</b><small>Ends {dateLabel(c.endsOn)} · {c.access === "unlisted" ? "Unlisted" : "Public"}</small></span><span className={`status-pill status-${c.status}`}>{c.status}</span><span className="row-raised">{money(c.raisedMinor)}<small>confirmed paid</small>{c.pledgedMinor > 0 && <small>{money(c.pledgedMinor)} pledged separately</small>}</span><span>↗</span></button>)}</div> :
      <div className="empty-state"><div className="empty-symbol">✳</div><h2>Your first fundraiser starts with a story.</h2><p>Bring your people together around a moment that matters.</p><button className="button button-green" onClick={onCreate}>Create a fundraiser<span>↗</span></button></div>}
    {user.roles.includes("admin") && <AdminTools onNotice={onNotice} />}
  </div>;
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

function CampaignDetail({ campaign, viewer, t, onBack, onRefresh, onNotice }: { campaign: Campaign; viewer: User | null; t: typeof copy.en; onBack: () => void; onRefresh: () => void; onNotice: (message: string, isError?: boolean) => void }) {
  const [amount, setAmount] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [anonymous, setAnonymous] = useState(false);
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
  const [pledgeEntries, setPledgeEntries] = useState<PledgeEntry[]>([]);
  const isOrganizer = viewer?.id === campaign.organizerId || viewer?.roles.includes("admin");
  const percent = Math.min(100, Math.round(campaign.raisedMinor / campaign.targetMinor * 100));
  useEffect(() => {
    if (isOrganizer) void api<{ pledges: PledgeEntry[] }>(`/api/campaigns/${campaign.id}/pledges`).then((r) => setPledgeEntries(r.pledges)).catch(() => undefined);
  }, [campaign.id, isOrganizer]);

  const donate = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await api(`/api/campaigns/${campaign.id}/contributions/checkout`, { method: "POST", body: JSON.stringify({ amountMinor: Math.round(Number(amount) * 100), email, displayName, anonymous, tribute }) });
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
        <div className="detail-cover" style={campaign.coverImage ? { backgroundImage: `url("${campaign.coverImage}")` } : undefined}><span className="category-tag">{campaign.category}</span>{!campaign.coverImage && <span className="detail-art">✳</span>}<span className="detail-cover-caption">TOGETHER, WE CAN</span></div>
        <div className="organizer-line detail-organizer"><span className="organizer-dot">{campaign.recipientName.slice(0, 1).toUpperCase()}</span><span>Organized for <b>{campaign.recipientName}</b></span></div>
        <h1>{campaign.title}</h1><p className="detail-subtitle">{campaign.category}{campaign.eventDate ? ` · ${dateLabel(campaign.eventDate)}` : ""}{campaign.eventLocation ? ` · ${campaign.eventLocation}` : ""}</p>
        {isOrganizer && <div className="campaign-manage-actions"><button className="button button-outline" onClick={() => setEditMode(!editMode)}>{editMode ? "Cancel editing" : "Edit fundraiser"}</button>{campaign.status === "draft" && <button className="button button-green" onClick={() => void publishCampaign()}>Publish fundraiser ↗</button>}</div>}
        {isOrganizer && editMode && <form className="edit-campaign-form" onSubmit={(e) => void saveCampaign(e)}><label>Title<input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} minLength={5} maxLength={120} required /></label><label>Story<textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} minLength={20} maxLength={5000} rows={4} required /></label><div className="field-pair"><label>Goal (KES)<input type="number" min="1" value={editTarget} onChange={(e) => setEditTarget(e.target.value)} required /></label><label>End date<input type="date" value={editEndsOn} onChange={(e) => setEditEndsOn(e.target.value)} required /></label></div><label>Visibility<select value={editAccess} onChange={(e) => setEditAccess(e.target.value as "public" | "unlisted")}><option value="public">Public</option><option value="unlisted">Unlisted</option></select></label><button className="button button-green">Save changes</button></form>}
        <div className="detail-tabs"><a href="#story">{t.story}</a><a href="#updates">{t.updates}</a><a href="#photos">{t.photos}</a><a href="#messages">{t.messages}</a></div>
        <section className="detail-section" id="story"><h2>The story behind this moment</h2><p className="story-copy">{campaign.description}</p><div className="recipient-card"><span>✳</span><div><small>THIS FUNDRAISER SUPPORTS</small><b>{campaign.recipientName}</b></div></div></section>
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
      {campaign.status === "published" ? <aside className="give-card"><div className="eyebrow">BE PART OF THIS MOMENT</div><h2>{money(campaign.raisedMinor)} <span>raised</span></h2><div className="progress-track large"><span style={{ width: `${percent}%` }} /></div><div className="give-meta"><span><b>{percent}%</b> of {money(campaign.targetMinor)}</span><span>{campaign.contributionCount} supporters</span></div>
          {campaign.pledgeCount > 0 && <div className="pledged-summary">{money(campaign.pledgedMinor)} pledged ({campaign.pledgeCount}) — tracked separately</div>}
        <p className="payment-note">{t.liveOff}</p>
        <form onSubmit={(e) => void (pledging ? pledge(e) : donate(e))}>
          <div className="amount-choices">{[500, 1000, 2500].map((value) => <button type="button" key={value} className={`amount-chip ${Number(amount) === value ? "picked" : ""}`} onClick={() => setAmount(String(value))}>{money(value * 100)}</button>)}</div>
          <label className="compact-label">{t.amount}<div className="input-prefix"><span>KES</span><input type="number" min="1" required value={amount} onChange={(e) => setAmount(e.target.value)} /></div></label>
          <label className="compact-label">{t.name}<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Name to display" /></label>
          {!pledging && <label className="compact-label">{t.email}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} /></label>}
          <label className="compact-label">{t.message}<textarea rows={2} value={tribute} onChange={(e) => setTribute(e.target.value)} placeholder="Share a kind word…" /></label>
          {!pledging && <label className="checkbox-line"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />{t.anonymous}</label>}
          <button className="button button-green full-width">{pledging ? t.pledgeSubmit : t.donate}<span>↗</span></button>
          <button type="button" className="pledge-link" onClick={() => setPledging(!pledging)}>{pledging ? "Give money instead" : "Can't give now? Make a non-payment pledge"}</button>
          {pledging && <p className="pledge-disclaimer">{t.amountOnly}</p>}
        </form>
        <div className="give-foot"><span>♧</span> Your kindness stays in your hands. Giving is currently unavailable.</div>
        <button className="share-link" onClick={() => { void navigator.clipboard?.writeText(window.location.href); onNotice(t.copied); }}>{t.copyLink}　↗</button>
        <button className="report-link" onClick={() => setShowReport(!showReport)}>{t.report}</button>
        {showReport && <form className="report-form" onSubmit={(e) => void report(e)}><textarea value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder={t.reportReason} required minLength={10} rows={3} /><button className="button button-outline full-width">{t.sendReport}</button></form>}
      </aside> : <aside className="give-card"><div className="eyebrow">ORGANIZER PREVIEW</div><h2>{money(campaign.targetMinor)} <span>fundraising goal</span></h2><p className="muted">Organizer verification and publishing controls are not connected in this MVP. This page is not accepting contributions.</p><div className="pledged-summary">{money(campaign.pledgedMinor)} pledged · {money(campaign.raisedMinor)} confirmed paid</div></aside>}
    </div>
  </main>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
