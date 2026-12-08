# Spec-block uniqueness: the trim moved into the key (migration 0011)

Migration 0003 made a configuration's spec block unique inside a production year on engine,
transmission, drivetrain and dimensions, with the trim deliberately left out of the key, and
`tools/dataset/rowcounts.py` records the opposite rule for the same data: it keeps "the
Nissan grades that share a spec block but publish a different price each: a price is part of
the row, so those are not duplicates". The two cannot both hold, and the import of Toyota
Egypt's own Corolla page settled which one does: that page prints four grades with one engine,
one set of published dimensions and four different prices, so 0003 refused three of them as
duplicates of the first and their prices had nowhere to go, because a price hangs off a
configuration. 0011 adds the trim to the key, which makes two grades of one model two cars and
still refuses a second configuration on the same trim with the same engine, transmission,
drivetrain and dimensions - the same car stored twice. Everything else about the rule is
unchanged: the powertrain comparisons stay on content, a missing component stays a value in
the key rather than an omission, and the advisory lock is taken on the same key. The
constraint suite carries both sides of it: two grades sharing a powertrain and differing only
in trim both insert and each keeps its own price, while a same-trim duplicate is still refused,
whether the second row repeats the same powertrain ids (`uq_vehicle_config`) or points at a
different `engine_configurations` row describing the same engine (the function).
