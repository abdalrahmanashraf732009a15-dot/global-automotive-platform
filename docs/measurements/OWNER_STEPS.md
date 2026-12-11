# Owner steps: measure /studio on your devices (about 10 minutes)

> **خلاصة عربية:** خطوات المالك لقياس /studio على أجهزته في نحو عشر دقائق، مع تنبيه أن الأرقام تُنسخ فقط عند الضغط ولا تُرفع إلى أي مكان.

1. Open the preview link on the device (I will send it after the host is connected).
2. Add `?measure=1` at the end of the address and reload. A "Measure on this device" box appears under the viewer.
3. Wait 20 seconds without touching the screen. The box fills with numbers.
4. Tap "Copy result as JSON" (or "Copy row for the sheet").
5. Paste it into `docs/measurements/REAL_DEVICE_SHEET.md`, or just send it back to me on WhatsApp — I will fill the sheet.
6. Repeat on each device: your Android phone, an iPhone if available, and a laptop. On the laptop also do one run with Chrome DevTools throttling: Network "Fast 4G", CPU "4x slowdown".

Notes: the numbers come from your own device, not from a simulator. Nothing is uploaded anywhere — the panel only copies text when you tap the button.
