import { MapRendererImpl, type MapRenderer, type MapRendererOptions } from './lifecycle/MapRenderer'

export function createMapRenderer(options: MapRendererOptions): MapRenderer {
  return new MapRendererImpl(options)
}

export type { MapRenderer, MapRendererOptions }
