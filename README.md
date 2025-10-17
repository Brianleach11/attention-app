# Attention Monitor 👁️

A smart macOS tray application that automatically hides your screen when you look away and reveals it when you look back. Built with Electron, ml5.js PoseNet, and face-api.js for face recognition.

## Features

### 🔒 **Privacy Protection**
- Automatically hides screen after 6 seconds of looking away
- Optional blur effect or solid black overlay
- Keeps running silently in the background

### 🎯 **Face Recognition**
- Train the app to recognize YOUR face (20 samples)
- Only unlocks for you - not strangers
- Face data saved persistently to disk

### 🎨 **Customizable**
- **Blur Mode**: Semi-transparent overlay with message
- **Black Mode**: Solid black screen
- **Sound Notification**: Beep before hiding screen
- Toggle all settings from tray menu

### ⌨️ **Keyboard Shortcuts**
- `Cmd+Shift+H` - Toggle manual override (emergency unlock)

### 🪟 **Hideable Interface**
- Runs completely in system tray
- Show/hide control window as needed
- Camera keeps running in background

## Installation

### Prerequisites
- Node.js 16+ and npm
- macOS (for camera permissions)

### Setup

```bash
# Clone the repository
git clone https://github.com/Brianleach11/attention-app.git
cd attention-app

# Install dependencies
npm install

# Start the app
npm start
```

## Usage

### First Time Setup

1. **Grant Camera Permission**
   - On first launch, macOS will ask for camera access
   - Click "OK" to grant permission

2. **Train Your Face** (Optional but Recommended)
   - Click tray icon → "Show Control Window"
   - Click "Train My Face"
   - Look at camera and move your head slightly
   - Wait for 20 samples to be captured
   - Your face data is saved to disk permanently

3. **Hide Control Window**
   - Close the control window or use tray menu
   - App continues running in background

### Daily Use

- The app runs silently in your menu bar
- When you look away for 6+ seconds → screen hides
- When you look back → screen reveals
- **Emergency unlock**: Press `Cmd+Shift+H`

### Tray Menu

```
🔒 Screen: HIDDEN / ✅ Screen: VISIBLE
👁️ Auto-hide: ACTIVE / 🚫 Auto-hide: DISABLED
────────────────
Show/Hide Control Window
────────────────
Toggle Override (Cmd+Shift+H)
────────────────
✓ Blur Effect
✓ Sound Notification
────────────────
Quit
```

## How It Works

### Face Detection
- Uses **ml5.js PoseNet** to detect face presence
- Checks for eyes and nose with 10% confidence threshold
- Smoothing algorithm prevents flicker

### Face Recognition
- Uses **face-api.js** for face recognition
- Captures 20 face descriptors during training
- Averages descriptors for robust recognition
- Distance threshold: 0.6 (Euclidean distance)

### Screen Hiding
- Creates transparent overlay windows on all displays
- Overlays stay above all windows except control window
- Blur effect: 85% opacity dark overlay with message
- Black effect: Solid black overlay

## File Structure

```
attention-tray-app/
├── main.js              # Electron main process
├── preload.js           # IPC bridge
├── renderer.js          # Face detection & recognition
├── index.html           # Control window UI
├── overlay.html         # Black overlay
├── overlay-blur.html    # Blur overlay
├── package.json         # Dependencies
└── README.md            # This file
```

## Configuration

### Adjust Detection Timeout

Edit `main.js`:
```javascript
const ATTENTION_TIMEOUT_MS = 6000; // 6 seconds (change as needed)
```

### Adjust Recognition Threshold

Edit `renderer.js`:
```javascript
function isKnownFace(descriptor) {
  const distance = faceapi.euclideanDistance(descriptor, knownFaceDescriptor);
  return distance < 0.6; // Lower = stricter (0.3-0.6 recommended)
}
```

## Face Data Storage

Training data is saved to:
```
~/Library/Application Support/attention-tray-app/face-data.json
```

Contains:
- 128-dimension face descriptor (averaged from 20 samples)
- Sample count
- Timestamp

## Troubleshooting

### Camera Not Working
1. Check System Settings → Privacy & Security → Camera
2. Enable for "Electron" or "attention-tray-app"
3. Restart the app

### Face Recognition Not Working
1. Ensure good lighting
2. Look directly at camera during training
3. Retrain with more varied angles
4. Try lowering threshold in `renderer.js`

### Screen Stays Hidden
1. Press `Cmd+Shift+H` to toggle override
2. Click tray icon → "Toggle Override"
3. Or force quit: `pkill -f Electron`

### Blur Not Working
The "blur" effect is actually a semi-transparent dark overlay (macOS Electron limitations). Toggle to solid black in tray menu if preferred.

## Development

### Debug Mode
```bash
# Open DevTools automatically
# Edit main.js line 95 and uncomment:
debugWin.webContents.openDevTools();
```

### Build for Distribution
```bash
# Install electron-builder
npm install electron-builder --save-dev

# Build
npm run build
```

## Tech Stack

- **Electron** 30.5.1 - Desktop app framework
- **ml5.js** 0.12.2 - PoseNet for face detection
- **face-api.js** 0.22.2 - Face recognition
- **p5.js** 1.9.0 - Required by ml5

## License

MIT

## Author

Built with ❤️ as a privacy-focused productivity tool

## Contributing

PRs welcome! Feel free to:
- Add new overlay effects
- Improve face recognition accuracy
- Add Windows/Linux support
- Create app icon
- Package for distribution

---

**Note**: This app requires camera access and runs continuously in the background. Face recognition data never leaves your computer.

