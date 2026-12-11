# Automotive glossary: terms that stay in English in the Arabic UI

> **خلاصة عربية:** قائمة المصطلحات التي تبقى لاتينية في الواجهة العربية، وما لا يُنقل حرفيًا، وقواعد عزل الاتجاه (bidi).

Standard 6 of the reviewer's product standards: never invent or literally translate brand,
model, generation, trim, part or automotive terms. In the Arabic interface these stay in
Latin script, and every one of them must be isolated with a `bdi` element or `dir="ltr"`
so it cannot break the right-to-left line.

This file is the list the messages are checked against. Adding a term here is the only way
to allow a new Latin token inside an Arabic string without a bidi isolation mark.

## Always Latin, always isolated

| term                                                                   | why it stays Latin                           |
| ---------------------------------------------------------------------- | -------------------------------------------- |
| BMW, Mercedes-Benz, Audi, Mitsubishi, Toyota, Lexus, MG, Chery, Nissan | brand names                                  |
| M4, M3, G82, G20, E46, F30, W205, RS6, AMG, xDrive, 4MATIC, Quattro    | model, generation, trim and drivetrain codes |
| Competition, M Sport, AMG Line, S line                                 | trim names as the manufacturer writes them   |
| Brembo, BBS, Akrapovic, KW, H&R, Bra bus, AC Schnitzer, Mansory        | part brands                                  |
| Carbon Fiber, Matte, Metallic, Satin                                   | finish names as printed on the source page   |
| 20 inch, 19 inch, ET35, 5x120, 72.6 mm                                 | wheel and fitment measurements               |
| km/L, L/100km, hp, kW, Nm, cc, L                                       | units, as printed on the source page         |

## Never transliterated

Do not write Arabic transliterations of any term above. The Arabic sentence around the term
is written in clean Arabic; the term itself is inserted as Latin text inside `bdi`.

## Bidi rules

1. Any Arabic message value that contains Latin letters must wrap them in `\u2066 ... \u2069`
   (LRI/PDI) or be rendered inside `<bdi>`/`dir="ltr"` in the component.
2. Numbers followed by units (`20 inch`, `5x120`) are always Latin and always isolated, even
   inside an otherwise numeric Arabic phrase.
3. `tools/i18n/check-bidi.mjs` fails CI on a violation. It is a check, not a suggestion.
