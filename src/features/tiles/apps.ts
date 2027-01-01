// The apps on the board. Hard-coded for now; this becomes the catalog
// (repo, release asset, install kind, signing key, tile art) later.
// Art lives in public/tiles/<id>/.

import type { RoomEffect } from '@/features/ambient/ambient'

export type TileSize = 'small' | 'medium' | 'wide' | 'large'

/**
 * The card's foil, the holographic layer over the backdrop.
 * holo: rainbow bands. hex: hexagon rims, magenta and gold. galaxy: scattered
 * glitter. stardust: silver and gold dust under a band of moonlight. etched:
 * fine diagonal lines, lit like firelight.
 * projection: a grid of light points and scan bands, in the app's own colour.
 */
export type Foil = 'holo' | 'hex' | 'galaxy' | 'stardust' | 'etched' | 'projection'

export interface TileArt {
  /** CSS background behind everything: gradients, or url(...) for a painted backdrop. */
  backdrop: string
  /** A cut-out (transparent PNG) that floats above the backdrop and tilts on its own layer. */
  figure?: {
    src: string
    /**
     * An easter egg: the same picture with a difference, cut to the same size.
     * Each time the card turns over, there's an even chance she's changed by
     * the time it turns back, and she stays that way until another turn (eggs.ts).
     */
    egg?: string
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
  /** Something that hangs in front of the figure, behind the text. */
  front?: 'teneluxScreens' | 'risingInk' | 'pondWithBoth' | 'pondRig' | 'pondGlass'
  /** Lights that twinkle on the backdrop, behind the figure. */
  lights?: 'fairyLights'
  foil: Foil
}

/** What a card needs to draw itself. */
export interface CardLook {
  id: string
  name: string
  /** What the card says, when the full name is too long for it. */
  cardName?: string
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
  /** Card number, like a trading card set: "No. 01". */
  number: number
}

export interface AppEntry extends CardLook {
  /** Not released yet: its card says so and does nothing. The backend doesn't know it. */
  soon?: boolean
  /** It has no updater of its own; the hub updates it (catalog.rs: Updates::Hub). */
  hubUpdates?: boolean
  /**
   * What deleting its data would lose, when it's more than unsaved work
   * (the storage and uninstall dialogs say it). Omit for the usual wording.
   */
  dataWarning?: string
}

/** One card that stands for several apps of one name. Clicking it deals theirs out (Family.tsx). */
export interface Family extends CardLook {
  apps: AppEntry[]
  /**
   * For two apps whose art is one place, seen from above and below a line: how
   * far down the card the line is. The card parts there as it opens, the first
   * app's from above it and the second's from below. Omit to deal them as a deck.
   */
  partAt?: number
  /** Still being made: only on the board in development. */
  draft?: boolean
}

export type BoardTile = AppEntry | Family
export const isFamily = (tile: BoardTile): tile is Family => 'apps' in tile

const TILES: BoardTile[] = [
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
      // Her blanket fort, painted for the card.
      backdrop: "url('/tiles/inkwell/room.svg') center bottom / cover no-repeat #170d24",
      // The egg: she's kicked her socks off, and they're on the bed.
      figure: { src: '/tiles/inkwell/figure.webp', egg: '/tiles/inkwell/figure-bare.webp', pose: 'scene' },
      lights: 'fairyLights',
      front: 'risingInk',
      foil: 'stardust',
    },
  },
  {
    id: 'tenelux',
    name: 'Tenelux',
    tagline: 'The editor that does everything',
    size: 'wide',
    accent: '#22d3ee',
    // Its screens' cyan and magenta, and the gold of the light on its wall.
    palette: ['#22d3ee', '#e879f9', '#f5b82e'],
    effect: 'hexShield',
    number: 2,
    art: {
      // Its room at 2 a.m., painted for the card.
      backdrop: "url('/tiles/tenelux/room.svg') center bottom / cover no-repeat #0b0812",
      figure: { src: '/tiles/tenelux/figure.webp', pose: 'scene' },
      front: 'teneluxScreens',
      foil: 'hex',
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
  {
    // Two apps under one name, and one pond (PondScene.tsx): Lunaris at its
    // edge, painted, and her pixel self under the surface.
    id: 'vis-anima-family',
    name: 'Vis Anima',
    tagline: 'Bring characters to life',
    size: 'wide',
    accent: '#8f8bff',
    // The pond at night, the wisp, and the lantern.
    palette: ['#6f6bff', '#5cc3e6', '#ff9a55'],
    effect: 'pond',
    number: 5,
    partAt: 0.56,
    art: {
      backdrop: "url('/tiles/vis-anima/room.svg') center bottom / cover no-repeat #0b0a26",
      figure: { src: '/tiles/vis-anima/figure.webp', pose: 'scene' },
      front: 'pondWithBoth',
      foil: 'stardust',
    },
    apps: [
      {
        id: 'vis-anima',
        name: 'Vis Anima',
        tagline: 'Rig a character, bring it to life',
        size: 'wide',
        accent: '#5cc3e6',
        palette: ['#5cc3e6', '#1c6484', '#a4ecff'],
        effect: 'threads',
        number: 5,
        hubUpdates: true,
        dataWarning: "This includes Vis Anima's copies of unsaved work. Models you've saved as files stay where they are.",
        art: {
          backdrop: "url('/tiles/vis-anima/room.svg') center bottom / cover no-repeat #0b0a26",
          figure: { src: '/tiles/vis-anima/figure.webp', pose: 'scene' },
          front: 'pondRig',
          foil: 'stardust',
        },
      },
      {
        id: 'vis-anima-animation-studio',
        name: 'Vis Anima Animation Studio',
        cardName: 'Animation Studio',
        tagline: 'Paint and animate sprites',
        size: 'wide',
        accent: '#ff9a55',
        palette: ['#ff9a55', '#5cc3e6', '#c41f35'],
        effect: 'afterimage',
        number: 6,
        hubUpdates: true,
        dataWarning: "Your characters, finished paintings and animations stay where they are. But this includes the list of paintings still being made, and without it any you've paid for won't arrive.",
        art: {
          backdrop: "url('/tiles/vis-anima-animation-studio/room.svg') center bottom / cover no-repeat #0b1038",
          front: 'pondGlass',
          foil: 'stardust',
        },
      },
    ],
  },
]

/** The cards on the board. */
export const BOARD: BoardTile[] = TILES.filter((tile) => import.meta.env.DEV || !isFamily(tile) || !tile.draft)
/** Every app, wherever its card is. */
export const APPS: AppEntry[] = BOARD.flatMap((tile) => (isFamily(tile) ? tile.apps : [tile]))
