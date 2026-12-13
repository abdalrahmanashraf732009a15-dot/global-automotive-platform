# Data Verification Report

Read-only snapshot of the database supplied by the operator.

## Per-table counts

| Table                  | Total | Verified with attribution | Verified without attribution (legacy) | In review | Unverified | Rejected | Deprecated | No recorded confidence | Latest confidence <50 |
| ---------------------- | ----: | ------------------------: | ------------------------------------: | --------: | ---------: | -------: | ---------: | ---------------------: | --------------------: |
| asset_licenses         |     0 |                         0 |                                     0 |         0 |          0 |        0 |          0 |                      0 |                     0 |
| compatibility_records  |     0 |                         0 |                                     0 |         0 |          0 |        0 |          0 |                      0 |                     0 |
| dimensions             |     4 |                         0 |                                     0 |         0 |          4 |        0 |          0 |                      4 |                     0 |
| engine_configurations  |     5 |                         0 |                                     0 |         0 |          5 |        0 |          0 |                      5 |                     0 |
| vehicle_configurations |     5 |                         0 |                                     0 |         0 |          5 |        0 |          0 |                      5 |                     0 |
| vehicle_slot_options   |     0 |                         0 |                                     0 |         0 |          0 |        0 |          0 |                      0 |                     0 |
| vehicle_specifications |     4 |                         0 |                                     0 |         0 |          4 |        0 |          0 |                      4 |                     0 |
| brands                 |     4 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| data_sources           |     7 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| drivetrains            |     3 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| engines                |     5 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| generations            |     5 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| markets                |     2 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| media_assets           |     0 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| production_years       |     5 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| transmissions          |     4 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| trims                  |     5 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| vehicle_images         |     0 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |
| vehicle_models         |     5 |                       N/A |                                   N/A |       N/A |        N/A |      N/A |        N/A |                    N/A |                   N/A |

Only the first seven tables have verification status. The rest are totals only. No audit entry (or a latest entry with NULL confidence) is not a low score.

## Records whose latest confidence is below 50

None.

## Variant sample

Selected 5 of up to 10 existing vehicle configurations. Missing sample rows were not fabricated. Scores below are computed predictions, not audit entries.

| Brand  | Model        | Year | Market | Trim                       | Recorded status | Matched specs | Confidence | Proposed status |
| ------ | ------------ | ---: | ------ | -------------------------- | --------------- | ------------: | ---------: | --------------- |
| Ford   | Mustang      | 2024 | EU     | GT                         | unverified      |           0/1 |          0 | unknown         |
| Honda  | Civic Type R | 2023 | US     | Touring                    | unverified      |           0/1 |          0 | unknown         |
| Honda  | CR-V         | 2024 | US     | LX AWD (1.5L turbo petrol) | unverified      |           0/0 |          0 | unknown         |
| Mazda  | MX-5 Miata   | 2024 | US     | Soft top, 6-speed manual   | unverified      |           0/1 |          0 | unknown         |
| Toyota | GR86         | 2022 | US     | GR86                       | unverified      |           0/1 |          0 | unknown         |
