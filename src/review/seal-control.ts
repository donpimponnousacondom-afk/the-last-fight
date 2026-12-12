import { readSeal, sealDegrees, sealRange } from '../battle/hand'
import './seal-control.css'

/** One shared control in the character study and the shot inspector. */
export function sealControl(params: URLSearchParams, change: (degrees: number) => void) {
  const panel = document.getElementById('seal-control')!
  const { min, max, step } = sealRange
  panel.innerHTML = `
    <label for="seal-angle">Finger angle</label>
    <input id="seal-angle" type="range" min="${min}" max="${max}" step="${step}">
    <output for="seal-angle"></output>
    <button type="button" aria-label="Reset finger angle" title="Reset to ${sealDegrees}°">
      <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.4 2.8v4h4"/><path d="M2.5 6.6A5.6 5.6 0 1 1 3.2 11"/></svg>
    </button>`
  const field = panel.querySelector('input')!
  const display = panel.querySelector('output')!
  const reset = panel.querySelector('button')!
  let degrees = readSeal(params.get('seal'))
  function update(value: number) {
    degrees = readSeal(value)
    field.value = String(degrees)
    display.value = degrees.toFixed(1) + '°'
    field.setAttribute('aria-valuetext', degrees + ' degrees')
    field.style.setProperty('--value', (100 * (degrees - min)) / (max - min) + '%')
    reset.disabled = degrees === sealDegrees
  }
  update(degrees)
  field.oninput = () => {
    update(field.valueAsNumber)
    change(degrees)
  }
  field.onkeydown = (e) => {
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key))
      e.stopPropagation()
  }
  reset.onclick = () => {
    update(sealDegrees)
    change(degrees)
  }
  return {
    get value() {
      return degrees
    },
    show(visible: boolean) {
      panel.hidden = !visible
    },
    apply(url: URL) {
      if (degrees !== sealDegrees) url.searchParams.set('seal', String(degrees))
      else url.searchParams.delete('seal')
      return url
    },
  }
}
