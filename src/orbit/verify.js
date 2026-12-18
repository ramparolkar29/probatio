import { crossrefLookup } from './api.js';

// Monitoring & Verification Agent: checks a paper against live metadata.
// Every check is a real network/state lookup — nothing is assumed.
export async function verifyPaper(paper, state) {
  const checks = [];

  const fromCrossref = (paper.source || 'OpenAlex') === 'Crossref';
  if (fromCrossref) {
    checks.push({ name: 'Retraction status', ok: !paper.isRetracted, detail: 'Record fetched from Crossref — OpenAlex retraction index not consulted' });
  } else if (paper.isRetracted) {
    checks.push({ name: 'Retraction status', ok: false, detail: 'OpenAlex marks this work as retracted' });
  } else {
    checks.push({ name: 'Retraction status', ok: true, detail: 'Not flagged as retracted in OpenAlex' });
  }

  let crossOk = false;
  if (paper.doi) {
    const cr = await crossrefLookup(paper.doi);
    crossOk = cr.ok;
    checks.push({
      name: 'DOI resolves via Crossref',
      ok: cr.ok,
      detail: cr.ok ? `Confirmed: ${cr.title || paper.title}${cr.publisher ? ` · ${cr.publisher}` : ''}` : cr.reason || 'DOI not found in Crossref',
    });
  } else {
    checks.push({ name: 'DOI resolves via Crossref', ok: false, detail: 'No DOI on record — publication record cannot be confirmed' });
  }

  const dup = state.papers.find(
    (p) => p.id !== paper.id && ((paper.doi && p.doi && p.doi.toLowerCase() === paper.doi.toLowerCase()) || p.title.toLowerCase() === paper.title.toLowerCase())
  );
  checks.push({ name: 'Duplicate check', ok: !dup, detail: dup ? `Matches existing library item: ${dup.title}` : 'No duplicate in library' });

  const hasAbstract = (paper.abstract || '').length > 80;
  checks.push({
    name: 'Abstract available',
    ok: hasAbstract,
    detail: hasAbstract ? 'Abstract present — extractive summary possible' : 'Abstract unavailable — summary limited to metadata',
  });

  let status = 'verified';
  if (paper.isRetracted) status = 'retracted';
  else if (!paper.doi) status = 'unverified';
  else if (!crossOk) status = 'flagged';

  return { status, checks, verifiedAt: Date.now() };
}
