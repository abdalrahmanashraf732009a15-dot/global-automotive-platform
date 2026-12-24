# Vendored Python wheels for the dataset tooling

`tools/dataset/export.py` builds `data/export/dataset.xlsx` with openpyxl, and the quality
job builds that workbook twice to prove the export is deterministic
(`tools/dataset/test_export_deterministic.py`). CI used to install the library with
`python3 -m pip install openpyxl`, which fetches from the network on every run.

Two things were wrong with that. A hosted runner's network is a dependency the build does not
declare, and the install was not even reproducible when it worked: the workbook bytes come
from openpyxl's zip writer, so a newer openpyxl rewrote the same workbook into a 84240-byte
container against the committed 84100 bytes and turned the job red for a reason that had
nothing to do with the change under review.

The wheels are committed here with the sha256 digest PyPI publishes for each one, and
`tools/ci/python-deps.py` verifies those digests and unpacks them into `.py-deps/`. CI puts
that directory on `PYTHONPATH`. No pip, no index, no resolver: the same bytes every run.

| wheel                                 | version | licence |
| ------------------------------------- | ------- | ------- |
| `openpyxl-3.1.5-py2.py3-none-any.whl` | 3.1.5   | MIT     |
| `et_xmlfile-2.0.0-py3-none-any.whl`   | 2.0.0   | MIT     |

`et_xmlfile` is openpyxl's only runtime dependency; both wheels are pure Python
(`none-any`), so the same files work on every runner architecture.

## Refreshing a wheel

Only change these files on purpose, and change the committed workbook in the same commit,
because the pinned version is what makes the workbook reproduce:

1. Download the new wheel from PyPI and take its `digests.sha256` from the PyPI JSON API.
2. Replace the file here and update `SHA256SUMS`.
3. `python3 tools/ci/python-deps.py` to confirm the digest and unpack cleanly.
4. `PYTHONPATH=.py-deps python3 tools/dataset/test_export_deterministic.py`. If the workbook
   changes, commit it with the bump and say so in the message.
