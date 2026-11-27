import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./admin.css";
import {
  ArrowDownLeft, ArrowUpRight, Bell, BriefcaseBusiness, Check, ChevronDown, CircleDollarSign,
  Compass, Flag, Handshake, LayoutDashboard, LogOut, Menu, MessageCircle, Plus, Search, Settings2,
  ShieldCheck, Sparkles, Users, X,
} from "lucide-react";
import "./style.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000/api";
const roles = ["investor", "startup", "freelancer"];
const cash = (n) => `$${Number(n || 0).toLocaleString()}`;

async function request(path, { token, ...options } = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || "Something went wrong. Please try again.");
  return body;
}

function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem("oneorbit-session")); } catch { return null; }
  });
  const [page, setPage] = useState("Overview");
  const [data, setData] = useState({ discover: [], projects: [], requests: [], applications: [], notifications: [], messages: [], adminReports: [], adminUsers: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState("");
  const [mobileNav, setMobileNav] = useState(false);

  const load = async () => {
    if (!session?.access_token) return;
    setBusy(true);
    setError("");
    try {
      const [notifications, messages] = await Promise.all([
        request("/notifications", { token: session.access_token }),
        request("/messages", { token: session.access_token }),
      ]);
      if (session.user?.role === "admin") {
        const [adminReports, adminUsers] = await Promise.all([
          request("/admin/reports", { token: session.access_token }),
          request("/admin/users", { token: session.access_token }),
        ]);
        setData({ discover: [], projects: [], requests: [], applications: [], notifications, messages, adminReports, adminUsers });
      } else {
        const [discover, projects, requests, applications] = await Promise.all([
          request("/discover", { token: session.access_token }),
          request("/projects", { token: session.access_token }),
          request("/investment-requests", { token: session.access_token }),
          request("/applications", { token: session.access_token }),
        ]);
        setData({ discover, projects, requests, applications, notifications, messages, adminReports: [], adminUsers: [] });
      }
      const fresh = await request("/auth/me", { token: session.access_token });
      setSession((current) => ({ ...current, user: fresh }));
    } catch (e) {
      setError(e.message);
      if (e.message.includes("authentication")) logout();
    } finally { setBusy(false); }
  };

  useEffect(() => { load(); }, [session?.access_token]);

  const logout = () => {
    localStorage.removeItem("oneorbit-session");
    setSession(null);
    setPage("Overview");
    setData({ discover: [], projects: [], requests: [], applications: [], notifications: [], messages: [], adminReports: [], adminUsers: [] });
  };

  const login = async (form, mode) => {
    const result = await request(mode === "register" ? "/auth/register" : "/auth/login", {
      method: "POST", body: JSON.stringify(form),
    });
    localStorage.setItem("oneorbit-session", JSON.stringify(result));
    setSession(result);
    setModal("");
  };

  if (!session?.access_token) {
    return <AuthScreen onSubmit={login} error={error} setError={setError} />;
  }

  const role = session.user?.role || "startup";
  const profile = session.user?.profile || {};
  const nav = role === "admin" ? [
    { title: "Administration", items: [
      { name: "Overview", icon: LayoutDashboard },
      { name: "Moderation", icon: Flag },
      { name: "Members", icon: ShieldCheck },
    ] },
    { title: "Account", items: [{ name: "Messages", icon: MessageCircle }, { name: "Notifications", icon: Bell }] },
  ] : [
    { title: "Workspace", items: [
      { name: "Overview", icon: LayoutDashboard },
      { name: role === "freelancer" ? "Find projects" : "Discover", icon: Compass },
      ...(role === "startup" ? [{ name: "My projects", icon: BriefcaseBusiness }] : []),
      { name: role === "investor" ? "My interests" : role === "startup" ? "Investor interest" : "My applications", icon: Handshake },
      { name: "Messages", icon: MessageCircle },
    ] },
    { title: "Account", items: [{ name: "My profile", icon: Users }, { name: "Notifications", icon: Bell }] },
  ];

  const filtered = data.discover.filter((item) => {
    const text = `${item.name || item.title} ${item.profile?.industry || ""} ${item.profile?.skills || ""} ${item.profile?.industries || ""}`.toLowerCase();
    return text.includes(query.toLowerCase());
  });

  const act = async (path, body = {}, method = "POST") => {
    try {
      await request(path, { token: session.access_token, method, body: JSON.stringify(body) });
      setModal("");
      await load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><Sparkles size={18} /></div><span>oneorbit</span></div>
        <div className="workspace-switch"><div className="workspace-icon">{session.user?.name?.slice(0, 1).toUpperCase()}</div><div className="workspace-copy"><strong>{session.user?.name}</strong><small>{role} workspace</small></div><ChevronDown size={15} /></div>
        {nav.map((section) => <div className="nav-section" key={section.title}><div className="nav-label">{section.title}</div>
          {section.items.map(({ name, icon: Icon }) => <button key={name} className={`nav-item ${page === name ? "active" : ""}`} onClick={() => { setPage(name); setMobileNav(false); }}><Icon size={17} /><span>{name}</span>{name === "Notifications" && data.notifications.some((n) => !n.is_read) && <i className="notification-dot" />}</button>)}
        </div>)}
        <div className="sidebar-bottom"><div className="help-card"><div className="help-spark"><Sparkles size={15} /></div><strong>Good things happen together.</strong><span>Your next great connection is one introduction away.</span></div><button className="nav-item" onClick={logout}><LogOut size={17} /><span>Sign out</span></button></div>
      </aside>
      {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close menu" />}
      <main className="main-area">
        <header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)}><Menu size={19} /></button><div className="breadcrumb">Workspace <span>/</span> <b>{page}</b></div><div className="top-actions"><button className="icon-btn notification-trigger" onClick={() => setPage("Notifications")}><Bell size={18} />{data.notifications.some((n) => !n.is_read) && <i />}</button><div className="avatar">{session.user?.name?.slice(0, 1).toUpperCase()}</div></div></header>
        <div className="page-content">
          {error && <div className="alert"><span>{error}</span><button onClick={() => setError("")}><X size={15} /></button></div>}
          {page === "Overview" && (role === "admin" ? <AdminOverview data={data} setPage={setPage} /> : <Overview role={role} profile={profile} data={data} busy={busy} setPage={setPage} setModal={setModal} />)}
          {page === "Discover" || page === "Find projects" ? <Discovery role={role} items={filtered} query={query} setQuery={setQuery} onAct={act} setModal={setModal} /> : null}
          {page === "My projects" && <ProjectList data={data} role={role} setModal={setModal} />}
          {(page === "My interests" || page === "Investor interest" || page === "My applications") && <Requests role={role} data={data} onAct={act} />}
          {page === "My profile" && <Profile role={role} profile={profile} onSave={(body) => act("/profile", body, "PUT")} />}
          {page === "Notifications" && <Notifications items={data.notifications} onRead={(id) => act(`/notifications/${id}/read`, {})} />}
          {page === "Messages" && <Messages items={data.messages} session={session} onSend={(body) => act("/messages", body)} />}
          {page === "Moderation" && <AdminModeration reports={data.adminReports} onAct={act} />}
          {page === "Members" && <AdminMembers members={data.adminUsers} onAct={act} />}
        </div>
      </main>
      {modal === "project" && <ProjectModal onClose={() => setModal("")} onSave={(body) => act("/projects", body)} />}
      {modal?.type === "interest" && <ActionModal title="Express investment interest" subtitle="Send a note to the startup to open a conversation." onClose={() => setModal("")} onSave={(message) => act(`/investment-requests/${modal.targetId}`, { message })} />}
      {modal?.type === "apply" && <ActionModal title="Apply to this project" subtitle="Tell the startup why you’re a great fit." onClose={() => setModal("")} onSave={(message) => act(`/projects/${modal.targetId}/apply`, { message })} />}
      {modal?.type === "report" && <ReportModal onClose={() => setModal("")} onSave={(reason) => act(`/reports/${modal.targetId}`, { reason })} />}
    </div>
  );
}

function AuthScreen({ onSubmit, error, setError }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "startup" });
  const [loading, setLoading] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setLoading(true); setError("");
    try { await onSubmit(form, mode); } catch (err) { setError(err.message); } finally { setLoading(false); }
  };
  return <div className="auth-page"><div className="auth-left"><div className="brand light"><div className="brand-mark"><Sparkles size={18} /></div><span>oneorbit</span></div><div className="auth-pitch"><div className="eyebrow"><span className="eyebrow-line" /> THE PEOPLE BEHIND WHAT'S NEXT</div><h1>Big ideas need<br />the <em>right people.</em></h1><p>Capital, talent and ambition — in one orbit. Meet the people who can move your vision forward.</p><div className="orbit-art"><div className="orbit-ring ring-one" /><div className="orbit-ring ring-two" /><div className="orbit-center"><Sparkles size={25} /></div><div className="orbit-node node-investor"><CircleDollarSign size={17} /><span>Investors</span></div><div className="orbit-node node-startup"><ArrowUpRight size={17} /><span>Startups</span></div><div className="orbit-node node-talent"><Users size={17} /><span>Talent</span></div></div></div><div className="auth-footer">A little closer to your next big thing. <span>© 2025 OneOrbit</span></div></div>
    <div className="auth-right"><div className="auth-form-wrap"><div className="auth-form-heading"><div className="auth-kicker">YOUR NEXT CHAPTER STARTS HERE</div><h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2><p>{mode === "login" ? "Pick up where your next big thing begins." : "Join a community built to move ideas forward."}</p></div>
      {error && <div className="alert">{error}</div>}<form onSubmit={submit} className="auth-form">
        {mode === "register" && <><label>Your name<input required minLength="2" placeholder="e.g. Alex Morgan" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>I’m here as<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{roles.map((r) => <option value={r} key={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}</select></label></>}
        <label>Email address<input required type="email" placeholder="you@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label><label>Password<input required type="password" minLength="10" placeholder="At least 10 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <button className="btn-primary full" disabled={loading}>{loading ? "One moment..." : mode === "login" ? "Sign in" : "Create account"}<ArrowUpRight size={16} /></button>
      </form><div className="auth-switch">{mode === "login" ? "New to OneOrbit?" : "Already have an account?"} <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "Create an account" : "Sign in"}</button></div>
      <div className="trust-note"><span><Check size={13} /></span> Your information is private and secure.</div>
    </div><div className="auth-right-footer">By continuing, you agree to our Terms of Service and Privacy Policy.</div></div>
  </div>;
}

function Overview({ role, profile, data, busy, setPage, setModal }) {
  const title = role === "investor" ? "Find your next" : role === "startup" ? "Build your next" : "Make your next";
  const accent = role === "investor" ? "investment" : role === "startup" ? "breakthrough" : "move";
  const count = role === "investor" ? data.discover.length : role === "startup" ? data.projects.length : data.applications.length;
  const subtitle = role === "investor" ? "Discover founders building tomorrow." : role === "startup" ? "The right people change everything." : "Great projects are waiting for you.";
  return <><div className="welcome-row"><div><div className="date-line">YOUR WORKSPACE <span>·</span> {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase()}</div><h1>{title} <em>{accent}.</em></h1><p>{subtitle}</p></div><button className="btn-primary" onClick={() => role === "startup" ? setModal("project") : setPage(role === "freelancer" ? "Find projects" : "Discover")}>{role === "startup" ? <><Plus size={16} /> Post a project</> : <><Compass size={16} /> Explore matches</>}</button></div>
    <div className="metric-grid"><Metric label={role === "investor" ? "STARTUPS TO EXPLORE" : role === "startup" ? "OPEN PROJECTS" : "APPLICATIONS SENT"} value={count} icon={role === "startup" ? BriefcaseBusiness : role === "investor" ? Compass : Handshake} trend={role === "investor" ? "Curated for your thesis" : role === "startup" ? "Your opportunities" : "Across your projects"} /><Metric label="CONNECTIONS MADE" value={data.requests.length + data.applications.length} icon={Users} trend="Your network is growing" /><Metric label="UNREAD NOTIFICATIONS" value={data.notifications.filter((n) => !n.is_read).length} icon={Bell} trend="Stay in the loop" /></div>
    <div className="dashboard-grid"><section className="panel opportunities"><div className="panel-head"><div><div className="section-eyebrow">MADE FOR YOUR ORBIT</div><h2>{role === "freelancer" ? "Projects worth your time" : role === "investor" ? "Startups on your radar" : "Talent in your orbit"}</h2></div><button className="text-link" onClick={() => setPage(role === "freelancer" ? "Find projects" : "Discover")}>See all <ArrowUpRight size={14} /></button></div>
      {busy ? <div className="loading">Finding your next connection...</div> : data.discover.length ? data.discover.slice(0, 3).map((item) => <MatchCard key={item.id} item={item} role={role} compact />) : <EmptyState title="Your orbit is just getting started" detail={role === "startup" ? "Post a project to discover freelancers who match your needs." : "As profiles join OneOrbit, your tailored matches will appear here."} action={role === "startup" ? "Post a project" : "Browse opportunities"} onClick={() => role === "startup" ? setModal("project") : setPage(role === "freelancer" ? "Find projects" : "Discover")} />}
      </section><section className="panel side-panel"><div className="panel-head"><div><div className="section-eyebrow">QUICK LOOK</div><h2>Your progress</h2></div><div className="progress-icon"><Sparkles size={17} /></div></div><div className="profile-progress"><div className="progress-copy"><strong>{profileComplete(role, profile) ? "Profile looking good" : "Complete your profile"}</strong><span>{profileComplete(role, profile) ? "You're ready to make connections." : "More detail means better matches."}</span></div><div className="progress-track"><div style={{ width: `${profileComplete(role, profile) ? 100 : 38}%` }} /></div><button className="text-link" onClick={() => setPage("My profile")}>{profileComplete(role, profile) ? "Review profile" : "Finish your profile"} <ArrowUpRight size={14} /></button></div><div className="side-divider" /><div className="recent-notif"><div className="section-eyebrow">LATEST UPDATE</div>{data.notifications[0] ? <><p>{data.notifications[0].body}</p><small>Recent activity</small></> : <><p>All quiet for now. Your next update will land here.</p><small>You're all caught up</small></>}</div></section></div>
    <div className="bottom-note"><div className="bottom-spark"><Sparkles size={16} /></div><div><strong>A good orbit makes the hard things easier.</strong><span>Keep showing up. The right people are closer than you think.</span></div><ArrowUpRight size={17} /></div>
  </>;
}

function profileComplete(role, p) {
  return role === "investor" ? Boolean(p.industries && p.max_investment) : role === "startup" ? Boolean(p.description && p.industry && p.stage) : Boolean(p.headline && p.skills);
}
function Metric({ label, value, icon: Icon, trend }) { return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className="metric-icon"><Icon size={16} /></div></div><div className="metric-value">{value}</div><div className="metric-trend"><span className="trend-dot" />{trend}</div></div>; }

function Discovery({ role, items, query, setQuery, onAct, setModal }) {
  const [filter, setFilter] = useState("All");
  return <><div className="page-title-row"><div><div className="date-line">YOUR NEXT CONNECTION</div><h1>{role === "freelancer" ? "Projects worth your time." : role === "investor" ? "Founders with momentum." : "Talent in your orbit."}</h1><p>Thoughtful matches, built around what matters to you.</p></div>{role === "startup" && <button className="btn-primary" onClick={() => setModal("project")}><Plus size={16} /> Post a project</button>}</div>
    <div className="filter-bar"><div className="search-field"><Search size={17} /><input placeholder={role === "freelancer" ? "Search projects or skills..." : "Search by name, industry or skill..."} value={query} onChange={(e) => setQuery(e.target.value)} /><kbd>⌘ K</kbd></div><div className="filter-pills">{["All", "Best match", "Recently added"].map((item) => <button key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div><button className="filter-button"><Settings2 size={15} /> Filters</button></div>
    <div className="results-meta"><span><b>{items.length}</b> {role === "freelancer" ? "projects" : role === "investor" ? "startups" : "freelancers"} to explore</span><span>Ranked by your match score <Sparkles size={13} /></span></div>
    <div className="match-list">{items.map((item) => <MatchCard key={item.id} item={item} role={role} onAct={onAct} setModal={setModal} />)}</div>
    {!items.length && <div className="panel empty-discover"><div className="empty-icon"><Compass size={23} /></div><h2>No matches just yet</h2><p>Try a different search or complete your profile to help us find better fits.</p></div>}
  </>;
}

function MatchCard({ item, role, onAct, setModal, compact = false }) {
  const person = role === "freelancer" ? item.startup : item;
  const p = person?.profile || {};
  const name = role === "freelancer" ? item.title : person?.name;
  const subtitle = role === "investor" ? `${p.stage || "Early-stage"} · ${p.industry || "Industry not specified"}` : role === "startup" ? p.headline || "Independent professional" : `${p.industry || "Startup"} · ${p.stage || "Early-stage"}`;
  const tags = role === "freelancer" ? (item.required_skills || "").split(",").filter(Boolean) : role === "investor" ? (p.description || "").split(" ").slice(0, 0) : (p.skills || p.industries || p.industry || "").split(",");
  const doAction = () => role === "investor" ? setModal({ type: "interest", targetId: item.id }) : role === "freelancer" ? setModal({ type: "apply", targetId: item.id }) : onAct("/messages", { recipient_id: item.id, body: "Hi, I found your profile through OneOrbit and would love to connect." });
  return <article className={`match-card ${compact ? "match-compact" : ""}`}><div className={`person-avatar avatar-${(name || "x").length % 5}`}>{(name || "O").slice(0, 1).toUpperCase()}</div><div className="match-main"><div className="match-name-row"><h3>{name}</h3>{person?.is_verified && <span className="verified"><Check size={11} /> Verified</span>}</div><div className="match-subtitle">{subtitle}</div>{!compact && <p className="match-description">{role === "freelancer" ? item.description : p.description || "Building ambitious ideas with a team that believes in what’s possible."}</p>}
      {!compact && <div className="skill-tags">{tags.slice(0, 4).map((tag, i) => <span key={i}>{tag.trim()}</span>)}{role === "freelancer" && item.budget ? <span>Budget {cash(item.budget)}</span> : null}</div>}
    </div><div className="match-score"><div className="score-orbit"><span>{Math.round(item.match_score || 0)}</span><small>%</small></div><div>match</div></div><div className="match-actions"><button className={compact ? "icon-btn match-arrow" : "btn-outline"} onClick={doAction} aria-label={role === "investor" ? "Express interest" : role === "freelancer" ? "Apply for project" : "Message"}>{compact ? <ArrowUpRight size={17} /> : role === "investor" ? "Express interest" : role === "freelancer" ? "View & apply" : "Say hello"}</button>{!compact && person?.id && <button className="report-link" onClick={() => setModal({ type: "report", targetId: person.id })}><Flag size={12} /> Report</button>}</div></article>;
}

function ProjectList({ data, role, setModal }) { return <><div className="page-title-row"><div><div className="date-line">YOUR WORK</div><h1>Projects, in motion.</h1><p>Keep your opportunities moving forward.</p></div><button className="btn-primary" onClick={() => setModal("project")}><Plus size={16} /> Post a project</button></div><div className="match-list">{data.projects.map((p) => <div className="panel project-row" key={p.id}><div className="project-icon"><BriefcaseBusiness size={19} /></div><div><h3>{p.title}</h3><p>{p.description}</p><span className="skill-tags">{p.required_skills.split(",").filter(Boolean).map((s) => <i key={s}>{s.trim()}</i>)}</span></div><div className="project-budget">{cash(p.budget)}<small>project budget</small></div></div>)}</div>{!data.projects.length && <div className="panel empty-discover"><h2>Your next project starts here</h2><p>Post a project to meet freelancers who can help move your startup forward.</p><button className="btn-primary" onClick={() => setModal("project")}><Plus size={16} /> Post a project</button></div>}</>; }

function Requests({ role, data, onAct }) {
  const investor = role === "investor";
  const rows = role === "freelancer"
    ? data.applications.map((row) => ({ ...row, kind: "application" }))
    : investor
      ? data.requests.map((row) => ({ ...row, kind: "interest" }))
      : [
          ...data.requests.map((row) => ({ ...row, kind: "interest" })),
          ...data.applications.map((row) => ({ ...row, kind: "application" })),
        ];
  const update = (row, status) => {
    const path = row.kind === "application" ? `/applications/${row.id}` : `/investment-requests/${row.id}`;
    onAct(path, { status }, "PATCH");
  };
  return <><div className="page-title-row"><div><div className="date-line">YOUR CONNECTIONS</div><h1>{role === "startup" ? "Interest in your vision." : investor ? "Your investment interests." : "Your applications."}</h1><p>Every great partnership starts somewhere.</p></div></div><div className="panel table-panel"><div className="table-head"><span>CONNECTION</span><span>MESSAGE</span><span>STATUS</span>{role === "startup" && <span>ACTION</span>}</div>{rows.map((r) => <div className="table-row" key={`${r.kind}-${r.id}`}><strong>{role === "freelancer" ? `Project #${r.project_id}` : r.kind === "application" ? `Freelancer #${r.freelancer_id}` : investor ? `Startup #${r.startup_id}` : `Investor #${r.investor_id}`}</strong><span>{r.message || "—"}</span><span className={`status status-${r.status}`}>{r.status}</span>{role === "startup" && r.status === "pending" && <div className="row-actions"><button onClick={() => update(r, "accepted")}>Accept</button><button onClick={() => update(r, "rejected")}>Decline</button></div>}</div>)}
    {!rows.length && <div className="empty-table"><div className="empty-icon"><Handshake size={20} /></div><h3>No connections yet</h3><p>When people reach out or you apply to projects, you’ll see them here.</p></div>}</div></>;
}

function Profile({ role, profile, onSave }) {
  const [form, setForm] = useState({ ...profile });
  const set = (key, value) => setForm((v) => ({ ...v, [key]: value }));
  const fields = role === "investor" ? [["min_investment", "Minimum investment", "number"], ["max_investment", "Maximum investment", "number"], ["industries", "Preferred industries", "text"], ["stages", "Preferred startup stages", "text"], ["location", "Location", "text"]] : role === "startup" ? [["description", "About your startup", "textarea"], ["industry", "Industry", "text"], ["stage", "Business stage", "text"], ["funding_goal", "Funding goal", "number"], ["location", "Location", "text"]] : [["headline", "Professional headline", "text"], ["skills", "Skills (comma separated)", "text"], ["experience_years", "Years of experience", "number"], ["hourly_rate", "Hourly rate", "number"], ["availability", "Availability", "text"], ["portfolio_url", "Portfolio URL", "text"]];
  return <><div className="page-title-row"><div><div className="date-line">YOUR STORY, YOUR TERMS</div><h1>Make your profile yours.</h1><p>The more we know, the better connections we can make.</p></div></div><form className="panel profile-form" onSubmit={(e) => { e.preventDefault(); onSave(form); }}><div className="profile-banner"><div className="avatar profile-avatar">Y</div><div><h2>Your {role} profile</h2><p>Visible to the OneOrbit community</p></div><span className="verified"><Check size={11} /> Profile</span></div><div className="profile-fields">{fields.map(([key, label, type]) => <label key={key} className={type === "textarea" ? "wide-field" : ""}>{label}{type === "textarea" ? <textarea rows="4" value={form[key] || ""} onChange={(e) => set(key, e.target.value)} /> : <input type={type} value={form[key] || ""} onChange={(e) => set(key, type === "number" ? Number(e.target.value) : e.target.value)} />}</label>)}</div><div className="profile-save"><span>Your information is only shared with relevant connections.</span><button className="btn-primary">Save profile <Check size={15} /></button></div></form></>;
}

function Notifications({ items, onRead }) { return <><div className="page-title-row"><div><div className="date-line">STAY IN THE LOOP</div><h1>Your latest updates.</h1><p>All the little things moving your work forward.</p></div></div><div className="panel notif-list">{items.map((n) => <div className={`notif-row ${n.is_read ? "" : "unread"}`} key={n.id}><div className="notif-icon"><Bell size={16} /></div><div><p>{n.body}</p><small>{new Date(n.created_at).toLocaleString()}</small></div>{!n.is_read && <button onClick={() => onRead(n.id)}>Mark read</button>}</div>)}{!items.length && <div className="empty-table"><h3>Nothing new right now</h3><p>We’ll let you know when something happens.</p></div>}</div></>; }

function Messages({ items, session, onSend }) {
  const [recipient, setRecipient] = useState("");
  const [body, setBody] = useState("");
  return <><div className="page-title-row"><div><div className="date-line">GOOD THINGS START WITH A HELLO</div><h1>Conversations.</h1><p>Connect with the people in your orbit.</p></div></div><div className="panel message-panel"><div className="message-list">{items.map((m) => <div className={`message-bubble ${m.sender_id === session.user?.id ? "mine" : ""}`} key={m.id}><p>{m.body}</p><small>{m.sender_id === session.user?.id ? "You" : `Member #${m.sender_id}`} · {new Date(m.created_at).toLocaleString()}</small></div>)}{!items.length && <div className="empty-table"><div className="empty-icon"><MessageCircle size={20} /></div><h3>Your next conversation awaits</h3><p>Find someone interesting in Discover and say hello.</p></div>}</div><form className="message-compose" onSubmit={(e) => { e.preventDefault(); if (!recipient || !body.trim()) return; onSend({ recipient_id: Number(recipient), body }); setBody(""); }}><input type="number" placeholder="Member ID" value={recipient} onChange={(e) => setRecipient(e.target.value)} required /><input placeholder="Write a message..." value={body} onChange={(e) => setBody(e.target.value)} required /><button className="btn-primary"><ArrowUpRight size={16} /> Send</button></form></div></>;
}

function ProjectModal({ onClose, onSave }) {
  const [form, setForm] = useState({ title: "", description: "", required_skills: "", budget: 0 });
  return <Modal title="Put a great project in motion" subtitle="Share what you’re building and the kind of help you need." onClose={onClose}><form className="modal-form" onSubmit={(e) => { e.preventDefault(); onSave(form); }}><label>Project title<input required minLength="3" placeholder="e.g. Build our first mobile experience" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label><label>What needs doing?<textarea required minLength="10" rows="4" placeholder="A little context goes a long way..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label><div className="modal-columns"><label>Skills needed<input placeholder="React, product design..." value={form.required_skills} onChange={(e) => setForm({ ...form, required_skills: e.target.value })} /></label><label>Budget (USD)<input type="number" min="0" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} /></label></div><button className="btn-primary full">Publish project <ArrowUpRight size={16} /></button></form></Modal>;
}
function ActionModal({ title, subtitle, onClose, onSave }) { const [message, setMessage] = useState(""); return <Modal title={title} subtitle={subtitle} onClose={onClose}><form className="modal-form" onSubmit={(e) => { e.preventDefault(); onSave(message); }}><label>Message <textarea rows="5" placeholder="Make it personal..." value={message} onChange={(e) => setMessage(e.target.value)} /></label><button className="btn-primary full">Send request <ArrowUpRight size={16} /></button></form></Modal>; }
function Modal({ title, subtitle, onClose, children }) { return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="modal"><button className="modal-close" onClick={onClose}><X size={18} /></button><div className="modal-spark"><Sparkles size={18} /></div><h2>{title}</h2><p>{subtitle}</p>{children}</div></div>; }
function EmptyState({ title, detail, action, onClick }) { return <div className="inline-empty"><div className="empty-icon"><Compass size={19} /></div><div><strong>{title}</strong><span>{detail}</span></div><button onClick={onClick}>{action} <ArrowUpRight size={14} /></button></div>; }

function AdminOverview({ data, setPage }) {
  const pending = data.adminReports.filter((report) => report.status === "pending").length;
  return <><div className="page-title-row"><div><div className="date-line">ONEORBIT OPERATIONS</div><h1>Community health.</h1><p>Review reports and keep the member community safe.</p></div></div><div className="metric-grid"><Metric label="MEMBERS" value={data.adminUsers.length} icon={Users} trend="Registered community" /><Metric label="PENDING REPORTS" value={pending} icon={Flag} trend="Awaiting moderation" /><Metric label="VERIFIED MEMBERS" value={data.adminUsers.filter((member) => member.is_verified).length} icon={ShieldCheck} trend="Trust signals granted" /></div><div className="panel opportunities"><div className="panel-head"><div><div className="section-eyebrow">NEEDS YOUR ATTENTION</div><h2>Open moderation reports</h2></div><button className="text-link" onClick={() => setPage("Moderation")}>Review queue <ArrowUpRight size={14} /></button></div>{data.adminReports.filter((report) => report.status === "pending").slice(0, 4).map((report) => <div className="admin-report-preview" key={report.id}><div className="notif-icon"><Flag size={15} /></div><div><strong>{report.reported_name}</strong><span>{report.reason}</span></div><button className="text-link" onClick={() => setPage("Moderation")}>Review</button></div>)}{pending === 0 && <div className="empty-table"><p>No reports are waiting for review.</p></div>}</div></>;
}

function AdminModeration({ reports, onAct }) {
  return <><div className="page-title-row"><div><div className="date-line">COMMUNITY SAFETY</div><h1>Moderation queue.</h1><p>Review member reports and record an outcome.</p></div></div><div className="match-list">{reports.map((report) => <article className="panel admin-report" key={report.id}><div className="notif-icon"><Flag size={16} /></div><div className="admin-report-content"><div><strong>{report.reported_name}</strong><span>Member #{report.reported_user_id} · Reported by #{report.reporter_id} · {new Date(report.created_at).toLocaleDateString()}</span></div><p>{report.reason}</p></div><span className={`status status-${report.status}`}>{report.status}</span>{report.status === "pending" && <div className="row-actions"><button onClick={() => onAct(`/admin/reports/${report.id}`, { status: "resolved" }, "PATCH")}>Resolve</button><button onClick={() => onAct(`/admin/reports/${report.id}`, { status: "dismissed" }, "PATCH")}>Dismiss</button></div>}</article>)}{!reports.length && <div className="panel empty-discover"><div className="empty-icon"><Flag size={21} /></div><h2>No reports yet</h2><p>New reports from members will appear here for review.</p></div>}</div></>;
}

function AdminMembers({ members, onAct }) {
  return <><div className="page-title-row"><div><div className="date-line">MEMBER DIRECTORY</div><h1>People in the orbit.</h1><p>Review account details and manage verification status.</p></div></div><div className="panel table-panel"><div className="table-head member-table-head"><span>MEMBER</span><span>ROLE</span><span>EMAIL</span><span>VERIFICATION</span></div>{members.map((member) => <div className="table-row member-table-row" key={member.id}><strong>{member.name}<small>Member #{member.id}</small></strong><span className="member-role">{member.role}</span><span>{member.email}</span><button className={`verify-button ${member.is_verified ? "is-verified" : ""}`} onClick={() => onAct(`/admin/users/${member.id}/verification`, { is_verified: !member.is_verified }, "PATCH")}><ShieldCheck size={14} />{member.is_verified ? "Verified" : "Verify"}</button></div>)}{!members.length && <div className="empty-table"><h3>No members yet</h3></div>}</div></>;
}

function ReportModal({ onClose, onSave }) {
  const [reason, setReason] = useState("");
  return <Modal title="Report a community member" subtitle="Share enough detail for the moderation team to review this report." onClose={onClose}><form className="modal-form" onSubmit={(e) => { e.preventDefault(); onSave(reason); }}><label>What happened? <textarea required minLength="5" maxLength="3000" rows="5" placeholder="Describe the issue..." value={reason} onChange={(e) => setReason(e.target.value)} /></label><button className="btn-primary full">Submit report <Flag size={15} /></button></form></Modal>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
