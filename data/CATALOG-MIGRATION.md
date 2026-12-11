# Records replaced by the VISION catalog import

One record per make+model+market. Where the repo already had a record for the same
make+model+market, the 2026-12-10/11 catalog read replaced it (newer, re-read from the
manufacturer page) and the replaced record is kept in that file under `history`.
Records whose market differs were kept as separate files: the two markets never share a row.

| file | market | model | replaced source | replaced retrieved_at | old variants | new variants |
| --- | --- | --- | --- | --- | ---: | ---: |
| `data/vehicles/lexus/es.json` | Saudi Arabia | ES | https://www.lexus.com.sa/en/vehicles/es-2026/full-specs | 2026-12-04 | 2 | 3 |
| `data/vehicles/lexus/lx.json` | Saudi Arabia | LX | https://www.lexus.com.sa/en/vehicles/lx/full-specs | 2026-12-04 | 3 | 5 |
| `data/vehicles/lexus/rx.json` | Saudi Arabia | RX | https://www.lexus.com.sa/en/vehicles/rx/full-specs | 2026-12-04 | 3 | 4 |
| `data/vehicles/mercedes-benz/gle.json` | Egypt | GLE | https://www.mercedes-benz.com.eg/en/passengercars/models/suv/gle/overview.html | 2026-12-05 | 1 | 1 |
| `data/vehicles/mg/hs.json` | Egypt | HS | https://www.mgmotor.com.eg/model/new-hs | 2026-12-04 | 2 | 2 |
| `data/vehicles/mg/zs.json` | Egypt | ZS | https://www.mgmotor.com.eg/model/all-new-zs/ | 2026-12-04 | 2 | 1 |
| `data/vehicles/nissan/kicks.json` | Saudi Arabia | Kicks | https://en.nissan-saudiarabia.com/vehicles/new/allnewkicks/specifications.html | 2026-12-04 | 1 | 3 |
| `data/vehicles/nissan/patrol.json` | Saudi Arabia | Patrol | https://en.nissan-saudiarabia.com/vehicles/new/allnewpatrol/specifications.html | 2026-12-04 | 5 | 9 |
| `data/vehicles/nissan/sentra.json` | Egypt | Sentra | https://en.nissan.com.eg/vehicles/new/sentra/versions-and-specs.html | 2026-12-04 | 1 | 1 |
| `data/vehicles/nissan/sunny.json` | Egypt | Sunny | https://en.nissan.com.eg/vehicles/new/sunny/versions-and-specs.html | 2026-12-04 | 2 | 4 |
| `data/vehicles/toyota/camry.json` | Saudi Arabia | Camry | https://www.toyota.com.sa/en/vehicles/camry/full-specs | 2026-12-04 | 2 | 8 |
| `data/vehicles/toyota/corolla.json` | Saudi Arabia | Corolla | https://www.toyota.com.sa/en/vehicles/corolla/full-specs | 2026-12-04 | 3 | 8 |
| `data/vehicles/toyota/fortuner.json` | Saudi Arabia | Fortuner | https://www.toyota.com.sa/en/vehicles/fortuner/full-specs | 2026-12-04 | 4 | 5 |
| `data/vehicles/toyota/innova.json` | Saudi Arabia | Innova | https://www.toyota.com.sa/en/vehicles/innova/full-specs | 2026-12-04 | 3 | 3 |
| `data/vehicles/toyota/land-cruiser-300.json` | Saudi Arabia | Land Cruiser 300 | https://www.toyota.com.sa/en/vehicles/lc300/full-specs | 2026-12-04 | 3 | 9 |
| `data/vehicles/toyota/raize.json` | Saudi Arabia | Raize | https://www.toyota.com.sa/en/vehicles/raize/full-specs | 2026-12-04 | 2 | 2 |
| `data/vehicles/toyota/yaris.json` | Saudi Arabia | Yaris | https://www.toyota.com.sa/en/vehicles/yaris/full-specs | 2026-12-04 | 1 | 3 |

17 records replaced. Nothing was deleted: the old source URL, its retrieval date and its
variant count are inside each file.
