import { Vector3, type Camera } from 'three'
import type { ClothReading } from './cloth-check'

// Diagnostic marks live in the viewer only. They never enter a PNG,
// shutter exposure, or the framebuffer used for a silent rehearsal.
export function clothPanel(camera: Camera, guides: boolean) {
  const section = document.getElementById('cloth-check')!
  const overlay = document.getElementById('cloth-points')!
  const toggle = document.getElementById('cloth-guides') as HTMLInputElement
  const hint = document.getElementById('cloth-hint')!
  const entries = (['scarf', 'cape', 'hook', 'tip'] as const).map((name) => ({
    name,
    marker: overlay.querySelector<HTMLElement>('[data-cloth=' + name + ']')!,
    label: document.getElementById('cloth-' + name)!,
  }))
  toggle.checked = guides
  const q = new Vector3()
  function update(data: ClothReading | undefined, visible: boolean) {
    section.hidden = !data
    overlay.hidden = !data || !visible || !toggle.checked
    hint.hidden = !toggle.checked
    if (!data || !visible) return
    for (const { name, label, marker } of entries) {
      const probe = name === 'tip' ? undefined : data[name]
      const gap = probe?.gap
      const held = !!data.hook && data.hook.gap < 0.022
      const below = Math.round(100 * (data.tip[1] - data.lipHeight))
      const crossed = (name === 'cape' || name === 'scarf') && (gap ?? 0) < 0
      label.classList.toggle('crossed', crossed)
      if (name === 'hook') label.textContent = held ? 'Caught' : 'Free'
      else if (name === 'tip')
        label.textContent = (below < 0 ? '−' : below > 0 ? '+' : '') + Math.abs(below) + ' cm'
      else label.textContent = crossed ? 'Clipping' : Math.round(gap! * 1000) + ' mm'
      if (overlay.hidden) continue
      const point = name === 'tip' ? data.tip : probe?.point
      if (!point || (name === 'hook' && !held)) {
        marker.hidden = true
        marker.style.removeProperty('left')
        marker.style.removeProperty('top')
        continue
      }
      q.fromArray(point).project(camera)
      marker.hidden = Math.abs(q.z) > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1
      marker.style.left = 50 * (1 + q.x) + '%'
      marker.style.top = 50 * (1 - q.y) + '%'
    }
  }
  return {
    toggle,
    update,
    share: (url: URL) => {
      if (toggle.checked && !section.hidden) url.searchParams.set('cloth', '1')
    },
  }
}
