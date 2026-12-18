# Rejected on mesh integrity

8 models failed the automated geometry check (see `integrity.json`).

| model | width/length | height/length | long spike edges | reason |
|---|---|---|---|---|
| `audi-a3--new` | 0.728 | 0.68 | 0 | width/length 0.73 (a car is ~0.4-0.45) |
| `audi-a4--new` | 0.949 | 0.797 | 0.0004 | width/length 0.95 (a car is ~0.4-0.45) |
| `audi-a4--old` | 0.626 | 0.32 | 0.0004 | width/length 0.63 (a car is ~0.4-0.45) |
| `lamborghini-diablo--single` | 0.747 | 0.222 | 0.0009 | width/length 0.75 (a car is ~0.4-0.45) |
| `lamborghini-gallardo--old` | 0.491 | 0.266 | 0.018 | long spike edges 0.018 |
| `renault-duster--single` | 0.739 | 0.59 | 0 | width/length 0.74 (a car is ~0.4-0.45) |
| `seat-leon--single-a` | 0.65 | 0.348 | 0.001 | width/length 0.65 (a car is ~0.4-0.45) |
| `wuling-hongguang-mini-ev--single` | 0.609 | 0.531 | 0.0125 | long spike edges 0.013 |
