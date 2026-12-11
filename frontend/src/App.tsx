import { BenchmarkMetrics } from './components/dashboard/Overview';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Database, FlaskConical, GitCompareArrows, Layers, LoaderCircle, Play, Plus, RefreshCw, Search, ShieldCheck, Terminal, Upload, X } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { useWorkspaceAccess } from './AccessGate';
import { request, reportUrl, waitForRun, submitOperation, submitComparison } from './services/api';
export type TabId = 'overview' | 'compare' | 'runs' | 'studio';
type Page = TabId | 'datasets' | 'methodology';
import type { Task, Run, Detail, Verdict, Comparison, Catalog, WorkspaceSummary } from './types/api';
const names: Record<Page, string> = { overview: 'Workspace overview', studio: 'New run', runs: 'Runs', compare: 'Comparisons', datasets: 'Datasets', methodology: 'Methodology' };
const labels: Record<string, string> = { high_risk_regression: 'High-risk regression', meaningful_drift: 'Meaningful drift', no_meaningful_drift: 'Within margin', statistically_detected_low_impact: 'Low impact', insufficient_data: 'Insufficient data', insufficient_evidence: 'Inconclusive', completed: 'Completed', failed: 'Failed', cancelled:'Cancelled', running: 'Running', pending: 'Queued', block: 'Hold deployment', review: 'Review required', within_policy: 'Within policy' };
const human = (s: string) => labels[s] || s.replace(/_/g, ' ');
const num = (v: number) => Number(v).toFixed(3);
const time = (s: string) => new Date(s.endsWith('Z') || /[+-]\d\d:\d\d$/.test(s) ? s : s + 'Z').toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const errorText = (e: unknown) => e instanceof Error ? e.message : String(e);
const isBusy = (r: Run) => ['running', 'pending'].includes(r.status);
function Badge({ value }: {
    value: string;
}) { return <span className={`badge badge-${value}`}><i />{human(value)}</span>; }
function Empty({ title, children }: {
    title: string;
    children: React.ReactNode;
}) { return <div className="empty"><Layers size={28}/><h3>{title}</h3><p>{children}</p></div>; }
function Download({ value, name, children }: {
    value: unknown;
    name: string;
    children: React.ReactNode;
}) { return <button type="button" className="btn secondary" onClick={() => { const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}><ArrowDownToLine size={14}/>{children}</button>; }
export function App() {
    const access=useWorkspaceAccess();
    const [summary,setSummary]=useState<WorkspaceSummary|null>(null);
    const [studioDataset, setStudioDataset] = useState('functional');
    const [page, setPage] = useState<Page>('overview'), [runs, setRuns] = useState<Run[]>([]), [comparisons, setComparisons] = useState<Comparison[]>([]), [catalog, setCatalog] = useState<Catalog | null>(null);
    const [models, setModels] = useState<{
        available: boolean;
        models: {
            name: string;
        }[];
    }>({ available: false, models: [] });
    const [online, setOnline] = useState<boolean | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [selected, setSelected] = useState<Comparison | null>(null), [detail, setDetail] = useState<Detail | null>(null), [demoBusy, setDemoBusy] = useState(false);
    const refresh = useCallback(async () => { try {
        const [r, c, cat, m, summary] = await Promise.all([request<Run[]>('/runs'), request<Comparison[]>('/comparisons'), request<Catalog>('/catalog'), request<typeof models>('/models').catch(() => ({available:false,models:[]})),request<WorkspaceSummary>('/workspace')]);
        setSummary(summary);
        setRuns(r);
        setComparisons(c);
        setCatalog(cat);
        setModels(m);
        setOnline(true);
        setError('');
    }
    catch (e) {
        setOnline(false);
        setError(errorText(e));
    }
    finally {
        setLoading(false);
    } }, []);
    useEffect(() => { void refresh(); const timer = setInterval(() => void refresh(), 5000); return () => clearInterval(timer); }, [refresh]);
    const openRun = async (id: string) => { try {
        setDetail(await request<Detail>(`/runs/${encodeURIComponent(id)}?limit=200`));
    }
    catch (e) {
        setError(errorText(e));
    } };
    const demo = async () => { setDemoBusy(true); setError(''); try {
        const b = await submitOperation<{ run_id: string }>('/runs', { model: 'mock', repeats: 5, run_type: 'baseline', seed: 42, mock_profile: 'stable' });
        const c = await submitOperation<{ run_id: string }>('/runs', { model: 'mock', repeats: 5, run_type: 'candidate', seed: 91, mock_profile: 'regression' });
        await Promise.all([waitForRun(b.run_id),waitForRun(c.run_id)]);
        const result = await submitComparison({ baseline_run_id: b.run_id, candidate_run_id: c.run_id });
        await refresh();
        setSelected(result);
        setPage('compare');
    }
    catch (e) {
        setError(errorText(e));
    }
    finally {
        setDemoBusy(false);
    } };
    const latest = comparisons[0];
    const walkthrough = <button className="btn secondary" disabled={demoBusy || !online} onClick={() => void demo()}>
        {demoBusy ? <LoaderCircle size={15} className="spin"/> : <Play size={15}/>}Run a synthetic walkthrough
    </button>;
    const activePage = page === 'studio' ? 'runs' : page;
    const newRun = () => { setStudioDataset('functional'); setPage('studio'); };
    return <div className="workbench console">
        <aside className="sidebar">
            <button className="brand" onClick={() => setPage('overview')}>
                <span className="brand-icon"><FlaskConical size={22}/></span>DriftLab
            </button>
            <nav aria-label="Workspace">
                {([
                    { id: 'overview', label: 'Overview', icon: Activity },
                    { id: 'runs', label: 'Runs', icon: Layers },
                    { id: 'compare', label: 'Comparisons', icon: GitCompareArrows },
                    { id: 'datasets', label: 'Datasets', icon: Database },
                ] as const).map(({id, label, icon: Icon}) => (
                    <button key={id} type="button" className={`nav-item ${activePage === id ? 'active' : ''}`}
                        aria-current={activePage === id ? 'page' : undefined} onClick={() => setPage(id)}>
                        <Icon size={17}/>{label}
                    </button>
                ))}
            </nav>
            <div className="sidebar-bottom console-help">
                <button className="nav-item" aria-current={page === 'methodology' ? 'page' : undefined} onClick={() => setPage('methodology')}><BookOpen size={16}/>Guide</button>
                <a className="nav-item" href="/openapi.json" target="_blank" rel="noreferrer"><Terminal size={16}/>API reference</a>
            </div>
        </aside>
        <div className="main-shell">
            <header className="topbar">
                <div>{page === 'studio' ? <><button className="text-btn" onClick={() => setPage('runs')}>Runs</button><ChevronRight size={14}/>New run</> : names[page]}</div>
                <div>
                    <span className={`connection ${online === false ? 'offline' : ''}`}><i />{online === null ? 'Connecting' : online ? 'Connected' : 'API unavailable'}</span>
                    <ThemeToggle/>
                    <button className="icon-btn" onClick={() => void refresh()} aria-label="Refresh workspace"><RefreshCw size={15}/></button>
                    {access.required && <button className="text-btn" onClick={() => void access.logout()}>Sign out</button>}
                </div>
            </header>
            <main>
                {error && <div className="error-banner" role="alert"><CircleHelp size={18}/><div><strong>Workspace request failed</strong><p>{error}</p></div><button className="btn secondary" onClick={() => void refresh()}>Retry</button></div>}
                {page === 'overview' && <>
                    <PageTitle title="Overview" description="Run benchmarks and compare how your models respond." action={<button className="btn primary" onClick={newRun}><Plus size={16}/>New run</button>}/>
                    <div className="workspace-stats panel" aria-label="Workspace counts">
                        <div><span>Runs</span><strong>{summary?.runs ?? (loading ? '—' : runs.length)}</strong></div>
                        <div><span>Comparisons</span><strong>{summary?.comparisons ?? (loading ? '—' : comparisons.length)}</strong></div>
                        <div><span>Observations</span><strong>{summary?.observations ?? '—'}</strong></div>
                        <div><span>Model snapshots</span><strong>{summary?.models ?? '—'}</strong></div>
                    </div>
                    <div className="console-overview">
                        <section className="panel">
                            <div className="panel-heading"><h2>Recent runs</h2>{runs.length > 0 && <button className="text-btn" onClick={() => setPage('runs')}>View all <ArrowRight size={14}/></button>}</div>
                            {loading ? <p className="console-panel-copy" role="status">Loading runs…</p> : <RunTable runs={runs.slice(0, 5)} open={openRun}/>}
                        </section>
                        <section className="panel console-next">
                            <h2>{latest ? 'Latest comparison' : 'Try DriftLab'}</h2>
                            {latest ? <>
                                <p>{latest.baseline.model_identifier} → {latest.candidate.model_identifier}</p>
                                <div className="console-result-labels"><Badge value={latest.recommendation}/>{(latest.baseline.synthetic || latest.candidate.synthetic) && <span className="synthetic">Synthetic</span>}</div>
                                <button className="text-btn" onClick={() => { setSelected(latest); setPage('compare'); }}>Open comparison <ArrowRight size={14}/></button>
                            </> : <>
                                <p>See how a baseline and candidate run become a comparison using synthetic responses.</p>
                                {walkthrough}
                            </>}
                        </section>
                    </div>
                    {latest && <details className="console-disclosure panel"><summary>Try DriftLab</summary><div className="console-disclosure-body">{walkthrough}</div></details>}
                    <details className="console-disclosure panel"><summary>Workspace metrics</summary><div className="console-disclosure-body"><BenchmarkMetrics key={runs.map(r => `${r.id}:${r.status}:${r.observations_count}`).join(',')}/></div></details>
                </>}
 {page === 'studio' && <Studio initialDataset={studioDataset} catalog={catalog} models={models} online={online === true} created={async (id) => { await refresh(); setPage('runs'); await openRun(id); }}/>}
 {page === 'runs' && <Runs revision={runs.map(r => r.id + r.status).join()} open={openRun} create={newRun}/>}
 {page === 'compare' && <Analysis runs={runs} comparisons={comparisons} selected={selected} select={setSelected} refresh={refresh}/>}
 {page === 'datasets' && <Datasets catalog={catalog} studio={(id) => {setStudioDataset(id);setPage('studio');}}/>}{page === 'methodology' && <Methodology catalog={catalog}/>}
 </main></div>
 {detail && <RunDialog key={detail.id} detail={detail} page={async offset => setDetail(await request<Detail>(`/runs/${encodeURIComponent(detail.id)}?limit=200&offset=${offset}`))} close={() => setDetail(null)} refresh={async () => setDetail(await request<Detail>(`/runs/${detail.id}`))}/>}
 </div>;
}
function Forest({ verdicts }: {
    verdicts: Verdict[];
}) {
    const extent = Math.max(.1, ...verdicts.flatMap(v => [Math.abs(v.ci_low), Math.abs(v.ci_high), Math.abs(v.estimate), v.margin, v.noise_floor])) * 1.2, x = (v: number) => 280 + (v / extent) * 190, height = 70 + verdicts.length * 65;
    return <div className="forest"><svg viewBox={`0 0 520 ${height}`} role="img" aria-label="Candidate minus baseline effects and confidence intervals. Shading shows practical margins."><text x="84" y="18" className="chart-label">CANDIDATE − BASELINE</text>{[-extent, -extent / 2, 0, extent / 2, extent].map(v => <g key={v}><line x1={x(v)} y1="34" x2={x(v)} y2={height - 28} stroke={v === 0 ? 'var(--chart-axis, #717a8b)' : 'var(--chart-grid, #252b37)'} strokeDasharray={v === 0 ? '3 4' : '0'}/><text x={x(v)} y={height - 8} textAnchor="middle" className="chart-tick">{v.toFixed(2)}</text></g>)}{verdicts.map((v, i) => { const y = 55 + i * 65, color = v.status === 'high_risk_regression' ? 'var(--chart-error, #f1808b)' : v.status === 'no_meaningful_drift' ? 'var(--chart-success, #8fc6ad)' : 'var(--chart-accent, #c0b0f5)'; return <g key={`${v.category}${v.metric_id}`}><text x="3" y={y - 8} className="chart-category">{human(v.category)}</text><text x="3" y={y + 8} className="chart-tick">{human(v.metric_id)}</text><rect x={x(-v.margin)} y={y + 16} width={x(v.margin) - x(-v.margin)} height="14" fill="#81bc9f" opacity=".09"/><rect x={x(-v.noise_floor)} y={y + 18} width={x(v.noise_floor) - x(-v.noise_floor)} height="10" fill="#a3aab7" opacity=".18"/><line x1={x(v.ci_low)} x2={x(v.ci_high)} y1={y + 23} y2={y + 23} stroke={color} strokeWidth="2"/><line x1={x(v.ci_low)} x2={x(v.ci_low)} y1={y + 18} y2={y + 28} stroke={color}/><line x1={x(v.ci_high)} x2={x(v.ci_high)} y1={y + 18} y2={y + 28} stroke={color}/><circle cx={x(v.estimate)} cy={y + 23} r="4" fill={color}/><text x="515" y={y + 8} textAnchor="end" fill={color} fontSize="13" fontFamily="monospace">{v.estimate > 0 ? '+' : ''}{num(v.estimate)}</text></g>; })}</svg><div className="chart-legend"><span><i className="legend-line"/>Interval at risk-tier confidence level</span><span><i className="legend-band"/>Practical margin</span><span><i className="legend-noise"/>Baseline noise floor</span></div></div>;
}
function RunTable({ runs, open }: {
    runs: Run[];
    open: (id: string) => void;
}) { return runs.length ? <div className="table-scroll"><table><thead><tr><th>Run / model</th><th>Type</th><th>Status</th><th>Observations</th><th>Recorded</th><th /></tr></thead><tbody>{runs.map(r => <tr key={r.id} onClick={() => open(r.id)}><td><button className="row-link" onClick={e => { e.stopPropagation(); open(r.id); }}>{r.model_identifier}<ChevronRight size={13}/></button><small className="mono muted">{r.id} {r.synthetic && <span className="synthetic">SYNTHETIC</span>}</small></td><td><span className={`type-tag ${r.run_type}`}>{r.run_type}</span></td><td><Badge value={r.status}/></td><td className="mono">{r.observations_count}{isBusy(r) && r.expected_observations ? ` / ${r.expected_observations}` : ''}</td><td className="muted">{time(r.created_at)}</td><td><ChevronRight size={14}/></td></tr>)}</tbody></table></div> : <Empty title="No recorded runs yet">Create a benchmark in the studio to start collecting evidence.</Empty>; }
function Runs({ revision, open, create }: {
    revision: string;
    open: (id: string) => void;
    create: () => void;
}) {
    const [search, setSearch] = useState(''), [filter, setFilter] = useState('all');
    const [offset, setOffset] = useState(0), [runs, setRuns] = useState<Run[]>([]);
    const [error, setError] = useState(''), [loading, setLoading] = useState(true);
    useEffect(() => {
        const controller = new AbortController();
        const params = new URLSearchParams({limit: '51', offset: String(offset), search});
        if (filter !== 'all') params.set('status', filter);
        setLoading(true);
        const timer = setTimeout(() => {
            void request<Run[]>(`/runs?${params}`, {signal: controller.signal}).then(rows => {
                setRuns(rows);
                setError('');
            }).catch(e => {
                if (!controller.signal.aborted) setError(errorText(e));
            }).finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        }, 200);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [search, filter, offset, revision]);
    return <><PageTitle title="Runs" description="Inspect recorded outputs and scores." action={<button className="btn primary" onClick={create}><Plus size={15}/>New benchmark</button>}/>
        <div className="toolbar">
            <label className="search"><Search size={16}/><input aria-label="Find a model or run" maxLength={200} value={search} onChange={e => {setSearch(e.target.value); setOffset(0);}} placeholder="Find a model or run…"/></label>
            <select aria-label="Filter runs by status" value={filter} onChange={e => {setFilter(e.target.value); setOffset(0);}}>
                {['all', 'completed', 'running', 'pending', 'failed', 'cancelled'].map(status => <option key={status} value={status}>{status === 'all' ? 'All statuses' : human(status)}</option>)}
            </select>
            <button disabled={loading || offset === 0} onClick={() => setOffset(offset - 50)}>Previous</button>
            <button disabled={loading || runs.length < 51} onClick={() => setOffset(offset + 50)}>Next</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <section className="panel" aria-busy={loading}>{!loading && !error && <RunTable runs={runs.slice(0, 50)} open={open}/>}</section>
    </>;
}
function PageTitle({ title, description, action }: {
    title: string;
    description: string;
    action?: React.ReactNode;
}) { return <div className="section-heading"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>; }
function Studio({ initialDataset, catalog, models, online, created }: {
    initialDataset: string;
    catalog: Catalog | null;
    models: {
        available: boolean;
        models: {
            name: string;
        }[];
    };
    online: boolean;
    created: (id: string) => void;
}) {
    const [model, setModel] = useState('mock'), [runType, setRunType] = useState('baseline'), [repeats, setRepeats] = useState(5), [metrics, setMetrics] = useState(['exact_match', 'sequence_similarity']), [seed, setSeed] = useState(42), [temperature, setTemperature] = useState(.7), [profile, setProfile] = useState('stable'), [custom, setCustom] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const [dataset, setDataset] = useState(initialDataset);
    useEffect(() => { if(initialDataset !== 'functional') setMetrics(['answer_match']); }, [initialDataset]);
    const datasetChoice = catalog?.datasets?.find(d => d.id === dataset);
    let tasks: Task[] = datasetChoice?.tasks || catalog?.tasks || [], datasetError = '';
    if (custom.trim()) {
        try {
            const parsed = custom.trim().startsWith('[') ? JSON.parse(custom) : custom.split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
            if (!Array.isArray(parsed) || !parsed.length || parsed.some(t => !t || typeof t !== 'object'))
                throw Error('Use a nonempty JSON array or JSONL objects.');
            tasks = parsed;
        }
        catch (e) {
            datasetError = errorText(e);
        }
    }
    const groups = Object.entries(tasks.reduce<Record<string, number>>((a, t) => { const key = `${t.category || 'general'} / ${t.risk_level || 'medium'}`; a[key] = (a[key] || 0) + 1; return a; }, {}));
    async function submit(e: FormEvent) { e.preventDefault(); setError(''); setBusy(true); try {
        if (datasetError)
            throw Error(datasetError);
        if (!metrics.length)
            throw Error('Select at least one metric.');
        const result = await submitOperation<{ run_id: string }>('/runs', { model, run_type: runType, repeats, metrics, seed, mock_profile: profile, generation: { temperature }, tasks: custom.trim() || dataset !== 'functional' ? tasks : undefined, background: true });
        created(result.run_id);
    }
    catch (e) {
        setError(errorText(e));
    }
    finally {
        setBusy(false);
    } }
    return <><PageTitle title="New run" description="Choose a model and dataset to benchmark."/><form onSubmit={submit} className="studio-grid"><div className="form-stack">
 <section className="panel form-panel"><h2 className="console-form-title">Model and role</h2><div className="segmented"><button type="button" aria-pressed={model === 'mock'} className={model === 'mock' ? 'selected' : ''} onClick={() => setModel('mock')}><FlaskConical size={16}/>Synthetic adapter</button><button type="button" aria-pressed={model !== 'mock'} className={model !== 'mock' ? 'selected' : ''} onClick={() => setModel(models.models[0]?.name || 'llama3.2:3b')}><Terminal size={16}/>Ollama model</button></div>{model === 'mock' ? <div className="field"><label htmlFor="profile">Synthetic behavior profile</label><select id="profile" value={profile} onChange={e => setProfile(e.target.value)}><option value="stable">Stable · 95% reference-response probability</option><option value="regression">Regression · 45% reference-response probability</option></select><small>Generated from known references to exercise the pipeline. These are not LLM benchmark results.</small></div> : <div className="field"><label htmlFor="model">Model identifier</label><input id="model" list="ollama-models" value={model} required onChange={e => setModel(e.target.value)}/><datalist id="ollama-models">{models.models.map(m => <option key={m.name} value={m.name}/>)}</datalist><small>{models.available ? `${models.models.length} installed Ollama models detected.` : 'Ollama is unavailable. Start it and install your model before submitting.'}</small></div>}<div className="field"><label>Evaluation role</label><div className="role-grid">{['baseline', 'candidate'].map(role => <button type="button" key={role} aria-pressed={runType === role} className={`role-card ${runType === role ? 'selected' : ''}`} onClick={() => setRunType(role)}><span className="radio-dot"/><strong>{human(role)}</strong><small>{role === 'baseline' ? 'The reference model state' : 'The updated model state'}</small></button>)}</div></div></section>
 <section className="panel form-panel"><h2 className="console-form-title">Dataset</h2><div className="field" style={{marginBottom:18}}><label htmlFor="dataset-select">Available evaluation sets</label><select id="dataset-select" value={dataset} onChange={e=>{setDataset(e.target.value);setCustom('');setMetrics(e.target.value==='functional'?['exact_match','sequence_similarity']:['answer_match']);}}>{(catalog?.datasets || []).map(d=><option key={d.id} value={d.id}>{d.name} · {d.tasks.length} prompts</option>)}</select><small>{datasetChoice?.description}</small></div><details className="console-disclosure"><summary>Use a custom dataset</summary><div className="console-disclosure-body"><div className="dataset-choice"><Database size={20}/><div><strong>{custom ? 'Custom evaluation set' : datasetChoice?.name || catalog?.dataset_name || 'Loading dataset…'}</strong><small>{tasks.length} prompts · {groups.length} category/risk groups</small></div><label className="btn secondary upload"><Upload size={14}/>Import<input type="file" accept=".json,.jsonl" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return;
        if(f.size>2097152){setError('Dataset exceeds the 2 MiB import limit.');return;}
        setCustom(await f.text()); }}/></label></div><textarea aria-label="Custom dataset JSON" value={custom} placeholder={'[{"id":"t1","task_key":"addition","category":"reasoning","risk_level":"medium","prompt":"2+2?","expected_output":"4"}]'} onChange={e => setCustom(e.target.value)} rows={7}/><button type="button" className="text-btn" onClick={() => setCustom('')}>{dataset === 'functional' ? 'Use bundled dataset' : 'Use selected dataset'}</button></div></details>{datasetError && <p className="error-text">{datasetError}</p>}<details className="console-disclosure"><summary>Scoring metrics ({metrics.length})</summary><div className="field console-disclosure-body"><div className="metric-options">{(catalog?.metrics || ['exact_match', 'sequence_similarity', 'json_validity']).map(m => <label key={m}><input type="checkbox" checked={metrics.includes(m)} onChange={() => setMetrics(old => old.includes(m) ? old.filter(x => x !== m) : [...old, m])}/><div><strong>{human(m)}</strong><small>{m === 'answer_match' ? 'Numeric or Boolean answer extraction, as specified by each task' : m === 'embedding_similarity' ? 'Requires optional embeddings install and model weights' : m === 'json_validity' ? 'Parseability and required keys; does not verify values' : m === 'sequence_similarity' ? 'Character sequence similarity to the reference' : m === 'contains' ? 'Reference appears in the response' : 'Normalized text equality to the reference'}</small></div></label>)}</div></div></details></section>
 <details className="panel console-disclosure"><summary>Sampling settings</summary><div className="console-disclosure-body"><div className="three-fields"><div className="field"><label htmlFor="repeats">Repeats per prompt</label><input type="number" id="repeats" min={1} max={100} value={repeats} onChange={e => setRepeats(+e.target.value)}/></div><div className="field"><label htmlFor="seed">Random seed</label><input type="number" id="seed" min={0} max={9007199254740991} value={seed} onChange={e => setSeed(+e.target.value)}/></div><div className="field"><label htmlFor="temperature">Temperature</label><input type="number" id="temperature" min={0} max={2} step={.1} value={temperature} onChange={e => setTemperature(+e.target.value)}/></div></div><small>Use different seeds for independent baseline and candidate sampling. Temperature 0 can suppress the variability you want to measure.</small></div></details></div>
 <aside className="experiment-summary panel"><h2>Run summary</h2><dl><div><dt>Adapter</dt><dd>{model === 'mock' ? 'Synthetic' : 'Ollama'}</dd></div><div><dt>Role</dt><dd>{human(runType)}</dd></div><div><dt>Prompts</dt><dd>{tasks.length}</dd></div><div><dt>Repeats</dt><dd>{repeats}</dd></div><div><dt>Scoring metrics</dt><dd>{metrics.length}</dd></div></dl><div className="observation-total"><strong>{(tasks.length * repeats).toLocaleString()}</strong><span>planned observations</span></div><details className="console-disclosure"><summary>Sample size checks</summary><div className="sample-checks">{groups.map(([key, count]) => { const p = catalog?.policies.find(p => p.risk_level === key.split(' / ')[1]); const ok = !!p && count >= p.min_prompts && repeats >= p.min_repeats; return <div key={key}><span className={ok ? 'check-good' : 'check-warn'}>{ok ? <Check size={14}/> : <CircleHelp size={14}/>}</span><p>{key}<small>{count} prompts · needs {p?.min_prompts ?? '?'} prompts / {p?.min_repeats ?? '?'} repeats</small></p></div>; })}</div></details><button className="btn primary wide" disabled={busy || !online || !!datasetError} type="submit">{busy ? <LoaderCircle size={16} className="spin"/> : <Play size={16}/>}Start benchmark</button>{error && <p className="error-text" role="alert">{error}</p>}</aside></form></>;
}
function Analysis({ runs, comparisons, selected, select, refresh }: {
    runs: Run[];
    comparisons: Comparison[];
    selected: Comparison | null;
    select: (c: Comparison) => void;
    refresh: () => Promise<void>;
}) {
    const [baseline, setBaseline] = useState(''), [candidate, setCandidate] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [expanded, setExpanded] = useState<string | null>(null);
    const [olderRuns, setOlderRuns] = useState<Run[]>([]), [search, setSearch] = useState('');
    useEffect(() => {
        if (!search.trim()) return;
        const controller = new AbortController();
        const timer = setTimeout(() => void request<Run[]>(`/runs?status=completed&search=${encodeURIComponent(search.trim())}`, {signal: controller.signal}).then(found => {
            setOlderRuns(previous => Array.from(new Map([...previous, ...found].map(run => [run.id, run])).values()));
        }).catch(e => { if (!controller.signal.aborted) setError(errorText(e)); }), 200);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [search]);
    const availableRuns = Array.from(new Map([...runs, ...olderRuns].map(run => [run.id, run])).values());
    const result = selected || comparisons[0];
    const bases = availableRuns.filter(r => r.run_type === 'baseline' && r.status === 'completed'), candidates = availableRuns.filter(r => r.run_type === 'candidate' && r.status === 'completed'), b = baseline || bases[0]?.id || '', c = candidate || candidates[0]?.id || '';
    async function compare(e: FormEvent) { e.preventDefault(); setBusy(true); setError(''); try {
        select(await submitComparison({ baseline_run_id: b, candidate_run_id: c }));
        await refresh();
    }
    catch (e) {
        setError(errorText(e));
    }
    finally {
        setBusy(false);
    } }
    const bRun = availableRuns.find(r => r.id === b), cRun = availableRuns.find(r => r.id === c), mismatch = bRun?.dataset_digest && cRun?.dataset_digest && bRun.dataset_digest !== cRun.dataset_digest;
    return <><PageTitle title="Comparisons" description="Compare a completed baseline and candidate on the same dataset."/><details className="panel console-disclosure" open={!result}><summary>New comparison</summary><div className="console-disclosure-body"><details className="console-disclosure"><summary>Find an older run</summary><div className="console-disclosure-body"><label className="search"><Search size={16}/><input aria-label="Find an older completed run" maxLength={200} placeholder="Find an older completed run…" value={search} onChange={e => setSearch(e.target.value)}/></label></div></details><form className="panel compare-controls" onSubmit={compare}><div className="field"><label htmlFor="baseline-select">BASELINE RUN</label><select id="baseline-select" value={b} onChange={e => setBaseline(e.target.value)}><option value="" disabled>Select a completed baseline</option>{bases.map(r => <option key={r.id} value={r.id}>{r.model_identifier} / {r.id}</option>)}</select></div><span className="compare-arrow"><ArrowRight size={20}/></span><div className="field"><label htmlFor="candidate-select">CANDIDATE RUN</label><select id="candidate-select" value={c} onChange={e => setCandidate(e.target.value)}><option value="" disabled>Select a completed candidate</option>{candidates.map(r => <option key={r.id} value={r.id}>{r.model_identifier} / {r.id}</option>)}</select></div><button className="btn primary" disabled={busy || !b || !c || !!mismatch}>{busy ? <LoaderCircle size={15} className="spin"/> : <GitCompareArrows size={15}/>}Analyze drift</button></form>{mismatch && <p className="error-text">Dataset fingerprints differ. Select runs with the same dataset.</p>}{error && <p className="error-text" role="alert">{error}</p>}</div></details>
 {result ? <>{Array.isArray(result.config.limitations) && result.config.limitations.map(message => <p key={String(message)} className="error-text">{String(message)}</p>)}<div className={`decision-banner ${result.recommendation}`}><div className="decision-icon"><ShieldCheck size={25}/></div><div><h2>{human(result.recommendation)}</h2><p>{result.recommendation === 'block' ? 'A significant regression exceeded the practical margin in a high-risk group.' : result.recommendation === 'review' ? 'Meaningful changes or unresolved uncertainty need inspection before an update.' : 'All measured groups are equivalent within their margins or show a statistically detected low-impact change.'}</p>{(result.baseline.synthetic || result.candidate.synthetic) && <span className="synthetic">SYNTHETIC EXPERIMENT · PIPELINE VALIDATION ONLY</span>}</div><details className="console-disclosure"><summary>Downloads</summary><div className="export-actions"><Download value={result} name={`${result.id}.json`}>Export JSON</Download><a className="btn secondary" href={reportUrl(result.id)} download><ArrowDownToLine size={14}/>Report</a></div></details></div>
 <details className="panel console-disclosure"><summary>Effect chart and reproducibility details</summary><div className="analysis-grid console-disclosure-body"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">EFFECT & UNCERTAINTY</span><h2>Where behavior moved</h2></div><span className="mono muted">Δ = candidate − baseline</span></div><Forest verdicts={result.verdicts}/></section><section className="panel evidence"><span className="eyebrow">REPRODUCIBILITY RECORD</span><h2>Behind the verdict</h2><dl><dt>Comparison</dt><dd>{result.id}</dd><dt>Baseline</dt><dd>{result.baseline_run_id}</dd><dt>Candidate</dt><dd>{result.candidate_run_id}</dd><dt>Created</dt><dd>{time(result.created_at)}</dd><dt>Correction</dt><dd>Holm · {result.verdicts.length} hypotheses</dd><dt>Resampling</dt><dd>{String(result.config.n_resamples)} bootstrap / {String(result.config.n_permutations)} permutations</dd><dt>Seed</dt><dd>{String(result.config.seed)}</dd></dl><p>Intervals use each tier’s confidence level. Noise is estimated from baseline repeats unless overridden. Decisions apply to these prompts and metrics.</p></section></div></details>
 <section className="panel"><div className="panel-heading"><div><h2>Task-level findings</h2></div><span className="muted">Select a row for the full evidence</span></div><div className="table-scroll"><table><thead><tr><th>Category / metric</th><th>Risk</th><th>Effect Δ</th><th>Adjusted p</th><th>Verdict</th><th /></tr></thead><tbody>{result.verdicts.map((v, i) => <VerdictRows key={i} v={v} open={expanded === `${result.id}_${i}`} toggle={() => setExpanded(expanded === `${result.id}_${i}` ? null : `${result.id}_${i}`)}/>)}</tbody></table></div></section></> : <section className="panel"><Empty title="No saved comparisons">Complete a baseline and candidate using the same prompts and metrics, then analyze their behavioral differences.</Empty></section>}
 {comparisons.length > 0 && <details className="panel console-disclosure"><summary>Comparison history ({comparisons.length})</summary><div className="history-list">{comparisons.map(cmp => <button key={cmp.id} onClick={() => select(cmp)} className={result?.id === cmp.id ? 'chosen' : ''}><GitCompareArrows size={16}/><div><strong>{cmp.baseline.model_identifier} → {cmp.candidate.model_identifier}</strong><small>{cmp.id} · {time(cmp.created_at)}</small></div><Badge value={cmp.recommendation}/><ChevronRight size={15}/></button>)}</div></details>}</>;
}
function VerdictRows({ v, open, toggle }: {
    v: Verdict;
    open: boolean;
    toggle: () => void;
}) { return <><tr onClick={toggle}><td><button className="row-link" onClick={e => { e.stopPropagation(); toggle(); }} aria-expanded={open}>{human(v.category)}</button><small className="muted">{human(v.metric_id)}</small></td><td><span className={`risk risk-${v.risk_level}`}>{v.risk_level}</span></td><td className="mono">{v.estimate > 0 ? '+' : ''}{num(v.estimate)}</td><td className="mono">{v.p_adjusted.toPrecision(3)}</td><td><Badge value={v.status}/></td><td><ChevronDown size={14}/></td></tr>{open && <tr className="expanded-row"><td colSpan={6}><p>{v.explanation}</p><div className="evidence-grid"><div><small>BOOTSTRAP INTERVAL ({Math.round(v.details.confidence_level * 1000) / 10}%)</small><strong className="mono">[{num(v.ci_low)}, {num(v.ci_high)}]</strong></div><div><small>PRACTICAL MARGIN</small><strong className="mono">±{num(v.margin)}</strong></div><div><small>NOISE FLOOR</small><strong className="mono">{num(v.noise_floor)}</strong></div><div><small>SAMPLE SIZE</small><strong>{v.details.n_prompts} prompts × ≥{v.details.n_repeats} repeats</strong></div></div>{v.details.equivalence_interval && <p>Conservative equivalence interval: <span className="mono">[{num(v.details.equivalence_interval[0])}, {num(v.details.equivalence_interval[1])}]</span>. This interval must also fit inside the practical margin before a within-policy verdict.</p>}<small>Raw p = {v.p_value.toPrecision(4)} · α = {v.details.alpha} · Noise source: {v.details.noise_source}</small></td></tr>}</>; }
function Datasets({catalog,studio}:{catalog:Catalog|null;studio:(id:string)=>void}) {
    const [search,setSearch]=useState('');
    const [dataset,setDataset]=useState('functional');
    const chosen=catalog?.datasets?.find(d=>d.id===dataset);
    const allTasks=chosen?.tasks || catalog?.tasks || [];
    const tasks=allTasks.filter(t=>`${t.prompt} ${t.category}`.toLowerCase().includes(search.toLowerCase()));
    return <><PageTitle title="Evaluation datasets" description="Explicit prompts, reference outputs, and task risk. Dataset fingerprints keep comparisons consistent." action={<button className="btn primary" onClick={()=>studio(dataset)}><Upload size={15}/>Open in studio</button>}/>
    <div className="toolbar"><select aria-label="Evaluation dataset" value={dataset} onChange={e=>{setDataset(e.target.value);setSearch('');}}>{catalog?.datasets?.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select><span className="muted">{catalog?.datasets?.length || 0} available datasets</span></div>
    <div className="dataset-banner panel"><Database size={32}/><div><span className="eyebrow">{dataset==='functional'?'ORIGINAL FUNCTIONAL SUITE':'PREPARED BENCHMARK SAMPLE'}</span><h2>{chosen?.name || catalog?.dataset_name} · {allTasks.length} prompts</h2><p>{chosen?.description || catalog?.dataset_description}</p></div><Download value={allTasks} name={`${dataset}-dataset.json`}>Download dataset</Download></div>
    <div className="toolbar"><label className="search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search prompts or categories…"/></label><span className="muted">{tasks.length} prompts</span>{chosen?.source && <Download value={chosen.source} name={`${dataset}-source.json`}>Source metadata</Download>}</div>
    <section className="panel"><div className="table-scroll"><table><thead><tr><th>Task</th><th>Prompt / reference</th><th>Category</th><th>Risk</th></tr></thead><tbody>{tasks.map(t=><tr key={t.id}><td className="mono">{t.task_key}</td><td className="prompt-cell">{t.prompt}<small className="mono muted">Reference: {t.expected_output}</small></td><td>{human(t.category)}</td><td><span className={`risk risk-${t.risk_level}`}>{t.risk_level}</span></td></tr>)}</tbody></table></div></section></>;
}
function Methodology({ catalog }: {
    catalog: Catalog | null;
}) { return <><PageTitle title="Measure change responsibly." description="A transparent statistical pipeline for task-specific behavioral drift under non-deterministic model outputs."/><div className="method-grid">{[{ n: '01', title: 'Control the comparison', body: 'Use identical prompts, references, risk tiers, and metrics. Run baseline and candidate with recorded generation settings. Fingerprints prevent changed tasks from being silently matched.' }, { n: '02', title: 'Repeat, then aggregate', body: 'Repeated generations estimate within-prompt variation. Each prompt contributes one mean difference, preventing prompts with more repeats from dominating the effect estimate.' }, { n: '03', title: 'Quantify the uncertainty', body: 'A prompt-level BCa bootstrap estimates confidence intervals. A two-sided within-prompt label permutation tests equal repeat distributions. Holm correction controls category/metric/risk hypotheses.' }, { n: '04', title: 'Separate evidence from impact', body: 'A low adjusted p-value alone is insufficient. The effect must exceed the noise floor; practical margins distinguish meaningful change from a small detected difference.' }, { n: '05', title: 'Respect the task risk', body: 'Higher risk tiers use tighter margins, stronger evidence requirements, and more prompts. Harmful significant changes beyond the margin trigger a high-risk regression.' }, { n: '06', title: 'Keep uncertainty visible', body: 'Equivalence requires both the bootstrap and conservative bounded prompt intervals inside the margin. Small samples or broad intervals remain insufficient data or inconclusive. They do not establish reliability.' }].map(s => <section className="panel method-card" key={s.n}><span>{s.n}</span><h2>{s.title}</h2><p>{s.body}</p></section>)}</div><section className="panel"><div className="panel-heading"><div><span className="eyebrow">CONFIGURED DECISION POLICIES</span><h2>Risk changes the evidence requirement</h2></div></div><div className="table-scroll"><table><thead><tr><th>Risk tier</th><th>Practical margin</th><th>Significance α</th><th>Confidence</th><th>Min. prompts</th><th>Min. repeats</th></tr></thead><tbody>{catalog?.policies.map(p => <tr key={p.risk_level}><td><span className={`risk risk-${p.risk_level}`}>{p.risk_level}</span></td><td className="mono">±{p.margin}</td><td className="mono">{p.alpha}</td><td className="mono">{(1 - p.alpha) * 100}%</td><td>{p.min_prompts}</td><td>{p.min_repeats}</td></tr>)}</tbody></table></div></section><section className="panel scope-note"><h2>What the evidence can support</h2><p>Results describe the evaluated dataset and metrics. JSON validity checks syntax and required keys, not truth or safety. Exact match penalizes valid paraphrases. Synthetic runs verify the software and injected effects; they cannot establish performance across real model families or published benchmarks.</p><p>Bootstrap inference samples prompts. Permutation inference assumes exchangeable repeats within each prompt under the null. Correlated generations or unrepresentative prompts can weaken this interpretation. Baseline-repeat noise is conditional on observed outputs; use independent same-model runs for research calibration. Default margins are illustrative policy choices, not externally validated safety thresholds.</p><div className="code-snippet"><Terminal size={16}/><code>pip install dist/driftlab-{catalog?.version || "VERSION"}-py3-none-any.whl<br />driftlab serve</code></div></section></>; }
function RunDialog({ detail, close, refresh, page }: {
    detail: Detail;
    page: (offset: number) => Promise<void>;
    close: () => void;
    refresh: () => Promise<void>;
}) {
    const [offset, setOffset] = useState(0);
    const [paging, setPaging] = useState(false);
    async function changePage(next: number) {
        setPaging(true);
        try {
            await page(next);
            setOffset(next);
            setTask('');
            setRepeat(0);
        } catch (e) { setError(errorText(e)); }
        finally { setPaging(false); }
    }
    const [task, setTask] = useState(''), [repeat, setRepeat] = useState(0), [error, setError] = useState('');
    useEffect(() => { const handler = (e: KeyboardEvent) => { if (e.key === 'Escape')
        close(); }; document.addEventListener('keydown', handler); const old = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.removeEventListener('keydown', handler); document.body.style.overflow = old; }; }, [close]);
    useEffect(() => { if (!isBusy(detail))
        return; const timer = setInterval(() => void refresh().catch(e => setError(errorText(e))), 2000); return () => clearInterval(timer); }, [detail.id, detail.status, refresh]);
    const taskIds = [...new Set(detail.observations.map(o => o.task_id))], taskId = task || taskIds[0], observations = detail.observations.filter(o => o.task_id === taskId), obs = observations.find(o => o.repeat_index === repeat) || observations[0];
    return <div className="modal-backdrop" onClick={close}><section className="run-dialog" role="dialog" aria-modal="true" aria-label="Recorded benchmark details" onClick={e => e.stopPropagation()}><div className="dialog-heading"><div><span className="eyebrow">RECORDED BENCHMARK</span><h2>{detail.model_identifier}</h2><small className="mono muted">{detail.id}</small></div><button autoFocus className="icon-btn" onClick={close} aria-label="Close run details"><X size={20}/></button></div><div className="dialog-content"><div className="run-meta"><Badge value={detail.status}/>{isBusy(detail) && <button className="btn secondary" onClick={()=>void request(`/runs/${detail.id}/cancel`,{method:"POST",body:"{}"}).then(refresh).catch(e=>setError(errorText(e)))}>Cancel run</button>}<span className={`type-tag ${detail.run_type}`}>{detail.run_type}</span>{detail.synthetic && <span className="synthetic">SYNTHETIC</span>}<span className="mono muted">{detail.observations_count} / {detail.expected_observations || detail.observations_count} observations</span></div>{isBusy(detail) && <><progress max={detail.expected_observations || 1} value={detail.observations_count}/><p className="muted"><LoaderCircle size={13} className="spin inline"/> Evaluation is running. Output progress refreshes automatically.</p></>}{(detail.error || error) && <p className="error-banner" role="alert">{detail.error || error}</p>}{detail.observations_total > detail.observations.length && <div className="toolbar"><button disabled={offset === 0 || paging} onClick={() => void changePage(offset - 200)}>Previous</button><span>Observations {offset + 1}–{offset + detail.observations.length} of {detail.observations_total}</span><button disabled={offset + 200 >= detail.observations_total || paging} onClick={() => void changePage(offset + 200)}>Next</button></div>}<details className="console-disclosure"><summary>Run identifiers</summary><div className="fingerprints"><div><small>MODEL SNAPSHOT</small><code>{detail.model.digest}</code></div><div><small>DATASET FINGERPRINT</small><code>{detail.dataset_digest || 'Not recorded for this legacy run'}</code></div></div></details>{obs ? <><div className="output-selectors"><label>Prompt<select value={taskId} onChange={e => { setTask(e.target.value); setRepeat(0); }}>{taskIds.map(id => <option key={id} value={id}>{detail.observations.find(o => o.task_id === id)?.task_key}</option>)}</select></label><label>Execution<select value={obs.repeat_index} onChange={e => setRepeat(+e.target.value)}>{observations.map(o => <option key={o.repeat_index} value={o.repeat_index}>Repeat {o.repeat_index + 1}</option>)}</select></label></div><div className="prompt-box"><span className="eyebrow">PROMPT · {human(obs.category)}</span><p>{obs.prompt}</p></div><div className="output-grid"><div><span className="eyebrow">REFERENCE OUTPUT</span><pre>{obs.reference ?? 'No reference supplied'}</pre></div><div><span className="eyebrow">RECORDED MODEL OUTPUT</span><pre>{obs.raw_output || '(empty response)'}</pre></div></div>{obs.finish_reason === "length" && <p className="error-text">Output reached the generation token limit. Interpret its score with that constraint in mind.</p>}<div className="score-strip">{Object.entries(obs.scores).map(([key, value]) => <div key={key}><small>{human(key)}</small><strong className="mono">{num(value)}</strong></div>)}<div><small>Latency</small><strong className="mono">{obs.latency_ms.toFixed(1)} ms</strong></div></div></> : <Empty title={isBusy(detail) ? 'Waiting for recorded observations' : 'No observations available'}>{isBusy(detail) ? 'Raw outputs appear in the progress count. Scored observations become available when the run finishes.' : 'Inspect the run status and error details.'}</Empty>}</div><details className="console-disclosure dialog-downloads"><summary>Downloads</summary><div className="dialog-footer"><span className="muted">{time(detail.created_at)}</span><a className="btn secondary" href={`/api/runs/${detail.id}/artifacts/raw`} download>Raw outputs</a><a className="btn secondary" href={`/api/runs/${detail.id}/artifacts/scores`} download>All scored outputs</a><Download value={detail} name={`${detail.id}.json`}>Export visible page</Download></div></details></section></div>;
}
export default App;
