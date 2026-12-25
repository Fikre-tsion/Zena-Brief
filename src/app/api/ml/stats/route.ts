import { NextResponse } from 'next/server';
import { FEATURE_NAMES, ML_MODEL_VERSION, PRIOR_WEIGHTS, trainCorpusModel } from '@/lib/ml/retrieval';
import { getCorpusModel, getHistory, getLatest, getRerankerState, persistence } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(): Promise<NextResponse> {
  const [cachedModel, reranker] = await Promise.all([getCorpusModel(), getRerankerState()]);
  let model = cachedModel;

  if (!model) {
    const [latest, history] = await Promise.all([getLatest(), getHistory()]);
    const pool = [...(latest?.articles ?? []), ...history];
    if (pool.length > 0) {
      model = trainCorpusModel(pool);
    }
  }

  const learnedWeights: Record<string, { weight: number; prior: number }> = {};
  FEATURE_NAMES.forEach((name, idx) => {
    learnedWeights[name] = {
      weight: reranker.weights[idx],
      prior: PRIOR_WEIGHTS[idx],
    };
  });

  const samplePmiLinks = model
    ? Object.entries(model.pmiLinks)
        .slice(0, 8)
        .map(([term, neighbors]) => ({ term, neighbors: neighbors.slice(0, 3) }))
    : [];

  return NextResponse.json(
    {
      ok: true,
      modelVersion: ML_MODEL_VERSION,
      persistence,
      docsIndexed: model?.docCount ?? 0,
      vocabSize: model?.vocabSize ?? 0,
      amharicNgrams: model?.amharicNgramsCount ?? 0,
      pmiLinksLearned: model?.pmiEdgesCount ?? 0,
      samplePmiLinks,
      avgFieldLengths: model
        ? {
            title: model.avgLenTitle,
            entities: model.avgLenEntities,
            snippet: model.avgLenSnippet,
            body: model.avgLenBody,
          }
        : null,
      lastTrainedAt: model?.trainedAt ?? null,
      feedbackUpdates: reranker.updates,
      feedbackCounts: {
        helpful: reranker.helpfulCount,
        needsWork: reranker.needsWorkCount,
        clicks: reranker.clickCount,
      },
      learnedWeights,
      bias: reranker.bias,
      weightsUpdatedAt: reranker.lastUpdatedAt,
      sourceStats: model?.sourceStats ?? {},
    },
    { headers: NO_STORE },
  );
}
