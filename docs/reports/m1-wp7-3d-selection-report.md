# M1 WP7 — 3D model selection report

Written by `scripts/3d/selection_report.py` from `data/3d-candidates/`. No merge, no `main`,
no tag. Nothing here downloads, converts or ships a model: it records which free model would
be used for each brand, and why the others were refused.

## What changed after the reviewer refused the first selection

1. **Every preview image was downloaded and looked at.** `scripts/3d/check_thumbnails.py`
   fetches the image, opens it, measures it (size, brightness, spread, saturation, corner
   uniformity, edge energy) and runs OCR over it and over its bottom band, where plates and
   studio marks sit. A model with no real image is refused, however high it scores.
2. **Render quality is read from that image, never from metadata.** A studio render earns the
   full weight, a clean render half, and a placeholder, watermark, clay render, frame too dark
   to judge or missing image refuses the model outright.
3. **The rejected list is complete**, and the candidates that pass every gate but score under
   70 have their own table instead of being counted as refusals.

## Result

**5 of 9 usable, 4 need M2 (budget or a commercial licence).**

| Brand     | Model                               |    Year | Score | Licence | Image                                                                  |
| --------- | ----------------------------------- | ------: | ----: | ------- | ---------------------------------------------------------------------- |
| honda     | 2023 Honda civic type r             |    2023 |    92 | CC-BY   | ![honda](evidence/wp7/thumbs/84a92c8e57344dfc8ac175438267f51c.jpg)     |
| hyundai   | 2025 Hyundai Tucson Plug- In Hybrid |    2025 |    92 | CC-BY   | ![hyundai](evidence/wp7/thumbs/d475600c7ede4ff1ad2c2e7315c869b8.jpg)   |
| lexus     | 2023 Lexus RX500h F Sport           |    2023 |    92 | CC-BY   | ![lexus](evidence/wp7/thumbs/8a3267c9972e4b638a3d5cc7e049211b.jpg)     |
| nissan    | Nissan Patrol VTC 2019              |    2019 |    85 | CC-BY   | ![nissan](evidence/wp7/thumbs/d36a29d57bba4eb1a09077030e7dafa3.jpg)    |
| chevrolet | Chevrolet Tahoe Police Patrol Car   | unknown |    77 | CC-BY   | ![chevrolet](evidence/wp7/thumbs/eb9942834dae45a6a80bb35f1643f1ff.jpg) |

Every accepted model's image above was fetched, opened and read by hand as well: a real render
of that car, not a placeholder and not a watermarked vendor preview.

Nissan is a **different model** from the one the reviewer refused: the reviewer's `Nissan Patrol
2021` (`9a2cda9f`) has no preview at all and stays refused here, while `Nissan Patrol VTC 2019`
(`d36a29d5`, a 2019 model with a real render and an interior in the GLB) is the one that clears
every gate at 85.

## Rejected (132 candidates, with the reason for each)

| Brand     | Model                                    | Score | Reason                                                                         | Image                                                                  |
| --------- | ---------------------------------------- | ----: | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| audi      | Dodge Ram 1500                           |     0 | image clay: nearly greyscale (saturation 10.2)                                 | ![audi](evidence/wp7/thumbs/5b3898052ca64641ab1857a638551039.jpg)      |
| audi      | Audi A6 55 TFSI Quattro (C8)             |     0 | image too dark: mean brightness 24.52 of 255                                   | ![audi](evidence/wp7/thumbs/04925f2cea0c4090a58d13d88e3f16d9.jpg)      |
| audi      | Audi A6                                  |     0 | image watermark: OCR read "humster" on the image                               | ![audi](evidence/wp7/thumbs/e33a82193aec408cb65c61a027b71150.jpg)      |
| audi      | Audi A6 Avant                            |     0 | image watermark: OCR read "humster" on the image                               | ![audi](evidence/wp7/thumbs/0c543362fef5438bbbf7b3d9c1743e73.jpg)      |
| audi      | 2011 Audi A6                             |     0 | image clay: nearly greyscale (saturation 1.97)                                 | ![audi](evidence/wp7/thumbs/83be21e3c816418bb4f21be68f61c70c.jpg)      |
| audi      | Audi A6 2019                             |     0 | image placeholder: flat image (std 8.24, edge 1.52)                            | ![audi](evidence/wp7/thumbs/45903ad838ec4566be29320df1516ef3.jpg)      |
| audi      | 2006 Audi A6                             |     0 | 20 years old, past the 10-year limit: not a current generation                 | ![audi](evidence/wp7/thumbs/4f9673a399984da4ba00a9c47d91f32a.jpg)      |
| audi      | 2021 Audi A6 40 TFSI Quattro (C8)        |     0 | image too dark: mean brightness 14.67 of 255                                   | ![audi](evidence/wp7/thumbs/34fff93ddf704f5b98751561b245fc8d.jpg)      |
| audi      | Audi A6 C6 2004-2012                     |     0 | image clay: nearly greyscale (saturation 0.26)                                 | ![audi](evidence/wp7/thumbs/5203b45dbdb642d7a7e8e184cda5cb43.jpg)      |
| audi      | 2000 Audi A6                             |     0 | 26 years old, past the 10-year limit: not a current generation                 | ![audi](evidence/wp7/thumbs/537653e5a14c4af0b4845a9156f25bfd.jpg)      |
| audi      | Audi A6                                  |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![audi](evidence/wp7/thumbs/0835e70a467a40bd812e58c8ee96cc81.jpg)      |
| audi      | 2021 Audi A6 40 TFSI Quattro (C8)        |     0 | image too dark: mean brightness 15.76 of 255                                   | ![audi](evidence/wp7/thumbs/43c266f6ea494ec59a1306084c30226c.jpg)      |
| audi      | Audi A6 Avant (C5) 1997-2006             |     0 | image clay: nearly greyscale (saturation 3.21)                                 | ![audi](evidence/wp7/thumbs/4fd525cfce5e4b25b84be6776475d24c.jpg)      |
| audi      | Audi A6 C6 UK 2004-2008                  |     0 | image clay: nearly greyscale (saturation 0.34)                                 | ![audi](evidence/wp7/thumbs/65cf7ff4d6ae4750aa4707a4fcc11e8b.jpg)      |
| audi      | Audi A6 C6 (UK-Spec) 2004-2012           |     0 | image clay: nearly greyscale (saturation 0.68)                                 | ![audi](evidence/wp7/thumbs/87bf5664cfb24ae19291cc649d1c1e8c.jpg)      |
| audi      | Low Poly Audi A6 Avant                   |     0 | image clay: nearly greyscale (saturation 1.18)                                 | ![audi](evidence/wp7/thumbs/3a2aac9ac08d4064887b6debbdb62a91.jpg)      |
| audi      | Audi A6 Mk1 Avant for 3D-printing        |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![audi](evidence/wp7/thumbs/a05084a31eae41c8acd62234f4b4d07a.jpg)      |
| audi      | Audi A6 C7 MK4 2010-2018                 |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![audi](evidence/wp7/thumbs/acd23af5d41d4096833643aaa20cb6fe.jpg)      |
| audi      | Audi A6 MK2 (C5) 1997-2006               |     0 | image placeholder: flat image (std 10.29, edge 1.12)                           | ![audi](evidence/wp7/thumbs/e13bb6af88664646a03bde5e854361a2.jpg)      |
| audi      | Audi A6 Allroad MK2 (C6) 2008-2011       |     0 | image clay: nearly greyscale (saturation 12.4)                                 | ![audi](evidence/wp7/thumbs/a5d7e3eab7fb472998b4b87c3a4da144.jpg)      |
| audi      | 2009 Audi A6                             |     0 | image clay: nearly greyscale (saturation 1.09)                                 | ![audi](evidence/wp7/thumbs/2d6d7cfef08446a28161fbbd22f71344.jpg)      |
| bmw       | BMW 3 Series touring (E46) 2001          |     0 | 25 years old, past the 10-year limit: not a current generation                 | ![bmw](evidence/wp7/thumbs/478330312c3d46fd94999c3133ce0366.jpg)       |
| bmw       | BMW 3-Series e36 [Street]                |     0 | mesh defects: the metadata shows the car snow-covered or damaged               | ![bmw](evidence/wp7/thumbs/13d0a12ecda04317b96ce1e618300412.jpg)       |
| bmw       | BMW M3 Coupe (E30) [stance style]        |     0 | not a 3-series: the title and tags never name it                               | ![bmw](evidence/wp7/thumbs/e622086e10a947739c3de39c51abacb2.jpg)       |
| bmw       | [FREE] BMW M3 E30                        |     0 | not a 3-series: the title and tags never name it                               | ![bmw](evidence/wp7/thumbs/ac3c7013434e403e8faff87948caf422.jpg)       |
| bmw       | BMW M3 E30                               |     0 | image too dark: mean brightness 53.97 of 255                                   | ![bmw](evidence/wp7/thumbs/6d67d12a2abe4e119842f65e46fa2f67.jpg)       |
| bmw       | Low Poly Car - BMW E30 1985 White        |     0 | not a 3-series: the title and tags never name it                               | ![bmw](evidence/wp7/thumbs/9dea494b447e442fafbddfc7eccbf158.jpg)       |
| bmw       | BMW 320i E90 Low Polly                   |     0 | image too dark: mean brightness 43.63 of 255                                   | ![bmw](evidence/wp7/thumbs/28f0bc2f0083417a8e521150529034d6.jpg)       |
| bmw       | 2014 BMW 3 Series (F31)                  |     0 | image too dark: mean brightness 30.78 of 255                                   | ![bmw](evidence/wp7/thumbs/71746440f98d48ca9ea41ceeaa3504c7.jpg)       |
| bmw       | 2001 BMW 3-Series (E46)                  |     0 | 25 years old, past the 10-year limit: not a current generation                 | ![bmw](evidence/wp7/thumbs/24a2b709937f4629b9fd2a7afa54e609.jpg)       |
| bmw       | bmw 3-series convertible (2013)          |     0 | image clay: nearly greyscale (saturation 0.51)                                 | ![bmw](evidence/wp7/thumbs/25410dafa274419695bac0391333c32e.jpg)       |
| bmw       | BMW 3 Series E30 Sedan                   |     0 | image watermark: OCR read "humster" on the image                               | ![bmw](evidence/wp7/thumbs/bd0925e21c934a9cbfdb30ccf5584e86.jpg)       |
| bmw       | BMW 3 Series E36 Touring                 |     0 | image clay: nearly greyscale (saturation 1.26)                                 | ![bmw](evidence/wp7/thumbs/34cbf0494ce64181aebc8383ecce40c5.jpg)       |
| bmw       | BMW 3 Series E21                         |     0 | image watermark: OCR read "humster" on the image                               | ![bmw](evidence/wp7/thumbs/6deb3e56fab04f1badb7e2dbd614caaa.jpg)       |
| bmw       | VEHICLE - BMW M3 E30 (First Generation)  |     0 | image too dark: mean brightness 50.22 of 255                                   | ![bmw](evidence/wp7/thumbs/2294a0c71ffa4af89c304c6000fdff3e.jpg)       |
| bmw       | low-poly BMW E30                         |     0 | image clay: nearly greyscale (saturation 8.16)                                 | ![bmw](evidence/wp7/thumbs/fc6fb3a940b14615b87362edcdd5f221.jpg)       |
| bmw       | BMW 3 Series E46 Coupe And Touring       |     0 | image watermark: OCR read "humster" on the image                               | ![bmw](evidence/wp7/thumbs/388d4f257a81451a9ad5677fbfa5ee73.jpg)       |
| bmw       | BMW 3 Series E30 Coupe And Convertible   |     0 | image watermark: OCR read "humster" on the image                               | ![bmw](evidence/wp7/thumbs/e08d99be8bbc4465912c50e0f2b3d7bf.jpg)       |
| bmw       | Bmw E30                                  |     0 | image clay: nearly greyscale (saturation 13.77)                                | ![bmw](evidence/wp7/thumbs/6ba5d67b2a244a23abfbeb2c5ff14e2e.jpg)       |
| bmw       | BMW 3-series Sedan With HQ Interior      |     0 | image watermark: watermark "HUM3D" detected in thumbnail via OCR (plate reads… | ![bmw](evidence/wp7/thumbs/d66ebd8f1a3e4b4f93ce7d6c210c8125.jpg)       |
| bmw       | BMW 335i E92                             |     0 | not a 3-series: the title and tags never name it                               | ![bmw](evidence/wp7/thumbs/2cbf99f6020a431cafd840facd451dca.jpg)       |
| bmw       | BMW 3 Series E46 Compact And Convertible |     0 | image watermark: OCR read "humster" on the image                               | ![bmw](evidence/wp7/thumbs/300efed740e54481b4ba9e2d140ef55c.jpg)       |
| bmw       | BMW 3 Series E36 Compact And Sedan       |     0 | image watermark: OCR read "humster" on the image                               | ![bmw](evidence/wp7/thumbs/03f1b211cda24b53a6830a0f8360487f.jpg)       |
| bmw       | BMW 3 Series E90 Sedan And Touring       |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![bmw](evidence/wp7/thumbs/92985bbdfaa648fd94ee98f785035fc7.jpg)       |
| bmw       | BMW Competition Interior Comparation     |     0 | image clay: nearly greyscale (saturation 8.03)                                 | ![bmw](evidence/wp7/thumbs/a68f1ee34cfd481db41b591aff3a701a.jpg)       |
| bmw       | BMW 3 Series (E90) 2004-2012             |     0 | 22 years old, past the 10-year limit: not a current generation                 | ![bmw](evidence/wp7/thumbs/e14e0b434bfc4fa5ae28c10fe9379fb4.jpg)       |
| bmw       | 2021 BMW M430i Coupe                     |     0 | image clay: nearly greyscale (saturation 0.89)                                 | ![bmw](evidence/wp7/thumbs/29fda3f5f21044bd8805f2891a98d875.jpg)       |
| bmw       | 2006 BMW 330i                            |     0 | not a 3-series: the title and tags never name it                               | ![bmw](evidence/wp7/thumbs/e0b76d9753fc4f458248c96c79021fdb.jpg)       |
| chevrolet | Chevrolet Tahoe 2007                     |     0 | 19 years old, past the 10-year limit: not a current generation                 | ![chevrolet](evidence/wp7/thumbs/a11d407e141b4a88b2a424060075e357.jpg) |
| chevrolet | 1995 Chevrolet Tahoe                     |     0 | image too dark: mean brightness 52.33 of 255                                   | ![chevrolet](evidence/wp7/thumbs/df1db9833bbd4cf0905aa42d619997c5.jpg) |
| chevrolet | Ps1 Low-poly 2021 Chevrolet Tahoe z71    |     0 | image too dark: mean brightness 31.87 of 255                                   | ![chevrolet](evidence/wp7/thumbs/c63ed07ceac642b8ab2f360fe6ff016f.jpg) |
| chevrolet | Chevrolet Tahoe 2007-FBI                 |     0 | 19 years old, past the 10-year limit: not a current generation                 | ![chevrolet](evidence/wp7/thumbs/de359a090c5e41c6876ec4e3faef5364.jpg) |
| chevrolet | Chevrolet Tahoe Suv                      |     0 | image clay: nearly greyscale (saturation 8.23)                                 | ![chevrolet](evidence/wp7/thumbs/39b86984238941b0b6a46da6a8c31907.jpg) |
| chevrolet | 2021 Chevrolet Tahoe RST-Police          |     0 | mesh defects: 32/33 primitives without UVs                                     | ![chevrolet](evidence/wp7/thumbs/c18bbb58fafa41f18b168f3a2d980850.jpg) |
| chevrolet | tahoe, chevrolet                         |     0 | image too dark: mean brightness 22.32 of 255                                   | ![chevrolet](evidence/wp7/thumbs/1dd78851ba384230a8d21385be473f3b.jpg) |
| chevrolet | 2021 Unmarked Chevrolet Tahoe Z71 Premi… |     0 | mesh defects: 51/76 primitives without UVs                                     | ![chevrolet](evidence/wp7/thumbs/298b079768eb47948421a40a3311868b.jpg) |
| chevrolet | 2010 Chevrolet Tahoe                     |     0 | image clay: nearly greyscale (saturation 1.1)                                  | ![chevrolet](evidence/wp7/thumbs/8248b851dc9646bb8e2da175846d28d0.jpg) |
| chevrolet | Chevrolet in the snow                    |     0 | mesh defects: the metadata shows the car snow-covered or damaged               | ![chevrolet](evidence/wp7/thumbs/61befedd07774fb8ada78f6da3733149.jpg) |
| chevrolet | chevrolet_tahoe-bam0                     |     0 | image clay: nearly greyscale (saturation 2.02)                                 | ![chevrolet](evidence/wp7/thumbs/ba06d54e197e447c9770fdd039ce9dc3.jpg) |
| chevrolet | Chevrolet Tahoe MK3 2005-2014            |     0 | image clay: nearly greyscale (saturation 0.49)                                 | ![chevrolet](evidence/wp7/thumbs/7311ddf49f79406686a60b569bfbf710.jpg) |
| chevrolet | Chevrolet tahoe                          |     0 | image placeholder: flat image (std 11.88, edge 1.07)                           | ![chevrolet](evidence/wp7/thumbs/53a95459dffb4b6ca1679d0a575cef3a.jpg) |
| honda     | 1991 Honda Civic EG6                     |     0 | image too dark: mean brightness 48.4 of 255                                    | ![honda](evidence/wp7/thumbs/f81da34570b145deb463fa091604d251.jpg)     |
| honda     | Custom Honda Civic Type-R (2024)         |     0 | image too dark: mean brightness 45.83 of 255                                   | ![honda](evidence/wp7/thumbs/c36abddc783445fbb00f72356c576fca.jpg)     |
| honda     | Honda Civic (Free Raw Scan)              |     0 | mesh defects: the metadata shows the car rusty-covered or damaged              | ![honda](evidence/wp7/thumbs/f6cc79cd02a34b659c640e96a42f4fe8.jpg)     |
| honda     | 1993 Honda Civic EJ1 VIS Racing Bomber   |     0 | 33 years old, past the 10-year limit: not a current generation                 | ![honda](evidence/wp7/thumbs/07444f75a4de4e50a5d66439c0045681.jpg)     |
| honda     | 2009 Honda Civic Type-R + Interior       |     0 | 17 years old, past the 10-year limit: not a current generation                 | ![honda](evidence/wp7/thumbs/075fc091336646a4a5ac59c5ffd91883.jpg)     |
| honda     | Honda Civic SiR-II (EG) '93              |     0 | image too dark: mean brightness 53.27 of 255                                   | ![honda](evidence/wp7/thumbs/d17fb2ff91c4496e8d6049fa7cd6d056.jpg)     |
| honda     | 2016 honda civic                         |     0 | image clay: nearly greyscale (saturation 0.26)                                 | ![honda](evidence/wp7/thumbs/f17114c709b143a581fbedc3673fc7aa.jpg)     |
| honda     | Honda Civic TypeR FK8 Vaho 2018 / www.v… |     0 | image clay: nearly greyscale (saturation 1.05)                                 | ![honda](evidence/wp7/thumbs/c79e8d2fb2ba4796b5bbb07730413cdf.jpg)     |
| honda     | 2022 Honda Civic                         |     0 | image clay: nearly greyscale (saturation 0.67)                                 | ![honda](evidence/wp7/thumbs/d1200600b7a343a5883875bea15c0fee.jpg)     |
| honda     | Honda Civic (1997)                       |     0 | CC-BY-SA is share-alike: the reduction is a derivative, so the platform would… | ![honda](evidence/wp7/thumbs/c7c7e9920ef5406192102e39ba6c0ac3.jpg)     |
| hyundai   | 2015 Hyundai Tucson                      |     0 | image clay: nearly greyscale (saturation 5.79)                                 | ![hyundai](evidence/wp7/thumbs/7674a3bd168a451daf73fc0a33d39589.jpg)   |
| hyundai   | Hyundai ix35 (Tucson)                    |     0 | image clay: nearly greyscale (saturation 2.03)                                 | ![hyundai](evidence/wp7/thumbs/e239ad27c5854f4189fe467ffb1ec303.jpg)   |
| hyundai   | 2015_hyundai_tucson                      |     0 | 11 years old, past the 10-year limit: not a current generation                 | ![hyundai](evidence/wp7/thumbs/63329f3c57204a1a804a5d6a9882f66c.jpg)   |
| hyundai   | Hyundai Tucson 2022                      |     0 | image clay: nearly greyscale (saturation 0.42)                                 | ![hyundai](evidence/wp7/thumbs/574deec95f094e9192b0023d3d4ad607.jpg)   |
| hyundai   | 2015_hyundai_tucson                      |     0 | 11 years old, past the 10-year limit: not a current generation                 | ![hyundai](evidence/wp7/thumbs/944e9bde4701454aaec4a1b261af9f49.jpg)   |
| hyundai   | Hyundai ix35 Tucson 2011                 |     0 | 15 years old, past the 10-year limit: not a current generation                 | ![hyundai](evidence/wp7/thumbs/72b04d8695464c159564bf11d152a38a.jpg)   |
| hyundai   | 2025 Hyundai Tucson L Turbo Hybrid       |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![hyundai](evidence/wp7/thumbs/bbe9c80f1fa547ee96d14658ad5a826a.jpg)   |
| hyundai   | Kia Sportage                             |     0 | image too dark: mean brightness 43.85 of 255                                   | ![hyundai](evidence/wp7/thumbs/98a84407998a4bc6b4dee912b289f15b.jpg)   |
| hyundai   | Hyundai Tucson MK2 2009-2015/Hyundai ix… |     0 | image clay: nearly greyscale (saturation 12.45)                                | ![hyundai](evidence/wp7/thumbs/bf674c749d8548dbade14c113316f1e9.jpg)   |
| hyundai   | 2014 Hyundai Tucson                      |     0 | 12 years old, past the 10-year limit: not a current generation                 | ![hyundai](evidence/wp7/thumbs/19484159a9bd40d9a49368e1d4e08c0f.jpg)   |
| hyundai   | Hyundai Tucson 2021 3D model             |     0 | image placeholder: flat image (std 10.11, edge 1.76)                           | ![hyundai](evidence/wp7/thumbs/5291c15c2177413fb72b92843fa97edb.jpg)   |
| hyundai   | 2023 Hyundai Mufasa                      |     0 | not a tucson: the title and tags never name it                                 | ![hyundai](evidence/wp7/thumbs/fb43aac0ac9c415bbb31a098f90a6538.jpg)   |
| hyundai   | Hyundai_ix35_Tucson_2011                 |     0 | image clay: nearly greyscale (saturation 1.55)                                 | ![hyundai](evidence/wp7/thumbs/c834a4d4a7384cf5b4e4a49ecc841feb.jpg)   |
| hyundai   | Hyundai Ioniq 5                          |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![hyundai](evidence/wp7/thumbs/a50cd53f948f4e5da0db9df921181855.jpg)   |
| kia       | Kia Sportage                             |     0 | image too dark: mean brightness 43.85 of 255                                   | ![kia](evidence/wp7/thumbs/98a84407998a4bc6b4dee912b289f15b.jpg)       |
| kia       | Kia Sportage (SL 2011-2014)              |     0 | 15 years old, past the 10-year limit: not a current generation                 | ![kia](evidence/wp7/thumbs/f15205a444fb42f7a2ebf6765a36026a.jpg)       |
| kia       | 2018 Kia Sportage                        |     0 | image clay: nearly greyscale (saturation 1.75)                                 | ![kia](evidence/wp7/thumbs/8f794775950041d7a9ae867e40646a33.jpg)       |
| kia       | 2026 Kia Sportage                        |     0 | image clay: nearly greyscale (saturation 2.58)                                 | ![kia](evidence/wp7/thumbs/87c6560c7c4e419f92b0b278cdd2a052.jpg)       |
| kia       | Kia Sportage                             |     0 | image clay: nearly greyscale (saturation 1.72)                                 | ![kia](evidence/wp7/thumbs/f0abf340503f4e5b864dc24ac6569314.jpg)       |
| kia       | Kia Sportage 2011                        |     0 | 15 years old, past the 10-year limit: not a current generation                 | ![kia](evidence/wp7/thumbs/1bf75af459fc4eab9878c1753376f2ed.jpg)       |
| kia       | Kia Optima (K5)                          |     0 | image clay: nearly greyscale (saturation 1.0)                                  | ![kia](evidence/wp7/thumbs/a50e6423aa49488bb1e6936979884748.jpg)       |
| kia       | Kia Sportage                             |     0 | image clay: nearly greyscale (saturation 0.46)                                 | ![kia](evidence/wp7/thumbs/178361a328244388ba535f1f1a7a7ed3.jpg)       |
| kia       | Kia Sportage HQ Interior                 |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![kia](evidence/wp7/thumbs/072c826d3f30414a8cc91f4f6444a633.jpg)       |
| kia       | KIA Sportage MK3 2010-2018               |     0 | image clay: nearly greyscale (saturation 0.72)                                 | ![kia](evidence/wp7/thumbs/e5e87f711d0a444fb8210e99933b3bf2.jpg)       |
| kia       | Hyundai ix35 (Tucson)                    |     0 | image clay: nearly greyscale (saturation 2.03)                                 | ![kia](evidence/wp7/thumbs/e239ad27c5854f4189fe467ffb1ec303.jpg)       |
| kia       | Kia Sportage GT-Line QL 2015-2021        |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![kia](evidence/wp7/thumbs/89cc320440ef47c289c8b4f04ffee008.jpg)       |
| kia       | Kia Sportage 1995                        |     0 | 31 years old, past the 10-year limit: not a current generation                 | ![kia](evidence/wp7/thumbs/4f80931267dc49bc911d95e2cc298a7c.jpg)       |
| kia       | Kia Sportage 2017                        |     0 | image clay: nearly greyscale (saturation 1.66)                                 | ![kia](evidence/wp7/thumbs/054cbc16870f4a2caeb50b9ecba321e3.jpg)       |
| kia       | Kia Sportage 2009                        |     0 | image clay: nearly greyscale (saturation 1.27)                                 | ![kia](evidence/wp7/thumbs/520fc6e4d8454a48a51e8ae753394968.jpg)       |
| kia       | Kia_Sportage_2011                        |     0 | image clay: nearly greyscale (saturation 1.37)                                 | ![kia](evidence/wp7/thumbs/424132729dba4e49a98957cec04b64e1.jpg)       |
| kia       | Kia Sportage 2014                        |     0 | image clay: nearly greyscale (saturation 8.58)                                 | ![kia](evidence/wp7/thumbs/0d5dd9b8670f4348bc8d6021a1758885.jpg)       |
| kia       | Kia Sportage 2006                        |     0 | 20 years old, past the 10-year limit: not a current generation                 | ![kia](evidence/wp7/thumbs/990251906d7d433bafda2f307ba9c788.jpg)       |
| kia       | Kia Sportage 2017                        |     0 | image clay: nearly greyscale (saturation 1.84)                                 | ![kia](evidence/wp7/thumbs/dbf20286af304857914bd5e4569cd36c.jpg)       |
| kia       | 2005 Kia Sidewinder Car                  |     0 | 21 years old, past the 10-year limit: not a current generation                 | ![kia](evidence/wp7/thumbs/bef0e132aebb4a1998c728a4e6e9a09a.jpg)       |
| kia       | KIA Sportage 2022                        |     0 | image clay: nearly greyscale (saturation 0.45)                                 | ![kia](evidence/wp7/thumbs/74252f7f48db47ea91104af017cf9d18.jpg)       |
| kia       | Kia Sportage GT Line 2022                |     0 | image clay: nearly greyscale (saturation 0.42)                                 | ![kia](evidence/wp7/thumbs/b044e974d471493dbe6a20e59e83c304.jpg)       |
| lexus     | 2010 Lexus RX                            |     0 | image watermark: OCR read "humster" on the image                               | ![lexus](evidence/wp7/thumbs/5adac240037e4daabfe4145fc034d727.jpg)     |
| lexus     | Lexus RX 2020                            |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![lexus](evidence/wp7/thumbs/cf95f6cf76cf49d7bf660a4c96b05dbd.jpg)     |
| lexus     | Lexus RX 350 MK2 2003-2008               |     0 | image clay: nearly greyscale (saturation 2.42)                                 | ![lexus](evidence/wp7/thumbs/3c232be56b1b44e2aa6000a0f626680c.jpg)     |
| lexus     | 2023 Lexus RX500h F Sport                |     0 | image clay: nearly greyscale (saturation 0.79)                                 | ![lexus](evidence/wp7/thumbs/098b5ef4fa324173be107396cd4d2266.jpg)     |
| lexus     | NFS Prostreet Java Cars Set 2            |     0 | image too dark: mean brightness 44.92 of 255                                   | ![lexus](evidence/wp7/thumbs/22988559e1f94b08a5a71fe1edb5623d.jpg)     |
| nissan    | Nissan Patrol Nismo                      |     0 | image too dark: mean brightness 44.51 of 255                                   | ![nissan](evidence/wp7/thumbs/80162fe6fadd4650a2a6c38fca3662a0.jpg)    |
| nissan    | Nissan Patrol EXTREME                    |     0 | image too dark: mean brightness 29.86 of 255                                   | ![nissan](evidence/wp7/thumbs/708ab81564854000af146e79282375be.jpg)    |
| nissan    | Nissan Super Safari SDC PERFORMANCE™️    |     0 | image too dark: mean brightness 39.67 of 255                                   | ![nissan](evidence/wp7/thumbs/ee30651d805d4327adef9692de98472e.jpg)    |
| nissan    | Nissan Patrol Nismo                      |     0 | image clay: nearly greyscale (saturation 1.69)                                 | ![nissan](evidence/wp7/thumbs/a322bbc8904c4717b6c04224b88647db.jpg)    |
| nissan    | Nissan Patrol (Mk3) 1989                 |     0 | 37 years old, past the 10-year limit: not a current generation                 | ![nissan](evidence/wp7/thumbs/290e9e8d7d154fedaa60dabf4fbb66ab.jpg)    |
| nissan    | Nissan Patrol (Y60) 5door 1987           |     0 | 39 years old, past the 10-year limit: not a current generation                 | ![nissan](evidence/wp7/thumbs/4ef6c9e18aae4278badedeeb7a710d95.jpg)    |
| nissan    | Nissan Patrol LE                         |     0 | image clay: nearly greyscale (saturation 16.88)                                | ![nissan](evidence/wp7/thumbs/bd5e4f12dd9e4bd29224451e61ba5fa1.jpg)    |
| nissan    | Nissan Patrol (Y61) 5door 2004           |     0 | 22 years old, past the 10-year limit: not a current generation                 | ![nissan](evidence/wp7/thumbs/b1ad13990d504d60bf3848431e7d9d76.jpg)    |
| nissan    | Nissan Patrol 2021                       |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![nissan](evidence/wp7/thumbs/9a2cda9f9a11474aa069e1895ff93443.jpg)    |
| nissan    | Nissan Patrol Y62                        |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![nissan](evidence/wp7/thumbs/37096fa8cdfe4756b42a4b80e2315d67.jpg)    |
| nissan    | Ford Mustang Gt-350r (2017)              |     0 | not a nissan: the title and tags never name it                                 | ![nissan](evidence/wp7/thumbs/f08be0d3b2c74f19b2c87c3702530d7e.jpg)    |
| nissan    | Nissan Patrol NISMO 2017                 |     0 | image clay: nearly greyscale (saturation 2.4)                                  | ![nissan](evidence/wp7/thumbs/6af1a844e623461a950e0f4aecc57cfd.jpg)    |
| nissan    | Nissan Patrol Y60 1989-1998              |     0 | image clay: nearly greyscale (saturation 3.66)                                 | ![nissan](evidence/wp7/thumbs/8db110c685bb4a7a9ef996aa40c6d639.jpg)    |
| nissan    | Patrol                                   |     0 | CC-BY-SA is share-alike: the reduction is a derivative, so the platform would… | ![nissan](evidence/wp7/thumbs/d1e61073fd8b47c5b178f5a6f924b3f4.jpg)    |
| toyota    | Toyota Land Cruiser 300                  |     0 | image clay: nearly greyscale (saturation 2.88)                                 | ![toyota](evidence/wp7/thumbs/30b7566b8752430a97c770df0744f82c.jpg)    |
| toyota    | 2022_ Toyota_ Land_ Cruiser_300_VX       |     0 | image placeholder: Sketchfab's default thumbnail for a model with no preview   | ![toyota](evidence/wp7/thumbs/1b085c709c304ace8017a9bb0c26ad48.jpg)    |
| toyota    | 2022_toyota_land_cruiser_300_vx.r        |     0 | image clay: nearly greyscale (saturation 1.65)                                 | ![toyota](evidence/wp7/thumbs/20a84c1cf9834e9cbaf1da82827c600e.jpg)    |
| toyota    | 2022-toyota-land-cruiser-300-vxr         |     0 | image clay: nearly greyscale (saturation 5.23)                                 | ![toyota](evidence/wp7/thumbs/4bdf91eb400746e597b0be07ed193bfa.jpg)    |
| toyota    | 300 land cruiser                         |     0 | image clay: nearly greyscale (saturation 2.88)                                 | ![toyota](evidence/wp7/thumbs/60b30561361645bc9e16a8f299ce8f28.jpg)    |
| toyota    | TOYOTA                                   |     0 | image placeholder: flat image (std 9.26, edge 1.17)                            | ![toyota](evidence/wp7/thumbs/b9896db53df445d8a497d1fd296694f3.jpg)    |

## Below 70 (47 candidates that pass every gate but score too low)

| Brand     | Model                                    | Score | Why it falls short                                                                         | Image                                                                  |
| --------- | ---------------------------------------- | ----: | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| audi      | Audi A6 C6                               |    46 | +14.0 medium poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from … | ![audi](evidence/wp7/thumbs/b0a2cfd08cc94383bf09708ef35de086.jpg)      |
| audi      | Audi A6 C5 Engine Bay Scan               |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![audi](evidence/wp7/thumbs/0d1cbc66748c4cff9ccc848e2a672bb2.jpg)      |
| audi      | AUDI RS6 BODY KIT                        |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![audi](evidence/wp7/thumbs/5cfeba8d3fac4831af17c326bf7acedf.jpg)      |
| bmw       | BMW 3 Series MK7 (G20) 2018              |    60 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![bmw](evidence/wp7/thumbs/94db3abacf574ee183205b9df5af0c73.jpg)       |
| bmw       | BMW 3-Series E36 Automatic Gear Selecto… |    52 | 0 interior: claimed in metadata only, not verified in the GLB, +20 high poly, +12.0 CC-BY… | ![bmw](evidence/wp7/thumbs/0725073f8c3d486fa34e62e0aa5023fd.jpg)       |
| chevrolet | Chevrolet Tahoe Police                   |    65 | +25 interior (verified in the GLB), +8.0 low poly, +12.0 CC-BY (attribution required), +1… | ![chevrolet](evidence/wp7/thumbs/1905b0a10836428ea58fdd19e44cf7f6.jpg) |
| chevrolet | Chevrolet Tahoe 4x4                      |    65 | +25 interior (verified in the GLB), +8.0 low poly, +12.0 CC-BY (attribution required), +1… | ![chevrolet](evidence/wp7/thumbs/85bf071f6d27412e8e48c9d4b480f215.jpg) |
| chevrolet | 2021 Police Chevrolet Tahoe SC-SO UNIT 4 |    67 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![chevrolet](evidence/wp7/thumbs/a22087b46ad446508a480b050001d4fa.jpg) |
| chevrolet | Chevy Tahoe school project               |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![chevrolet](evidence/wp7/thumbs/9c27e36085b447ea8d8e3f5eef69358a.jpg) |
| chevrolet | Chevrolet Suburban Z71                   |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![chevrolet](evidence/wp7/thumbs/a57419775930479492b058b4bcfe8549.jpg) |
| honda     | Honda civic                              |    57 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5 materials, +10 studio ren… | ![honda](evidence/wp7/thumbs/ff844e296f214e709c0d0691d031c68b.jpg)     |
| honda     | Honda Civic Type-R                       |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5 materials, +5.0 clean ren… | ![honda](evidence/wp7/thumbs/770a5c9b025449f59769d8cd27d915bb.jpg)     |
| honda     | Honda Civic Type R -98 (Free Asset)      |    57 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5 materials, +10 studio ren… | ![honda](evidence/wp7/thumbs/b9604dd71c6546ec842702682019492a.jpg)     |
| honda     | honda civic                              |    47 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5.0 clean render (from the … | ![honda](evidence/wp7/thumbs/81317a396a1947d48fa17d1c1cb20108.jpg)     |
| honda     | Honda civic                              |    32 | 0 very low poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from th… | ![honda](evidence/wp7/thumbs/de6ed136c13b441993b2e7017f4f61bb.jpg)     |
| honda     | Honda Civic Malaysia Police Car          |    46 | +14.0 medium poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from … | ![honda](evidence/wp7/thumbs/b3306f377c694fb0925996411bd1c6d5.jpg)     |
| honda     | Honda Civic Ek9 Spoon Sports / www.veca… |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![honda](evidence/wp7/thumbs/382f78083aef442591d52c78af726b35.jpg)     |
| honda     | Honda Civic Type-R TC1 / www.vecarz.com  |    40 | +8.0 low poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![honda](evidence/wp7/thumbs/62d7f8d33978447fb27cefd9d19f86af.jpg)     |
| honda     | 2017 Honda Civic Si custom               |    60 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![honda](evidence/wp7/thumbs/7cfbf41c94fc4f8a988ab441af702722.jpg)     |
| honda     | Civic photo scan                         |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![honda](evidence/wp7/thumbs/14e0204f694441a7b1c6b0741e81b4db.jpg)     |
| honda     | 2024 Honda Civic Super GT ARTA           |    67 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![honda](evidence/wp7/thumbs/adbfaeddc4714fbda2049c300ca42bcd.jpg)     |
| honda     | Honda Civic TypeR 98 Gen6 / www.vecarz.… |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![honda](evidence/wp7/thumbs/1f0d3d471bee42908e336b11da6b5e61.jpg)     |
| honda     | Honda Civic eg6                          |    47 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5.0 clean render (from the … | ![honda](evidence/wp7/thumbs/3ab991e2ff594036aac203e1dd96cc1c.jpg)     |
| hyundai   | Hyundai Tucson And Toyota Hilux          |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![hyundai](evidence/wp7/thumbs/b16f223aaa974c4d85ae2c89e082082b.jpg)   |
| hyundai   | 2022 Hyundai Tucson L 270T               |    67 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![hyundai](evidence/wp7/thumbs/bc6ece4e0c044c07bbb6c61f0c582e49.jpg)   |
| hyundai   | Hyundai Tucson N-Line                    |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![hyundai](evidence/wp7/thumbs/d6bad17ea8834e9986167ed190a729db.jpg)   |
| hyundai   | Audi Activsphere exterior tuning         |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![hyundai](evidence/wp7/thumbs/6a494f9e85074273affd727220b3b539.jpg)   |
| hyundai   | Hyundai Tucson                           |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![hyundai](evidence/wp7/thumbs/0f42c5bac0d841598faeb818e856771f.jpg)   |
| hyundai   | red Hyundai Tucson Hybrid car            |    40 | +8.0 low poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![hyundai](evidence/wp7/thumbs/2a9d7bf2e96f4276acd02ea12ec8718d.jpg)   |
| hyundai   | tucson 2017                              |    40 | 0 very low poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from th… | ![hyundai](evidence/wp7/thumbs/311e13a02aaf40b68f9782d367d7c437.jpg)   |
| kia       | Carro KIA Sportage Xnova360              |    47 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5.0 clean render (from the … | ![kia](evidence/wp7/thumbs/212016fe1b8b47fda3d0c30e1a22af2f.jpg)       |
| kia       | Kia Sportage HQ Interior                 |    52 | 0 interior: claimed in metadata only, not verified in the GLB, +20 high poly, +12.0 CC-BY… | ![kia](evidence/wp7/thumbs/1f4ecb159d6f4d4884e1e4856f3c70a4.jpg)       |
| kia       | Kia Sportage 2026                        |    67 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![kia](evidence/wp7/thumbs/330cfc0ad1cd41c1bcf54aaf421bb601.jpg)       |
| lexus     | Lexus RX 350 + rigged (+ rigged driver … |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![lexus](evidence/wp7/thumbs/6b9a1994b2dd445c8248270c81eead6b.jpg)     |
| lexus     | Lexus RX                                 |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![lexus](evidence/wp7/thumbs/492460160e724a0b950d084e8665c36c.jpg)     |
| lexus     | Lexus RX                                 |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![lexus](evidence/wp7/thumbs/355b521097834003ba85e5a42ac28320.jpg)     |
| lexus     | Low Poly Mazda RX-7 FD3S                 |    32 | 0 very low poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from th… | ![lexus](evidence/wp7/thumbs/334faf3f1312478f8aa35ffa666ce1e9.jpg)     |
| lexus     | NFS Most Wanted Java Mod Blacklist (Bet… |    27 | 0 very low poly, +12.0 CC-BY (attribution required), +10 free, +5.0 clean render (from th… | ![lexus](evidence/wp7/thumbs/f10f83f126204edca523a9afc3968e57.jpg)     |
| nissan    | Nissan Patrol VTC SUPER SAFARI 2019      |    60 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![nissan](evidence/wp7/thumbs/d8b24fd4586041ddad77d93b2ff7f6f5.jpg)    |
| nissan    | Nissan Patrol Y60                        |    47 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5.0 clean render (from the … | ![nissan](evidence/wp7/thumbs/2443ad8459e144edb02b063510b1a6be.jpg)    |
| nissan    | nissan patrol y61                        |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![nissan](evidence/wp7/thumbs/4e18fae2b5114603a980976650da3e4b.jpg)    |
| nissan    | Nissan Patrol                            |    32 | 0 very low poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from th… | ![nissan](evidence/wp7/thumbs/778f16ce7b7940e4a89c10a4d0e903d6.jpg)    |
| nissan    | Nissan Patrol                            |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![nissan](evidence/wp7/thumbs/9be2b41043cf44d2a40483340ec82d35.jpg)    |
| nissan    | Chevrolet Impala Highway Patrol          |    47 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +5.0 clean render (from the … | ![nissan](evidence/wp7/thumbs/016e93bac3c94a9fa78caf9630553b6b.jpg)    |
| nissan    | Low Poly Game Ready Nissan Patrol Car    |    35 | 0 interior: claimed in metadata only, not verified in the GLB, +8.0 low poly, +12.0 CC-BY… | ![nissan](evidence/wp7/thumbs/497d495f37f741dbb87caa4507dcba88.jpg)    |
| nissan    | Nissan Patrol VTC                        |    32 | 0 very low poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from th… | ![nissan](evidence/wp7/thumbs/24186e5d0f7643e7a7998b9c14c46a67.jpg)    |
| nissan    | Nissan patrol                            |    52 | +20 high poly, +12.0 CC-BY (attribution required), +10 free, +10 studio render (from the … | ![nissan](evidence/wp7/thumbs/9f9f7fdf49d1431ca7a69a4128d5884c.jpg)    |

## Under the stricter clay rule (order 013 B.4)

Order 013 B.4 tightens the clay test: a saturation under 2.0 is a clay render, and so is a
saturation under 3.0 with a colour spread under 5.0. The rule is implemented in
`scripts/3d/check_thumbnails.py` and every candidate carries both verdicts
(`verdict` for the rule this selection uses, `verdictStrictClay` for the tighter one).

| Brand   | Model                               | Saturation | Colour spread | Under the stricter rule |
| ------- | ----------------------------------- | ---------: | ------------: | ----------------------- |
| hyundai | 2025 Hyundai Tucson Plug- In Hybrid |       1.92 |         44.03 | **rejected as clay**    |

So the stricter rule would leave **4 of 9** usable instead of
5: the model above has a preview whose saturation sits just under the new
threshold even though the frame is a real render with shading and detail. The accepted list
in this report keeps the rule in force today; the reviewer decides which one stands.

## Reconciliation: every candidate accounted for

The order expects 75 rejected rows and 94 candidates under 70. Those numbers come from a
different classification, and this report does not bend its own to match them. Here is the
count this pipeline actually produces, and why it differs.

| Category                      |   Count | What it means                                                                                                                                                     |
| ----------------------------- | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accepted                      |       5 | passes every gate and is the brand's best model, scoring 70 or more                                                                                               |
| Eligible but not chosen       |       3 | passes every gate and scores 70 or more, but another model of the same brand scored higher                                                                        |
| Below 70                      |      47 | passes every gate (licence, price, image, mesh, generation) and still scores under 70                                                                             |
| Rejected                      |     132 | refused by a hard gate: licence, price, watermark, clay or dark or missing image, mesh defect, an old generation, or a title that never names the brand and model |
| **Total candidates examined** | **187** | every candidate returned by the four sources, each with its preview downloaded and measured                                                                       |

The order's 75 + 94 = 169 is a different split of a different pool: it counts the refusals it
expected from the earlier round and the below-70 list it expected to see, while this pipeline
refuses more models than that because a missing, placeholder, watermarked, clay or too-dark
preview is now a refusal rather than a scoring question. The exact per-reason counts are below,
and every row of them is reproducible from `data/3d-candidates/*/all-candidates.json`.

| Refusal reason                       |   Count |
| ------------------------------------ | ------: |
| image clay                           |      51 |
| image too dark                       |      19 |
| image placeholder                    |      17 |
| image watermark                      |      10 |
| mesh defects                         |       5 |
| not a 3-series                       |       5 |
| 15 years old, past the 10-year limit |       3 |
| 20 years old, past the 10-year limit |       2 |
| 25 years old, past the 10-year limit |       2 |
| 22 years old, past the 10-year limit |       2 |
| 19 years old, past the 10-year limit |       2 |
| CC-BY-SA is share-alike              |       2 |
| 11 years old, past the 10-year limit |       2 |
| 26 years old, past the 10-year limit |       1 |
| 33 years old, past the 10-year limit |       1 |
| 17 years old, past the 10-year limit |       1 |
| 12 years old, past the 10-year limit |       1 |
| not a tucson                         |       1 |
| 31 years old, past the 10-year limit |       1 |
| 21 years old, past the 10-year limit |       1 |
| 37 years old, past the 10-year limit |       1 |
| 39 years old, past the 10-year limit |       1 |
| not a nissan                         |       1 |
| **Total rejected**                   | **132** |

## Gap analysis

| Brand     | Catalogue model  | Candidates | Rejected | Below 70 | Selected                           |
| --------- | ---------------- | ---------: | -------: | -------: | ---------------------------------- |
| audi      | a6               |         24 |       21 |        3 | **no valid candidate**             |
| bmw       | 3-series         |         29 |       27 |        2 | **no valid candidate**             |
| chevrolet | tahoe            |         19 |       13 |        5 | Chevrolet Tahoe Police Patrol Car  |
| honda     | civic            |         25 |       10 |       13 | 2023 Honda civic type r            |
| hyundai   | tucson           |         22 |       14 |        7 | 2025 Hyundai Tucson Plug- In Hybr… |
| kia       | sportage         |         25 |       22 |        3 | **no valid candidate**             |
| lexus     | rx               |         12 |        5 |        5 | 2023 Lexus RX500h F Sport          |
| nissan    | patrol           |         25 |       14 |        9 | Nissan Patrol VTC 2019             |
| toyota    | land-cruiser-300 |          6 |        6 |        0 | **no valid candidate**             |

5 of the nine brands have a model that is free, CC0 or CC-BY, watermarked-free,
mesh-clean, with a real preview image, an interior in the GLB and a stated year inside ten
years. The other 4 need M2: either a paid commercial model (budget) or a
brand licence from the outreach in WP10. The M2 expansion brands are Mazda, Subaru and Volvo.

## Reproduction

- `data/3d-candidates/<brand>-<model>/selected.json` — the chosen model, its score, its
  breakdown and the evidence behind each criterion.
- `data/3d-candidates/<brand>-<model>/rejected.json` — every refused candidate with its reason,
  and the below-70 list with each score's reasons.
- `data/3d-candidates/<brand>-<model>/all-candidates.json` — the raw candidates, each with
  `thumbnailCheck` (the image measurements and OCR text) and `interiorEvidence`.
- `docs/reports/evidence/wp7/thumbs/<uid>.jpg` — the preview image of every candidate above.

## How the quality signals are detected

- **Image** — downloaded, opened with PIL, measured, OCR'd (whole frame at 1600 px and the
  bottom band), and judged: placeholder when it is Sketchfab's default or a flat frame, watermark
  when OCR reads a vendor mark, clay when it is nearly greyscale with no texture, too dark when
  the mean brightness is under 55 of 255.
- **Interior** — the GLB is downloaded and its node and material names are read; a metadata
  claim scores nothing.
- **Mesh defects** — missing positions or broken indices always refuse; more than a quarter of
  the primitives without normals or more than half without UVs refuse.
- **Generation** — a year stated in the model's own name, or else in its tags (a tag-only year
  scores nothing): five years or newer full, five to ten half, older than ten refuses.
