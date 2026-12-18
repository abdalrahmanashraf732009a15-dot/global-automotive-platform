# تقرير كتالوج VISION 3D — مسودة آلية

> المولّد: `finalreport.mjs` — بيتشغّل من `state.json` و`catalogue-manifest.json` و`not-found.json`، فالأرقام تحت بتتحدّث لوحدها. آخر تحديث: 2026-12-18T00:32:50.955Z

## 1. الخلاصة

| البند                                           | الرقم     |
| ----------------------------------------------- | --------- |
| عربيات في القائمة                               | 533       |
| موديلات مقبولة بعد فحص السلامة الهندسية         | 101       |
| موديلات في المانيفست (بـ3 LOD)                  | 101       |
| سلوتس مرفوضة                                    | 146       |
| سلوتس لسه مفتوحة                                | 279       |
| عربيات اتغطّت (عندها موديل مقبول واحد على الأقل) | 95 من 533 |
| عربيات في قائمة «مش موجود»                      | 255       |

**الرقم المهم للمالك:** الطلب كان 1000 موديل. اللي اتحقق فعليًا هو اللي في الجدول فوق، والسقف المجاني المقاس على Sketchfab (372 عربية من 533 عندها مرشّح مجاني قابل للاستخدام) معناه إن 1000 مش ممكن من المصدر المجاني وحده.

## 2. الموديلات المقبولة

| العربية                     | الموديل           | السنة/الجيل | الترخيص  | صفحة المصدر                                                   | sha256        |
| --------------------------- | ----------------- | ----------- | -------- | ------------------------------------------------------------- | ------------- |
| Toyota Corolla              | Corolla           | 2018-2025   | cc-by    | https://sketchfab.com/models/9a435c41ed0b46b1aff9735f65105479 | 6ced84ff0abd… |
| Chevrolet Silverado         | Silverado         | 2019-2026   | cc-by    | https://sketchfab.com/models/6a0be94fec824513bffe48df57d0b17a | 994cccbe8432… |
| Chevrolet Silverado         | Silverado         | 2007-2013   | cc-by    | https://sketchfab.com/models/148de42d1db64a3db068fdf1c911d00a | 3611267681b0… |
| Hyundai Tucson              | Tucson            | 2025-2025   | cc-by    | https://sketchfab.com/models/d475600c7ede4ff1ad2c2e7315c869b8 | 47a5677dd719… |
| Toyota Camry                | Camry             | 2018-2024   | cc-by    | https://sketchfab.com/models/236a5a6e2fa6420fbdf641f4800cd544 | ceef98b58fc0… |
| Toyota Hilux                | Hilux             | 2020-2025   | cc-by    | https://sketchfab.com/models/09bfce9141874544adf34f1792bf7202 | 1b6abd01d768… |
| Toyota Corolla Cross        | Corolla Cross     | 2021-2026   | cc-by    | https://sketchfab.com/models/cfcaebfa5e5a4170b6f2db8db7ca3436 | df6828715c03… |
| Tesla Model 3               | Model 3           | 2017-2023   | cc-by    | https://sketchfab.com/models/5af35a4772f240039a6e58c58998555b | 6b4db635cdcd… |
| Ford Ranger                 | Ranger            | 2022-2026   | cc-by    | https://sketchfab.com/models/e93ac097ee9a46a4a9decca9aceed03c | 65a35dd9232f… |
| Volkswagen Passat           | Passat            | 2019-2023   | cc-by    | https://sketchfab.com/models/5a3398aea23a4beaa60e228738f525e8 | 715b89bbb090… |
| Volkswagen Polo             | Polo              | 2014-2017   | cc-by    | https://sketchfab.com/models/bab77902c638427bb85e68b6762a481f | 4ba71631e4c6… |
| BMW X3                      | X3                | 2017-2024   | cc-by    | https://sketchfab.com/models/5142078aebec406688e19401985050ec | 8dcdf4ce3fcd… |
| Renault Clio                |                   | 2020-2020   | cc-by    | https://sketchfab.com/models/2f280af8bd504371ac57d5d7d727c095 | 557737b75c57… |
| Dacia Sandero               |                   | 2008-2012   | cc-by    | https://sketchfab.com/models/313c05fa917f451eae848dd361404a85 | edb9f49ba665… |
| Dacia Duster                |                   | 2021-2021   | cc-by    | https://sketchfab.com/models/a39e5e2fe34f45399e080f1491162898 | ec1abaea8142… |
| Skoda Octavia               |                   | 2009-2009   | cc-by    | https://sketchfab.com/models/9b9f212d14b34d44bebf9fbb22afa54a | 4c979cc53c7c… |
| Skoda Octavia               |                   | 2019-2019   | cc-by    | https://sketchfab.com/models/a9be7fdcc7e645489db7a34fb6e1c3d0 | fa6de71689b6… |
| Volkswagen ID.4             |                   | 2021-2021   | cc-by    | https://sketchfab.com/models/502c1a0c911b4dfbaae57a7b25ec890f | 3883edb9c6cf… |
| BYD Seagull                 |                   | 2025-2025   | cc-by    | https://sketchfab.com/models/a215ce29514d4730891f12baf24f36fe | 55e918bfa590… |
| BYD Seal                    |                   | 2025-2025   | cc-by    | https://sketchfab.com/models/6b03726721fe443e82cbddf048880fa2 | 9972a737eefa… |
| Toyota C-HR                 |                   | 2024-2024   | cc-by    | https://sketchfab.com/models/4e4f64fb6e7d432f84344bea83238f1d | d963148f7987… |
| Honda Jazz                  |                   | 2016-2016   | cc-by    | https://sketchfab.com/models/795c9d1e12d9410c83caf0301271febc | 9b56fb0c999b… |
| Chevrolet Onix              |                   | 2012-2012   | cc-by    | https://sketchfab.com/models/1a535cb0e42a4009bd704e79e9fb6b87 | 9087a135e9e6… |
| Chevrolet Onix              |                   | 2024-2024   | cc-by    | https://sketchfab.com/models/bcc8987606db4088b039e55fe70fa379 | 33593d215743… |
| Toyota Fortuner             | Fortuner          | 2004-2015   | cc-by    | https://sketchfab.com/models/36ce3020b059457fa0b20fd45e0db8ae | 30c041baf652… |
| Jeep Grand Cherokee         |                   | 2009-2009   | cc-by    | https://sketchfab.com/models/e248793739cd407498937b9a4c10200d | 5b01fe51af7a… |
| Citroen C3                  |                   | 2025-2025   | cc-by    | https://sketchfab.com/models/a3c6ca57f0294992be496d7c62e120fa | 0e6e52876672… |
| Wuling Hongguang            |                   | 2015-2015   | cc-by    | https://sketchfab.com/models/4929f48478de465bb78e0fbdf4591735 | bb75d7805cc4… |
| Ford Fiesta                 |                   | 2014-2014   | cc-by    | https://sketchfab.com/models/b75493742339401d9f4e557caad7e73d | 692855c32427… |
| Jeep Wrangler               |                   | 2007-2007   | cc-by    | https://sketchfab.com/models/e8ad5a9f0489416599c50781e08bf70c | d1bb1964e6de… |
| Jeep Wrangler               |                   | 2023-2023   | cc-by    | https://sketchfab.com/models/b2ed6d03b2944c35a19f55ba5dce8f82 | e2ff8632608f… |
| Peugeot 206                 |                   | 2000-2002   | cc-by    | https://sketchfab.com/models/513b76a9909049f49327c0b83bc5b56b | 1441fefb7b5d… |
| Proton Saga                 |                   | 1985-1985   | cc-by    | https://sketchfab.com/models/ef040eae5c8a4556bba71a698113a72f | 08ca338dd8ba… |
| Proton Saga                 |                   | 1992-1992   | cc-by    | https://sketchfab.com/models/2dde0733acf9465dbc772c12c0d77e09 | 77f586cd690f… |
| Seat Ibiza                  |                   | 2006-2006   | cc-by    | https://sketchfab.com/models/9192eb32bbf9468fad06ac222f6ae61a | 410bf0bb63fd… |
| Subaru Legacy               |                   | 2014-2014   | cc-by    | https://sketchfab.com/models/3eb8706eb5c84b08a8112221317bb75f | d22656a8fe75… |
| Oldsmobile Cutlass          |                   | 1975-1975   | cc-by    | https://sketchfab.com/models/b1c0aed2244f4f4a801d29412ecf3342 | 674c18736814… |
| Porsche 718 Cayman          |                   | 2020-2020   | cc-by    | https://sketchfab.com/models/7e7c296ca6c24aab9b807d1c51d27922 | cb6e872957cf… |
| Porsche Panamera            |                   | 2010-2010   | cc-by    | https://sketchfab.com/models/bf9186606d40493fb72274ff40f4269d | 3929a2b3658c… |
| Porsche Panamera            |                   | 2017-2017   | cc-by    | https://sketchfab.com/models/e88ff109d5214519b856d3ccf6e88924 | ed8b9c3bc1c7… |
| Porsche Panamera            |                   | 2021-2021   | cc-by    | https://sketchfab.com/models/721bc7fe884e403e8d40c06384f64cb7 | 9e3b3e9d4c41… |
| Porsche Cayenne             | Cayenne           | 2018-2023   | cc-by    | https://sketchfab.com/models/3f3fa4493ecc4826823f0cb27f638908 | f40cbd9f29ca… |
| Porsche Cayenne             |                   | 2009-2009   | cc-by    | https://sketchfab.com/models/09c6832d4e4447c8b3992d7c51adbd8c | 630db9bc7d57… |
| Porsche Macan               | Macan             | 2021-2024   | cc-by    | https://sketchfab.com/models/fd100155ace34882bdfdea9f2ad9b1d4 | aa881e2e4a93… |
| Porsche 918 Spyder          |                   | 2015-2015   | cc-by    | https://sketchfab.com/models/e98b813802aa4658a54953ca8fa0d604 | 9a2abec1d1bd… |
| Porsche Carrera GT          |                   | 2004-2004   | cc-by    | https://sketchfab.com/models/14ec85ebd11a4411bbe6cd723ae4ce6b | 91ff28d2ad00… |
| Ferrari 488 GTB             |                   | 2016-2016   | cc-by    | https://sketchfab.com/models/6ba24a73f3544957af9e117a4f492b37 | d7365d292f1f… |
| Ferrari F8 Tributo          |                   | 2020-2020   | cc-by    | https://sketchfab.com/models/56d8720a5c684938b2db317e986efebc | a3ab08c777d8… |
| Ferrari 296 GTB             |                   | 2022-2022   | cc-by    | https://sketchfab.com/models/c5a48523361440bf8460951f510bb5c4 | 978e8a6411f0… |
| Ferrari Roma                |                   | 2019-2020   | cc-by    | https://sketchfab.com/models/cbc0c13c0fb54fc8bbfa79a9ff99e3aa | 4e95d02702e1… |
| Ferrari SF90 Stradale       |                   | 2020-2020   | cc-by    | https://sketchfab.com/models/44b4539409cd4b94bf4d52a1f1616bbd | 7d2f16904d50… |
| Ferrari 458 Italia          |                   | 2011-2011   | cc-by    | https://sketchfab.com/models/6a9572dc08204545b0b36dba44a4c41f | 2b68a0d6caa7… |
| Ferrari LaFerrari           |                   | 2013-2013   | cc-by    | https://sketchfab.com/models/3fe5c7894c1141249b2401952372dfe7 | 1276b53bb58d… |
| Ferrari F40                 |                   | 1987-1992   | cc-by    | https://sketchfab.com/models/80b0cdeb364b4223a006f3be12f16dc4 | 2570e0ea5984… |
| Ferrari 812 Superfast       |                   | 2018-2018   | cc-by    | https://sketchfab.com/models/98652e975cdb4772aaf4e3dba9ffe712 | 3b6310819509… |
| Ferrari Testarossa          |                   | 1984-1984   | cc-by    | https://sketchfab.com/models/473d925c63fa47ae8d9d92b7967627f4 | 9bd5d02211fd… |
| Ferrari Testarossa          |                   | 2026-2026   | cc-by    | https://sketchfab.com/models/e12c1af80f8a4072b246a1da2e9073b1 | 6e72f481aa83… |
| Lamborghini Revuelto        |                   | 2024-2024   | cc-by    | https://sketchfab.com/models/45d7944e7e53432981a9b1155c07fcd5 | cbbab2c98d4b… |
| Lamborghini Urus            |                   | 2019-2019   | cc-by    | https://sketchfab.com/models/945379c30a674b77a3ebc31ae249669c | c74313d89cdb… |
| Lamborghini Gallardo        |                   | 2004-2004   | cc-by    | https://sketchfab.com/models/e6a7d7e98f4c46ca841eb930184b0f09 | 8f249dffc5ff… |
| Lamborghini Gallardo        |                   | 2009-2014   | cc-by    | https://sketchfab.com/models/73e19a0eb9364e18837e59a4970a93a4 | 0a45a2136cc5… |
| Lamborghini Countach        |                   | 2022-2022   | cc-by    | https://sketchfab.com/models/0f5fcac0569f4208893a0a11fd81914c | 09c677ca4346… |
| Lamborghini Murcielago      |                   | 2010-2010   | cc-by    | https://sketchfab.com/models/de93604bfee44113b9aae80b91f2027b | 941c542961a7… |
| Lamborghini Diablo          |                   | 1998-1998   | cc-by    | https://sketchfab.com/models/ebbd0d5fab0f4d088a8af10b4b94ac54 | 3431ae2c45e2… |
| McLaren Artura              |                   | 2023-2026   | cc-by    | https://sketchfab.com/models/5ceed0af4bcf4573ba804ea6542638b6 | b3dd0c31f6e1… |
| McLaren 720S                |                   | 2019-2019   | cc-by    | https://sketchfab.com/models/d598b285dbc4408591c98aaf80648074 | 4f2ac25b6fe1… |
| Nissan Qashqai              | Qashqai           | 2017-2021   | cc-by    | https://sketchfab.com/models/1dfd912e906a47ea8a2e261772b80498 | 172996d3a56b… |
| Toyota GR Yaris             | GR Yaris          | 2020-2024   | cc-by    | https://sketchfab.com/models/721482e4ac044f41942815ac98eb7924 | adcf30e22200… |
| Honda Civic Type R          | Civic Type R      | 2022-2026   | cc-by    | https://sketchfab.com/models/2d190ebe466143cd8417b1b76e685458 | e1f7eb092653… |
| Mitsubishi Lancer Evolution | Lancer Evolution  | 2007-2016   | cc-by    | https://sketchfab.com/models/47d771b570034691843574b3aed06fdb | e64c54cb0025… |
| Mitsubishi Eclipse Cross    | Eclipse Cross     | 2021-2026   | cc-by    | https://sketchfab.com/models/0e8fa443b40b42f1a9f728430d26736f | 4ca6037424fb… |
| Suzuki Alto                 | Alto              | 2014-2019   | cc-by    | https://sketchfab.com/models/e45dbd5e86df4090abf1651e74447e1f | 1253e0a9abb8… |
| Suzuki Alto                 |                   | 2000-2020   | cc-by    | https://sketchfab.com/models/dad66ee4a05a4f51bd0b9bf64ba6d4ef | 977074d6e7b5… |
| Hyundai Accent              | Accent            | 2015-2015   | cc-by    | https://sketchfab.com/models/982895c6d0ad4d9f8550bce07cb7e8c0 | d94e2f3cb285… |
| Hyundai Accent              |                   | 2004-2004   | cc-by    | https://sketchfab.com/models/b00b5faebc314e54aef423e46230e963 | 1940cbfca35a… |
| Kia Sorento                 | Sorento           | 2020-2026   | cc-by    | https://sketchfab.com/models/340ded1d34c149a095b3281a1232494a | 656869f42e2b… |
| Kia Soul                    |                   | 2022-2022   | cc-by    | https://sketchfab.com/models/b53651656ba24582a3777c790e74741c | 3ccac7629ad3… |
| Kia Carnival                | Carnival          | 2006-2014   | cc-by    | https://sketchfab.com/models/855c464351f244cbaafa8269a5d472df | e0842ee01367… |
| Kia Picanto                 | Picanto           | 2023-2026   | cc-by    | https://sketchfab.com/models/15ba97d8505e4738a56d253aa088c7e3 | 30a4582b7499… |
| Kia Rio                     |                   | 2015-2015   | cc-by    | https://sketchfab.com/models/a96709757b8f453fa8809c1931e93d41 | d1546a100276… |
| Jeep Cherokee               | Cherokee          | 2019-2023   | cc-by    | https://sketchfab.com/models/59719bd4ba35498ca785fa294cbe4d35 | ad3d6bf85e01… |
| GMC Hummer EV               |                   | 2024-2024   | cc-by    | https://sketchfab.com/models/396e31bc56914955bb5996477ded4c17 | 23ad96edfd62… |
| BMW X6                      | X6                | 2019-2026   | cc-by    | https://sketchfab.com/models/68c905e5d2d14e5da8b92793a968b2c2 | 38fdd29f3ce2… |
| BMW X5                      | X5                | 1999-2006   | cc-by    | https://sketchfab.com/models/1dfdb422f05d44b287e332bec4311c50 | 55d57fa7a472… |
| Mercedes-Benz GLS           | GLS               | 2019-2026   | cc-by    | https://sketchfab.com/models/c6ecabd605d143b1991792ec0ea385ac | c0419a2e1b13… |
| Audi A3                     |                   | 2022-2022   | cc-by    | https://sketchfab.com/models/5856963f5c664e01b3181eaa75523f5f | 57bbe58bd445… |
| Volkswagen Jetta            | Jetta             | 2019-2019   | cc-by    | https://sketchfab.com/models/6105aed8d2064c83bb268f145a66c6fa | 984826c20731… |
| Peugeot 508                 | 508               | 2011-2018   | cc-by    | https://sketchfab.com/models/50dd711f191e46058a95affd47bcec72 | 38c03c21aa38… |
| Peugeot 5008                | 5008              | 2024-2026   | cc-by-sa | https://sketchfab.com/models/df5ed7bebc9d489eb5a15571e33569ef | cba9f435677d… |
| Citroen C4                  |                   | 2018-2018   | cc-by    | https://sketchfab.com/models/e330880f272449709c36050a393e1574 | 0b6b679719bb… |
| Renault Kadjar              | Kadjar            | 2015-2022   | cc-by    | https://sketchfab.com/models/53c5d59768854b2084814aed7b405699 | 04b96bcb9a36… |
| Renault Austral             | Austral           | 2022-2026   | cc-by-sa | https://sketchfab.com/models/53bbbc593b724f5bb542589ffc367d3a | c69e639430f7… |
| Renault Duster              | Duster            | 2015-2015   | cc-by    | https://sketchfab.com/models/70085280588b440f8e9d6fcff9211c42 | 7dd051ddc51a… |
| Seat Leon                   |                   | 2003-2003   | cc-by    | https://sketchfab.com/models/35de0f788aa04ce5b9ebb390781645f1 | 1d2f0df49f1d… |
| Cupra Formentor             | Formentor         | 2024-2026   | cc-by-sa | https://sketchfab.com/models/4b5c2f83602f46da83c3600fb8d111f4 | bdd76ee5f833… |
| Skoda Superb                | Superb            | 2015-2023   | cc-by    | https://sketchfab.com/models/2da5059c3068448b9541eafb930a45a0 | 6cbdb0e5b9db… |
| Skoda Superb                |                   | 2001-2008   | cc-by    | https://sketchfab.com/models/1e40a5b9063847cf876ea4eb62c08e19 | bc9668c2b2ef… |
| Skoda Superb                |                   | 2001-2015   | cc-by    | https://sketchfab.com/models/53dfe733a62a4a419a7e50ae1f58b54f | 7f078f5bed38… |
| Toyota Corolla AE92         | Corolla AE92      | 1987-1991   | cc-by    | https://sketchfab.com/models/66dcbaf822ae47468655a604a83af703 | 4959257cc0d2… |
| Volkswagen Tiguan           | Tiguan            | 2020-2020   | cc-by    | https://sketchfab.com/models/fc46a721e21440a2a641750007942a13 | 1a8692579c63… |
| Kia Sportage                | Sportage          | 2011-2014   | cc-by    | https://sketchfab.com/models/f15205a444fb42f7a2ebf6765a36026a | ec500e4703cc… |
| Wuling Hongguang Mini EV    | Hongguang Mini EV | 2020-2020   | cc-by    | https://sketchfab.com/models/d80877acc62d4387a1ed680cf35d54b2 | 3da1346d4777… |
| Chevrolet Equinox           | Equinox           | 2017-2018   | cc-by    | https://sketchfab.com/models/f71a75f282fb4f77a2f8c0b615326c40 | c386fb5e6978… |
| Toyota Highlander           | Highlander        | 2020-2020   | cc-by    | https://sketchfab.com/models/ff144d062f244a3ebfae71bc2a41564b | c8b2eb406888… |
| BYD Dolphin                 | Dolphin           | 2021-2021   | cc-by    | https://sketchfab.com/models/3e5b4885b72e4fc9ba9620d93a04264b | dca5de84a84a… |
| Honda Accord                | Accord            | 2018-2018   | cc-by    | https://sketchfab.com/models/54c227442c4b42dfbaa25e474ad9d736 | c89ce1b5fd9c… |
| Toyota Sienna               | Sienna            | 2016-2016   | cc-by    | https://sketchfab.com/models/9abb627585a745e1abf5fd5dbe149fac | 6229ff5975ab… |
| Toyota Sienna               | Sienna            | 2022-2022   | cc-by    | https://sketchfab.com/models/02203105b05c49ab8fbcd4f1740c288b | b3657af5bff8… |
| Haval H6                    | H6                | 2024-2024   | cc-by    | https://sketchfab.com/models/5f4841ba0ea344b0b78f1938c6f3dd37 | 44dd521db2a3… |
| Audi A4                     | A4                | 2010-2010   | cc-by    | https://sketchfab.com/models/101fe36c91244631b2ce6c012520e85e | b772120db5eb… |
| Audi A4                     | A4                | 2015-2022   | cc-by    | https://sketchfab.com/models/60bb579ccc474effa132342b4f1cab47 | c9c4342011ce… |

## 3. المرفوضات مجمّعة بالسبب

| السبب                                   | العدد | مثال                                                                                                                         |
| --------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------- |
| معدّل أو نسخة أداء                       | 47    | modified or game-rip subject in the source page text ("GTA")                                                                 |
| وزن: فوق سقف 8 ميجا بعد الضغط           | 33    | over the 8 MB compressed cap even at the lowest quality (23.4 MB)                                                            |
| جيل/نسخة مش مطابقة للسلوت               | 28    | generation mismatch: source is G08 LCI M40i (2021-2024) - المصدر G08 M40i وهو نفس جيل الـ2020 المقبول، والصف الجديد عايز G45 |
| جيل غير محدد في صفحة المصدر             | 24    | generation ambiguous: the source page states no model year and no generation/chassis code                                    |
| بدون تكسچر (مجسم خام)                   | 24    | geometry only: 4 textures, 0 textured materials                                                                              |
| أسباب أخرى                              | 22    | no interior visible through the glass (mean 0.885, std 0.045)                                                                |
| جيل مكرر (نفس الجيل موجود في سلوت تاني) | 19    | duplicate generation: same generation as the accepted toyota-fortuner--old (2013 Toyota Fortuner)                            |
| ليفري/ديكال                             | 18    | livery / sponsor / decal names in the mesh                                                                                   |
| قليل التفاصيل (أقل من 80 ألف مثلث)      | 8     | low-poly toy, 73544 triangles (under 80000)                                                                                  |
| خطوط سلكية (wireframe)                  | 8     | renders as a wireframe/clay mesh with no usable materials                                                                    |
| مش شكل عربية (مشهد/أرضية)               | 7     | not car-shaped: bounding box 63.3x63.3x20.5 (length/width 1.00)                                                              |
| سكان فوتوجرامتري                        | 6     | photogrammetry scan / rusty or abandoned subject, not a stock 3D model                                                       |
| مجسم متحرك/مفصلي                        | 6     | rigged/animated model (0 animations, 1 skins), renders exploded                                                              |
| وزن: فوق سقف 60 ميجا للملف الخام        | 4     | over the 60 MB raw cap (78 MB)                                                                                               |
| ميش مكسور/غير مكتمل                     | 4     | broken geometry: the render is a distorted blue/black box with a plate texture                                               |
| قطعة/جزء داخلي مش عربية كاملة           | 3     | component or interior part, not a whole car                                                                                  |
| أكسسوارات مركّبة                         | 2     | accessories: rear-mounted bicycle rack and cargo carrier (Road Trip Package)                                                 |
| باكيت/أكثر من عربية                     | 1     | multi-vehicle pack or collection, not a single car                                                                           |

## 4. التوزيع على الماركات

| الماركة       | مقبول | مرفوض |
| ------------- | ----- | ----- |
| Toyota        | 11    | 10    |
| Ferrari       | 11    | 1     |
| Porsche       | 9     | 6     |
| Lamborghini   | 7     | 2     |
| Kia           | 6     | 8     |
| Chevrolet     | 5     | 2     |
| Volkswagen    | 5     | 5     |
| Skoda         | 5     | 1     |
| Renault       | 4     | 5     |
| Jeep          | 4     | 5     |
| Hyundai       | 3     | 9     |
| BMW           | 3     | 5     |
| BYD           | 3     | 1     |
| Honda         | 3     | 12    |
| Peugeot       | 3     | 5     |
| Audi          | 3     | 10    |
| Ford          | 2     | 5     |
| Dacia         | 2     | 2     |
| Citroen       | 2     | 4     |
| Wuling        | 2     | 1     |
| Proton        | 2     | 0     |
| Seat          | 2     | 3     |
| McLaren       | 2     | 2     |
| Mitsubishi    | 2     | 10    |
| Suzuki        | 2     | 4     |
| Tesla         | 1     | 3     |
| Subaru        | 1     | 2     |
| Oldsmobile    | 1     | 2     |
| Nissan        | 1     | 3     |
| GMC           | 1     | 0     |
| Mercedes-Benz | 1     | 1     |
| Cupra         | 1     | 0     |
| Haval         | 1     | 0     |
| Maruti        | 0     | 2     |
| Mahindra      | 0     | 1     |
| Opel          | 0     | 2     |
| Fiat          | 0     | 1     |
| Lincoln       | 0     | 3     |
| Mazda         | 0     | 2     |
| Smart         | 0     | 1     |
| Holden        | 0     | 1     |
| Ram           | 0     | 2     |
| Chery         | 0     | 1     |
| MG            | 0     | 1     |

## 5. التراخيص

| الترخيص  | عدد الملفات |
| -------- | ----------- |
| cc-by    | 108         |
| cc-by-sa | 3           |

كل ملف في المانيفست معاه `license_type` و`license_url` و`attribution` و`source_url` و`sha256`، والقاعدة: CC0 أولًا، بعدين CC BY، والـCC BY-SA بس لما مفيش أفضل منه ومسجّل كـshare-alike.

## 6. تصحيحات (موديلات اتقبلت بعدين اتصلحت أو اترفضت)

| السلوت                                | الموديل                                         | السبب                                                                                                                                                                                        |
| ------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mclaren-p1--single                    | 2014 McLaren P1                                 | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| lamborghini-countach--old             | Lamborghini Countach 1985                       | Free download                                                                                                                                                                                | broken mesh: the body renders as a black box with only the wheels visible |
| lamborghini-aventador--single         | 2019 Lamborghini Aventador SVJ 63               | livery: '63' racing numbers on doors and hood (SVJ 63 edition)                                                                                                                               |
| lamborghini-urus--old                 | 2020 Lamborghini Urus Graphite Capsule          | livery: yellow accent stripes along sills and bumper (Graphite Capsule edition)                                                                                                              |
| ferrari-laferrari--single             | 2017 Ferrari LaFerrari Aperta                   | livery: red pinstripe accents along the body edges, not the stock car                                                                                                                        |
| ferrari-laferrari--single             | 2013 Ferrari laferrari                          | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| ferrari-sf90-stradale--single         | 2023-ferrari-sf90-xx-stradale                   | wrong variant: SF90 XX Stradale (track-focused XX with fixed rear wing and orange accent livery), not the road SF90 Stradale                                                                 |
| porsche-panamera--old                 | 2010 Porsche Panamera Police                    | livery or marked vehicle in the model name, not stock                                                                                                                                        |
| porsche-718-cayman--single            | 2022 Porsche 718 Cayman GT4 RS                  | livery: black racing stripes over hood and body, plus GT4 RS aero                                                                                                                            |
| porsche-911--old                      | Porsche 911 C4S 2020 Aerokit                    | generation mismatch: 992 (2019+) does not belong in the 991 slot (2012-2018); also an Aerokit aero package                                                                                   |
| porsche-911--old                      | 2019 Porsche 911 Carrera S Cabriolet (992)      | generation mismatch: the model is a 992 (2019+, current generation), the old slot expects the 991; the slot's own window (2019-2020) is mis-split                                            |
| holden-commodore--single              | Holden Commodore (VY) 2002-2004                 | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| lincoln-town-car--new                 | Lincoln Town Car Presidential Limousine 1989    | limousine conversion (Presidential Limousine), not the stock sedan                                                                                                                           |
| wuling-hongguang--old                 | Wuling Hongguang 2017                           | broken/unfinished mesh: untextured block geometry with stray purple panels, not a recognizable van                                                                                           |
| honda-pilot--new                      | 2016 Honda Pilot Elite AWD                      | accessories: Thule roof rack and crossbars fitted                                                                                                                                            |
| honda-pilot--new                      | 2016 Honda Pilot Elite AWD W/ Road Trip Package | accessories: rear-mounted bicycle rack and cargo carrier (Road Trip Package)                                                                                                                 |
| dacia-sandero--new                    | Dacia Sandero 2018                              | broken geometry: the render is a distorted blue/black box with a plate texture                                                                                                               |
| suzuki-swift--single                  | 2022 Suzuki Swift                               | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| suzuki-baleno--single                 | 2022 Suzuki Baleno                              | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| chery-tiggo-7--single                 | 2023 Chery Tiggo 7 Pro 290T Cobalt Design       | generation mismatch: the source page states no code and 2023, the row needs Mk7                                                                                                              |
| byd-atto-3--single                    | 2024 BYD Atto 3                                 | generation mismatch: the source page states no code and 2024, the row needs Mk3                                                                                                              |
| toyota-sienna--old                    | Toyota Sienna 2016                              | accessories baked into the model: roof box, bike rack and bicycles attached                                                                                                                  |
| hyundai-elantra--new                  | HYUNDAI+ELANTRA+MD+-+2015                       | wrong subject: the model is a showroom billboard scene with a tiny car                                                                                                                       |
| tesla-model-3--new                    | Tesla model 3 2024                              | generation mismatch: the source page states no code and 2024, the row needs Mk3                                                                                                              |
| tesla-model-3--new                    | 2023 Tesla Model 3 Performance                  | generation mismatch: the source page states no code and 2023, the row needs Mk3                                                                                                              |
| tesla-model-3--old                    | Tesla Model 3 2020                              | generation mismatch: the source page states no code and 2020, the row needs Mk3                                                                                                              |
| kia-sportage--old                     | KIA Sportage MK3 2010-2018                      | broken geometry: the render is a black box with a wheel, not a car                                                                                                                           |
| nissan-sentra--single                 | Nissan Sentra B17 MK7 2016-2020                 | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| audi-a1--old                          | Audi A1 MK1 (8X) 2010-2018                      | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| hyundai-creta--single                 | 2023 Hyundai Creta                              | livery: checkered roof decal and side graphics                                                                                                                                               |
| citroen-c3--new                       | 2025 Citroën C3 Proto4E                         | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| mitsubishi-pajero--old                | Mitsubishi pajero 1998 4x4                      | broken geometry: the render is an empty white box, not a vehicle                                                                                                                             |
| honda-civic-ek--single                | Honda Civic Ferio EK 2000                       | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| peugeot-2008--old                     | Peugeot 2008 (2024)                             | generation mismatch: the row window 2008-2008 came from the model name being read as a year; the accepted model is the 2024 second generation, the slot needs the 2013-2019 first generation |
| peugeot-2008--old                     | Peugeot 2008 MK1 2013-2019                      | broken geometry: the render shows a distorted box, not a car                                                                                                                                 |
| mitsubishi-lancer-evolution--single-a | 2002_mitsubishi_lancer_evolution_vii            | livery: racing stripes, number decals and sponsor graphics in the render                                                                                                                     |
| ford-focus--single                    | Ford Focus ST (MK3)                             | generation mismatch: source year(s) 1999/2010/2011/2012 outside the row window 2014-2014                                                                                                     |
| ford-focus--single                    | Ford Focus British Police Car, UK               | livery or marked vehicle in the model name, not stock                                                                                                                                        |
| hyundai-accent-x3--single             | Hyundai Accent 2015 Hatchback                   | generation mismatch: the source page states no code and 2015, the row needs X3                                                                                                               |
| hyundai-accent-x3--single             | Hyundai Accent 2004                             | generation mismatch: the source page states no code and 2004, the row needs X3                                                                                                               |
| hyundai-accent-x3--single             | Hyundai Accent 2025                             | generation mismatch: the source page states no code and 2025, the row needs X3                                                                                                               |
| volkswagen-passat--old                | Volkswagen Passat Facelift CC 2008-2016         | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| audi-a5--old                          | Audi A5 3.0 TDI Cabriolet 8T 2009               | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| suzuki-alto--single                   | 2024 Maruti Suzuki Alto K10 VXI                 | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| suzuki-swift-mk2--single              | 2022 Suzuki Swift                               | generation mismatch: the source page states no code and 2022, the row needs MK2                                                                                                              |
| suzuki-swift-mk2--single              | 2022 Maruti Suzuki Swift Dzire                  | generation mismatch: the source page states no code and 2008/2022, the row needs MK2                                                                                                         |
| suzuki-swift--single-a                | 2022 Suzuki Swift                               | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| audi-a3--old                          | Audi A3 8L MK1 1999-2006                        | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| toyota-fortuner--old-a                | Toyota+Fortuner+VRZ+2016                        | generation mismatch: source is a 2016 Fortuner (AN150, second generation), the same generation as the new slot; the old slot needs the 2005-2015 AN50/AN60                                   |
| porsche-cayenne--new-a                | KorbenDallas Porsche Cayenne 958 2010           | livery: sponsor decal across the windshield in the render, and the 958 body does not match the 2009-2010 row                                                                                 |
| jeep-grand-cherokee--old              | 2012 Jeep Grand Cherokee SRT8                   | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| renault-megane--single                | Renault Megane E-Tech Electric Facelift         | generation mismatch: source year(s) 2026 outside the row window 2018-2018                                                                                                                    |
| renault-megane--single                | 2018 Renault Megane R.S. Trophy 300             | livery / sponsor / decal names in the mesh                                                                                                                                                   |
| toyota-corolla-ae92--single           | toyota-corolla-e170-2017                        | generation mismatch: the source page states no code and 2017, the row needs AE92                                                                                                             |
| toyota-corolla-ae101--single          | toyota-corolla-e170-2017                        | generation mismatch: source is a Corolla E170 (2017), the row needs AE101                                                                                                                    |
| toyota-corolla-ae92--single           | Toyota corolla e70 (1980)                       | generation mismatch: source is a Corolla E70 (1980), the row needs AE92                                                                                                                      |
| hyundai-tucson--new                   | 2025 Hyundai Tucson L Turbo Hybrid              | generation mismatch: source is NX4 (Tucson L) (2020-2026) - نسخة LWB (Tiguan L / Tucson L) مش العربية اللي بتتباع في مصر                                                                     |
| volkswagen-tiguan--single             | 2022 Volkswagen Tiguan L                        | generation mismatch: source is AD1 (Tiguan L) (2016-2023) - نسخة LWB (Tiguan L / Tucson L) مش العربية اللي بتتباع في مصر                                                                     |
| honda-civic-type-r--old               | Honda Civic Type R -98 (Free Asset)             | generation mismatch: source is EK 1998 (widebody) (1997-2000) - الوصف بيقول إنه نسخة معاد تكسيتها من Widebody Civic Type R                                                                   |
| kia-soul--old                         | Kia Soul EV                                     | generation mismatch: source is مش متحدد (-) - "Kia Soul EV" بدون سنة ولا جيل                                                                                                                 |

## 7. قائمة «مش موجود»

التفاصيل الكاملة (لكل عربية: عدد المرشحين اللي اتفحصوا وسبب رفض كل واحد) في `not-found.md`.

## 8. أحجام الملفات والاستضافة المطلوبة

| المجموعة                            | الملفات                                  | الحجم        |
| ----------------------------------- | ---------------------------------------- | ------------ |
| GLB الأصلي (زي ما نزل من Sketchfab) | 111 (اترفعوا كلهم، منهم 8 اترفضوا بعدين) | 2177 ميجا    |
| LOD عالي                            | 111 (10 مرفوضين)                         | 471 ميجا     |
| LOD متوسط                           | 111 (10 مرفوضين)                         | 251 ميجا     |
| LOD منخفض                           | 111 (10 مرفوضين)                         | 177 ميجا     |
| **إجمالي اللي بيتشحن (3 LOD)**      | **333**                                  | **900 ميجا** |
| ريندرات (خارجي + داخلي)             | 222                                      | 25 ميجا      |

الاستضافة: الملفات مرفوعة على مستودع dataset عام على Hugging Face: <https://huggingface.co/datasets/Abdalrahman73/vision-3d-catalogue> — 333 ملف، 900 ميجا.

`baseUrl` في المانيفست: `https://huggingface.co/datasets/Abdalrahman73/vision-3d-catalogue/resolve/main/models/` — كل ملف في المانيفست ليه URL كامل مبني عليه، وsha256 لكل ملف. التحقق: الـ339 ملف موجودين بأحجام مطابقة، وعيّنة 15 رابط كلها رجّعت 200، والـCORS بيسمح (الـCDN بيرد بـ`access-control-allow-origin` للـOrigin اللي بيطلبه الاستوديو).

الـGLB الأصلي (2.2 جيجا) مش مرفوع ومش محتاج يترفع: الاستوديو بيقرا الـLODs بس، والأصل بيتحفظ عندنا كمرجع.

## 9. المصادر والحدود

- المصدر الوحيد المستخدم: Sketchfab API v3 (بحث + صفحة الموديل + download endpoint)، بحساب واحد.
- سقف التنزيل: الحساب بيدي ~60–130 نداء تنزيل في النافذة المفتوحة وبعدها بيرفض لساعات، عشان كده التنزيل متباعد 55 ثانية.
- كل موديل مقبول عدّى: فحص GLB (تكسچر/هندسة/أسماء)، رندر بصري (خارجي + داخلي)، بوابة الجيل، وبوابات الوزن (60 ميجا خام / 8 ميجا مضغوط).
- اللي مش موجود في التقرير ده: رفع الموديلات على Hugging Face (مستني توكن كتابة)، وربط الـmanifest النهائي بالاستوديو بعد الرفع.
