import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight, BadgeCheck, BookOpenCheck, Check, ChevronDown, CircleHelp,
  ExternalLink, FileCheck2, Filter, Heart, Landmark, Menu, Search, ShieldCheck,
  Sprout, UserRound, X,
} from "lucide-react";
import { api, getErrorMessage, type Opportunity } from "./api";

type UserInfo = { id: string; fullName: string; role: string };
type CatalogResult = { scholarships: Opportunity[]; schemes: Opportunity[] };
type ProfileData = {
  user?: {
    id: string; fullName: string; email: string; mobile: string; role: string;
    profile?: {
      dateOfBirth?: string | null; gender?: string | null; stateId?: string | null;
      districtId?: string | null; categoryId?: string | null; disability?: boolean;
      annualIncome?: string | number | null; familyOccupation?: string | null;
      employmentStatus?: string | null; educationLevel?: string | null; course?: string | null;
      institution?: string | null; academicPercentage?: string | number | null; studyYear?: number | null;
    } | null;
  };
  history?: {
    id: string; createdAt: string; results: { scholarships: string[]; schemes: string[] };
    matches: { scholarships: Opportunity[]; schemes: Opportunity[]; potentiallyEligible: Opportunity[] };
  }[];
  saved?: { id: string; scholarship?: Opportunity | null; governmentScheme?: Opportunity | null }[];
};

function useSession() {
  const [user, setUser] = useState<UserInfo | null>(() => {
    try {
      const saved = localStorage.getItem("bharat-user");
      return saved ? JSON.parse(saved) as UserInfo : null;
    } catch {
      return null;
    }
  });
  const signOut = () => {
    localStorage.removeItem("bharat-token");
    localStorage.removeItem("bharat-user");
    setUser(null);
  };
  return { user, setUser, signOut };
}

function UserManager() {
  const [users, setUsers] = useState<{ id: string; fullName: string; email: string; role: string; emailVerifiedAt: string | null }[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = () => api.get("/admin/users").then(({ data }) => setUsers(data)).catch((e: unknown) => setError(getErrorMessage(e)));
  useEffect(() => { void load(); }, []);
  const updateRole = async (id: string, role: string) => {
    setError(""); setMessage("");
    try { await api.put(`/admin/users/${id}/role`, { role }); setMessage("User role updated."); await load(); }
    catch (e) { setError(getErrorMessage(e)); }
  };
  return <details className="directory-panel"><summary>Manage user access <ChevronDown size={16} /></summary>
    {error && <Notice text={error} />}{message && <div className="notice-success">{message}</div>}
    {users.map((user) => <div className="admin-record" key={user.id}><div><b>{user.fullName}</b><span>{user.email} · {user.emailVerifiedAt ? "Verified" : "Not verified"}</span></div><select value={user.role} onChange={(e) => void updateRole(user.id, e.target.value)}><option value="USER">User</option><option value="ADMIN">Admin</option><option value="SUPER_ADMIN">Super Admin</option></select></div>)}
  </details>;
}

function Layout({ user, setUser, signOut }: { user: UserInfo | null; setUser: (user: UserInfo | null) => void; signOut: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMenuOpen(false), [location.pathname]);
  return <>
    <header className="topbar">
      <div className="container navrow">
        <Link className="brand" to="/" aria-label="Bharat Scheme Finder home">
          <span className="brand-emblem"><Landmark size={21} /></span>
          <span>Bharat <b>Scheme Finder</b><small>DISCOVER. VERIFY. BENEFIT.</small></span>
        </Link>
        <button className="mobile-toggle icon-button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Close menu" : "Open menu"}>
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={menuOpen ? "navlinks open" : "navlinks"}>
          <Link to="/scholarships">Scholarships</Link>
          <Link to="/schemes">Government schemes</Link>
          <Link to="/states">State-wise</Link>
          <Link to="/about">About</Link>
          <Link to="/contact">Contact</Link>
        </nav>
        <div className="nav-actions">
          {user ? <>
            <Link className="nav-account" to="/dashboard"><UserRound size={16} /> {user.fullName.split(" ")[0]}</Link>
            {user.role !== "USER" && <Link className="admin-link" to="/admin">Admin</Link>}
            <button className="button button-outline button-small" onClick={signOut}>Sign out</button>
          </> : <><Link className="nav-account" to="/login">Sign in</Link><Link className="button button-primary button-small" to="/register">Create account</Link></>}
        </div>
      </div>
    </header>
    <main><Routes>
      <Route path="/" element={<Home />} />
      <Route path="/scholarships" element={<Catalog type="SCHOLARSHIP" />} />
      <Route path="/schemes" element={<Catalog type="GOVERNMENT_SCHEME" />} />
      <Route path="/states" element={<StatesPage />} />
      <Route path="/eligibility" element={<Eligibility user={user} />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <AuthPage mode="login" onUser={setUser} />} />
      <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <AuthPage mode="register" onUser={setUser} />} />
      <Route path="/forgot-password" element={<TokenPage mode="forgot" />} />
      <Route path="/reset-password" element={<TokenPage mode="reset" />} />
      <Route path="/verify-email" element={<TokenPage mode="verify" />} />
      <Route path="/dashboard" element={user ? <Dashboard /> : <Navigate to="/login" replace />} />
      <Route path="/admin" element={user && user.role !== "USER" ? <Admin /> : <Navigate to={user ? "/" : "/login"} replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes></main>
    <Footer />
  </>;
}

export default function App() {
  const session = useSession();
  return <Layout user={session.user} setUser={session.setUser} signOut={session.signOut} />;
}

function Home() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    api.get<CatalogResult>("/opportunities").then(({ data }) => setCount(data.scholarships.length + data.schemes.length)).catch(() => setCount(null));
  }, []);
  return <>
    <section className="hero">
      <div className="container hero-layout">
        <div className="hero-copy">
          <div className="eyebrow"><span className="flag-dot" /> A clearer path to public support</div>
          <h1>Find support that <span>moves you forward.</span></h1>
          <p>Discover scholarships and government schemes, understand what you may qualify for, and continue securely on the official website.</p>
          <div className="hero-actions"><Link className="button button-primary" to="/eligibility">Check my eligibility <ArrowRight size={17} /></Link><Link className="button button-quiet" to="/scholarships">Explore opportunities</Link></div>
          <div className="trust-row"><ShieldCheck size={17} /> Verified sources only <span>•</span> No applications or document uploads here</div>
        </div>
        <div className="hero-visual">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="hero-seal"><Landmark size={47} strokeWidth={1.4} /><span>SUPPORT<br />FOR EVERY<br />JOURNEY</span></div>
          <div className="floating-card card-top"><span className="float-icon saffron"><BookOpenCheck size={18} /></span><span><b>Scholarships</b><small>Study with support</small></span></div>
          <div className="floating-card card-bottom"><span className="float-icon green"><Sprout size={19} /></span><span><b>Public schemes</b><small>Know what’s available</small></span></div>
          <div className="hero-ribbon">जन सेवा · जन कल्याण</div>
        </div>
      </div>
      <div className="hero-bottom"><div className="container proofline"><span><BadgeCheck size={17} /> Official-source led</span><span><Heart size={16} /> Free to explore</span><span><ExternalLink size={16} /> Applications stay on official portals</span></div></div>
    </section>
    <section className="section home-intro">
      <div className="container">
        <div className="section-heading centered"><span className="eyebrow">HOW IT WORKS</span><h2>One place to find your <span>next step.</span></h2><p>No guesswork, no forms sent to us. Just clear information to help you decide what to explore.</p></div>
        <div className="steps-grid">
          <InfoStep n="01" icon={<UserRound />} title="Share a few details" text="Tell us what matters for eligibility. You can check without creating an account." />
          <InfoStep n="02" icon={<FileCheck2 />} title="Review your matches" text="See why an opportunity matches, its official requirements, benefits and documents." />
          <InfoStep n="03" icon={<ExternalLink />} title="Continue officially" text="Confirm the latest details and apply only through the verified government portal." />
        </div>
      </div>
    </section>
    <section className="section dark-band">
      <div className="container band-content"><div><span className="eyebrow">START WITH WHAT YOU NEED</span><h2>Find the support that fits your journey.</h2><p>{count === null ? "Explore verified information as it becomes available." : `${count} verified opportunities currently published.`} Unverified or incomplete records stay out of public results.</p></div><Link className="button button-light" to="/eligibility">Start eligibility check <ArrowRight size={17} /></Link></div>
    </section>
    <section className="section values-section"><div className="container values-grid"><div><span className="eyebrow">BUILT AROUND TRUST</span><h2>Know where the information comes from.</h2></div><div className="value-list"><div><ShieldCheck /><span><b>Verification before publishing</b><small>Every public listing must have a verified official source and application link.</small></span></div><div><CircleHelp /><span><b>Information, not a guarantee</b><small>Eligibility guidance is a starting point. The scheme authority makes the final decision.</small></span></div><div><ExternalLink /><span><b>Your application stays with government</b><small>We do not collect application forms, payments, or personal documents.</small></span></div></div></div></section>
  </>;
}

function InfoStep({ n, icon, title, text }: { n: string; icon: ReactNode; title: string; text: string }) {
  return <article className="step-card"><span className="step-n">{n}</span><div className="step-icon">{icon}</div><h3>{title}</h3><p>{text}</p></article>;
}

function PageIntro({ label, title, text }: { label: string; title: string; text: string }) {
  return <section className="page-intro"><div className="container"><span className="eyebrow">{label}</span><h1>{title}</h1><p>{text}</p></div></section>;
}

function Catalog({ type, state }: { type?: "SCHOLARSHIP" | "GOVERNMENT_SCHEME"; state?: string }) {
  const [items, setItems] = useState<CatalogResult>({ scholarships: [], schemes: [] });
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState(state ?? "");
  const [districtFilter, setDistrictFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [educationFilter, setEducationFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("");
  const [ageFilter, setAgeFilter] = useState("");
  const [incomeFilter, setIncomeFilter] = useState("");
  const [metadata, setMetadata] = useState<{ states: { id: string; name: string; districts: { id: string; name: string }[] }[]; categories: { id: string; name: string }[] }>({ states: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [user] = useState<UserInfo | null>(() => {
    try { return JSON.parse(localStorage.getItem("bharat-user") ?? "null") as UserInfo | null; } catch { return null; }
  });
  const navigate = useNavigate();
  const load = () => {
    setLoading(true);
    setError("");
    api.get<CatalogResult>("/opportunities", { params: {
      q: query || undefined, state: stateFilter || undefined, district: districtFilter || undefined,
      categoryId: categoryFilter || undefined, educationLevel: educationFilter || undefined,
      course: courseFilter || undefined, availability: availabilityFilter || undefined,
      age: ageFilter === "" ? undefined : ageFilter, income: incomeFilter === "" ? undefined : incomeFilter, type,
    } })
      .then(({ data }) => setItems(data))
      .catch((e: unknown) => setError(getErrorMessage(e)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
    api.get("/opportunities/metadata").then(({ data }) => setMetadata(data)).catch((e: unknown) => setError(getErrorMessage(e)));
  }, [type, stateFilter]);
  const all = useMemo(() => [...items.scholarships.map((item) => ({ ...item, kind: "Scholarship" })), ...items.schemes.map((item) => ({ ...item, kind: "Government scheme" }))], [items]);
  const title = state ? `Schemes in ${state}` : type === "SCHOLARSHIP" ? "Scholarships" : "Government schemes";
  const addSaved = async (item: Opportunity, kind: string) => {
    if (!user) { navigate("/login"); return; }
    try {
      await api.post(`/opportunities/${kind === "Scholarship" ? "SCHOLARSHIP" : "GOVERNMENT_SCHEME"}/${item.id}/save`);
      setSavedIds((current) => [...current, item.id]);
    } catch (e) { setError(getErrorMessage(e)); }
  };
  return <>
    <PageIntro label={state ? "STATE-WISE DISCOVERY" : type === "SCHOLARSHIP" ? "EDUCATION SUPPORT" : "PUBLIC BENEFITS"} title={title} text="Browse information published only after official-source verification. Check current rules with the provider before taking action." />
    <section className="section catalog-section"><div className="container">
      <form className="search-panel" onSubmit={(event) => { event.preventDefault(); load(); }}>
        <label className="search-box"><Search size={19} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, provider or benefit" /><button className="button button-primary button-small" type="submit">Search</button></label>
        <div className="catalog-filters">
          <label className="filter-field"><Filter size={16} /><select value={stateFilter} onChange={(e) => { setStateFilter(e.target.value); setDistrictFilter(""); }}><option value="">All states</option>{metadata.states.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></label>
          <label className="filter-field"><select value={districtFilter} disabled={!stateFilter} onChange={(e) => setDistrictFilter(e.target.value)}><option value="">All districts</option>{metadata.states.find((item) => item.name === stateFilter)?.districts.map((district) => <option key={district.id} value={district.name}>{district.name}</option>)}</select></label>
          <label className="filter-field"><select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option value="">All categories</option>{metadata.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label className="filter-field"><select value={educationFilter} onChange={(e) => setEducationFilter(e.target.value)}><option value="">All education levels</option>{["school", "puc", "diploma", "undergraduate", "postgraduate", "phd"].map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <label className="filter-field"><input value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)} placeholder="Course / programme" /></label>
          <label className="filter-field"><select value={availabilityFilter} onChange={(e) => setAvailabilityFilter(e.target.value)}><option value="">Any application dates</option><option value="OPEN">Currently open</option><option value="UPCOMING">Deadline in next 30 days</option></select></label>
          <label className="filter-field"><input type="number" min="0" max="120" placeholder="Age" value={ageFilter} onChange={(e) => setAgeFilter(e.target.value)} /></label>
          <label className="filter-field"><input type="number" min="0" placeholder="Family income (₹)" value={incomeFilter} onChange={(e) => setIncomeFilter(e.target.value)} /></label>
        </div>
      </form>
      {error && <Notice text={error} />}
      <div className="results-meta"><b>{loading ? "Loading verified records…" : `${all.length} verified ${all.length === 1 ? "opportunity" : "opportunities"}`}</b><span>Unverified listings are not shown</span></div>
      {!loading && all.length === 0 && <EmptyState title="No verified records yet" text="There are no published records matching this search. Scheme information is added and verified by administrators; nothing is filled in with sample data." />}
      <div className="opportunity-grid">{all.map((item) => <OpportunityCard key={item.id} item={item} kind={item.kind} onSave={() => addSaved(item, item.kind)} saved={savedIds.includes(item.id)} />)}</div>
    </div></section>
  </>;
}

function OpportunityCard({ item, kind, onSave, saved }: { item: Opportunity; kind: string; onSave?: () => void; saved?: boolean }) {
  return <article className="opportunity-card">
    <div className="card-kicker"><span className={kind === "Scholarship" ? "pill pill-saffron" : "pill pill-green"}>{kind}</span><span className="verified"><BadgeCheck size={14} /> {item.status === "ELIGIBLE" ? "Eligible match" : item.status === "POTENTIALLY_ELIGIBLE" ? "Potential match" : "Verified"}</span></div>
    <h3>{item.name}</h3><p className="provider">{item.provider ?? item.department ?? item.sourceDepartment}</p>
    <p className="card-description">{item.description}</p>
    {(item.benefit || item.benefits) && <div className="benefit-row"><span>Benefits</span><b>{item.benefit ?? item.benefits}</b></div>}
    {item.incomeLimit !== null && item.incomeLimit !== undefined && <div className="benefit-row"><span>Income limit</span><b>₹{Number(item.incomeLimit).toLocaleString("en-IN")}</b></div>}
    {(item.ageMin !== null && item.ageMin !== undefined || item.ageMax !== null && item.ageMax !== undefined) && <div className="benefit-row"><span>Age</span><b>{item.ageMin ?? "—"} to {item.ageMax ?? "—"} years</b></div>}
    {item.minimumMarks !== null && item.minimumMarks !== undefined && <div className="benefit-row"><span>Minimum marks</span><b>{item.minimumMarks}%</b></div>}
    {item.deadline && <div className="benefit-row"><span>Deadline</span><b>{new Date(item.deadline).toLocaleDateString()}</b></div>}
    {item.applicationStart && <div className="benefit-row"><span>Applications open</span><b>{new Date(item.applicationStart).toLocaleDateString()}</b></div>}
    {item.renewalDetails && <div className="benefit-row"><span>Renewal</span><b>{item.renewalDetails}</b></div>}
    {item.helpline && <div className="benefit-row"><span>Helpline</span><b>{item.helpline}</b></div>}
    <details className="eligibility-details"><summary>Eligibility & documents <ChevronDown size={16} /></summary>
      <div className="detail-content">
        <b>Eligibility conditions</b>{item.eligibilityRules.length ? item.eligibilityRules.map((rule) => <p key={rule.id}>{rule.conditions}</p>) : <p>Eligibility conditions have not been entered for this record.</p>}
        {item.reasons?.length ? <><b>Why this matched</b>{item.reasons.map((reason) => <p key={reason}>{reason}</p>)}</> : null}
        {item.missingInformation?.length ? <><b>Information still needed</b><ul>{item.missingInformation.map((information) => <li key={information}>{information}</li>)}</ul><p>This is a potential match, not a confirmed eligibility result.</p></> : null}
        <b>Required documents</b>{item.requiredDocuments.length ? <ul>{item.requiredDocuments.map((doc) => <li key={doc.id}>{doc.name}{doc.notes ? ` — ${doc.notes}` : ""}</li>)}</ul> : <p>No scheme-specific document list is published.</p>}
        {item.lastVerifiedAt && <small>Last verified {new Date(item.lastVerifiedAt).toLocaleDateString()}</small>}
        <button type="button" className="text-button" onClick={() => printChecklist(item)}>Print / save document checklist</button>
      </div>
    </details>
    <div className="card-actions">
      <a className="button button-primary button-small" href={item.officialApplicationUrl} target="_blank" rel="noopener noreferrer">Visit official website <ExternalLink size={15} /></a>
      {onSave && <button className="icon-button save-button" onClick={onSave} title={saved ? "Saved" : "Save opportunity"} aria-label={saved ? "Saved opportunity" : "Save opportunity"}><Heart size={17} fill={saved ? "currentColor" : "none"} /></button>}
      {item.notificationUrl && <a className="notification-link" href={item.notificationUrl} target="_blank" rel="noopener noreferrer">Official notification <ExternalLink size={13} /></a>}
      <a className="notification-link" href={item.officialSourceUrl} target="_blank" rel="noopener noreferrer">Official source <ExternalLink size={13} /></a>
    </div>
  </article>;
}

function printChecklist(item: Opportunity) {
  if (!item.requiredDocuments.length) { window.alert("There is no document checklist published for this record."); return; }
  const popup = window.open("", "_blank", "width=700,height=700");
  if (!popup) { window.alert("Allow pop-ups to print this checklist."); return; }
  popup.opener = null;
  const safeName = item.name.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char] ?? char));
  const docs = item.requiredDocuments.map((doc) => `<li>${doc.name.replace(/[&<>]/g, "")}${doc.notes ? ` — ${doc.notes.replace(/[&<>]/g, "")}` : ""}</li>`).join("");
  popup.document.write(`<title>Document checklist — ${safeName}</title><meta charset="utf-8"><h1>${safeName}</h1><p>Document checklist (as specified for this scheme)</p><ul>${docs}</ul><p>Confirm current requirements with the official provider.</p><script>window.onload=()=>window.print()</script>`);
  popup.document.close();
}

function Eligibility({ user }: { user: UserInfo | null }) {
  const [step, setStep] = useState(0);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CatalogResult & { potentiallyEligible: Opportunity[] } | null>(null);
  const [metadata, setMetadata] = useState<{ states: { id: string; name: string; districts: { id: string; name: string }[] }[]; categories: { id: string; name: string }[] }>({ states: [], categories: [] });
  const [form, setForm] = useState({
    age: "", gender: "", state: "", district: "", categoryId: "", income: "", educationLevel: "", course: "", marks: "", familyOccupation: "", employmentStatus: "", disability: "",
  });
  const change = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  useEffect(() => {
    api.get("/opportunities/metadata").then(({ data }) => setMetadata(data)).catch((e: unknown) => setError(getErrorMessage(e)));
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (form.age === "" || form.income === "") {
      const missingStep = form.age !== "" ? 1 : 0;
      setStep(missingStep);
      setError(missingStep === 0 ? "Enter your age to continue." : "Enter your annual family income to continue.");
      return;
    }
    setWorking(true); setError(""); setResult(null);
    try {
      const { data } = await api.post("/opportunities/eligibility", {
        age: Number(form.age), gender: form.gender || undefined, state: form.state || undefined, district: form.district || undefined,
        categoryId: form.categoryId || undefined, income: Number(form.income),
        educationLevel: form.educationLevel || undefined, course: form.course || undefined,
        marks: form.marks === "" ? undefined : Number(form.marks), occupation: form.employmentStatus || undefined,
        familyOccupation: form.familyOccupation || undefined,
        disability: form.disability ? form.disability === "true" : undefined,
      });
      setResult(data);
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setWorking(false); }
  };
  const continueStep = () => {
    if (step === 0 && form.age === "") { setError("Enter your age to continue."); return; }
    if (step === 1 && form.income === "") { setError("Enter your annual family income to continue."); return; }
    setError("");
    setStep(step + 1);
  };
  return <>
    <PageIntro label="PERSONALISED DISCOVERY" title="Check your eligibility" text="Answer a few questions to compare your details against verified scheme conditions. Results are indicative; the official authority decides eligibility." />
    <section className="section eligibility-section"><div className="container checker-grid">
      <aside className="checker-intro"><span className="eyebrow">A PRIVATE FIRST STEP</span><h2>Details in. Clear next steps out.</h2><p>Your answers are used to compare against published conditions. {user ? "You can save the results to your account." : "Sign in only if you want to save results."}</p><div className="checker-step-list">{["Personal details", "Family information", "Education", "Additional details"].map((item, index) => <div key={item} className={index === step ? "checker-step active" : index < step ? "checker-step done" : "checker-step"}><span>{index < step ? <Check size={15} /> : `0${index + 1}`}</span>{item}</div>)}</div><div className="notice-muted"><ShieldCheck size={17} /><span>No application, payment, or document upload is collected here.</span></div></aside>
      <form className="checker-form" onSubmit={submit}>
        <div className="form-top"><div><span className="eyebrow">STEP {step + 1} OF 4</span><h2>{["About you", "Family information", "Education", "Additional information"][step]}</h2></div><span className="form-required">* Required</span></div>
        {step === 0 && <div className="form-grid">
          <Field label="Age" required><input type="number" min="0" max="120" required value={form.age} onChange={(e) => change("age", e.target.value)} placeholder="Your age in years" /></Field>
          <Field label="Gender"><select value={form.gender} onChange={(e) => change("gender", e.target.value)}><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></Field>
          <Field label="State / Union Territory"><select value={form.state} onChange={(e) => { change("state", e.target.value); change("district", ""); }}><option value="">Select state or UT</option>{metadata.states.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></Field>
          <Field label="District"><select value={form.district} onChange={(e) => change("district", e.target.value)} disabled={!form.state}><option value="">Select district (if known)</option>{metadata.states.find((item) => item.name === form.state)?.districts.map((district) => <option key={district.id} value={district.name}>{district.name}</option>)}</select></Field>
          <Field label="Social category"><select value={form.categoryId} onChange={(e) => change("categoryId", e.target.value)}><option value="">Select if applicable</option>{metadata.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
        </div>}
        {step === 1 && <div className="form-grid"><Field label="Annual family income (₹)" required><input type="number" min="0" required value={form.income} onChange={(e) => change("income", e.target.value)} placeholder="Amount in rupees" /></Field><Field label="Primary family occupation"><select value={form.familyOccupation} onChange={(e) => change("familyOccupation", e.target.value)}><option value="">Choose if applicable</option><option value="farmer">Farmer</option><option value="labourer">Labourer</option><option value="salaried">Salaried</option><option value="self-employed">Self-employed</option><option value="other">Other</option></select></Field></div>}
        {step === 2 && <div className="form-grid"><Field label="Education level"><select value={form.educationLevel} onChange={(e) => change("educationLevel", e.target.value)}><option value="">Select education level</option><option value="school">School</option><option value="puc">Higher secondary</option><option value="diploma">Diploma</option><option value="undergraduate">Undergraduate</option><option value="postgraduate">Postgraduate</option><option value="phd">PhD</option><option value="other">Other</option></select></Field>        <Field label="Course / programme"><input value={form.course} onChange={(e) => change("course", e.target.value)} placeholder="e.g. Engineering" /></Field><Field label="Latest academic percentage"><input type="number" min="0" max="100" value={form.marks} onChange={(e) => change("marks", e.target.value)} placeholder="Percentage (if available)" /></Field></div>}
        {step === 3 && <div className="form-grid"><Field label="Person with disability"><select value={form.disability} onChange={(e) => change("disability", e.target.value)}><option value="">Prefer not to say</option><option value="false">No</option><option value="true">Yes</option></select></Field><Field label="Current status"><select value={form.employmentStatus} onChange={(e) => change("employmentStatus", e.target.value)}><option value="">Select status</option><option value="student">Student</option><option value="employed">Employed</option><option value="unemployed">Unemployed</option><option value="self-employed">Self-employed</option><option value="farmer">Farmer</option></select></Field><p className="field-note">Only opportunities with published conditions are checked. Missing information is shown as a potential match, never as confirmed eligibility.</p></div>}
        {error && <Notice text={error} />}
        <div className="form-controls">{step > 0 && <button type="button" className="button button-outline" onClick={() => setStep(step - 1)}>Back</button>}{step < 3 ? <button type="button" className="button button-primary" onClick={continueStep}>Continue <ArrowRight size={16} /></button> : <button className="button button-primary" type="submit" disabled={working}>{working ? "Checking…" : "Show my matches"} <Search size={16} /></button>}</div>
      </form>
    </div>
    {result && <div className="container match-results">
      <div className="section-heading"><span className="eyebrow">YOUR RESULTS</span><h2>Verified opportunities for you</h2><p>Matches reflect the published conditions available today. Confirm every requirement with the official provider.</p></div>
      {result.scholarships.length + result.schemes.length === 0 && <EmptyState title="No confirmed matches in the verified database" text="This does not mean you are ineligible. There may be no published, verified records yet, or a scheme may need more information than this checker collects." />}
      {result.scholarships.length > 0 && <><h3 className="result-subhead">Eligible scholarships</h3><div className="opportunity-grid">{result.scholarships.map((item) => <OpportunityCard key={item.id} item={item} kind="Scholarship" />)}</div></>}
      {result.schemes.length > 0 && <><h3 className="result-subhead">Eligible government schemes</h3><div className="opportunity-grid">{result.schemes.map((item) => <OpportunityCard key={item.id} item={item} kind="Government scheme" />)}</div></>}
      {result.potentiallyEligible.length > 0 && <><h3 className="result-subhead">Potentially eligible opportunities</h3><p className="field-note">These records fit the details you provided but need the additional information listed on each card before eligibility can be assessed.</p><div className="opportunity-grid">{result.potentiallyEligible.map((item) => <OpportunityCard key={`${item.id}-potential`} item={item} kind={item.provider ? "Scholarship" : "Government scheme"} />)}</div></>}
      {user && <p className="field-note">This result can be saved from your account dashboard.</p>}
    </div>}
    </section>
  </>;
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <label className="field"><span>{label}{required && <i> *</i>}</span>{children}</label>;
}

function StatesPage() {
  const [state, setState] = useState("");
  const [states, setStates] = useState<{ id: string; name: string; isUnionTerritory: boolean }[]>([]);
  useEffect(() => { api.get("/opportunities/metadata").then(({ data }) => setStates(data.states)).catch(() => setStates([])); }, []);
  return <><PageIntro label="EXPLORE BY LOCATION" title="State-wise schemes" text="Choose a state or Union Territory to see published opportunities that include it in their verified eligibility criteria." /><section className="section"><div className="container">
    <div className="state-picker">{states.map((item) => <button key={item.id} className={state === item.name ? "state-chip selected" : "state-chip"} onClick={() => setState(item.name)}>{item.name}{item.isUnionTerritory && <small>UT</small>}</button>)}</div>
    {states.length === 0 && <EmptyState title="Location directory is not available yet" text="State and district records are managed by administrators. The directory has not been populated, so no locations are fabricated here." />}
    {state && <Catalog key={state} state={state} />}
  </div></section></>;
}

function About() {
  return <><PageIntro label="ABOUT US" title="Information you can verify." text="Bharat Scheme Finder helps people navigate public support without pretending to be a government portal." /><section className="section"><div className="container prose"><h2>What this platform does</h2><p>We bring verified public information about scholarships and government schemes into one searchable place. Visitors can review eligibility conditions, benefits, required documents, and official links.</p><h2>What this platform does not do</h2><p>We do not accept applications, payments, or document uploads. A match is guidance, not an approval. Applications and final eligibility decisions remain with the relevant official authority.</p><h2>How information is handled</h2><p>Only records reviewed by an administrator and tied to an official source can be published. If no verified information exists for a search, we say so rather than fill the gap with sample records.</p><Link className="button button-primary" to="/eligibility">Check your eligibility <ArrowRight size={16} /></Link></div></section></>;
}

function Contact() {
  return <><PageIntro label="CONTACT" title="Help improve the information." text="For questions about platform access or reporting an outdated listing, contact the platform team." /><section className="section"><div className="container contact-card"><CircleHelp size={25} /><div><h2>Report a listing for review</h2><p>Use the contact channel configured by the site operator. Include the opportunity name and its official source page; do not send personal documents or sensitive information.</p><p className="field-note">The platform operator should configure a monitored contact address before deployment.</p></div></div></section></>;
}

function AuthPage({ mode, onUser }: { mode: "login" | "register"; onUser: (user: UserInfo) => void }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [metadata, setMetadata] = useState<{ states: { id: string; name: string; districts: { id: string; name: string }[] }[] }>({ states: [] });
  const [selectedState, setSelectedState] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const navigate = useNavigate();
  const register = mode === "register";
  useEffect(() => {
    if (register) api.get("/opportunities/metadata").then(({ data }) => setMetadata(data)).catch((e: unknown) => setError(getErrorMessage(e)));
  }, [register]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const body = register
      ? { fullName: form.get("fullName"), email: form.get("email"), mobile: form.get("mobile"), password: form.get("password"), stateId: form.get("stateId"), districtId: form.get("districtId") }
      : { identifier: form.get("identifier"), password: form.get("password") };
    try {
      const { data } = await api.post(`/auth/${mode}`, body);
      if (register) setMessage(data.message);
      else {
        localStorage.setItem("bharat-token", data.token);
        localStorage.setItem("bharat-user", JSON.stringify(data.user));
        onUser(data.user);
        navigate("/dashboard");
      }
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };
  return <section className="auth-page"><div className="auth-card"><span className="eyebrow">{register ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}</span><h1>{register ? "Make your search easier." : "Sign in to your account."}</h1><p>{register ? "Save your profile and eligibility results. Browsing remains open to everyone." : "Your profile and saved opportunities are waiting."}</p>
    <form onSubmit={submit} className="auth-form">
      {register && <Field label="Full name" required><input name="fullName" minLength={2} maxLength={100} required autoComplete="name" /></Field>}
      {register && <Field label="Email address" required><input name="email" type="email" required autoComplete="email" /></Field>}
      {register && <Field label="Mobile number" required><input name="mobile" type="tel" required autoComplete="tel" /></Field>}
      {register && <Field label="State / Union Territory" required><select name="stateId" required value={selectedState} onChange={(e) => { setSelectedState(e.target.value); setSelectedDistrict(""); }}><option value="">Select state or UT</option>{metadata.states.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>}
      {register && <Field label="District" required><select name="districtId" required value={selectedDistrict} onChange={(e) => setSelectedDistrict(e.target.value)} disabled={!selectedState}><option value="">Select district</option>{metadata.states.find((item) => item.id === selectedState)?.districts.map((district) => <option key={district.id} value={district.id}>{district.name}</option>)}</select></Field>}
      {!register && <Field label="Email or mobile number" required><input name="identifier" required autoComplete="username" /></Field>}
      <Field label="Password" required><input name="password" type="password" minLength={register ? 10 : 1} required autoComplete={register ? "new-password" : "current-password"} /></Field>
      {error && <Notice text={error} />}{message && <div className="notice-success">{message}</div>}
      <button className="button button-primary full-button" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"} <ArrowRight size={16} /></button>
    </form>
    {!register && <Link className="auth-extra" to="/forgot-password">Forgot your password?</Link>}
    <p className="auth-switch">{register ? "Already registered?" : "New to Bharat Scheme Finder?"} <Link to={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</Link></p>
    {register && <p className="field-note">Email verification is sent after registration. Account verification requires configured SMTP delivery.</p>}
  </div></section>;
}

function TokenPage({ mode }: { mode: "forgot" | "reset" | "verify" }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "verify") {
        const { data } = await api.post("/auth/verify-email", { token });
        setMessage(data.message);
      } else if (mode === "forgot") {
        const form = new FormData(event.currentTarget);
        const { data } = await api.post("/auth/forgot-password", { email: form.get("email") });
        setMessage(data.message);
      } else {
        const form = new FormData(event.currentTarget);
        const { data } = await api.post("/auth/reset-password", { token, password: form.get("password") });
        setMessage(data.message);
      }
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };
  return <section className="auth-page"><div className="auth-card"><span className="eyebrow">ACCOUNT SECURITY</span><h1>{mode === "forgot" ? "Reset your password" : mode === "verify" ? "Verify your email" : "Choose a new password"}</h1>
    {mode === "verify" && <p>Confirm your email address to activate your account.</p>}
    <form className="auth-form" onSubmit={submit}>{mode === "verify" ? null : mode === "forgot" ? <Field label="Email address" required><input type="email" name="email" required /></Field> : <Field label="New password" required><input name="password" type="password" minLength={10} required /></Field>}<button className="button button-primary full-button" disabled={busy || Boolean(message)}>{busy ? "Please wait…" : mode === "verify" ? "Verify email" : "Continue"}</button></form>
    {error && <Notice text={error} />}{message && <div className="notice-success">{message}</div>}
    <button className="text-button" onClick={() => navigate("/login")}>Return to sign in</button>
  </div></section>;
}

function Dashboard() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get<ProfileData>("/profile").then(({ data: value }) => setData(value)).catch((e: unknown) => setError(getErrorMessage(e))); }, []);
  const allSaved = data?.saved ?? [];
  return <><PageIntro label="YOUR SPACE" title={`Welcome${data?.user?.fullName ? `, ${data.user.fullName.split(" ")[0]}` : ""}`} text="Your saved opportunities and recent eligibility checks are in one place." /><section className="section dashboard-section"><div className="container">
    {error && <Notice text={error} />}{!data && !error && <p>Loading your dashboard…</p>}
    {data && <><div className="dashboard-welcome"><div><span className="eyebrow">ACCOUNT PROFILE</span><h2>{data.user?.fullName}</h2><p>{data.user?.email} · {data.user?.mobile}</p></div><Link className="button button-primary" to="/eligibility">Run eligibility check <ArrowRight size={16} /></Link></div>
      {data.user && <ProfileEditor profile={data.user.profile ?? null} onSaved={() => api.get<ProfileData>("/profile").then(({ data: value }) => setData(value)).catch((e: unknown) => setError(getErrorMessage(e)))} />}
      <div className="dashboard-grid"><div className="dashboard-panel"><h3>Saved opportunities <span>{allSaved.length}</span></h3>{allSaved.length ? <div className="saved-list">{allSaved.map((row) => { const item = row.scholarship ?? row.governmentScheme; return item ? <div key={row.id}><b>{item.name}</b><a href={item.officialApplicationUrl} target="_blank" rel="noopener noreferrer">Official website <ExternalLink size={13} /></a></div> : null; })}</div> : <EmptyState title="No saved opportunities yet" text="Save an opportunity from its listing to keep it here." />}</div>
      <div className="dashboard-panel"><h3>Recent eligibility checks</h3>{data.history?.length ? data.history.map((row) => <details className="history-item" key={row.id}><summary><span>{new Date(row.createdAt).toLocaleDateString()}</span><b>{row.matches.scholarships.length + row.matches.schemes.length} eligible · {row.matches.potentiallyEligible.length} potential</b><ChevronDown size={14} /></summary>{[...row.matches.scholarships, ...row.matches.schemes, ...row.matches.potentiallyEligible].map((item) => <a key={item.id} href={item.officialApplicationUrl} target="_blank" rel="noopener noreferrer">{item.name} <ExternalLink size={12} /></a>)}</details>) : <EmptyState title="No saved results" text="Sign in while running a checker to keep a record of your result." />}</div></div>
    </>}
  </div></section></>;
}

function ProfileEditor({ profile, onSaved }: { profile: NonNullable<ProfileData["user"]>["profile"]; onSaved: () => void }) {
  const [metadata, setMetadata] = useState<{ states: { id: string; name: string; districts: { id: string; name: string }[] }[]; categories: { id: string; name: string }[] }>({ states: [], categories: [] });
  const [form, setForm] = useState({
    dateOfBirth: profile?.dateOfBirth?.slice(0, 10) ?? "", gender: profile?.gender ?? "",
    stateId: profile?.stateId ?? "", districtId: profile?.districtId ?? "", categoryId: profile?.categoryId ?? "",
    disability: profile?.disability ?? false, annualIncome: profile?.annualIncome?.toString() ?? "",
    familyOccupation: profile?.familyOccupation ?? "", employmentStatus: profile?.employmentStatus ?? "",
    educationLevel: profile?.educationLevel ?? "", course: profile?.course ?? "", institution: profile?.institution ?? "",
    academicPercentage: profile?.academicPercentage?.toString() ?? "", studyYear: profile?.studyYear?.toString() ?? "",
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/opportunities/metadata").then(({ data }) => setMetadata(data)).catch((e: unknown) => setError(getErrorMessage(e))); }, []);
  const update = (key: keyof typeof form, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      await api.put("/profile", {
        ...form, dateOfBirth: form.dateOfBirth ? `${form.dateOfBirth}T00:00:00.000Z` : null,
        annualIncome: form.annualIncome === "" ? null : Number(form.annualIncome),
        academicPercentage: form.academicPercentage === "" ? null : Number(form.academicPercentage),
        studyYear: form.studyYear ? Number(form.studyYear) : null,
      });
      setMessage("Profile saved."); onSaved();
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };
  return <details className="profile-editor"><summary>Update your profile <ChevronDown size={16} /></summary><form onSubmit={save} className="profile-form">
    <div className="form-grid">
      <Field label="Date of birth"><input type="date" value={form.dateOfBirth} onChange={(e) => update("dateOfBirth", e.target.value)} /></Field>
      <Field label="Gender"><select value={form.gender} onChange={(e) => update("gender", e.target.value)}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select></Field>
      <Field label="State"><select value={form.stateId} onChange={(e) => { update("stateId", e.target.value); update("districtId", ""); }}><option value="">Select state</option>{metadata.states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}</select></Field>
      <Field label="District"><select value={form.districtId} disabled={!form.stateId} onChange={(e) => update("districtId", e.target.value)}><option value="">Select district</option>{metadata.states.find((state) => state.id === form.stateId)?.districts.map((district) => <option key={district.id} value={district.id}>{district.name}</option>)}</select></Field>
      <Field label="Category"><select value={form.categoryId} onChange={(e) => update("categoryId", e.target.value)}><option value="">Select if applicable</option>{metadata.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
      <Field label="Annual family income (₹)"><input type="number" min="0" value={form.annualIncome} onChange={(e) => update("annualIncome", e.target.value)} /></Field>
      <Field label="Family occupation"><input value={form.familyOccupation} onChange={(e) => update("familyOccupation", e.target.value)} /></Field>
      <Field label="Employment status"><select value={form.employmentStatus} onChange={(e) => update("employmentStatus", e.target.value)}><option value="">Select</option><option>Student</option><option>Employed</option><option>Unemployed</option><option>Self-employed</option></select></Field>
      <Field label="Education level"><input value={form.educationLevel} onChange={(e) => update("educationLevel", e.target.value)} /></Field>
      <Field label="Course"><input value={form.course} onChange={(e) => update("course", e.target.value)} /></Field>
      <Field label="School / college"><input value={form.institution} onChange={(e) => update("institution", e.target.value)} /></Field>
      <Field label="Academic percentage"><input type="number" min="0" max="100" value={form.academicPercentage} onChange={(e) => update("academicPercentage", e.target.value)} /></Field>
      <Field label="Year of study"><input type="number" min="1" max="20" value={form.studyYear} onChange={(e) => update("studyYear", e.target.value)} /></Field>
      <Field label="Person with disability"><select value={String(form.disability)} onChange={(e) => update("disability", e.target.value === "true")}><option value="false">No</option><option value="true">Yes</option></select></Field>
    </div>
    {error && <Notice text={error} />}{message && <div className="notice-success">{message}</div>}
    <button className="button button-outline button-small" disabled={busy}>{busy ? "Saving…" : "Save profile"} <Check size={14} /></button>
  </form></details>;
}

type AdminRecord = {
  id: string; type: "scholarships" | "schemes"; name: string; description: string; department: string; provider: string;
  sourceDepartment: string; benefit: string; benefits: string; applicationProcess: string; incomeLimit: string; ageMin: string;
  ageMax: string; minimumMarks: string; applicationStart: string; deadline: string; renewalDetails: string; helpline: string;
  officialApplicationUrl: string; notificationUrl: string; officialSourceUrl: string; lastVerifiedAt: string;
  nextVerificationAt: string; verificationStatus: string; isPublished: boolean; conditions: string; states: string;
  educationLevels: string; districts: string; courses: string; ruleGender: string; ruleOccupation: string; ruleFamilyOccupation: string;
  requiresDisability: string; ruleAgeMin: string; ruleAgeMax: string; ruleIncome: string; ruleMarks: string; categoryId: string;
  documents: string;
};
const emptyRecord = (): AdminRecord => ({
  id: "", type: "scholarships", name: "", description: "", department: "", provider: "", sourceDepartment: "",
  benefit: "", benefits: "", applicationProcess: "", incomeLimit: "", ageMin: "", ageMax: "", minimumMarks: "",
  applicationStart: "", deadline: "", renewalDetails: "", helpline: "", officialApplicationUrl: "", notificationUrl: "",
  officialSourceUrl: "", lastVerifiedAt: "", nextVerificationAt: "", verificationStatus: "UNVERIFIED",
  isPublished: false, conditions: "", states: "", educationLevels: "", districts: "", courses: "",
  ruleGender: "", ruleOccupation: "", ruleFamilyOccupation: "", requiresDisability: "", ruleAgeMin: "", ruleAgeMax: "",
  ruleIncome: "", ruleMarks: "", categoryId: "", documents: "",
});

function Admin() {
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [records, setRecords] = useState<{ scholarships: Opportunity[]; schemes: Opportunity[] }>({ scholarships: [], schemes: [] });
  const [form, setForm] = useState<AdminRecord | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const load = () => Promise.all([api.get("/admin/overview"), api.get("/admin/records")]).then(([a, b]) => { setOverview(a.data); setRecords(b.data); }).catch((e: unknown) => setError(getErrorMessage(e)));
  useEffect(() => {
    void load();
    api.get("/opportunities/metadata").then(({ data }) => setCategories(data.categories)).catch((e: unknown) => setError(getErrorMessage(e)));
  }, []);
  const edit = (item: Opportunity, type: "scholarships" | "schemes") => {
    const rule = item.eligibilityRules[0];
    setForm({
      ...emptyRecord(), id: item.id, type, name: item.name, description: item.description,
      department: item.department ?? "", provider: item.provider ?? "", sourceDepartment: item.sourceDepartment ?? "",
      benefit: item.benefit ?? "", benefits: item.benefits ?? "", officialApplicationUrl: item.officialApplicationUrl,
      officialSourceUrl: item.officialSourceUrl, notificationUrl: item.notificationUrl ?? "",
      deadline: item.deadline?.slice(0, 16) ?? "", applicationStart: item.applicationStart?.slice(0, 16) ?? "",
      verificationStatus: item.verificationStatus, incomeLimit: item.incomeLimit?.toString() ?? "",
      minimumMarks: item.minimumMarks?.toString() ?? "", ageMin: item.ageMin?.toString() ?? "",
      ageMax: item.ageMax?.toString() ?? "", renewalDetails: item.renewalDetails ?? "",
      applicationProcess: item.applicationProcess ?? "", helpline: item.helpline ?? "",
      isPublished: item.isPublished ?? false,
      lastVerifiedAt: item.lastVerifiedAt?.slice(0, 16) ?? "", conditions: rule?.conditions ?? "",
      states: rule?.states.join(", ") ?? "", educationLevels: rule?.educationLevels.join(", ") ?? "",
      districts: rule?.districts?.join(", ") ?? "", courses: rule?.courses?.join(", ") ?? "",
      ruleGender: rule?.gender ?? "", ruleOccupation: rule?.occupation ?? "", ruleFamilyOccupation: rule?.familyOccupation ?? "",
      requiresDisability: rule?.requiresDisability === null || rule?.requiresDisability === undefined ? "" : String(rule.requiresDisability),
      ruleAgeMin: rule?.ageMin?.toString() ?? "", ruleAgeMax: rule?.ageMax?.toString() ?? "",
      ruleIncome: rule?.incomeMax?.toString() ?? "", ruleMarks: rule?.minimumMarks?.toString() ?? "",
      categoryId: rule?.categoryId ?? "", documents: item.requiredDocuments.map((doc) => doc.name).join("\n"),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setBusy(true); setError(""); setMessage("");
    const numberOrNull = (value: string) => value === "" ? null : Number(value);
    const dateOrNull = (value: string) => value ? new Date(value).toISOString() : null;
    const body = {
      name: form.name, description: form.description, department: form.department || undefined,
      provider: form.provider || undefined, sourceDepartment: form.sourceDepartment,
      benefit: form.benefit || null, benefits: form.benefits || null, applicationProcess: form.applicationProcess || null,
      incomeLimit: numberOrNull(form.incomeLimit), ageMin: numberOrNull(form.ageMin), ageMax: numberOrNull(form.ageMax),
      minimumMarks: numberOrNull(form.minimumMarks), deadline: dateOrNull(form.deadline), applicationStart: dateOrNull(form.applicationStart),
      renewalDetails: form.renewalDetails || null, helpline: form.helpline || null,
      officialApplicationUrl: form.officialApplicationUrl, notificationUrl: form.notificationUrl || null,
      officialSourceUrl: form.officialSourceUrl, lastVerifiedAt: dateOrNull(form.lastVerifiedAt),
      nextVerificationAt: dateOrNull(form.nextVerificationAt), verificationStatus: form.verificationStatus,
      isPublished: form.isPublished,
      rules: form.conditions ? [{
        conditions: form.conditions, states: form.states.split(",").map((x) => x.trim()).filter(Boolean),
        districts: form.districts.split(",").map((x) => x.trim()).filter(Boolean),
        educationLevels: form.educationLevels.split(",").map((x) => x.trim()).filter(Boolean),
        courses: form.courses.split(",").map((x) => x.trim()).filter(Boolean),
        ageMin: numberOrNull(form.ruleAgeMin), ageMax: numberOrNull(form.ruleAgeMax), incomeMax: numberOrNull(form.ruleIncome),
        minimumMarks: numberOrNull(form.ruleMarks), categoryId: form.categoryId || null,
        gender: form.ruleGender || null, occupation: form.ruleOccupation || null,
        familyOccupation: form.ruleFamilyOccupation || null,
        requiresDisability: form.requiresDisability === "" ? null : form.requiresDisability === "true",
      }] : [],
      documents: form.documents.split("\n").map((name) => name.trim()).filter(Boolean).map((name) => ({ name })),
    };
    try {
      await api.request({ method: form.id ? "put" : "post", url: `/admin/records/${form.type}${form.id ? `/${form.id}` : ""}`, data: body });
      setMessage("Record saved. It will appear publicly only when it is marked verified and published.");
      setForm(null); await load();
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };
  const remove = async (item: Opportunity, type: "scholarships" | "schemes") => {
    if (!window.confirm(`Permanently delete “${item.name}”?`)) return;
    try { await api.delete(`/admin/records/${type}/${item.id}`); await load(); }
    catch (e) { setError(getErrorMessage(e)); }
  };
  return <><PageIntro label="ADMINISTRATION" title="Information management" text="Manage records, eligibility conditions, source links, verification status, and publication. Only verified records can appear publicly." />
    <section className="section admin-section"><div className="container">
      {error && <Notice text={error} />}{message && <div className="notice-success">{message}</div>}
      <div className="admin-metrics">{[["Scholarships", overview?.scholarships], ["Government schemes", overview?.schemes], ["Awaiting verification", overview?.pendingVerification], ["Accounts", overview?.users]].map(([label, value]) => <div key={String(label)}><span>{label}</span><b>{value ?? "—"}</b></div>)}</div>
      <LocationManager />
      {(() => { try { return JSON.parse(localStorage.getItem("bharat-user") ?? "null")?.role === "SUPER_ADMIN" ? <UserManager /> : null; } catch { return null; } })()}
      <div className="admin-heading"><div><span className="eyebrow">DATABASE</span><h2>Opportunity records</h2></div><div><a className="button button-outline button-small" href="/api/admin/export.csv" onClick={(event) => { event.preventDefault(); api.get("/admin/export.csv", { responseType: "blob" }).then(({ data }) => { const url = URL.createObjectURL(data); const link = document.createElement("a"); link.href = url; link.download = "bharat-scheme-finder-export.csv"; link.click(); URL.revokeObjectURL(url); }).catch((e: unknown) => setError(getErrorMessage(e))); }}>Export CSV</a><button className="button button-primary button-small" onClick={() => setForm(emptyRecord())}>Add record <ArrowRight size={15} /></button></div></div>
      <form className="import-panel" onSubmit={async (event) => {
        event.preventDefault();
        if (!importFile) return;
        const body = new FormData(); body.append("records", importFile);
        try {
          const { data } = await api.post("/admin/import", body);
          setMessage(`${data.message} ${data.imported} row(s) imported.`);
          setImportFile(null);
          await load();
        } catch (e) { setError(getErrorMessage(e)); }
      }}>
        <div><b>Import CSV / Excel records</b><small>Imported records remain unverified and unpublished until reviewed.</small></div>
        <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => setImportFile(e.target.files?.[0] ?? null)} />
        <button className="button button-outline button-small" disabled={!importFile}>Import records</button>
      </form>
      {form && <form className="admin-form" onSubmit={submit}>
        <div className="admin-form-title"><h3>{form.id ? "Edit record" : "Add verified information"}</h3><button type="button" className="icon-button" onClick={() => setForm(null)} aria-label="Close editor"><X /></button></div>
        <div className="form-grid">
          <Field label="Record type" required><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AdminRecord["type"] })}><option value="scholarships">Scholarship</option><option value="schemes">Government scheme</option></select></Field>
          <Field label="Opportunity name" required><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Provider / department" required><input required value={form.type === "schemes" ? form.department : form.provider} onChange={(e) => setForm({ ...form, [form.type === "schemes" ? "department" : "provider"]: e.target.value })} /></Field>
          <Field label="Source department" required><input required value={form.sourceDepartment} onChange={(e) => setForm({ ...form, sourceDepartment: e.target.value })} /></Field>
          <Field label="Official application URL (HTTPS)" required><input type="url" required value={form.officialApplicationUrl} onChange={(e) => setForm({ ...form, officialApplicationUrl: e.target.value })} /></Field>
          <Field label="Official source URL (HTTPS)" required><input type="url" required value={form.officialSourceUrl} onChange={(e) => setForm({ ...form, officialSourceUrl: e.target.value })} /></Field>
          <Field label="Official notification URL"><input type="url" value={form.notificationUrl} onChange={(e) => setForm({ ...form, notificationUrl: e.target.value })} /></Field>
          <Field label="Last verified"><input type="datetime-local" value={form.lastVerifiedAt} onChange={(e) => setForm({ ...form, lastVerifiedAt: e.target.value })} /></Field>
          <Field label="Next verification"><input type="datetime-local" value={form.nextVerificationAt} onChange={(e) => setForm({ ...form, nextVerificationAt: e.target.value })} /></Field>
          <Field label="Verification status"><select value={form.verificationStatus} onChange={(e) => setForm({ ...form, verificationStatus: e.target.value })}><option>UNVERIFIED</option><option>UNDER_REVIEW</option><option>VERIFIED</option><option>REJECTED</option></select></Field>
          <Field label="Income limit (₹)"><input type="number" min="0" value={form.incomeLimit} onChange={(e) => setForm({ ...form, incomeLimit: e.target.value })} /></Field>
          {form.type === "scholarships" && <Field label="Scholarship amount / benefits"><input value={form.benefit} onChange={(e) => setForm({ ...form, benefit: e.target.value })} /></Field>}
          {form.type === "schemes" && <Field label="Scheme benefits"><input value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} /></Field>}
          {form.type === "scholarships" && <Field label="Minimum marks"><input type="number" min="0" max="100" value={form.minimumMarks} onChange={(e) => setForm({ ...form, minimumMarks: e.target.value })} /></Field>}
          <Field label="Application opens"><input type="datetime-local" value={form.applicationStart} onChange={(e) => setForm({ ...form, applicationStart: e.target.value })} /></Field>
          <Field label="Deadline"><input type="datetime-local" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></Field>
          {form.type === "schemes" && <><Field label="Minimum age"><input type="number" min="0" value={form.ageMin} onChange={(e) => setForm({ ...form, ageMin: e.target.value })} /></Field><Field label="Maximum age"><input type="number" min="0" value={form.ageMax} onChange={(e) => setForm({ ...form, ageMax: e.target.value })} /></Field><Field label="Helpline"><input value={form.helpline} onChange={(e) => setForm({ ...form, helpline: e.target.value })} /></Field></>}
        </div>
        <Field label="Description" required><textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        {form.type === "scholarships" && <Field label="Renewal details"><textarea rows={2} value={form.renewalDetails} onChange={(e) => setForm({ ...form, renewalDetails: e.target.value })} /></Field>}
        {form.type === "schemes" && <Field label="Application process"><textarea rows={2} value={form.applicationProcess} onChange={(e) => setForm({ ...form, applicationProcess: e.target.value })} /></Field>}
        <div className="admin-rule-box"><h4>Eligibility rule</h4><div className="form-grid">
          <Field label="Rule conditions" required><input required value={form.conditions} onChange={(e) => setForm({ ...form, conditions: e.target.value })} /></Field>
          <Field label="Applicable states (comma-separated)"><input value={form.states} onChange={(e) => setForm({ ...form, states: e.target.value })} placeholder="Leave blank only if nationwide" /></Field>
          <Field label="Applicable districts (comma-separated)"><input value={form.districts} onChange={(e) => setForm({ ...form, districts: e.target.value })} /></Field>
          <Field label="Education levels (comma-separated)"><input value={form.educationLevels} onChange={(e) => setForm({ ...form, educationLevels: e.target.value })} /></Field>
          <Field label="Courses (comma-separated)"><input value={form.courses} onChange={(e) => setForm({ ...form, courses: e.target.value })} /></Field>
          <Field label="Social category"><select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}><option value="">Any / not specified</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
          <Field label="Required gender"><input value={form.ruleGender} onChange={(e) => setForm({ ...form, ruleGender: e.target.value })} /></Field>
          <Field label="Required occupation"><input value={form.ruleOccupation} onChange={(e) => setForm({ ...form, ruleOccupation: e.target.value })} /></Field>
          <Field label="Required family occupation"><input value={form.ruleFamilyOccupation} onChange={(e) => setForm({ ...form, ruleFamilyOccupation: e.target.value })} /></Field>
          <Field label="Disability condition"><select value={form.requiresDisability} onChange={(e) => setForm({ ...form, requiresDisability: e.target.value })}><option value="">Not specified</option><option value="true">Must have disability</option><option value="false">Must not have disability</option></select></Field>
          <Field label="Minimum age"><input type="number" min="0" value={form.ruleAgeMin} onChange={(e) => setForm({ ...form, ruleAgeMin: e.target.value })} /></Field>
          <Field label="Maximum age"><input type="number" min="0" value={form.ruleAgeMax} onChange={(e) => setForm({ ...form, ruleAgeMax: e.target.value })} /></Field>
          <Field label="Rule income maximum (₹)"><input type="number" min="0" value={form.ruleIncome} onChange={(e) => setForm({ ...form, ruleIncome: e.target.value })} /></Field>
          <Field label="Minimum academic percentage"><input type="number" min="0" max="100" value={form.ruleMarks} onChange={(e) => setForm({ ...form, ruleMarks: e.target.value })} /></Field>
        </div></div>
        <Field label="Required documents (one per line)"><textarea rows={4} value={form.documents} onChange={(e) => setForm({ ...form, documents: e.target.value })} placeholder="Enter only documents listed by the official scheme guidance" /></Field>
        <label className="check-label"><input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} /> Publish this record (requires VERIFIED status and last-verified date)</label>
        <div className="form-controls"><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save record"} <Check size={16} /></button></div>
      </form>}
      {records.scholarships.length + records.schemes.length === 0 && <EmptyState title="The catalog is empty" text="Add a record using an official source, record its requirements, verify it, and publish it. Public pages never include example or unverified listings." />}
      <div className="admin-record-list">{[...records.scholarships.map((item) => ({ item, type: "scholarships" as const })), ...records.schemes.map((item) => ({ item, type: "schemes" as const }))].map(({ item, type }) => <div className="admin-record" key={`${type}-${item.id}`}><div><b>{item.name}</b><span>{type === "scholarships" ? "Scholarship" : "Government scheme"} · {item.verificationStatus} · {item.isPublished ? "Published" : "Unpublished"}</span></div><div><button className="text-button" onClick={() => edit(item, type)}>Edit</button><button className="text-button danger-text" onClick={() => void remove(item, type)}>Delete</button></div></div>)}</div>
    </div></section>
  </>;
}

function LocationManager() {
  const [data, setData] = useState<{ states: { id: string; name: string; code: string; districts: { id: string; name: string }[] }[]; categories: { id: string; name: string }[] }>({ states: [], categories: [] });
  const [newState, setNewState] = useState({ name: "", code: "", isUnionTerritory: false });
  const [district, setDistrict] = useState({ stateId: "", name: "" });
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = () => api.get("/admin/locations").then(({ data: value }) => setData(value)).catch((e: unknown) => setError(getErrorMessage(e)));
  useEffect(() => { void load(); }, []);
  const save = async (action: string, body: unknown) => {
    setError(""); setMessage("");
    try { await api.post(action, body); setMessage("Directory information saved."); await load(); }
    catch (e) { setError(getErrorMessage(e)); }
  };
  return <details className="directory-panel"><summary>Manage states, districts & categories <ChevronDown size={16} /></summary>
    {error && <Notice text={error} />}{message && <div className="notice-success">{message}</div>}
    <div className="directory-forms">
      <form onSubmit={(e) => { e.preventDefault(); void save("/admin/states", newState).then(() => setNewState({ name: "", code: "", isUnionTerritory: false })); }}>
        <h3>Add state / Union Territory</h3><input required minLength={2} placeholder="Name" value={newState.name} onChange={(e) => setNewState({ ...newState, name: e.target.value })} /><input required minLength={2} maxLength={10} placeholder="Unique code" value={newState.code} onChange={(e) => setNewState({ ...newState, code: e.target.value })} /><label><input type="checkbox" checked={newState.isUnionTerritory} onChange={(e) => setNewState({ ...newState, isUnionTerritory: e.target.checked })} /> Union Territory</label><button className="button button-outline button-small">Add location</button>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); void save(`/admin/states/${district.stateId}/districts`, { name: district.name }).then(() => setDistrict({ stateId: "", name: "" })); }}>
        <h3>Add district</h3><select required value={district.stateId} onChange={(e) => setDistrict({ ...district, stateId: e.target.value })}><option value="">Select state</option>{data.states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}</select><input required minLength={2} placeholder="District name" value={district.name} onChange={(e) => setDistrict({ ...district, name: e.target.value })} /><button className="button button-outline button-small">Add district</button>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); void save("/admin/categories", { name: category }).then(() => setCategory("")); }}>
        <h3>Add social category</h3><input required minLength={2} placeholder="Category name" value={category} onChange={(e) => setCategory(e.target.value)} /><button className="button button-outline button-small">Add category</button>
      </form>
    </div>
    <div className="directory-list"><span>{data.states.length} locations</span><span>{data.states.reduce((count, item) => count + item.districts.length, 0)} districts</span><span>{data.categories.length} categories</span></div>
  </details>;
}

function Notice({ text }: { text: string }) { return <div className="notice-error" role="alert">{text}</div>; }
function EmptyState({ title, text }: { title: string; text: string }) { return <div className="empty-state"><span className="empty-icon"><FileCheck2 size={22} /></span><h3>{title}</h3><p>{text}</p></div>; }
function NotFound() { return <section className="auth-page"><div className="auth-card"><span className="eyebrow">404</span><h1>Page not found.</h1><p>This page may have moved, or the link may be incorrect.</p><Link to="/" className="button button-primary">Go to home <ArrowRight size={16} /></Link></div></section>; }
function Footer() {
  return <footer className="footer"><div className="container footer-main"><div><Link className="brand footer-brand" to="/"><span className="brand-emblem"><Landmark size={20} /></span><span>Bharat <b>Scheme Finder</b><small>DISCOVER. VERIFY. BENEFIT.</small></span></Link><p>Clear information about public support.<br />Applications stay on official portals.</p></div><div className="footer-links"><Link to="/scholarships">Scholarships</Link><Link to="/schemes">Government schemes</Link><Link to="/eligibility">Eligibility checker</Link><Link to="/states">State-wise schemes</Link></div><div className="footer-links"><Link to="/about">About us</Link><Link to="/contact">Contact</Link><a href="https://www.myscheme.gov.in/" target="_blank" rel="noopener noreferrer">myScheme official portal <ExternalLink size={13} /></a></div></div><div className="container footer-legal"><span>© {new Date().getFullYear()} Bharat Scheme Finder</span><span>Not a government website. Verify current details with the scheme authority.</span></div></footer>;
}
