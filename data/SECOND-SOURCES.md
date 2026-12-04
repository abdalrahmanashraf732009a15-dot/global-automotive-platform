# D7 - thin fields, their source, or the reason they stay blank

Written by `tools/dataset/second_source.py`. Every number below is produced by
`python3 tools/dataset/second_source.py`, which reads `data/vehicles/*/*.json`
and `data/SECOND-SOURCES.json`.

Rows in the dataset: **76**. Fields tracked: **34**.
Thin fields (published on fewer than half the rows): **before 15, after 15**.
Blank cells over all 34 fields: **before 1372, after 1361** (11 filled).

## Inventory

| field                       | rows with a value before | rows with a value after | change |
| --------------------------- | ------------------------ | ----------------------- | ------ |
| `body_style`                | 14 / 76                  | 14 / 76                 | 0      |
| `fuel_type`                 | 38 / 76                  | 38 / 76                 | 0      |
| `electrification`           | 1 / 76                   | 1 / 76                  | 0      |
| `displacement_l`            | 71 / 76                  | 71 / 76                 | 0      |
| `displacement_cc`           | 4 / 76                   | 4 / 76                  | 0      |
| `cylinders`                 | 52 / 76                  | 52 / 76                 | 0      |
| `engine_description`        | 74 / 76                  | 74 / 76                 | 0      |
| `power_hp`                  | 73 / 76                  | 73 / 76                 | 0      |
| `power_basis`               | 49 / 76                  | 49 / 76                 | 0      |
| `power_ps`                  | 2 / 76                   | 2 / 76                  | 0      |
| `torque_nm`                 | 70 / 76                  | 70 / 76                 | 0      |
| `torque_basis`              | 46 / 76                  | 46 / 76                 | 0      |
| `torque_front_nm`           | 1 / 76                   | 1 / 76                  | 0      |
| `torque_rear_nm`            | 1 / 76                   | 1 / 76                  | 0      |
| `transmission`              | 73 / 76                  | 73 / 76                 | 0      |
| `transmission_code`         | 73 / 76                  | 73 / 76                 | 0      |
| `drivetrain`                | 48 / 76                  | 48 / 76                 | 0      |
| `drivetrain_code`           | 48 / 76                  | 48 / 76                 | 0      |
| `length_mm`                 | 60 / 76                  | 60 / 76                 | 0      |
| `width_body_mm`             | 52 / 76                  | 52 / 76                 | 0      |
| `width_with_mirrors_mm`     | 7 / 76                   | 7 / 76                  | 0      |
| `height_mm`                 | 58 / 76                  | 58 / 76                 | 0      |
| `wheelbase_mm`              | 19 / 76                  | 21 / 76                 | +2     |
| `fuel_tank_l`               | 61 / 76                  | 62 / 76                 | +1     |
| `seats`                     | 46 / 76                  | 46 / 76                 | 0      |
| `fuel_consumption_km_per_l` | 45 / 76                  | 45 / 76                 | 0      |
| `kerb_weight_kg`            | 20 / 76                  | 22 / 76                 | +2     |
| `boot_capacity_l`           | 11 / 76                  | 17 / 76                 | +6     |
| `acceleration_0_100_kph_s`  | 1 / 76                   | 1 / 76                  | 0      |
| `top_speed_kph`             | 9 / 76                   | 9 / 76                  | 0      |
| `model_year`                | 61 / 76                  | 61 / 76                 | 0      |
| `price_min`                 | 8 / 76                   | 8 / 76                  | 0      |
| `price_max`                 | 8 / 76                   | 8 / 76                  | 0      |
| `price_currency`            | 8 / 76                   | 8 / 76                  | 0      |

## Filled from the row's own named page

Each of these was blank because the first extraction pass missed it. The value, the page,
the fetch date and the quote travel with the field in the vehicle file.

| model             | field             | value   | page                            | quote                                                     |
| ----------------- | ----------------- | ------- | ------------------------------- | --------------------------------------------------------- |
| chery Tiggo 7 Pro | `kerb_weight_kg`  | 1465 kg | Chery Egypt (chery-eg.com)      | `Curb Weight (kg.) 1465`                                  |
| mg MG5            | `boot_capacity_l` | 512 L   | MG Motor Egypt (mgmotor.com.eg) | `Luggage capacity(L) 512`                                 |
| mg MG5            | `kerb_weight_kg`  | 1230 kg | MG Motor Egypt (mgmotor.com.eg) | `Kerb weight (kg) 1230`                                   |
| mg MG5            | `fuel_tank_l`     | 45 L    | MG Motor Egypt (mgmotor.com.eg) | `Fuel tank capacity(L) 45`                                |
| mg ZS             | `boot_capacity_l` | 443 L   | MG Motor Egypt (mgmotor.com.eg) | `Luggage capacity(L) 443L`                                |
| mg ZS             | `boot_capacity_l` | 443 L   | MG Motor Egypt (mgmotor.com.eg) | `Luggage capacity(L) 443L`                                |
| mg ZS             | `wheelbase_mm`    | 2610 mm | MG Motor Egypt (mgmotor.com.eg) | `Wheelbase (mm) 2610`                                     |
| mg ZS             | `wheelbase_mm`    | 2610 mm | MG Motor Egypt (mgmotor.com.eg) | `Wheelbase (mm) 2610`                                     |
| mg HS             | `boot_capacity_l` | 507 L   | MG Motor Egypt (mgmotor.com.eg) | `Luggage capacity(L) 507/1484`                            |
| mg HS             | `boot_capacity_l` | 507 L   | MG Motor Egypt (mgmotor.com.eg) | `Luggage capacity(L) 507/1484`                            |
| nissan X-Trail    | `boot_capacity_l` | 575 L   | Nissan Egypt (en.nissan.com.eg) | `Luggage capacity 5 seats version (Seats Up), litres 575` |

## Second source: what it agreed with, and what was refused

| model  | field                   | row value | second source prints | result |
| ------ | ----------------------- | --------- | -------------------- | ------ |
| Patrol | `body_style`            | SUV       | SUV, SUV, SUV        | agrees |
| Patrol | `body_style`            | SUV       | SUV, SUV, SUV        | agrees |
| Patrol | `body_style`            | SUV       | SUV, SUV, SUV        | agrees |
| Patrol | `body_style`            | SUV       | SUV, SUV, SUV        | agrees |
| Patrol | `body_style`            | SUV       | SUV, SUV, SUV        | agrees |
| Patrol | `wheelbase_mm`          | 3075      | 3,075, 3,075, 3,075  | agrees |
| Patrol | `wheelbase_mm`          | 3075      | 3,075, 3,075, 3,075  | agrees |
| Patrol | `wheelbase_mm`          | 3075      | 3,075, 3,075, 3,075  | agrees |
| Patrol | `wheelbase_mm`          | 3075      | 3,075, 3,075, 3,075  | agrees |
| Patrol | `wheelbase_mm`          | 3075      | 3,075, 3,075, 3,075  | agrees |
| Patrol | `width_with_mirrors_mm` | 2350      | 2,350, 2,350, 2,350  | agrees |
| Patrol | `width_with_mirrors_mm` | 2350      | 2,350, 2,350, 2,350  | agrees |
| Patrol | `width_with_mirrors_mm` | 2350      | 2,350, 2,350, 2,350  | agrees |
| Patrol | `width_with_mirrors_mm` | 2350      | 2,350, 2,350, 2,350  | agrees |
| Patrol | `width_with_mirrors_mm` | 2350      | 2,350, 2,350, 2,350  | agrees |
| Patrol | `fuel_tank_l`           | 97        | 97, 97, 97           | agrees |
| Patrol | `fuel_tank_l`           | 97        | 97, 97, 97           | agrees |
| Patrol | `fuel_tank_l`           | 97        | 97, 97, 97           | agrees |
| Patrol | `fuel_tank_l`           | 97        | 97, 97, 97           | agrees |
| Patrol | `fuel_tank_l`           | 97        | 97, 97, 97           | agrees |
| Patrol | `seats`                 | 8         | 8, 8, 8              | agrees |
| Patrol | `seats`                 | 8         | 8, 8, 8              | agrees |
| Patrol | `seats`                 | 8         | 8, 8, 8              | agrees |
| Patrol | `seats`                 | 8         | 8, 8, 8              | agrees |
| Patrol | `seats`                 | 8         | 8, 8, 8              | agrees |

- **nissan X-Trail / kerb_weight_kg, boot_capacity_l** - Nissan Dubai (en.nissan-dubai.com) refused: the Dubai page describes a different grade of the same generation: it prints curb weight 1,528 kg and overall height 1,730 mm, while the Egyptian row carries 1,729 kg and 1,695 mm. The wheelbase agrees (2,705 mm) but the weight and luggage figures cannot be mapped onto this row, so nothing from it is used
- **mitsubishi L200 / boot_capacity_l** - Mitsubishi Motors Saudi Arabia (mitsubishi-motors.com.sa) refused: the only match is the cargo-bed hook count (inner hook x 4, outer hook x 8), not a load volume; a pickup bed volume is not the same measurement as a boot capacity, so it is left blank

## Fields that stay blank, with the reason

| field                      | rows blank | reason                                                                                                                                                                                                                                  |
| -------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `body_style`               | 62 / 76    | the publisher prints no body-style label on the page; the segment a model belongs to is a taxonomy decision, not a value the source states                                                                                              |
| `electrification`          | 75 / 76    | fuel_type already carries the publisher's own hybrid wording; turning that into a normalised electrification value would be an inference, not a published fact                                                                          |
| `displacement_cc`          | 72 / 76    | displacement_l is already published for these rows; cc would be a unit duplicate of the same measurement, not new information                                                                                                           |
| `power_ps`                 | 74 / 76    | power_hp is already published for these rows; PS would be a unit duplicate of the same measurement, not new information                                                                                                                 |
| `torque_front_nm`          | 75 / 76    | per-axle torque is published only where the maker prints front and rear motor figures separately; none of the pages captured in this pass does, and torque_nm already carries the combined figure                                       |
| `torque_rear_nm`           | 75 / 76    | per-axle torque is published only where the maker prints front and rear motor figures separately; none of the pages captured in this pass does, and torque_nm already carries the combined figure                                       |
| `width_with_mirrors_mm`    | 69 / 76    | the row's primary page prints body width only (width_body_mm) and no with-mirrors figure, and no independent second source for the same grade was verified in this pass                                                                 |
| `wheelbase_mm`             | 55 / 76    | no wheelbase in the captured text of the row's primary page (several publishers print it only inside a spec image or PDF that the capture does not read), and no independent second source for the same grade was verified in this pass |
| `kerb_weight_kg`           | 54 / 76    | no kerb weight in the captured text of the row's primary page, and no independent second source for the same grade was verified in this pass                                                                                            |
| `boot_capacity_l`          | 59 / 76    | no boot or luggage volume in the captured text of the row's primary page, and no independent second source for the same grade was verified in this pass                                                                                 |
| `acceleration_0_100_kph_s` | 75 / 76    | no 0-100 km/h time in the captured text of the row's primary page, and no independent second source for the same grade was verified in this pass                                                                                        |
| `top_speed_kph`            | 67 / 76    | no top speed in the captured text of the row's primary page, and no independent second source for the same grade was verified in this pass                                                                                              |
| `price_min`                | 68 / 76    | D6 records the price position per publisher: a blank means the publisher prints no price, which is a decision already taken and evidenced there                                                                                         |
| `price_max`                | 68 / 76    | D6 records the price position per publisher: a blank means the publisher prints no price, which is a decision already taken and evidenced there                                                                                         |
| `price_currency`           | 68 / 76    | D6 records the price position per publisher: a blank means the publisher prints no price, which is a decision already taken and evidenced there                                                                                         |

## What is not proven here

- A second source was found and read for one model only (Nissan Patrol, from the Dubai
  site). For the other models the second-source search did not reach a page that
  publishes the same grade, so those fields stay blank rather than carry a guess.
- `source_type: primary_page` marks a value read from the row's own source page. It is
  not an independent check: the same publisher could be wrong.
