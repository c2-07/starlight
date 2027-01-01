# Starlight Clipper (Browser Extension)

Zero-build Manifest V3 extension for Chrome, Arc, Brave, and Edge.

## Install unpacked

1. Open `chrome://extensions` (or `arc://extensions` / `brave://extensions`).
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select this `extension/` directory.
4. Click the **Starlight Clipper** icon, open **Settings**, and paste:
   - **Server URL**: your Starlight address (default `http://127.0.0.1:5173`)
   - **Capture Token**: copy from Starlight **Settings → Integrations → Capture API**

## Usage

- Click the toolbar icon to save the current tab with optional notes, tags, and collection (selected page text is prefilled into the note field).
- Right-click any page or link and choose **Save page to Starlight** or **Save link to Starlight**.
