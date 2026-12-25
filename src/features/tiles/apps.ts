// The apps on the board. Hard-coded for now; this becomes the catalog
// (repo, release asset, install kind, signing key, tile art) later.
// Art lives in public/tiles/<id>/.

import type { RoomEffect } from '@/features/ambient/ambient'

export type TileSize = 'small' | 'medium' | 'wide' | 'large'

/**
 * The card's foil, the holographic layer over the backdrop.
 * holo: rainbow bands. galaxy: scattered glitter. etched: fine diagonal lines, lit like firelight.
 * projection: a grid of light points and scan bands, in the app's own colour.
 */
export type Foil = 'holo' | 'galaxy' | 'etched' | 'projection'

export interface TileArt {
  /** CSS background behind everything: gradients, or url(...) for a painted backdrop. */
  backdrop: string
  /** A cut-out (transparent PNG) that floats above the backdrop and tilts on its own layer. */
  figure?: {
    src: string
    /**
     * full: a full-body figure, anchored bottom-right, whose head breaks out
     * above the card's top edge. badge: a centred emblem, kept inside the card.
     * scene: a figure with her surroundings, wider than tall, filling the card.
     */
    pose: 'full' | 'badge' | 'scene'
    /**
     * How far across the card (from the left) breaking out of the top begins,
     * for art with something besides her ears up there. Omit for the full width.
     */
    breakFrom?: string
  }
  foil: Foil
}

export interface AppEntry {
  id: string
  name: string
  tagline: string
  size: TileSize
  art: TileArt
  /** The app's own accent, for its glow, name shadow and badge. */
  accent: string
  /**
   * Three colours from its art. While the card is hovered or focused, the
   * room behind the board takes them on (features/ambient).
   */
  palette: [string, string, string]
  /** Its own effect in the room, drawn over the palette while its card is lit and as it launches. */
  effect?: RoomEffect
  /**
   * What deleting its data would lose, when it's more than unsaved work
   * (the storage and uninstall dialogs say it). Omit for the usual wording.
   */
  dataWarning?: string
  /** Card number, like a trading card set: "No. 01". */
  number: number
}

export const APPS: AppEntry[] = [
  {
    id: 'inkwell',
    name: 'Inkwell',
    tagline: 'A novel-writing companion',
    size: 'wide',
    accent: '#d23c58',
    // Lunaris's garnet, moonlight silver, and the violet of her suit's seams.
    palette: ['#d23c58', '#b8c7e0', '#7c4dff'],
    effect: 'ink',
    number: 1,
    art: {
      backdrop:
        'radial-gradient(70% 90% at 78% 20%, rgb(214 224 240 / 0.38), transparent 60%), radial-gradient(60% 80% at 15% 110%, rgb(210 60 88 / 0.55), transparent 65%), radial-gradient(2px 2px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 45% 18%, #fff, transparent), radial-gradient(1px 1px at 62% 40%, #fff, transparent), radial-gradient(1.5px 1.5px at 33% 55%, #fff, transparent), linear-gradient(165deg, #0b0d16, #151821 55%, #07080b)',
      figure: { src: '/tiles/inkwell/figure.png', pose: 'full' },
      foil: 'galaxy',
    },
  },
  {
    id: 'notepad-omega',
    name: 'Notepad Omega',
    tagline: 'The editor that does everything',
    size: 'wide',
    accent: '#22d3ee',
    // Omega's cyan and magenta, and the gold of the Ω.
    palette: ['#22d3ee', '#e879f9', '#f5b82e'],
    effect: 'hexShield',
    number: 2,
    art: {
      backdrop:
        'radial-gradient(80% 100% at 0% 0%, rgb(34 211 238 / 0.5), transparent 55%), radial-gradient(80% 100% at 100% 100%, rgb(232 121 249 / 0.5), transparent 55%), repeating-linear-gradient(90deg, rgb(255 255 255 / 0.04) 0 1px, transparent 1px 28px), repeating-linear-gradient(0deg, rgb(255 255 255 / 0.04) 0 1px, transparent 1px 28px), linear-gradient(135deg, #0c0e14, #12151e)',
      figure: { src: '/tiles/notepad-omega/figure.png', pose: 'badge' },
      foil: 'holo',
    },
  },
  {
    id: 'hestia',
    name: 'Hestia',
    tagline: 'Private chat at your own hearth',
    size: 'wide',
    accent: '#f59e0b',
    // Her EMBER pair, amber and orange, and the deep red at a fire's base.
    palette: ['#f59e0b', '#f97316', '#dc2626'],
    effect: 'hearth',
    // Deleting it loses more than unsaved work: it's what makes this PC one of your devices.
    dataWarning:
      "This includes this PC's keys for Hestia and its message history. Without them, this PC may need setting up again as one of your devices, and that history can't be read again.",
    number: 3,
    art: {
      // Her cabin on a snowy night, painted for the card.
      backdrop: "url('/tiles/hestia/room.svg') center bottom / cover no-repeat #140803",
      // The mantel is as tall as she is: only her side of the card breaks out.
      figure: { src: '/tiles/hestia/figure.webp', pose: 'scene', breakFrom: '56%' },
      foil: 'etched',
    },
  },
  {
    id: 'nocturne',
    name: 'Nocturne',
    tagline: 'A holographic music player',
    size: 'wide',
    accent: '#8fe6ff',
    // Its Hologram look: pale projector light, the blue of its room at dusk, and the orange spark.
    palette: ['#8fe6ff', '#2f7fb8', '#ff9a5c'],
    effect: 'hologram',
    dataWarning:
      "This includes Nocturne's library: your playlists, ratings and listening history. The music files themselves stay where they are.",
    number: 4,
    art: {
      // Its Hologram look's room at dusk, painted for the card.
      backdrop: "url('/tiles/nocturne/room.svg') center bottom / cover no-repeat #07141f",
      figure: { src: '/tiles/nocturne/figure.webp', pose: 'scene' },
      foil: 'projection',
    },
  },
]
