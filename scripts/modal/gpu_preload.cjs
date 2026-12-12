// Project-specific real-gpu-bisect-kit preload for the Modal image. The
// public render path needs just the NVIDIA/ANGLE recipe and the WebGL probe.
// The probe runs on a blank page before opening any part of the production.
const { chromium } = require(process.env.RGPU_PW_CORE || 'playwright-core')
const launchBrowser = chromium.launch.bind(chromium)
const flags = [
  '--no-sandbox',
  '--enable-gpu',
  '--use-gl=angle',
  '--use-angle=vulkan',
  '--enable-features=Vulkan',
  '--disable-vulkan-surface',
  '--ignore-gpu-blocklist',
  '--disable-software-rasterizer',
  '--disable-dev-shm-usage',
  '--autoplay-policy=no-user-gesture-required',
  '--mute-audio',
]

chromium.launch = async ({ args = [], ...options } = {}) => {
  if (process.env.LAST_FIGHT_RENDER_HOST !== 'modal') {
    throw new Error('Use the Modal render commands to launch the production browser.')
  }
  const browser = await launchBrowser({
    ...options,
    headless: true,
    executablePath: chromium.executablePath(),
    args: [...args.filter((arg) => !flags.includes(arg)), ...flags],
  })
  try {
    const probe = await browser.newPage()
    const device = await probe.evaluate(() => {
      const context = document.createElement('canvas').getContext('webgl2')
      const vendor = context?.getExtension('WEBGL_debug_renderer_info')
      return vendor ? context.getParameter(vendor.UNMASKED_RENDERER_WEBGL) : ''
    })
    await probe.close()
    if (!/nvidia/i.test(device) || /swiftshader|llvmpipe|software/i.test(device)) {
      throw new Error('NVIDIA WebGL 2 unavailable. Detected ' + (device || 'no renderer'))
    }
    console.log('[rented-gpu] verified GPU renderer: ' + device)
    return browser
  } catch (error) {
    await browser.close()
    throw error
  }
}
