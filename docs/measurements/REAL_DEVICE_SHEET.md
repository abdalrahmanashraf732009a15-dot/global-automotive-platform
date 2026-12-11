# Real device measurement sheet

> **خلاصة عربية:** جدول قياس جهاز حقيقي فارغ يملؤه المالك من لوحة القياس، وقاعدة القبول/الرفض المقترحة التي تنتظر بياناته.

**OWNER TO FILL — nothing here is measured yet.** Every empty cell is filled by the owner on a real device using the `/studio?measure=1` panel. Emulated numbers do not go in this table.

How to fill it: open the preview URL on the device, add `?measure=1` to the address, wait 20 seconds, tap "Copy row for the sheet", paste into the row (or send it back). One row per device per model.

| device | OS | browser + version | network (4G / Wi-Fi) | model | LOD | GLB size | time to first view | time to interactive | median FPS | worst FPS | 1% low FPS | GPU memory | notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mid-range Android phone | | | | coupe | | | | | | | | not available | |
| iPhone | | | | coupe | | | | | | | | not available | |
| laptop | | | | coupe | | | | | | | | not available | |
| (repeat rows for suv / other LODs as needed) | | | | | | | | | | | | | |

Laptop throttling for the slow-profile row: Chrome DevTools → Network → Fast 4G, Performance → CPU 4x slowdown, then reload with `?measure=1`.

## Go / no-go rule (PROPOSED thresholds — final decision waits for owner data)

| Tier | device class            | median FPS | worst FPS | time to first view |
| ---- | ----------------------- | ---------- | --------- | ------------------ |
| A    | recent phone / laptop   | ≥ 50       | ≥ 30      | ≤ 2 s on Wi-Fi     |
| B    | mid-range phone (4G)    | ≥ 30       | ≥ 20      | ≤ 4 s on 4G        |
| C    | low-end phone (slow 4G) | ≥ 20       | ≥ 12      | ≤ 8 s on slow 4G   |

Decision table (PROPOSED): if a device is below its tier threshold → (1) force one LOD lower for that tier, (2) reduce texture size one step, (3) drop shadows to the next quality level, (4) reduce materials, then repeat the failed measurement on the same device. If Tier C still fails after LOD2 + low quality, /studio ships hidden for Tier C devices.

**Status: WAITING FOR OWNER DEVICE DATA.**
