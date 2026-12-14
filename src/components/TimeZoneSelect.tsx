'use client'

import { useEffect, useState } from 'react'
import { ui } from './ui'

// Defaults to the device's time zone when no value is given.
export function TimeZoneSelect({ zones, value, id = 'timeZone' }: { zones: string[]; value?: string; id?: string }) {
  const [zone, setZone] = useState(value ?? 'Asia/Shanghai')

  useEffect(() => {
    if (value) return
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (device && zones.includes(device)) setZone(device)
  }, [value, zones])

  return (
    <select id={id} name="timeZone" value={zone} onChange={(e) => setZone(e.target.value)} className={ui.input}>
      {zones.map((z) => (
        <option key={z} value={z}>
          {z}
        </option>
      ))}
    </select>
  )
}
