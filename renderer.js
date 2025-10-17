/* global ml5 */

const video = document.getElementById('video')
const attnPill = document.getElementById('attn-pill')
const fpsEl = document.getElementById('fps')
const bVal = document.getElementById('bval')
const toggleBtn = document.getElementById('toggle')
const revealBtn = document.getElementById('reveal')
const hideBtn = document.getElementById('hide')

let paused = false
let lastFrameTs = performance.now()
let detections = []
let posenet = null
let logCounter = 0

function log(...args) {
  try { window.attention.log(...args) } catch (_) {}
  try { console.log('[renderer]', ...args) } catch (_) {}
}

function setPill(looking) {
  attnPill.textContent = looking ? 'looking' : 'not looking'
  attnPill.className = `pill ${looking ? 'ok' : 'dim'}`
}

function updateFps(ts) {
  const dt = ts - lastFrameTs
  lastFrameTs = ts
  const fps = Math.min(120, Math.round(1000 / Math.max(1, dt)))
  fpsEl.textContent = String(fps)
}

async function updateBrightnessLabel() {
  const val = await window.attention.getBrightness()
  bVal.textContent = val == null ? 'n/a' : val.toFixed(2)
}

function lookingAtScreen(pred) {
  // Consider looking when eyes and nose have confidence above threshold
  const keyBy = {}
  for (const kp of pred.keypoints || []) keyBy[kp.part] = kp
  const leftEye = keyBy['leftEye']
  const rightEye = keyBy['rightEye']
  const nose = keyBy['nose']
  if (!leftEye || !rightEye || !nose) return false
  
  // Lower threshold to 0.1 (10% confidence) - easier to detect
  const confOk = [leftEye, rightEye, nose].every(k => k.score >= 0.1)
  if (!confOk) return false
  
  // Simplified: just check if we have visible face features
  // Don't require strict geometry - just presence
  return true
}

function smoothBool(value, key) {
  const state = smoothBool.states[key] || { v: false, hits: 0, misses: 0 }
  if (value) { state.hits++; state.misses = 0 } else { state.misses++; state.hits = 0 }
  const next = state.v ? state.misses < 4 : state.hits >= 2
  state.v = next
  smoothBool.states[key] = state
  return next
}
smoothBool.states = {}

async function setupCamera() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    log('devices', devices.map(d => ({ kind: d.kind, label: d.label, id: d.deviceId })))
    const constraints = { video: { width: 320, height: 240, facingMode: 'user' }, audio: false }
    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    video.srcObject = stream
    await new Promise(r => { video.onloadedmetadata = r })
    await video.play()
    log('camera started', constraints)
  } catch (err) {
    log('camera error', err && err.message)
    throw err
  }
}

async function setupPoseNet() {
  return new Promise((resolve) => {
    posenet = ml5.poseNet(video, { detectionType: 'single' }, () => { log('posenet ready'); resolve(posenet) })
    posenet.on('pose', results => { detections = results })
  })
}

function loop(ts) {
  updateFps(ts)
  if (!paused && detections.length > 0) {
    const pred = detections[0].pose
    const looking = lookingAtScreen(pred)
    
    // Log keypoints for debugging (every 60 frames)
    logCounter++
    if (logCounter % 60 === 0) {
      const keyBy = {}
      for (const kp of pred.keypoints || []) keyBy[kp.part] = kp
      const leftEye = keyBy['leftEye']
      const rightEye = keyBy['rightEye']
      const nose = keyBy['nose']
      
      if (leftEye && rightEye && nose) {
        log('keypoints:', 
          'leftEye', leftEye.score.toFixed(2), 
          'rightEye', rightEye.score.toFixed(2), 
          'nose', nose.score.toFixed(2),
          'looking?', looking
        )
      }
    }
    
    const smoothed = smoothBool(looking, 'attn')
    setPill(smoothed)
    if (smoothed) window.attention.seen()
  }
  requestAnimationFrame(loop)
}

toggleBtn.addEventListener('click', () => {
  paused = !paused
  toggleBtn.textContent = paused ? 'Resume' : 'Pause'
})

revealBtn.addEventListener('click', async () => {
  await window.attention.setBrightness(0.8)
  updateBrightnessLabel()
  window.attention.seen() // keep bright under polling
  log('manual bright')
})

hideBtn.addEventListener('click', async () => {
  await window.attention.setBrightness(0.05)
  updateBrightnessLabel()
  try { window.attention.log('manual dim'); } catch(_){}
  try { window.attention.forceDim && window.attention.forceDim() } catch(_){}
})

window.attention.onTogglePause((p) => {
  paused = !!p
  toggleBtn.textContent = paused ? 'Resume' : 'Pause'
})

async function waitForMl5() {
  return new Promise((resolve) => {
    if (typeof ml5 !== 'undefined') {
      resolve()
    } else {
      let attempts = 0
      const check = setInterval(() => {
        attempts++
        if (typeof ml5 !== 'undefined') {
          clearInterval(check)
          resolve()
        } else if (attempts > 50) {
          clearInterval(check)
          resolve()
        }
      }, 100)
    }
  })
}

async function main() {
  log('renderer boot')
  video.addEventListener('loadedmetadata', () => log('video loadedmetadata', video.videoWidth, video.videoHeight))
  video.addEventListener('playing', () => log('video playing'))
  
  await setupCamera()
  
  log('waiting for ml5...')
  await waitForMl5()
  
  if (typeof ml5 === 'undefined') {
    log('ml5 failed to load')
    return
  }
  
  log('ml5 loaded, version:', ml5.version)
  await setupPoseNet()
  await updateBrightnessLabel()
  requestAnimationFrame(loop)
}

// Wait for DOM to be ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main)
} else {
  main()
}


