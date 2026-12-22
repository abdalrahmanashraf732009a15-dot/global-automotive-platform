# Numeric field definitions and validation rules for the vehicle catalogue

This document defines what each numeric catalogue field means and the checks a value must pass before it is stored. Any import, scraper or repair job that writes configuration numbers must follow these rules.

## Power

`engine_configurations.power_hp` and `engine_configurations.power_kw` hold **system power**: the figure the source publishes for the modification as a whole (its title or `Modification (Engine)` line), not the output of the internal-combustion engine on its own.

- For a mild or full hybrid the published figure includes the electric assistance and is therefore larger than the `Power` row in the page's engine section. The engine-section value is not the catalogue value.
- For a battery-electric car the published figure is the electric motor rating.
- The unit is **PS (metric horsepower)**, not mechanical hp. `power_kw` is derived when the source publishes PS only:

  `kW = PS × 0.7355`

- A combustion-engine-only figure, if ever needed, belongs in its own column and must never overwrite `power_hp`.

Imports that read `Power ... Hp` from an engine table must prefer the modification headline. Comparison runs must treat the engine-section figure as an expected difference, not a mismatch.

## Engine torque

`engine_configurations.torque_nm` holds **engine torque**: the torque of the internal-combustion engine, quoted at an engine speed (rpm) that the source publishes alongside it.

- **Not the electric motor's torque.** On a hybrid or a battery-electric car the motor's torque is a different quantity and does not belong in this column.
- **Not combined torque.** The engine figure and any electric assistance are never added together. A source that publishes a single combined system torque is not a source for this column.
- **Not without an rpm.** A torque figure with no engine speed next to it is not stored. Torque is only comparable across sources at the speed it is quoted at, and a peak whose speed is unknown is not a peak this column can hold.
- **No "pick the larger" rule.** When a source publishes more than one torque figure — a low and a high value over an rpm band, or two engine variants on one page — nothing here chooses between them by size. Which one is stored is **undecided** until the reviewer settles it, and until then the row is left for review rather than guessed.
- Where the source is ambiguous about what the figure describes, the row is **undecided**, not filled.

The rpm reference is itself **undecided** as a storage decision: the table carries `max_rpm` today and no column dedicated to the speed the torque is quoted at. Recording that speed is left to the reviewer; this document introduces no column and no rule for it.

Descriptive example, with no figures: on a mild hybrid the source usually lists the combustion engine's torque and the assistance separately. Only the engine figure belongs in `torque_nm`, and the assistance is never added to it. If the page gives one combined figure and no separate engine value, the row is left undecided instead of being filled from the combined number.

## Battery capacity

`vehicle_configurations.battery_capacity_kwh` is stored to one decimal place; finer values are rounded.

- Accepted range: **0.5 – 250 kWh**.
- Cross-check against the powertrain: a mild or full hybrid (HEV/MHEV) must be **below 3 kWh**; a battery-electric or plug-in hybrid (EV/PHEV) must be **above 5 kWh**.
- A value that fails the cross-check is rejected and reported, never written.

## Luggage capacity

`dimensions.cargo_volume_l` holds the **minimum** boot volume. When the source gives a range for the minimum, the lower number is used. The maximum (rear seats folded) is not stored in this column.

## Validation bounds

A source value outside these bounds, or failing the cross-checks, is rejected and reported instead of written. The stored value is left untouched.

| Field                | Accepted range |
| -------------------- | -------------- |
| height_mm            | 1000 – 2200    |
| width_mm             | 1400 – 2200    |
| length_mm            | 3000 – 5600    |
| wheelbase_mm         | 1800 – 3500    |
| cargo_volume_l       | 50 – 3000      |
| battery_capacity_kwh | 0.5 – 250      |
| electric_range_km    | 50 – 1200      |

Cross-checks: height, width and wheelbase must each be smaller than the overall length. A width equal to the height, or a width below 1500 mm on a passenger car, is treated as suspect and rejected.

## Source discrepancies

Sources occasionally publish a figure that cannot belong to the car. When that happens the source value is rejected by the bounds above, the stored value is kept, and the row is flagged for review rather than corrected from that source.

A known case: the source page used for one Porsche 911 configuration publishes a height of 2450 mm, which is not possible for a car of that size. The stored height of 1303 mm is within the accepted range and has been left in place; the row is flagged for review against a second source.
