# D3 de-duplication log

Every row below is one real configuration after merging rows that described the same engine,
transmission, drivetrain and dimensions under different spellings. Raw published strings are
kept; the merge only removes a duplicate row and keeps the trim names it carried.

## lexus ES (Saudi Arabia): 3 rows -> 2 rows
- ES 350 Premium: 2.5 L, hybrid, None cylinders, turbo=False, transmission cvt, drivetrain fwd, trims ES 350 Luxury, ES 350 Premium
- ES 350 Luxury AWD: 2.5 L, hybrid, None cylinders, turbo=False, transmission cvt, drivetrain all-wheel drive
## lexus LX (Saudi Arabia): 5 rows -> 3 rows
- LX 600 BB: 3.5 L, None, None cylinders, turbo=True, transmission 10at, drivetrain all-wheel drive, trims LX 600 BB, LX 600 VP
- LX 600 FF: 3.5 L, None, None cylinders, turbo=True, transmission not published, drivetrain all-wheel drive
- LX 700h OH: 3.5 L, hybrid, None cylinders, turbo=True, transmission not published, drivetrain all-wheel drive, trims LX 700h BH, LX 700h OH
## lexus RX (Saudi Arabia): 4 rows -> 3 rows
- RX 350 BB: 2.4 L, None, None cylinders, turbo=True, transmission 8at, drivetrain all-wheel drive, trims RX 350 BB, RX 350 FF
- RX 350h BH: 2.5 L, hybrid, None cylinders, turbo=False, transmission cvt, drivetrain all-wheel drive
- RX 500h FH: 2.4 L, hybrid, None cylinders, turbo=True, transmission not published, drivetrain all-wheel drive
## mitsubishi Montero Sport (Saudi Arabia): 5 rows -> 3 rows
- MODEL-LEVEL: 3.0 L, petrol, 6 cylinders, turbo=False, transmission 8at, drivetrain 4wd
- MODEL-LEVEL: 2.4 L, diesel, 4 cylinders, turbo=True, transmission 8at, drivetrain 4wd
- MODEL-LEVEL: 2.4 L, diesel, 4 cylinders, turbo=True, transmission 8at, drivetrain 4wd-ii
## mitsubishi Outlander (Saudi Arabia): 3 rows -> 1 rows
- MODEL-LEVEL: 2.5 L, None, 4 cylinders, turbo=False, transmission cvt, drivetrain not published
## nissan Kicks (Saudi Arabia): 3 rows -> 1 rows
- S: 2.0 L, petrol, None cylinders, turbo=False, transmission cvt, drivetrain fwd, trims S, SL, SV+
## nissan Patrol (Saudi Arabia): 9 rows -> 5 rows
- SE T2: 3.8 L, petrol, None cylinders, turbo=False, transmission at, drivetrain 4wd, trims SE T2, SE TITANIUM | SE TITANIUM +
- SE PLATINUM CITY: 3.8 L, petrol, None cylinders, turbo=False, transmission at, drivetrain 4wd
- LE T1: 3.5 L, petrol, None cylinders, turbo=True, transmission at, drivetrain 4wd, trims LE PLATINUM CITY, LE T1, LE T2, LE TITANIUM | PRO-4X
- LE TITANIUM+: 3.5 L, petrol, None cylinders, turbo=True, transmission at, drivetrain 4wd
- NISMO: 3.5 L, petrol, None cylinders, turbo=True, transmission at, drivetrain 4wd
## nissan Sunny (Egypt): 4 rows -> 2 rows
- SUNNY Base MT: 1.5 L, petrol, 4 cylinders, turbo=False, transmission mt, drivetrain fwd
- SUNNY Base AT: 1.5 L, petrol, 4 cylinders, turbo=False, transmission 4at, drivetrain fwd, trims SUNNY Base AT, SUNNY Mid, SUNNY Super Saloon
## toyota Hilux (Saudi Arabia): 10 rows -> 9 rows
- SC-GL-2.7L-4X4 MT: 2.7 L, petrol, 4 cylinders, turbo=False, transmission 5mt, drivetrain 4wd
- SC-GL-DSL 2.8L-4X4 MT: 2.8 L, diesel, 4 cylinders, turbo=True, transmission 6mt, drivetrain 4wd
- SC-GL- DSL 2.8L-4X4 AT: 2.8 L, diesel, 4 cylinders, turbo=True, transmission 6at, drivetrain 4wd
- DC-GL 2.7L- 4X4 MT: 2.7 L, petrol, 4 cylinders, turbo=False, transmission 5mt, drivetrain 4wd
- DC- SGLX -2.7L- 4X4 AT: 2.7 L, petrol, 4 cylinders, turbo=False, transmission 6at, drivetrain 4wd
- DC- Premium - 4.0L - 4X4 AT: 4.0 L, petrol, 6 cylinders, turbo=False, transmission 6at, drivetrain 4wd
- DC-GL-DSL 2.8L-4X4 MT: 2.8 L, diesel, 4 cylinders, turbo=True, transmission 6mt, drivetrain 4wd
- DC-GL-DSL 2.8L-4X4 AT: 2.8 L, diesel, 4 cylinders, turbo=True, transmission 6at, drivetrain 4wd, trims DC-GL-DSL 2.8L-4X4 AT, DC-GLX-DSL 2.8L-4X4 AT
- DC-SGLX-DSL 2.8L-4X4 AT: 2.8 L, diesel, 4 cylinders, turbo=True, transmission 6at, drivetrain 4wd
