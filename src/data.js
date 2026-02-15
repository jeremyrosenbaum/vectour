/**
 * Data loading and similarity computation for Vectour.
 * Loads pre-computed vocabulary, embeddings, and UMAP coordinates from binary files.
 */

/**
 * Dot product of two Float32Arrays (for pre-normalized vectors, equals cosine similarity).
 */
export function dotProduct(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

/**
 * Cosine similarity between two vectors.
 */
export function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Load all game data from static files.
 * Returns { words, wordToIndex, embeddings, coords, embeddingDim, count, coordBounds }
 */
export async function loadGameData() {
  const [metaRes, embRes, coordsRes] = await Promise.all([
    fetch('/data/meta.json'),
    fetch('/data/embeddings.bin'),
    fetch('/data/coords.bin'),
  ]);

  const meta = await metaRes.json();
  const embBuf = await embRes.arrayBuffer();
  const coordsBuf = await coordsRes.arrayBuffer();

  const embeddings = new Float32Array(embBuf);
  const coords = new Float32Array(coordsBuf);

  // Build word → index lookup
  const wordToIndex = new Map();
  for (let i = 0; i < meta.words.length; i++) {
    wordToIndex.set(meta.words[i], i);
  }

  return {
    words: meta.words,
    wordToIndex,
    embeddings,
    coords,
    embeddingDim: meta.embeddingDim,
    count: meta.count,
    coordBounds: meta.coordBounds,
  };
}

/**
 * Get the embedding vector for a word by its index.
 */
export function getEmbedding(data, index) {
  const start = index * data.embeddingDim;
  return data.embeddings.subarray(start, start + data.embeddingDim);
}

/**
 * Get the UMAP 2D coordinates for a word by its index.
 */
export function getCoords(data, index) {
  return { x: data.coords[index * 2], y: data.coords[index * 2 + 1] };
}

/**
 * Compute similarity of ALL words to the target word.
 * Returns Float32Array of length count.
 * Since embeddings are pre-normalized, dot product = cosine similarity.
 */
export function computeAllSimilarities(data, targetIndex) {
  const dim = data.embeddingDim;
  const targetEmb = getEmbedding(data, targetIndex);
  const sims = new Float32Array(data.count);

  for (let i = 0; i < data.count; i++) {
    const emb = getEmbedding(data, i);
    sims[i] = dotProduct(targetEmb, emb);
  }

  return sims;
}
