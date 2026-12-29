#!/usr/bin/env python3
"""Build terms.html and privacy.html from legal/terms.md and legal/privacy.md.

The Markdown files are the source of truth for the legal wording. This script
only wraps them in the site's header, footer and reading layout, so the text
on the page is exactly the text in the Markdown.

Usage (from the repository root):  python3 legal/build.py
Requires pandoc.
"""
import html
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEGAL = ROOT / "legal"

PAGES = [
    ("terms.md", "terms.html", "Terms of Service",
     "The terms that apply when your organization uses Valix Compliance, Valix Protect and Valix Training."),
    ("privacy.md", "privacy.html", "Privacy Policy",
     "How Valix collects, uses and shares information when organizations use our services."),
]


def md_to_html(md: str) -> str:
    return subprocess.run(
        ["pandoc", "--from", "markdown-smart+autolink_bare_uris+lists_without_preceding_blankline", "--to", "html5"],
        input=md, capture_output=True, text=True, check=True,
    ).stdout


def slug(text: str, used: set) -> str:
    base = re.sub(r"^\d+\.\s*", "", text)
    base = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-") or "section"
    s, n = base, 2
    while s in used:
        s, n = f"{base}-{n}", n + 1
    used.add(s)
    return s


def build(src: str, out: str, short_title: str, description: str) -> None:
    md = (LEGAL / src).read_text(encoding="utf-8")

    # The H1 and the effective-date line become the page header.
    m = re.match(r"\s*#\s+(.+?)\n+(\*\*(.+?)\*\*)\n", md)
    if not m:
        raise SystemExit(f"{src}: expected a '# Title' line followed by a bold effective-date line")
    title, effective = m.group(1).strip(), m.group(3).strip()
    body_md = md[m.end():]

    body = md_to_html(body_md)
    # Keep the line break between the company name and its email in the
    # Contact block, as written in the Markdown.
    body = body.replace("<p>Valix Inc. <a", "<p>Valix Inc.<br>\n<a")

    # Give every H2 a stable id and collect the contents list.
    used: set = set()
    toc = []

    def h2(match):
        inner = match.group(1)
        text = html.unescape(re.sub(r"<[^>]+>", "", inner)).strip()
        sid = slug(text, used)
        toc.append((sid, text))
        return f'<h2 id="{sid}">{inner}</h2>'

    body = re.sub(r'<h2(?: id="[^"]*")?>(.*?)</h2>', h2, body)
    body = re.sub(r'<h3 id="[^"]*">', "<h3>", body)

    toc_items = "\n".join(
        f'            <li><a href="#{sid}">{html.escape(text)}</a></li>' for sid, text in toc
    )

    page = TEMPLATE.format(
        title=html.escape(title),
        short_title=html.escape(short_title),
        description=html.escape(description),
        effective=html.escape(effective),
        toc=toc_items,
        body=body.strip(),
        canonical=out[: -len(".html")],
    )
    (ROOT / out).write_text(page, encoding="utf-8")
    print(f"wrote {out}: {len(toc)} sections")


TEMPLATE = """<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{short_title} | Valix</title>
  <meta name="description" content="{description}">
  <link rel="canonical" href="https://valix.ai/{canonical}">
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/png" sizes="32x32" href="/images/icons/valix-icon-32.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/images/icons/valix-icon-192.png">
  <link rel="apple-touch-icon" href="/images/icons/apple-touch-icon.png">
  <link rel="stylesheet" href="styles-elegant.css?v=54.0">
  <link rel="stylesheet" href="legal.css?v=1.0">
</head>

<body class="legal-page">
  <a class="skip-link" href="#content">Skip to content</a>

  <nav class="global-nav">
    <div class="container nav-container">
      <div class="nav-left">
        <a href="index.html">
          <img src="logo.svg" alt="Valix" class="logo-img">
        </a>
        <div class="nav-links">
          <a href="index.html#pricing">Plans & Pricing</a>
          <a href="index.html#features">Features</a>
        </div>
      </div>
      <div class="nav-right">
        <a href="tel:+17744768407" class="sales-link">Talk to Sales: +1 (774) 476 8407</a>
        <a href="index.html#pricing" class="btn btn-primary">Buy Now</a>
      </div>
    </div>
  </nav>

  <header class="legal-header">
    <div class="container">
      <h1>{title}</h1>
      <p class="legal-effective">{effective}</p>
    </div>
  </header>

  <div class="container legal-layout">
    <aside class="legal-toc" aria-label="Contents">
      <details class="legal-toc-mobile">
        <summary>Contents</summary>
        <ol>
{toc}
        </ol>
      </details>
      <div class="legal-toc-desktop">
        <p class="legal-toc-title">Contents</p>
        <ol>
{toc}
        </ol>
      </div>
    </aside>

    <main id="content" class="legal-body">
{body}
    </main>
  </div>

  <footer class="footer">
    <div class="container">
      <div class="footer-top">
        <div class="footer-brand">
          <img src="logo.svg" alt="Valix">
          <p style="margin-bottom: 16px;">Your AI CISO</p>
          <p style="font-size: 0.9rem; color: #86868b; line-height: 1.6;">
            <strong>Headquarters</strong><br>
            49 Potomska Street<br>
            New Bedford, MA 02740<br>
            Yaounde, Cameroon
          </p>
        </div>
        <div class="footer-links">
          <div class="link-col">
            <h4>Product</h4>
            <a href="index.html#pricing">Pricing</a>
            <a href="index.html#features">Features</a>
          </div>
          <div class="link-col">
            <h4>Company</h4>
            <a href="mailto:infos@valix.ai">infos@valix.ai</a>
            <a href="https://www.linkedin.com/company/valix-ai" aria-label="Valix on LinkedIn"
              style="display: inline-flex; align-items: center; margin-top: 8px;">
              <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none"
                stroke-linecap="round" stroke-linejoin="round" style="color: #86868b;" aria-hidden="true">
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path>
                <rect x="2" y="9" width="4" height="12"></rect>
                <circle cx="4" cy="4" r="2"></circle>
              </svg>
            </a>
          </div>
        </div>
      </div>
      <div class="footer-bottom">
        <p>© 2026 Valix Inc. All rights reserved.</p>
        <div class="footer-legal">
          <a href="terms.html">Terms of Service</a>
          <a href="privacy.html">Privacy</a>
        </div>
      </div>
    </div>
  </footer>

  <script src="legal.js?v=1.0" defer></script>
</body>

</html>
"""

if __name__ == "__main__":
    for src, out, short_title, description in PAGES:
        build(src, out, short_title, description)
