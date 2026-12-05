#!/usr/bin/env python3
"""Repository safety and hygiene check for eventual public release.

Scans tracked files (and optionally commit messages with --git-log) for:
- Hardcoded local home directory paths (/home/<user>, /Users/<user>, C:\\Users\\...)
- Personal email addresses (outside example.* / noreply allowances)
- Secret / API key patterns (OpenAI, Anthropic, Google, GitHub, AWS, Bearer tokens)
- Internal agent/session scratch links (.t3/scratch, conversation://, sidecar://)
- Optional runtime private denylist entries from SCRUB_DENYLIST or .scrub-denylist
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

SKIP_DIRS = {
    ".git",
    ".baml",
    "node_modules",
    "dist",
    "baml_sdk",
    "__pycache__",
    ".shots",
}
SKIP_FILES = {".scrub-denylist", "package-lock.json"}
BINARY_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".wasm", ".mp4", ".woff2"}

HOME_PATH_RE = re.compile(
    r"(?:(?<![A-Za-z0-9_])/(?:home|Users)/[A-Za-z0-9._-]+|[A-Za-z]:\\+Users\\+[A-Za-z0-9._-]+)"
)
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")
ALLOWED_EMAIL_DOMAINS = {"example.com", "example.org", "example.net", "example.edu"}
ALLOWED_EMAILS = {
    "noreply@anthropic.com",
    "noreply@github.com",
    "support@github.com",
}
THREAD_LINK_RE = re.compile(
    r"(?:\.t3/scratch|conversation://|sidecar://|\bmcp:[0-9a-f]{8}-[0-9a-f]{4}-)",
    re.IGNORECASE,
)
SECRET_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("openai-key", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b")),
    ("anthropic-key", re.compile(r"\bsk-ant-[A-Za-z0-9_-]{20,}\b")),
    ("google-api-key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("github-token", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b")),
    ("aws-key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("private-key-header", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
]


def load_denylist(root: Path, denylist_file: str | None) -> list[str]:
    raw = ""
    if denylist_file:
        raw = Path(denylist_file).read_text(encoding="utf-8")
    elif os.environ.get("SCRUB_DENYLIST"):
        raw = os.environ["SCRUB_DENYLIST"]
    elif (root / ".scrub-denylist").is_file():
        raw = (root / ".scrub-denylist").read_text(encoding="utf-8")
    return [line.strip() for line in raw.splitlines() if line.strip() and not line.strip().startswith("#")]


def scan_text(label: str, text: str, denylist: list[str], findings: list[str]) -> None:
    for lineno, line in enumerate(text.splitlines(), start=1):
        if HOME_PATH_RE.search(line):
            findings.append(f"{label}:{lineno}: hardcoded home path")
        for m in EMAIL_RE.finditer(line):
            addr = m.group(0).lower()
            domain = m.group(1).lower()
            if addr not in ALLOWED_EMAILS and domain not in ALLOWED_EMAIL_DOMAINS and not addr.endswith("@users.noreply.github.com"):
                findings.append(f"{label}:{lineno}: personal email address ({domain})")
        if THREAD_LINK_RE.search(line):
            findings.append(f"{label}:{lineno}: internal scratch/session reference")
        for name, pat in SECRET_PATTERNS:
            if pat.search(line):
                findings.append(f"{label}:{lineno}: possible secret ({name})")
        for token in denylist:
            if token in line:
                findings.append(f"{label}:{lineno}: denylist token match")


def iter_repo_files(root: Path) -> list[Path]:
    # Scan both tracked files and untracked non-ignored files so pre-commit
    # runs catch issues before `git add`.
    seen: set[Path] = set()
    out: list[Path] = []
    for extra in ([], ["--others", "--exclude-standard"]):
        res = subprocess.run(
            ["git", "-C", str(root), "ls-files", "-z", *extra],
            capture_output=True,
            check=True,
        )
        for raw in res.stdout.split(b"\x00"):
            if not raw:
                continue
            rel = Path(raw.decode("utf-8"))
            if rel in seen:
                continue
            seen.add(rel)
            if any(part in SKIP_DIRS for part in rel.parts):
                continue
            if rel.name in SKIP_FILES or rel.suffix.lower() in BINARY_EXTS:
                continue
            if rel == Path("scripts/hygiene_check.py"):
                continue
            full = root / rel
            if full.is_file():
                out.append(full)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Check repo hygiene and secret safety.")
    parser.add_argument("--git-log", action="store_true", help="Also scan git commit messages.")
    parser.add_argument("--denylist-file", default=None)
    parser.add_argument("root", nargs="?", default=".")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    denylist = load_denylist(root, args.denylist_file)
    findings: list[str] = []

    for path in iter_repo_files(root):
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        scan_text(str(path.relative_to(root)), text, denylist, findings)

    if args.git_log:
        log = subprocess.run(
            ["git", "-C", str(root), "log", "--format=%H %s%n%b"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
        scan_text("git-log", log, denylist, findings)

    if findings:
        for item in findings:
            print(f"FAIL: {item}", file=sys.stderr)
        print(f"\nFound {len(findings)} hygiene issue(s).", file=sys.stderr)
        return 1

    print("OK: repository hygiene and secret-safety check passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
