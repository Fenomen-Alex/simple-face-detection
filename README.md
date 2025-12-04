# FaceFlow AI - Simple Face Detection (Browser)

[Demo](https://fenomen-alex.github.io/simple-face-detection/)

FaceFlow AI is a lightweight, privacy-first face detection demo that runs entirely in your browser. It uses TensorFlow.js and the BlazeFace model to detect faces from your webcam or from uploaded images. No data leaves your device — registered faces are stored locally in your browser.

## Features

- Live webcam face detection with smooth, rounded detection rectangles
- Upload an image and run detection on it; rectangles are drawn over the uploaded image
- Loading spinner overlay while models load and while an uploaded image is being analyzed
- Capture a face (from camera or upload) and register it with a name (stored locally)
- Live stats: faces detected, average confidence, FPS
- Toast notifications and polished UI styling

## Getting started

1. Download or clone this repository.
2. Open `index.html` directly in a modern browser (Chrome, Edge, Firefox, Safari). No build steps are required.
3. Click "Start Camera" to run live detection (allow camera permission if prompted).
4. Or click "Upload Image" and choose a photo. A spinner will appear while the image is analyzed, and detection rectangles will overlay the image.
5. Click "Capture Face" (camera) or register the first detected face after an upload by entering a name and pressing Register.

Notes:
- The app loads TensorFlow.js, BlazeFace, and Toastify from public CDNs. Internet access is required for the first load.
- Registered face data is stored in `localStorage` under the key `faceflow_registered_faces`.
- All computations and storage happen locally in your browser.

## Project structure

- `index.html` — App markup and CDN references; links to external CSS/JS
- `styles.css` — All application styles
- `script.js` — All application logic (model loading, camera, detection, upload handling, registration)

## Tech stack

- HTML/CSS/JavaScript (no framework)
- TensorFlow.js
- BlazeFace model
- Toastify for notifications
- Pico.css and Font Awesome for UI

## What's new

- Added image upload detection flow
- Added loading spinner while analyzing uploaded images (and during model load)
- Drew detection rectangles on uploaded images just like the camera feed
- Split inline CSS/JS into `styles.css` and `script.js`
- Styling improvements and minor UI polish

## Further improvements (ideas)

- Replace placeholder matching with real face embeddings and cosine similarity
- Multi-sample registration per identity for robustness
- Export/import registered data (JSON) and optional thumbnails
- Mobile performance: adaptive FPS and processing resolution
- PWA/offline support for models via Service Worker
- Better face tracking to maintain stable IDs across frames

## Privacy

Your data stays in your browser. Video frames are processed locally. Registered faces are stored only in your `localStorage` and never sent to a server.

## License

MIT
