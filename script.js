// App State
const AppState = {
  isCameraActive: false,
  isModelLoaded: false,
  model: null,
  videoStream: null,
  registeredFaces: [],
  currentCapturedFace: null,
  detectionInterval: null,
  lastDetectionTime: 0,
  fps: 0,
  frameCount: 0,
  lastFpsUpdate: 0,
  // UI throttling and smoothing
  lastResultsHtml: '',
  lastUiUpdate: 0,
  noFaceShown: false,
  prevBoxes: [], // [{x,y,w,h}] for simple smoothing per index
  // Upload handling
  currentUploadInProgress: false,
  uploadTimeoutId: null
};

// DOM Elements
const elements = {
  video: document.getElementById('video'),
  canvas: document.getElementById('canvas'),
  canvasCtx: null,
  startBtn: document.getElementById('startBtn'),
  stopBtn: document.getElementById('stopBtn'),
  captureBtn: document.getElementById('captureBtn'),
  uploadBtn: document.getElementById('uploadBtn'),
  imageInput: document.getElementById('imageInput'),
  webcamPlaceholder: document.getElementById('webcamPlaceholder'),
  loadingOverlay: document.getElementById('loadingOverlay'),
  loadingOverlayText: document.getElementById('loadingOverlayText'),
  statusBadge: document.getElementById('statusBadge'),
  detectionResults: document.getElementById('detectionResults'),
  registeredFacesList: document.getElementById('registeredFacesList'),
  detectionsCount: document.getElementById('detectionsCount'),
  confidenceAvg: document.getElementById('confidenceAvg'),
  registeredFaces: document.getElementById('registeredFaces'),
  fpsCounter: document.getElementById('fpsCounter'),
  faceRegistration: document.getElementById('faceRegistration'),
  faceName: document.getElementById('faceName'),
  registerFaceBtn: document.getElementById('registerFaceBtn'),
  cancelRegisterBtn: document.getElementById('cancelRegisterBtn'),
  clearFacesBtn: document.getElementById('clearFacesBtn')
};

// Initialize Toastify
function showToast(message, type = 'info') {
  const background = {
    info: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    success: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    warning: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    error: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
  };

  Toastify({
    text: message,
    duration: 3000,
    gravity: 'top',
    position: 'right',
    backgroundColor: background[type],
    stopOnFocus: true,
    className: 'toast'
  }).showToast();
}

// Loading overlay helpers
function showOverlay(text) {
  if (elements.loadingOverlayText) elements.loadingOverlayText.textContent = text || 'Loading...';
  elements.loadingOverlay.style.display = 'flex';
}

function hideOverlay() {
  elements.loadingOverlay.style.display = 'none';
}

// Update Status Badge
function updateStatus(status) {
  const badge = elements.statusBadge;
  const icon = badge.querySelector('i');
  const text = badge.querySelector('span');

  const statusConfig = {
    loading: { icon: 'fa-circle-notch loader', text: 'Loading TensorFlow.js...', color: '#f59e0b' },
    modelLoaded: { icon: 'fa-check-circle', text: 'AI Model Ready', color: '#10b981' },
    cameraActive: { icon: 'fa-video pulse', text: 'Camera Active', color: '#6366f1' },
    detecting: { icon: 'fa-search pulse', text: 'Detecting Faces...', color: '#8b5cf6' },
    error: { icon: 'fa-exclamation-triangle', text: 'Error', color: '#ef4444' }
  };

  const config = statusConfig[status] || statusConfig.error;

  icon.className = `fas ${config.icon}`;
  text.textContent = config.text;
  badge.style.background = `rgba(${hexToRgb(config.color)}, 0.2)`;
  badge.style.color = config.color;
}

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` : '99, 102, 241';
}

// Load TensorFlow.js Model
async function loadModel() {
  try {
    updateStatus('loading');
    showOverlay('Loading AI Models...');

    // Check if TensorFlow.js is available
    if (!tf || !tf.ready) {
      throw new Error('TensorFlow.js failed to load');
    }

    // Load BlazeFace model
    AppState.model = await blazeface.load();
    AppState.isModelLoaded = true;

    updateStatus('modelLoaded');
    hideOverlay();
    showToast('AI Model loaded successfully!', 'success');

    // Enable camera button
    elements.startBtn.disabled = false;
    elements.uploadBtn.disabled = false;
  } catch (error) {
    console.error('Error loading model:', error);
    updateStatus('error');
    showToast(`Failed to load AI model: ${error.message}`, 'error');
    hideOverlay();
  }
}

// Start Camera
async function startCamera() {
  try {
    const constraints = {
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
    };

    elements.videoStream = await navigator.mediaDevices.getUserMedia(constraints);
    elements.video.srcObject = elements.videoStream;
    elements.video.style.display = 'block';
    elements.webcamPlaceholder.style.display = 'none';

    // Wait for video to be ready
    await new Promise(resolve => {
      elements.video.onloadedmetadata = () => {
        elements.video.play();
        resolve();
      };
    });

    // Setup canvas
    elements.canvas.width = elements.video.videoWidth;
    elements.canvas.height = elements.video.videoHeight;
    elements.canvasCtx = elements.canvas.getContext('2d');

    AppState.isCameraActive = true;
    updateStatus('cameraActive');

    // Update button states
    elements.startBtn.disabled = true;
    elements.stopBtn.disabled = false;
    elements.captureBtn.disabled = false;
    elements.uploadBtn.disabled = true;

    // Start detection loop
    startDetectionLoop();

    showToast('Camera started successfully!', 'success');
  } catch (error) {
    console.error('Error starting camera:', error);
    showToast(`Camera error: ${error.message}`, 'error');

    // Fallback to placeholder
    elements.webcamPlaceholder.innerHTML = `
      <i class="fas fa-video-slash"></i>
      <h3>Camera Unavailable</h3>
      <p>Please allow camera access and refresh</p>
    `;
  }
}

// Stop Camera
function stopCamera() {
  if (elements.videoStream) {
    elements.videoStream.getTracks().forEach(track => track.stop());
    elements.videoStream = null;
  }

  elements.video.style.display = 'none';
  elements.webcamPlaceholder.style.display = 'flex';
  if (elements.canvasCtx) elements.canvasCtx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);

  AppState.isCameraActive = false;
  updateStatus('modelLoaded');

  // Update button states
  elements.startBtn.disabled = false;
  elements.stopBtn.disabled = true;
  elements.captureBtn.disabled = true;
  elements.uploadBtn.disabled = false;

  // Stop detection loop
  stopDetectionLoop();

  showToast('Camera stopped', 'info');
}

// Start Detection Loop
function startDetectionLoop() {
  stopDetectionLoop(); // Clear any existing interval

  AppState.detectionInterval = setInterval(async () => {
    if (!AppState.isCameraActive || !AppState.isModelLoaded) return;

    // Calculate FPS
    const now = performance.now();
    AppState.frameCount++;

    if (now - AppState.lastFpsUpdate >= 1000) {
      AppState.fps = Math.round((AppState.frameCount * 1000) / (now - AppState.lastFpsUpdate));
      AppState.frameCount = 0;
      AppState.lastFpsUpdate = now;
      elements.fpsCounter.textContent = AppState.fps;
    }

    try {
      // Detect faces
      const predictions = await AppState.model.estimateFaces(elements.video, false);

      // Clear canvas
      elements.canvasCtx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);

      // Draw video frame
      elements.canvasCtx.save();
      elements.canvasCtx.scale(-1, 1);
      elements.canvasCtx.drawImage(elements.video, -elements.canvas.width, 0, elements.canvas.width, elements.canvas.height);
      elements.canvasCtx.restore();

      // Draw face detections
      if (predictions.length > 0) {
        updateStatus('detecting');
        drawFaceDetections(predictions);
        updateDetectionResults(predictions);
        AppState.noFaceShown = false;
      } else {
        updateStatus('cameraActive');
        if (!AppState.noFaceShown) {
          elements.detectionResults.innerHTML = `
            <div class="detection-item">
              <div class="detection-icon">
                <i class="fas fa-search"></i>
              </div>
              <div class="detection-info">
                <div class="detection-name">No faces detected</div>
                <div class="detection-confidence">Position your face in frame</div>
              </div>
            </div>
          `;
          AppState.lastResultsHtml = elements.detectionResults.innerHTML;
          AppState.noFaceShown = true;
        }
        elements.detectionsCount.textContent = '0';
        elements.confidenceAvg.textContent = '0%';
      }
    } catch (error) {
      console.error('Detection error:', error);
    }
  }, 100); // 10 FPS for detection
}

// Stop Detection Loop
function stopDetectionLoop() {
  if (AppState.detectionInterval) {
    clearInterval(AppState.detectionInterval);
    AppState.detectionInterval = null;
  }
}

// Draw Face Detections on Canvas (smoothed, rounded)
function drawFaceDetections(predictions) {
  const ctx = elements.canvasCtx;
  if (!ctx) return;

  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(34, 197, 94, 0.08)';

  // Build current boxes
  const curr = predictions.map(p => {
    const start = p.topLeft, end = p.bottomRight;
    return { x: start[0], y: start[1], w: end[0] - start[0], h: end[1] - start[1], p };
  });

  // Simple per-index smoothing (lerp)
  const smoothed = curr.map((b, i) => {
    const prev = AppState.prevBoxes[i];
    const alpha = 0.35; // smoothing factor
    if (!prev) return b;
    return {
      x: prev.x + (b.x - prev.x) * (1 - alpha),
      y: prev.y + (b.y - prev.y) * (1 - alpha),
      w: prev.w + (b.w - prev.w) * (1 - alpha),
      h: prev.h + (b.h - prev.h) * (1 - alpha),
      p: b.p
    };
  });

  // Draw rounded rectangles and landmarks
  smoothed.forEach(box => {
    roundedRect(ctx, box.x, box.y, box.w, box.h, 10);
    ctx.stroke();
    ctx.fill();

    // Landmarks (use from original prediction)
    ctx.fillStyle = '#22c55e';
    box.p.landmarks.forEach(landmark => {
      ctx.beginPath();
      ctx.arc(landmark[0], landmark[1], 2, 0, 2 * Math.PI);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(34, 197, 94, 0.08)';
  });

  AppState.prevBoxes = smoothed;
}

// Helper: draw rounded rectangle path
function roundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

// Update Detection Results Display (throttled)
function updateDetectionResults(predictions) {
  // Throttle UI updates to reduce blinking/animations
  const now = performance.now();
  if (now - AppState.lastUiUpdate < 350) return;
  AppState.lastUiUpdate = now;

  elements.detectionsCount.textContent = predictions.length;

  let totalConfidence = 0;
  let resultsHTML = '';

  predictions.forEach(pred => {
    // Calculate confidence (simulate based on face size)
    const start = pred.topLeft;
    const end = pred.bottomRight;
    const faceArea = (end[0] - start[0]) * (end[1] - start[1]);
    const maxArea = elements.canvas.width * elements.canvas.height;
    const confidence = Math.min(95, Math.round((faceArea / maxArea) * 200));

    totalConfidence += confidence;

    // Find if this matches any registered face (placeholder logic)
    let faceName = 'Unknown';
    let matchConfidence = 0;

    if (AppState.registeredFaces.length > 0) {
      for (const registeredFace of AppState.registeredFaces) {
        if (Math.abs(registeredFace.position[0] - start[0]) < 50 && Math.abs(registeredFace.position[1] - start[1]) < 50) {
          faceName = registeredFace.name;
          matchConfidence = Math.min(confidence + 20, 95);
          break;
        }
      }
    }

    resultsHTML += `
      <div class="detection-item">
        <div class="detection-icon">
          <i class="fas fa-user${faceName === 'Unknown' ? '' : '-check'}"></i>
        </div>
        <div class="detection-info">
          <div class="detection-name">${faceName} ${faceName !== 'Unknown' ? '<i class="fas fa-check-circle" style="color: #10b981; margin-left: 0.5rem;"></i>' : ''}</div>
          <div class="detection-confidence">Confidence: ${matchConfidence || confidence}%</div>
          <div class="confidence-bar">
            <div class="confidence-fill" style="width: ${matchConfidence || confidence}%"></div>
          </div>
        </div>
      </div>
    `;
  });

  // Only update DOM if content changed
  if (resultsHTML !== AppState.lastResultsHtml) {
    elements.detectionResults.innerHTML = resultsHTML;
    AppState.lastResultsHtml = resultsHTML;
  }
  elements.confidenceAvg.textContent = predictions.length > 0 ? `${Math.round(totalConfidence / predictions.length)}%` : '0%';
}

// Capture Face for Registration (from camera)
function captureFace() {
  if (!AppState.isCameraActive) return;

  // Capture current frame
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = elements.canvas.width;
  tempCanvas.height = elements.canvas.height;
  const tempCtx = tempCanvas.getContext('2d');

  // Draw mirrored video frame
  tempCtx.save();
  tempCtx.scale(-1, 1);
  tempCtx.drawImage(elements.video, -tempCanvas.width, 0, tempCanvas.width, tempCanvas.height);
  tempCtx.restore();

  // Try to get face position
  AppState.model.estimateFaces(elements.video, false).then(predictions => {
    if (predictions.length === 0) {
      showToast('No face detected! Please position your face clearly.', 'warning');
      return;
    }

    const firstFace = predictions[0];
    AppState.currentCapturedFace = {
      image: tempCanvas.toDataURL('image/jpeg', 0.8),
      position: firstFace.topLeft,
      timestamp: Date.now()
    };

    // Show registration form
    elements.faceRegistration.style.display = 'block';
    elements.faceName.focus();
    showToast('Face captured! Enter a name to register.', 'info');
  });
}

// Register Captured Face
function registerFace() {
  const name = elements.faceName.value.trim();
  if (!name) {
    showToast('Please enter a name for this face', 'warning');
    return;
  }
  if (!AppState.currentCapturedFace) {
    showToast('No face captured! Please capture a face first.', 'error');
    return;
  }

  const newFace = {
    id: Date.now(),
    name: name,
    image: AppState.currentCapturedFace.image,
    position: AppState.currentCapturedFace.position,
    timestamp: new Date().toLocaleString()
  };

  AppState.registeredFaces.push(newFace);
  saveRegisteredFaces();
  updateRegisteredFacesList();

  // Reset registration form
  elements.faceName.value = '';
  elements.faceRegistration.style.display = 'none';
  AppState.currentCapturedFace = null;

  showToast(`Face registered as "${name}"`, 'success');
}

// Update Registered Faces List
function updateRegisteredFacesList() {
  elements.registeredFaces.textContent = AppState.registeredFaces.length;

  if (AppState.registeredFaces.length === 0) {
    elements.registeredFacesList.innerHTML = `
      <p style="text-align: center; color: #6b7280; padding: 2rem;">
        <i class="fas fa-users" style="font-size: 2rem; margin-bottom: 1rem; display: block;"></i>
        No faces registered yet
      </p>
    `;
    return;
  }

  let facesHTML = '<div style="display: grid; gap: 1rem;">';
  AppState.registeredFaces.forEach(face => {
    facesHTML += `
      <div class="detection-item" data-id="${face.id}">
        <div class="detection-icon" style="background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);">
          <i class="fas fa-user-tag"></i>
        </div>
        <div class="detection-info">
          <div class="detection-name">${face.name}</div>
          <div class="detection-confidence">Registered: ${face.timestamp}</div>
          <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
            <button onclick="deleteFace(${face.id})" class="btn btn-danger" style="padding: 0.25rem 0.75rem; font-size: 0.75rem;">
              <i class="fas fa-trash"></i> Delete
            </button>
          </div>
        </div>
        <img src="${face.image}" style="width: 50px; height: 50px; border-radius: var(--radius); object-fit: cover;" alt="${face.name}">
      </div>
    `;
  });
  facesHTML += '</div>';
  elements.registeredFacesList.innerHTML = facesHTML;
}

// Delete Registered Face
function deleteFace(id) {
  if (confirm('Are you sure you want to delete this face?')) {
    AppState.registeredFaces = AppState.registeredFaces.filter(face => face.id !== id);
    saveRegisteredFaces();
    updateRegisteredFacesList();
    showToast('Face deleted', 'info');
  }
}

// Clear All Registered Faces
function clearAllFaces() {
  if (AppState.registeredFaces.length === 0) {
    showToast('No faces to clear', 'info');
    return;
  }
  if (confirm('Are you sure you want to delete ALL registered faces?')) {
    AppState.registeredFaces = [];
    saveRegisteredFaces();
    updateRegisteredFacesList();
    showToast('All faces cleared', 'info');
  }
}

// Save/Load Registered Faces from localStorage
function saveRegisteredFaces() {
  try { localStorage.setItem('faceflow_registered_faces', JSON.stringify(AppState.registeredFaces)); }
  catch (error) { console.error('Error saving faces:', error); }
}

function loadRegisteredFaces() {
  try {
    const saved = localStorage.getItem('faceflow_registered_faces');
    if (saved) {
      AppState.registeredFaces = JSON.parse(saved);
      updateRegisteredFacesList();
    }
  } catch (error) { console.error('Error loading faces:', error); }
}

// Handle Upload Button Click
function handleUploadButtonClick() {
  if (!AppState.isModelLoaded) {
    showToast('Model is not loaded yet', 'warning');
    return;
  }

  // Show loading overlay immediately when upload button is clicked
  showOverlay('Select an image file...');
  AppState.currentUploadInProgress = true;

  // Clear any existing timeout
  if (AppState.uploadTimeoutId) {
    clearTimeout(AppState.uploadTimeoutId);
  }

  // Set timeout to hide overlay if no file is selected (user cancels)
  AppState.uploadTimeoutId = setTimeout(() => {
    if (AppState.currentUploadInProgress) {
      hideOverlay();
      AppState.currentUploadInProgress = false;
      showToast('Image selection timed out or cancelled', 'info');
    }
  }, 10000); // 10 second timeout

  // Trigger file input click
  elements.imageInput.click();
}

// Image upload processing with green rectangles and registration support
async function handleImageUpload(event) {
  const file = event.target.files && event.target.files[0];

  // Clear timeout since file was selected
  if (AppState.uploadTimeoutId) {
    clearTimeout(AppState.uploadTimeoutId);
    AppState.uploadTimeoutId = null;
  }

  if (!file) {
    // No file selected (user cancelled)
    hideOverlay();
    AppState.currentUploadInProgress = false;
    return;
  }

  if (!AppState.isModelLoaded) {
    showToast('Model is not loaded yet', 'warning');
    hideOverlay();
    AppState.currentUploadInProgress = false;
    event.target.value = '';
    return;
  }

  // Stop camera if running
  if (AppState.isCameraActive) stopCamera();

  const imgURL = URL.createObjectURL(file);
  const img = new Image();

  img.onload = async () => {
    try {
      // Update overlay text
      showOverlay('Analyzing image for faces...');

      // Fit canvas to image within bounds
      const maxW = 1280, maxH = 960;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      const scale = Math.min(1, maxW / w, maxH / h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);

      // Reset canvas context to ensure fresh start
      elements.canvas.width = w;
      elements.canvas.height = h;
      elements.canvasCtx = elements.canvas.getContext('2d');

      // Clear smoothing history for new image
      AppState.prevBoxes = [];

      // Show canvas and hide placeholders
      elements.video.style.display = 'none';
      elements.webcamPlaceholder.style.display = 'none';

      // Draw the image on canvas (no mirroring for uploaded images)
      elements.canvasCtx.clearRect(0, 0, w, h);
      elements.canvasCtx.drawImage(img, 0, 0, w, h);

      updateStatus('detecting');

      // Scale predictions if image was resized
      const scaleX = w / img.width;
      const scaleY = h / img.height;

      // Get predictions from the original image
      const originalPredictions = await AppState.model.estimateFaces(img, false);

      // Scale predictions to match canvas size
      const predictions = originalPredictions.map(pred => {
        const scaledPred = { ...pred };
        scaledPred.topLeft = [pred.topLeft[0] * scaleX, pred.topLeft[1] * scaleY];
        scaledPred.bottomRight = [pred.bottomRight[0] * scaleX, pred.bottomRight[1] * scaleY];
        scaledPred.landmarks = pred.landmarks.map(landmark =>
          [landmark[0] * scaleX, landmark[1] * scaleY]
        );
        return scaledPred;
      });

      if (predictions.length > 0) {
        // Draw green rectangles and landmarks over the uploaded image
        drawFaceDetections(predictions);
        updateDetectionResults(predictions);

        // Prepare captured face from first detection (crop bbox)
        const first = predictions[0];
        const [sx, sy] = first.topLeft;
        const [ex, ey] = first.bottomRight;
        const fw = Math.max(1, Math.round(ex - sx));
        const fh = Math.max(1, Math.round(ey - sy));

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = fw;
        cropCanvas.height = fh;
        const cropCtx = cropCanvas.getContext('2d');
        cropCtx.drawImage(elements.canvas, Math.round(sx), Math.round(sy), fw, fh, 0, 0, fw, fh);

        AppState.currentCapturedFace = {
          image: cropCanvas.toDataURL('image/jpeg', 0.85),
          position: first.topLeft,
          timestamp: Date.now()
        };

        // Show registration UI so user can save the detected face
        elements.faceRegistration.style.display = 'block';
        elements.faceName.focus();
        showToast(`Detected ${predictions.length} face(s). You can register the first one.`, 'success');
        AppState.noFaceShown = false;
      } else {
        // No faces found in image
        elements.detectionResults.innerHTML = `
          <div class="detection-item">
            <div class="detection-icon"><i class="fas fa-image"></i></div>
            <div class="detection-info">
              <div class="detection-name">No faces in uploaded image</div>
              <div class="detection-confidence">Try another image</div>
            </div>
          </div>`;
        AppState.lastResultsHtml = elements.detectionResults.innerHTML;
        elements.detectionsCount.textContent = '0';
        elements.confidenceAvg.textContent = '0%';
        AppState.noFaceShown = true;
        showToast('No faces detected in the image', 'warning');
      }
      updateStatus('modelLoaded');
    } catch (err) {
      console.error('Image analysis error:', err);
      showToast('Failed to analyze image: ' + err.message, 'error');
      updateStatus('modelLoaded');

      // Reset to placeholder
      elements.video.style.display = 'none';
      elements.webcamPlaceholder.style.display = 'flex';
      elements.webcamPlaceholder.innerHTML = `
        <i class="fas fa-image"></i>
        <h3>Image Analysis Failed</h3>
        <p>Try another image or restart camera</p>
      `;
    } finally {
      hideOverlay();
      AppState.currentUploadInProgress = false;
      URL.revokeObjectURL(imgURL);
      // Reset file input to allow re-uploading the same file
      event.target.value = '';
    }
  };

  img.onerror = () => {
    hideOverlay();
    AppState.currentUploadInProgress = false;
    showToast('Invalid image file or cannot load image', 'error');
    URL.revokeObjectURL(imgURL);
    event.target.value = '';
  };

  img.src = imgURL;
}

// Initialize App
async function initApp() {
  loadRegisteredFaces();
  await loadModel();

  // Set up event listeners
  elements.startBtn.addEventListener('click', startCamera);
  elements.stopBtn.addEventListener('click', stopCamera);
  elements.captureBtn.addEventListener('click', captureFace);

  // Upload image handlers - UPDATED
  elements.uploadBtn.addEventListener('click', handleUploadButtonClick);
  elements.imageInput.addEventListener('change', handleImageUpload);

  elements.registerFaceBtn.addEventListener('click', registerFace);
  elements.cancelRegisterBtn.addEventListener('click', () => {
    elements.faceRegistration.style.display = 'none';
    AppState.currentCapturedFace = null;
  });
  elements.clearFacesBtn.addEventListener('click', clearAllFaces);

  // Enter key for registration
  elements.faceName.addEventListener('keypress', (e) => { if (e.key === 'Enter') registerFace(); });

  // Handle page visibility change
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && AppState.isCameraActive) stopCamera();
  });

  // Show welcome message
  setTimeout(() => { showToast('Welcome to FaceFlow AI! Click "Start Camera" to begin.', 'info'); }, 1000);
}

// Start the app when page loads
window.addEventListener('DOMContentLoaded', initApp);

// Make functions globally available for inline handlers
window.deleteFace = deleteFace;
window.clearAllFaces = clearAllFaces;
