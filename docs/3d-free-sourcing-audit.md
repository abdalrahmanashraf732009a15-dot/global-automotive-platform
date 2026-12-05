# Free 3D sourcing audit (docs/3d-free-sourcing-audit.md)

Workstream 5, final. Dec 5, 2026. Zero spend.

**Nothing was downloaded, bought, subscribed or logged into.** No model file was committed anywhere. Licence and polycount were read live from the Sketchfab API (api.sketchfab.com/v3/models/<uid>). Interiors were read by loading each model in the embed viewer in an unauthenticated browser and listing scene node names (Viewer API getNodeMap), plus screenshots where nodes were ambiguous. Node names show a part exists, not its quality. Anything not confirmed is marked UNVERIFIED.

Licence text for every row (as returned by Sketchfab): CC Attribution: 'Author must be credited. Commercial use is allowed.' (http://creativecommons.org/licenses/by/4.0/). CC BY covers copyright only; it does not clear car-maker trademarks.

Not found: any CC0 vehicle (Sketchfab cc0 filter returned museum scans only; Poly Haven is CC0, https://polyhaven.com/license, but no car or wheel assets found: UNVERIFIED as a source). What the owner's Sketchfab account can download: UNVERIFIED (no login used). No generation-accurate E46/F30/G20/G82 exists in this pool.

| Rank | Body | Model | Author | URL | Licence (exact) | Commercial use | Faces / verts | Interior mesh | Parts found | How checked | Trademark / badge cleanup | GLB target | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Coupe | Generic Sport Coupé Car | MMC Works | https://sketchfab.com/3d-models/generic-sport-coupe-car-820a13c4831c41959ce75e6c2014e882 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 114,070 / 59,679 | YES | named: dashboard-base, seats (back+bottom x2), steering wheel (4 parts), door panels, floor, roof trim, mirrors, engine bay | node tree (Viewer API) + screenshot | None seen: unbranded in screenshot; confirm no badge decals in textures after any download. Generic design | <=60-100k tris total, interior as separate node, 2K KTX2, meshopt | PASS - recommended coupe placeholder |
| 2 | Sedan | Abandoned Generic Sedan 1 - Game Ready | Rashad Ibrahimli | https://sketchfab.com/3d-models/abandoned-generic-sedan-1-game-ready-6a2169dafc254f399387a679305bb1bf | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 9,597 / 5,289 | YES | cabin (SALON) + seats (Seats.001); dash/door cards not separately named | node tree + screenshot (seats visible through open doors) | None: generic, rusty/abandoned look needs re-texture | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | USABLE placeholder |
| 3 | Sedan | Kiri '86 - Low poly model | Daniel Zhabotinsky | https://sketchfab.com/3d-models/kiri-86-low-poly-model-5c17c582ef9549798f694b660feea42a | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 20,319 / 12,790 | YES | Interior (single mesh) + Steering_Wheel | node tree | None: generic; has a Body_Badges mesh (fictional) | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | USABLE placeholder (single interior mesh) |
| 4 | Sedan | Riverside '88 - Low poly model | Daniel Zhabotinsky | https://sketchfab.com/3d-models/riverside-88-low-poly-model-8509a7f82665442592627940b7a1cfab | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 19,332 / 12,126 | YES | Interior (single mesh) + Steering_Wheel | node tree | None: generic; has badge meshes (fictional) | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | USABLE placeholder (single interior mesh) |
| 5 | SUV | Urban '10 - Low poly model | Daniel Zhabotinsky | https://sketchfab.com/3d-models/urban-10-low-poly-model-2866efdfa943484391ef8313768e074d | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 16,577 / 10,484 | YES (single mesh) | Interior (single mesh) + Steering_Wheel; dark cabin in screenshot | node tree + screenshot | None: generic, fictional Body_Badges mesh; Duster-like shape | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | FALLBACK SUV only (fails named dash/seats test) |
| 6 | SUV | Bokaroo '67 - Low poly model | Daniel Zhabotinsky | https://sketchfab.com/3d-models/bokaroo-67-low-poly-model-22015d1863d6455aa31cfd738b972c50 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 28,316 / 17,388 | YES (single mesh) | Interior + Steering_Wheel + rear door cards | node tree | Fictional badge mesh; 1960s off-roader | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | NOT a Wave 1 SUV |
| 7 | SUV | Lowpoly Generic SUV | mk2design | https://sketchfab.com/3d-models/lowpoly-generic-suv-edc994ad28ed438cb365c0e0389ac177 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 8,024 / 5,230 | YES (single mesh) | Interior (single mesh) | node tree | UNVERIFIED resemblance to a real model ('german' tag) | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | FAILS named-parts test |
| 8 | SUV | Lowpoly Generic SUV Police | mk2design | https://sketchfab.com/3d-models/lowpoly-generic-suv-police-259fc16c23d548ba8d5802c563d8ebdc | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 9,042 / 5,870 | YES (single mesh) | Interior (single mesh) | node tree | Police livery; UNVERIFIED resemblance to a real model | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | NOT usable (livery) |
| 9 | SUV | Crashed Abandoned Car - Game Ready | Rashad Ibrahimli | https://sketchfab.com/3d-models/crashed-abandoned-car-game-ready-66ef51a84c9843dda53bf0b4b9020011 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 8,334 / 4,367 | YES (wrecked) | seats visible; no separate interior nodes | node tree + screenshot | None; crashed model | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | PROP ONLY |
| 10 | Coupe | Tiara GT '83 - Low Poly model | Daniel Zhabotinsky | https://sketchfab.com/3d-models/tiara-gt-83-low-poly-model-8918b07a427443cd8d1b334d9ad213a5 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 18,761 / 11,337 | YES (single mesh) | Interior + Steering_Wheel | node tree | Fictional badge meshes; period styling | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | FAILS named-parts test |
| 11 | Coupe | Olympic '95 - Low poly model | Daniel Zhabotinsky | https://sketchfab.com/3d-models/olympic-95-low-poly-model-4809a093a0f341409757298a9e7e0003 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 11,841 / 7,328 | YES (single mesh) | Interior + Steering_Wheel | node tree | Fictional badge mesh; period styling | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | FAILS named-parts test |
| 12 | Sedan | Volvo S90 Recharge (Free) | lazercar | https://sketchfab.com/3d-models/volvo-s90-recharge-free-9462b07c10244fd4a28d86846dc9e3a9 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 3,274,586 / 1,687,905 | YES (full) | dashboard, 4 seats, console, steering wheel+column, pedals, carpets, belts, vents, infotainment | node tree | REQUIRED: Volvo badges/emblems; real Volvo S90 shape | Decimate to <=120k tris exterior + <=40k interior (separate node), 2K KTX2, meshopt; not worth it for a neutral placeholder | NOT usable (branded, 3.27M faces) |
| 13 | Coupe | Toyota AE86 Sprinter Trueno Zenki | Martin Trafas | https://sketchfab.com/3d-models/toyota-ae86-sprinter-trueno-zenki-a5737bf3cc9b4179a6e5ebe173ff70d9 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 706,225 / 367,340 | YES | Interior (single mesh) + SteeringWheel | node tree | REQUIRED: Toyota AE86 badges; real model | Decimate to <=120k tris exterior + <=40k interior (separate node), 2K KTX2, meshopt; not worth it for a neutral placeholder | NOT usable as neutral placeholder |
| 14 | Coupe | Ford Mustang Shelby GT500 | Jiaxing | https://sketchfab.com/3d-models/ford-mustang-shelby-gt500-0eaa7a16796540f29461ddae05ecdeb3 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 349,291 / 191,762 | YES (untextured) | dash, steer, seats, shifter, pedals (named nodes) | node tree; author says textures not applied | REQUIRED: Ford badges; real model | Decimate to <=120k tris exterior + <=40k interior (separate node), 2K KTX2, meshopt; not worth it for a neutral placeholder | NOT usable as is |
| 15 | Coupe | BMW M3 Coupe (E30) [stance style] | Myedsu | https://sketchfab.com/3d-models/bmw-m3-coupe-e30-stance-style-e622086e10a947739c3de39c51abacb2 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 295,351 / 155,532 | NO (not found) | only 'mirror int.'; no seats/dash/steering nodes | node tree | REQUIRED: BMW logo node ('BMW logo'), BMW M3 E30 | Decimate to <=120k tris exterior + <=40k interior (separate node), 2K KTX2, meshopt; not worth it for a neutral placeholder | NOT usable |
| 16 | SUV | Land Rover Defender 110 | meeww | https://sketchfab.com/3d-models/land-rover-defender-110-5773ec04488b46148816b5f7a9f3f44f | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 688,330 / 349,654 | NO (not found) | 627 nodes, none for seats/dash/steering; tiny model in viewer | node tree + screenshot | REQUIRED: Land Rover badges; real model | Decimate to <=120k tris exterior + <=40k interior (separate node), 2K KTX2, meshopt; not worth it for a neutral placeholder | NOT usable |
| 17 | SUV | Karlmann King | Lexyc16 | https://sketchfab.com/3d-models/karlmann-king-2fc7c5a5c3814663a0a75cd03a9a0bcf | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 36,507 / 12,487 | NO | only Cube/Circle nodes | node tree | Brand: Karlmann King (real maker badges) | Keep (<=60k tris), interior as separate node, 2K KTX2, meshopt | NOT usable |
| 18 | Wheel | BBS RS16 Tuner Car Wheel | Martin Trafas | https://sketchfab.com/3d-models/bbs-rs16-tuner-car-wheel-4e50d45e5ff04d00927a50c150e088c1 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 13,786 / 7,238 | n/a | - | node tree (2 nodes) | REQUIRED: BBS marks on rim; rim/tyre split UNVERIFIED | <=15k tris per wheel+tyre, 1K-2K KTX2 textures, meshopt/Draco, GLB | USABLE wheel placeholder |
| 19 | Wheel | ( FREE ) Wheel pack Lamborghini SDC | SDC PERFORMANCE™️ | https://sketchfab.com/3d-models/free-wheel-pack-lamborghini-sdc-5c7b0eaa7e7d4aa4bfac8849fd0617a2 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 445,212 / 226,622 | n/a | - | node tree | REQUIRED: remove Lamborghini logos | <=15k tris per wheel+tyre, 1K-2K KTX2 textures, meshopt/Draco, GLB | USABLE wheel placeholder after cleanup |
| 20 | Wheel | (FREE) Wheels - Lamborghini SC20 - SDC | SDC PERFORMANCE™️ | https://sketchfab.com/3d-models/free-wheels-lamborghini-sc20-sdc-45d72f89a31643dbbca3d7c363a66fb4 | CC Attribution: Author must be credited. Commercial use is allowed. | Allowed with attribution | 146,241 / 75,874 | n/a | - | node tree | REQUIRED: remove Lamborghini logo | <=15k tris per wheel+tyre, 1K-2K KTX2 textures, meshopt/Draco, GLB | USABLE wheel placeholder after cleanup |

## Plain answer
- Coupe: Generic Sport Coupé Car passes (named dash, seats, steering wheel, door panels).
- Sedan: Abandoned Generic Sedan 1, Kiri '86, Riverside '88 usable.
- SUV: no clean SUV with named dash and seats found (12 queries, 39 results, 13 opened). Fallback: Urban '10 (single interior mesh).
- Wheels: BBS RS16 and two Lamborghini packs after mark removal.
- Branded rows are listed only to record why they fail.

Searched: Sketchfab API (CC BY and CC0, cars-vehicles, up to 150k faces for pass 3), Poly Haven. Sources for each licence claim: the Sketchfab API URL for that uid (last URL segment) and the model page URL in the table.
## PLACEHOLDER status for the Wave 1 cars

Added 5 December 2026, after the owner's decision on the 3D path. Documentation only: this section adds no model file, no code and no message change.

### Which cars are Wave 1, and on whose word

Six cars, in two data PRs:

| # | Car | Source document the data row came from | Recorded licence position of that source | Data PR and head |
| --- | --- | --- | --- | --- |
| 1 | BMW X6 M50i | bmw-saudiarabia.com THE-X6.pdf | unverified (legal page not read) | #41, data/wave1-c, ed18c29 |
| 2 | Mercedes-Benz C 180 - MY26 | mercedes-benz.com.eg C-Class overview | unverified (legal page not read) | #41, data/wave1-c, ed18c29 |
| 3 | Audi A6 Sedan TFSI quattro 200 kW S tronic | Audi German technical data sheet | reproduction prohibited without written approval (audi.com Legal information, Copyright, read 2026-12-04) | #41, data/wave1-c, ed18c29 |
| 4 | BMW 3 Series 320i | bmw-saudiarabia.com THE-3.pdf, page 22 | unverified (legal page not read) | #45, data/s04-wave1-narrow-2, 0d708c8 |
| 5 | Mercedes GLE 450 4MATIC - MY26 | mercedes-benz.com.eg GLE overview | unverified (legal page not read) | #45, data/s04-wave1-narrow-2, 0d708c8 |
| 6 | Audi Q5 | media.audi.com Q5 brochure, page 5 | reproduction prohibited without written approval (audi.com Legal information, Copyright, read 2026-12-04) | #45, data/s04-wave1-narrow-2, 0d708c8 |

The reviewer's reading was five cars. The owner's decision, 5 December 2026 15:14 EET, is six: "نمشي بالسته مع توضيح للمراجع ان ده راي" - go with the six, and make clear to the reviewer that this is his opinion. It is recorded here as the owner's decision, taken against the reviewer's five-car reading. It is not derived from the data: nothing in the repository defines a Wave 1 set, and the two data PRs happen to add six rows between them.

### Condition (a): the word PLACEHOLDER is visible in the UI and in the data record

Where each half of this stands today, stated per branch, because the two halves do not ship together.

- **Data record, on this branch.** `docs/licenses/3d-models.json` holds one record per asset and carries `approvalStatus` on each. The two `3d-model` records, `coupe` and `suv`, both read `"spike only, NOT approved for production use"`. The studio page renders its credits list from that same file, so the record is what the page is built from rather than a parallel note. No record contains the literal token `PLACEHOLDER`.
- **UI, in the stack above this branch.** The visible badge does not exist on main. It lands with the enforcement branch `feat/s04-enforcement` (commit `1612647`, "a press before the measurement, one placeholder chip"), which adds `apps/web/src/lib/asset-approval.ts` and, in `apps/web/src/app/[locale]/studio/page.tsx`, a chip rendered as `<strong className="placeholder-chip" data-placeholder="true" dir="ltr">` inside a wrapper carrying `data-placeholder-assets`. `isApprovedForProduction` accepts only a status matching `/^\s*approved for production\s*$/i`, so every `3d-model` record keeps the badge on.
- **Wording.** The chip text is the message `studio.placeholder`: `PLACEHOLDER` in `en.json`, `نموذج مؤقت` in `ar.json`. The Arabic value replaced the Latin word in commit `8ae63fd`, whose message records the change: "The Arabic placeholder badge now reads نموذج مؤقت instead of the Latin word, while the sentence beside it is unchanged."

Owner's decision on the wording, 5 December 2026 15:14 EET: "سيبها عربي في الغه العربيه" - leave it Arabic on the Arabic page. So `نموذج مؤقت` stays on `/ar`, the Latin word `PLACEHOLDER` is shown on `/en`, and `ar.json` is not changed. This is deliberate, not an omission. `tools/i18n/check-bidi.mjs` would allow either form: it fails a string only when Arabic and Latin letters appear together outside an isolation range, and a value that is pure Latin carries no Arabic letters.

The consequence, stated plainly: the condition that the word be visible in the UI is met in the stack that contains the enforcement branch, not on main and not on this branch alone. Anyone checking condition (a) should check it at a head where `feat/s04-enforcement` is present, and should read the Arabic page as satisfied by `نموذج مؤقت` per the owner's decision.

### Condition (b): no licensed or source-identified model exists for any of these cars yet

No model file exists for any of the six cars. Nothing was downloaded, bought, subscribed or logged into while producing this audit, and no model file was committed anywhere. The search recorded above covered the Sketchfab API (CC BY and CC0, cars-vehicles) and Poly Haven and found no generation-accurate model for any car in this wave; the closest assets are the generic bodies in the table at the top of this document, which are placeholders by construction and carry no car-maker identity.

What stands in for each body style, from that table, with the licence and the credit the licence requires:

| Body style | Cars | Asset standing in | Author | Licence | Required credit |
| --- | --- | --- | --- | --- | --- |
| Sedan | C 180, A6 Sedan, 3 Series 320i | Kiri '86 (rank 3) or Riverside '88 (rank 4) | Daniel Zhabotinsky | CC BY 4.0: author must be credited, commercial use allowed | author name, licence name and the model page URL |
| SUV | X6 M50i, GLE 450, Q5 | Urban '10 (rank 5, fallback: single interior mesh, fails the named dash and seats test) | Daniel Zhabotinsky | CC BY 4.0: author must be credited, commercial use allowed | author name, licence name and the model page URL |
| Wheels | all six | BBS RS16 (rank 18), or the two Lamborghini packs (ranks 19, 20) after their marks are removed | Martin Trafas; SDC PERFORMANCE | CC BY 4.0: author must be credited, commercial use allowed | author name, licence name and the model page URL |

Two limits on that table, recorded rather than glossed: no SUV in the pool passes the named-dash-and-seats test, so the SUV stand-in is a fallback; and CC BY clears copyright only, not car-maker trademarks, which is why every branded row in the table above is marked unusable rather than adapted.

### Condition (c): the placeholder is never presented as the real car

On this branch the studio page carries the spike note (`studio.spike`) and a credits list that names the author, licence and link of every asset it renders, so the model on screen is attributed to its author and never to a car maker.

In the stack above this branch, three shipped strings carry the same statement, and they are what a Wave 1 car must be shown through until a licensed or source-identified asset exists:

1. `studio.placeholderNote`: "The current assets are generic licensed test models, not a catalogue vehicle, and they are not approved for production."
2. `studio.description`: "Preview generic 3D placeholder models, switch camera views and try customisation options. These are not real catalogue cars."
3. The credits block, which lists the actual source of every asset in view with author, licence and link.

### What is not in this change

No model file, no code, no message change, no threshold or gate. The visible badge and the two sentences above ship with the enforcement branch and the studio branch, not here. The Windows portability defects found while producing the owner-run instructions for this stage are recorded as their own finding and are not part of this document's change.
