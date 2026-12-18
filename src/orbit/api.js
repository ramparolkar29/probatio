import { reconstructAbstract } from './text.js';

const OPENALEX = 'https://api.openalex.org/works';
const CROSSREF = 'https://api.crossref.org/works';

// OpenAlex enforces a shared anonymous daily budget per IP; once it answers 429
// we respect its Retry-After and route live searches to the real Crossref index.
const GATE_KEY = 'orbit.openalexGate';
let openAlexBlockedUntil = 0;
let openAlexBlockReason = '';
try {
  const gate = JSON.parse(localStorage.getItem(GATE_KEY) || 'null');
  if (gate && Number(gate.until) > Date.now()) {
    openAlexBlockedUntil = Number(gate.until);
    openAlexBlockReason = gate.reason || '';
  }
} catch {
  /* storage unavailable */
}

function saveGate() {
  try {
    localStorage.setItem(GATE_KEY, JSON.stringify({ until: openAlexBlockedUntil, reason: openAlexBlockReason }));
  } catch {
    /* storage unavailable */
  }
}

async function fetchJson(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      err.retryAfter = Number(res.headers.get('retry-after')) || 0;
      if (res.status === 429 || res.status === 403) {
        try {
          const body = await res.json();
          if (body?.reason) err.reason = body.reason;
          if (body?.retryAfter) err.retryAfter = Number(body.retryAfter) || err.retryAfter;
        } catch {
          /* non-JSON error body */
        }
      }
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function cleanAbstract(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/<jats:title>[\s\S]*?<\/jats:title>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function crossrefDate(parts) {
  const [y, m, d] = parts || [];
  if (!y) return null;
  return `${y}-${String(m || 1).padStart(2, '0')}-${String(d || 1).padStart(2, '0')}`;
}

function normalizeCrossref(w) {
  const doi = w.DOI ? String(w.DOI) : null;
  const issued = w.issued?.['date-parts']?.[0] || w.published?.['date-parts']?.[0] || null;
  const authors = (w.author || [])
    .slice(0, 6)
    .map((a) => a.name || [a.given, a.family].filter(Boolean).join(' '))
    .filter(Boolean);
  const topics = Array.isArray(w.subject) ? w.subject.slice(0, 4).filter(Boolean) : [];
  const abstract = cleanAbstract(w.abstract);
  return {
    id: doi ? `CR:${doi.toLowerCase()}` : `CR:${String((w.title || ['untitled'])[0]).toLowerCase()}`,
    title: String((w.title || [])[0] || 'Untitled').replace(/\s+/g, ' ').trim(),
    year: issued?.[0] || null,
    date: crossrefDate(issued),
    doi,
    authors,
    venue: (w['container-title'] || [])[0] || w.event?.name || '',
    citedBy: w['is-referenced-by-count'] || 0,
    isRetracted: false,
    type: w.type || 'journal-article',
    topics,
    primaryTopic: topics[0] || '',
    abstract,
    oaUrl: null,
    url: doi ? `https://doi.org/${doi}` : w.URL || null,
    source: 'Crossref',
  };
}

async function searchCrossref(query, { rows = 8, yearFrom = null, email = '', newest = false } = {}) {
  const filters = ['has-abstract:true'];
  if (yearFrom) filters.push(`from-pub-date:${yearFrom}-01-01`);
  const params = [
    `query.bibliographic=${encodeURIComponent(query)}`,
    `rows=${rows}`,
    'select=DOI,title,author,container-title,issued,published,abstract,subject,type,URL,is-referenced-by-count',
    `filter=${filters.join(',')}`,
  ];
  if (newest) params.push('sort=published', 'order=desc');
  if (email) params.push(`mailto=${encodeURIComponent(email)}`);
  const data = await fetchJson(`${CROSSREF}?${params.join('&')}`, 18000);
  const items = data.message?.items || [];
  return {
    total: data.message?.['total-results'] ?? items.length,
    papers: items.map(normalizeCrossref).filter((p) => p.title && p.title !== 'Untitled'),
    provider: 'Crossref',
  };
}

function mailtoParam(email) {
  return email ? `&mailto=${encodeURIComponent(email)}` : '';
}

function normalizeWork(w) {
  const doi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
  const authors = (w.authorships || []).slice(0, 6).map((a) => a.author?.display_name).filter(Boolean);
  const venue = w.primary_location?.source?.display_name || '';
  const topics = (w.topics || []).slice(0, 4).map((t) => t.display_name).filter(Boolean);
  const abstract = reconstructAbstract(w.abstract_inverted_index);
  return {
    id: w.id ? w.id.replace('https://openalex.org/', '') : doi || String(w.title),
    title: (w.title || w.display_name || 'Untitled').replace(/\s+/g, ' ').trim(),
    year: w.publication_year || null,
    date: w.publication_date || null,
    doi,
    authors,
    venue,
    citedBy: w.cited_by_count || 0,
    isRetracted: !!w.is_retracted,
    type: w.type || 'article',
    topics,
    primaryTopic: w.primary_topic?.display_name || topics[0] || '',
    abstract,
    oaUrl: w.open_access?.oa_url || null,
    url: w.primary_location?.landing_page_url || (doi ? `https://doi.org/${doi}` : w.id) || null,
    source: 'OpenAlex',
  };
}

export async function searchWorks(query, { perPage = 8, yearFrom = null, openAccess = false, hasAbstract = false, sort = null, email = '', apiKey = '' } = {}) {
  let oaError = null;
  if (Date.now() >= openAlexBlockedUntil) {
    const filters = [];
    if (yearFrom) filters.push(`from_publication_date:${yearFrom}-01-01`);
    if (openAccess) filters.push('is_oa:true');
    if (hasAbstract) filters.push('has_abstract:true');
    const params = [
      `search=${encodeURIComponent(query)}`,
      `per-page=${perPage}`,
      'select=id,doi,title,display_name,publication_year,publication_date,authorships,primary_location,primary_topic,topics,abstract_inverted_index,cited_by_count,is_retracted,open_access,type',
    ];
    if (filters.length) params.push(`filter=${filters.join(',')}`);
    if (sort) params.push(`sort=${sort}`);
    if (email) params.push(`mailto=${encodeURIComponent(email)}`);
    if (apiKey) params.push(`api_key=${encodeURIComponent(apiKey)}`);
    try {
      const data = await fetchJson(`${OPENALEX}?${params.join('&')}`);
      return {
        total: data.meta?.count ?? 0,
        papers: (data.results || []).map(normalizeWork),
        provider: 'OpenAlex',
        fallbackReason: null,
      };
    } catch (e) {
      oaError = e;
      const transient = e.status === 429 || e.status === 403 || (e.status >= 500 && e.status < 600) || e.name === 'TypeError' || e.name === 'AbortError';
      if (!transient) throw e;
      if (e.status === 429) {
        const waitMs = Math.min(Math.max((e.retryAfter || 0) * 1000, 5 * 60 * 1000), 24 * 3600 * 1000);
        openAlexBlockedUntil = Date.now() + waitMs;
        openAlexBlockReason = e.reason || e.message;
        saveGate();
      }
    }
  } else {
    oaError = new Error(`OpenAlex cooldown active (${openAlexBlockReason || 'rate-limited'})`);
  }

  let cr = null;
  let crErr = null;
  for (let attempt = 0; attempt < 2 && !cr; attempt++) {
    try {
      cr = await searchCrossref(query, { rows: perPage, yearFrom, email, newest: String(sort || '').includes('publication_date') });
    } catch (e) {
      crErr = e;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
  }
  if (cr) {
    return {
      ...cr,
      fallbackReason: oaError?.message || 'OpenAlex unavailable',
      openAccessDropped: !!openAccess,
    };
  }
  throw new Error(`OpenAlex: ${oaError?.message || 'unavailable'} · Crossref: ${crErr?.message || crErr}`);
}

export async function crossrefLookup(doi) {
  const clean = String(doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
  if (!clean) return { ok: false, reason: 'No DOI on record' };
  try {
    let data;
    try {
      data = await fetchJson(`${CROSSREF}/${encodeURIComponent(clean)}`, 12000);
    } catch (e) {
      if (e.status) throw e;
      await new Promise((r) => setTimeout(r, 600));
      data = await fetchJson(`${CROSSREF}/${encodeURIComponent(clean)}`, 12000);
    }
    const msg = data.message || {};
    return {
      ok: data.status === 'ok',
      title: msg.title?.[0] || '',
      publisher: msg.publisher || '',
      year: msg.issued?.['date-parts']?.[0]?.[0] || null,
    };
  } catch (e) {
    return { ok: false, reason: e.name === 'AbortError' ? 'Crossref timed out' : `Crossref: ${e.message}` };
  }
}

export { mailtoParam };
