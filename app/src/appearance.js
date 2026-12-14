function appearance(settings) {
  return { renderer: 'parts-v3', glasses: settings.glasses === true }
}

function windowSize() {
  return { width: 232, height: 440 }
}

module.exports = { appearance, windowSize }
