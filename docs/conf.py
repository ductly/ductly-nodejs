"""Sphinx configuration for the Ductly Node.js SDK docs."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKAGE = json.loads((ROOT / "package.json").read_text())

project = "Ductly Node.js SDK"
author = "Ductly.io"
copyright = "Ductly.io"
release = PACKAGE["version"]
version = release

extensions = ["myst_parser"]
source_suffix = {".md": "markdown"}
exclude_patterns = ["_build", "requirements.txt"]

myst_enable_extensions = ["colon_fence", "deflist"]
myst_heading_anchors = 3

html_theme = "furo"
html_title = f"Ductly Node.js SDK {release}"
html_theme_options = {
    "source_repository": "https://github.com/ductly/ductly-nodejs/",
    "source_branch": "main",
    "source_directory": "docs/",
}
