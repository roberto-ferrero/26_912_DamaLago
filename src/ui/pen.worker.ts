import { Pen, run, type Plan } from './pen'

export type Order = { plan: Plan; sheet: OffscreenCanvas; wait?: number; width: number; height: number } | { width: number; height: number }

let pen: Pen | undefined
self.onmessage = ({ data }: MessageEvent<Order>) => {
  const fresh = 'plan' in data
  if (fresh) pen = new Pen(data.plan, data.sheet, data.wait)
  pen!.size(data.width, data.height)
  if (fresh) run(pen!)
}
// The page keeps its canvas until it knows that this has started.
self.postMessage('ready')
