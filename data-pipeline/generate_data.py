"""
Generate game data for Vectour:
1. Load vocabulary from build_vocab output
2. Generate 384-dim embeddings with all-MiniLM-L6-v2
3. PCA reduce to 128 dims
4. Validate cosine similarity preservation
5. UMAP project to 2D coordinates
6. Export as binary files for the web app
"""

import json
import struct
import sys
import time
from pathlib import Path

import numpy as np

try:
    import torch
    from sentence_transformers import SentenceTransformer
    from sklearn.decomposition import PCA
    import umap
except ImportError as e:
    print(f"Missing dependency: {e}")
    print("Install: pip install -r requirements.txt")
    sys.exit(1)

INPUT_DIR = Path(__file__).parent / "output"
OUTPUT_DIR = Path(__file__).parent.parent / "public" / "data"


def load_vocab():
    """Load vocabulary from build_vocab output."""
    vocab_path = INPUT_DIR / "vocab.txt"
    if not vocab_path.exists():
        print("Run build_vocab.py first!")
        sys.exit(1)
    with open(vocab_path) as f:
        words = [line.strip() for line in f if line.strip()]
    print(f"Loaded {len(words)} words")
    return words


def generate_embeddings(words):
    """Generate 384-dim embeddings using all-MiniLM-L6-v2."""
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Device: {device}")
    if device == "cuda":
        print(f"GPU: {torch.cuda.get_device_name(0)}")

    model = SentenceTransformer("all-MiniLM-L6-v2", device=device)

    print(f"Encoding {len(words)} words...")
    t0 = time.time()
    embeddings = model.encode(
        words, batch_size=256, show_progress_bar=True, convert_to_numpy=True
    )
    print(f"Encoding took {time.time() - t0:.1f}s")
    print(f"Embedding shape: {embeddings.shape}")
    return embeddings


def reduce_pca(embeddings, n_components=64):
    """Reduce embedding dimensions with PCA."""
    print(f"PCA: {embeddings.shape[1]} -> {n_components} dims...")
    t0 = time.time()
    pca = PCA(n_components=n_components)
    reduced = pca.fit_transform(embeddings)
    explained = sum(pca.explained_variance_ratio_) * 100
    print(f"PCA took {time.time() - t0:.1f}s")
    print(f"Explained variance: {explained:.1f}%")
    return reduced


def normalize_embeddings(embeddings):
    """L2-normalize so dot product = cosine similarity."""
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    return embeddings / norms


def validate_similarity(embeddings_384, embeddings_64, n_samples=2000):
    """Compare cosine similarities in original vs reduced space."""
    rng = np.random.RandomState(42)
    n = len(embeddings_384)
    idx_a = rng.randint(0, n, size=n_samples)
    idx_b = rng.randint(0, n, size=n_samples)

    # Normalize for cosine similarity
    norm_384 = embeddings_384 / np.linalg.norm(embeddings_384, axis=1, keepdims=True)
    norm_64 = embeddings_64 / np.linalg.norm(embeddings_64, axis=1, keepdims=True)

    sims_384 = np.array([np.dot(norm_384[a], norm_384[b]) for a, b in zip(idx_a, idx_b)])
    sims_64 = np.array([np.dot(norm_64[a], norm_64[b]) for a, b in zip(idx_a, idx_b)])

    correlation = np.corrcoef(sims_384, sims_64)[0, 1]
    mae = np.mean(np.abs(sims_384 - sims_64))

    print(f"Similarity validation ({n_samples} pairs):")
    print(f"  Pearson correlation: {correlation:.4f}")
    print(f"  Mean absolute error: {mae:.4f}")

    if correlation < 0.90:
        print("  WARNING: Low correlation! Consider using more PCA components.")

    return correlation


def compute_umap(embeddings_384):
    """UMAP projection to 2D (from original 384-dim for best quality)."""
    print(f"UMAP: {embeddings_384.shape[1]}D -> 2D...")
    t0 = time.time()
    reducer = umap.UMAP(
        n_components=2, n_neighbors=15, min_dist=0.1, random_state=42, verbose=True
    )
    coords = reducer.fit_transform(embeddings_384)
    print(f"UMAP took {time.time() - t0:.1f}s")
    print(f"Coordinate range: x=[{coords[:,0].min():.2f}, {coords[:,0].max():.2f}], "
          f"y=[{coords[:,1].min():.2f}, {coords[:,1].max():.2f}]")
    return coords


def export_data(words, embeddings_normed, coords):
    """Export game data as binary files."""
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    n_words = len(words)
    n_dims = embeddings_normed.shape[1]

    # meta.json: word list + metadata
    meta = {
        "words": words,
        "count": n_words,
        "embeddingDim": n_dims,
        "coordBounds": {
            "xMin": float(coords[:, 0].min()),
            "xMax": float(coords[:, 0].max()),
            "yMin": float(coords[:, 1].min()),
            "yMax": float(coords[:, 1].max()),
        },
    }
    meta_path = OUTPUT_DIR / "meta.json"
    with open(meta_path, "w") as f:
        json.dump(meta, f)
    print(f"Wrote {meta_path} ({meta_path.stat().st_size / 1024:.0f} KB)")

    # embeddings.bin: Float32, row-major, N * D floats
    emb_path = OUTPUT_DIR / "embeddings.bin"
    embeddings_f32 = embeddings_normed.astype(np.float32)
    with open(emb_path, "wb") as f:
        f.write(embeddings_f32.tobytes())
    print(f"Wrote {emb_path} ({emb_path.stat().st_size / 1024 / 1024:.1f} MB)")

    # coords.bin: Float32, interleaved x,y, N * 2 floats
    coords_path = OUTPUT_DIR / "coords.bin"
    coords_f32 = coords.astype(np.float32)
    with open(coords_path, "wb") as f:
        f.write(coords_f32.tobytes())
    print(f"Wrote {coords_path} ({coords_path.stat().st_size / 1024:.0f} KB)")


def main():
    print("=== Vectour Data Pipeline ===\n")

    words = load_vocab()
    embeddings_384 = generate_embeddings(words)

    embeddings_reduced = reduce_pca(embeddings_384, n_components=128)
    validate_similarity(embeddings_384, embeddings_reduced)

    embeddings_normed = normalize_embeddings(embeddings_reduced)

    coords = compute_umap(embeddings_384)

    export_data(words, embeddings_normed, coords)

    print("\nDone! Files written to public/data/")


if __name__ == "__main__":
    main()
