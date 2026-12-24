# Data Verification Report

Read-only snapshot of the database supplied by the operator.

## Per-table counts

| Table                  | Total | Verified with attribution | Verified without attribution (legacy) | In review | Unverified | Rejected | Deprecated | No recorded confidence | Latest confidence <50 |
| ---------------------- | ----: | ------------------------: | ------------------------------------: | --------: | ---------: | -------: | ---------: | ---------------------: | --------------------: |
| asset_licenses         |    24 |                         0 |                                     0 |         0 |         24 |        0 |          0 |                     24 |                     0 |
| compatibility_records  |     0 |                         0 |                                     0 |         0 |          0 |        0 |          0 |                      0 |                     0 |
| dimensions             |     0 |                         0 |                                     0 |         0 |          0 |        0 |          0 |                      0 |                     0 |
| engine_configurations  |   110 |                         0 |                                     0 |         0 |        110 |        0 |          0 |                    110 |                     0 |
| vehicle_configurations |   111 |                         0 |                                     0 |         0 |        111 |        0 |          0 |                    111 |                     0 |
| vehicle_slot_options   |     0 |                         0 |                                     0 |         0 |          0 |        0 |          0 |                      0 |                     0 |
| vehicle_specifications |     0 |                         0 |                                     0 |         0 |          0 |        0 |          0 |                      0 |                     0 |
| brands                 |    26 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| data_sources           |     0 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| drivetrains            |     4 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| engines                |   110 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| generations            |   108 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| markets                |     4 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| media_assets           |    24 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| production_years       |   108 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| transmissions          |    40 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| trims                  |   111 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| vehicle_images         |     0 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| vehicle_models         |   105 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |

Only the first seven tables have verification status. The rest are totals only. No audit entry (or a latest entry with NULL confidence) is not a low score.

## Records whose latest confidence is below 50

None.

## Variant sample

Selected 10 of up to 10 existing vehicle configurations. Missing sample rows were not fabricated. Scores below are computed predictions, not audit entries.

| Brand      | Model    | Year | Market | Trim                                         | Recorded status | Matched specs | Confidence | Proposed status |
| ---------- | -------- | ---: | ------ | -------------------------------------------- | --------------- | ------------: | ---------: | --------------- |
| Alfa Romeo | Tonale   | 2022 | EU     | 1.5 160                                      | unverified      |           0/0 |          0 | unknown         |
| Audi       | A1       | 2024 | EU     | 30 TFSI 116                                  | unverified      |           0/0 |          0 | unknown         |
| Audi       | A3 Sedan |  N/A | DE     | 35 TFSI 110 kW                               | unverified      |           0/0 |          0 | unknown         |
| Audi       | A4       | 2020 | EU     | 40 TFSI 204                                  | unverified      |           0/0 |          0 | unknown         |
| Audi       | A5 Sedan |  N/A | DE     | TFSI 150 kW S tronic                         | unverified      |           0/0 |          0 | unknown         |
| Audi       | A6 Sedan |  N/A | DE     | TFSI 150 kW S tronic                         | unverified      |           0/0 |          0 | unknown         |
| Audi       | Q2       | 2021 | EU     | 35 TFSI 150                                  | unverified      |           0/0 |          0 | unknown         |
| Audi       | Q3       |  N/A | DE     | 35 TFSI S tronic 110 kW                      | unverified      |           0/0 |          0 | unknown         |
| Audi       | Q5       |  N/A | DE     | TFSI quattro S tronic 150 kW                 | unverified      |           0/0 |          0 | unknown         |
| Audi       | Q7       |  N/A | DE     | TFSI quattro tiptronic 250 kW MHEV (7 seats) | unverified      |           0/0 |          0 | unknown         |
