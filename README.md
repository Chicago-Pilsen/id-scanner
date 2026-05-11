# [ID/SCAN] — State ID Barcode Reader

A React + Vite app that reads the PDF417 barcode on the back of any US or Canadian driver's license or state ID card. All processing happens on-device — no data is sent to any server.

## Features

- 📷 **Live camera scan** — real-time PDF417 barcode detection
- 🖼️ **Upload photo** — scan the back of an ID from a gallery image  
- ✍️ **Manual entry** — type name and address directly
- 🔍 **AAMVA parsing** — decodes all standard fields from the barcode
- 📋 **Displays:** First name, Last name, Middle name, Address, City, State, ZIP, DOB, Sex, Height, Eye color, License #, Expiry, and more

## Privacy

All barcode reading and parsing is done entirely in the browser using:
- **@zxing/library** — PDF417 barcode decoding
- **No external API calls** — zero data leaves the device

## Getting Started

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Tech Stack

- React 18 + Vite
- @zxing/library (PDF417 barcode decoder)
- AAMVA DL/ID standard parser (custom)

## Notes

- Point the camera at the **back** of the ID where the barcode is
- For best results, ensure good lighting and keep the ID flat and steady
- Works with any US state driver's license or ID card issued after ~2000
