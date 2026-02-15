"""
Curate a vocabulary of ~18k common English words for Vectour.
Uses wordfreq for frequency-based selection.
"""

import sys
from pathlib import Path

try:
    from wordfreq import top_n_list
except ImportError:
    print("Missing dependency: pip install wordfreq")
    sys.exit(1)

# Minimal profanity filter - common offensive words to exclude
BLOCKLIST = {
    "ass", "damn", "hell", "shit", "fuck", "dick", "cock", "cunt",
    "bitch", "bastard", "slut", "whore", "nigger", "nigga", "fag",
    "faggot", "retard", "retarded", "pussy",
}

OUTPUT_DIR = Path(__file__).parent / "output"


def build_vocab(target_size=18000, max_candidates=50000):
    """Build a curated vocabulary from word frequency data."""
    candidates = top_n_list("en", max_candidates)
    words = []

    for w in candidates:
        # ASCII letters only
        if not w.isalpha():
            continue
        if not w.isascii():
            continue
        # Length 3-12
        if len(w) < 3 or len(w) > 12:
            continue
        # No profanity
        if w.lower() in BLOCKLIST:
            continue
        words.append(w.lower())
        if len(words) >= target_size:
            break

    # Deduplicate (wordfreq shouldn't have dupes but just in case)
    seen = set()
    unique = []
    for w in words:
        if w not in seen:
            seen.add(w)
            unique.append(w)

    return unique


def main():
    print("Building vocabulary...")
    words = build_vocab()

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    output_path = OUTPUT_DIR / "vocab.txt"

    with open(output_path, "w") as f:
        for w in words:
            f.write(w + "\n")

    print(f"Vocabulary: {len(words)} words")
    print(f"Length range: {min(len(w) for w in words)}-{max(len(w) for w in words)}")
    print(f"Sample (first 20): {words[:20]}")
    print(f"Sample (last 20): {words[-20:]}")
    print(f"Saved to: {output_path}")


if __name__ == "__main__":
    main()
