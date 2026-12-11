import type { RunRecord, RunDetail } from '../types/api';
const API_BASE = import.meta.env.VITE_API_URL || '/api';
export class ApiError extends Error {
  constructor(message:string, public status:number, public requestId?:string) { super(message); }
}
export async function request<T>(path:string, options:RequestInit={}):Promise<T> {
  const headers=new Headers(options.headers);
  if(!headers.has('Content-Type')) headers.set('Content-Type','application/json');
  if((options.method||'GET').toUpperCase()==='POST' && ['/runs','/compare'].includes(path) && !headers.has('Idempotency-Key')) headers.set('Idempotency-Key',crypto.randomUUID());
  let response:Response;
  try {
    response=await fetch(`${API_BASE}${path}`,{...options,credentials:'same-origin',headers,signal:options.signal||AbortSignal.timeout(180000)});
  } catch(error) {
    if(options.signal?.aborted) throw new DOMException('Cancelled','AbortError');
    if(error instanceof DOMException && (error.name==='TimeoutError'||error.name==='AbortError')) throw new ApiError('The request timed out. Check the run status before submitting again.',0);
    throw new ApiError('Cannot reach DriftLab. Check that the service is running and your connection is available.',0);
  }
  if(!response.ok){
    let message=`Request failed (${response.status})`;
    try{const body=await response.json();message=typeof body.detail==='string'?body.detail:JSON.stringify(body.detail||body);}catch{/* Preserve HTTP status for non-JSON failures. */}
    if(response.status===401)window.dispatchEvent(new Event('driftlab-auth-required'));
    throw new ApiError(message,response.status,response.headers.get('x-request-id')||undefined);
  }
  return response.json();
}
export const fetchRuns=()=>request<RunRecord[]>('/runs');
export const fetchRunDetail=(id:string)=>request<RunDetail>(`/runs/${encodeURIComponent(id)}?limit=1000`);
export const reportUrl=(id:string)=>`${API_BASE}/comparisons/${encodeURIComponent(id)}/report`;
export async function waitForRun(id:string, signal?:AbortSignal):Promise<RunRecord> {
  while(!signal?.aborted){
    const run=await request<RunRecord>(`/runs/${encodeURIComponent(id)}`,{signal});
    if(run.status==='completed')return run;
    if(['failed','cancelled'].includes(run.status))throw new Error(run.error||`Run ${run.status}`);
    await new Promise<void>((resolve,reject)=>{const cancel=()=>{clearTimeout(timer);reject(new DOMException('Cancelled','AbortError'));};const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},1000);signal?.addEventListener('abort',cancel,{once:true});});
  }
  throw new DOMException('Cancelled','AbortError');
}

type ComparisonJob = {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  comparison_id: string | null;
  error: string | null;
};

const pendingSubmissions = new Map<string, string>();

export async function submitOperation<T>(
  path: '/runs' | '/comparison-jobs',
  payload: unknown,
  resolve: (result: T) => Promise<T> = async result => result,
): Promise<T> {
  const body = JSON.stringify(payload);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const digest = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
  const slot = `driftlab:${API_BASE}:${path}:${digest}`;
  let stored: string | null = null;
  try { stored = sessionStorage.getItem(slot); } catch { /* Use this tab's memory when storage is blocked. */ }
  const key = stored ?? pendingSubmissions.get(slot) ?? crypto.randomUUID();
  pendingSubmissions.set(slot, key);
  try { sessionStorage.setItem(slot, key); } catch { /* In-memory replay remains available. */ }
  const clear = () => {
    if (pendingSubmissions.get(slot) === key) pendingSubmissions.delete(slot);
    try {
      if (sessionStorage.getItem(slot) === key) sessionStorage.removeItem(slot);
    } catch { /* Storage access is optional. */ }
  };
  try {
    const accepted = await request<T>(path, { method: 'POST', body, headers: { 'Idempotency-Key': key } });
    const result = await resolve(accepted);
    clear();
    return result;
  } catch (error) {
    if (error instanceof ApiError && [400, 409, 422].includes(error.status)) clear();
    throw error;
  }
}

export async function submitComparison(payload: {baseline_run_id: string; candidate_run_id: string}) {
  const job = await submitOperation<ComparisonJob>('/comparison-jobs', payload, async accepted => {
    let current = accepted;
    while (current.status === 'queued' || current.status === 'running') {
      await new Promise(resolve => setTimeout(resolve, 1500));
      current = await request<ComparisonJob>(`/comparison-jobs/${encodeURIComponent(current.id)}`);
    }
    return current;
  });
  if (!job.comparison_id) throw new Error(job.error || 'Comparison failed');
  return request<import('../types/api').Comparison>(`/comparisons/${encodeURIComponent(job.comparison_id)}`);
}
