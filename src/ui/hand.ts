import { random } from '../random'

/**
 * English secretary hand, as Shakespeare and the clerks of his time wrote it. Every letter is the path of the pen,
 * in the order in which its strokes were made: the shaft of an f before its head, the upright of a c before
 * its top, the lower curve of an e before the upper one, the bowl of a d before the stem that leans back over it.
 *
 * Units: 1 is the height of an x and the line is at 0, with y upwards. A third value of 1 marks a sharp turn.
 */
type Point = readonly [x: number, y: number, corner?: 1]
type Path = readonly Point[]
interface Letter {
  width: number
  strokes: readonly Path[]
  /** The pen arrives from the letter before, or goes on to the next one, without leaving the paper. */
  from?: true
  to?: true
  /** The stroke, counted from 0, on which the quill is leant with all its breadth. */
  heavy?: number
  /** Room that it needs on its left. */
  clear?: number
  /** Dots, set when the word is finished. */
  late?: Path
}

const DOT: Path = [[0.36, 1.5], [0.42, 1.42], [0.46, 1.4]], DASH: Path = [[0.3, 1.42], [0.42, 1.54], [0.56, 1.5]], TICK: Path = [[0.5, 1.66], [0.44, 1.5], [0.36, 1.4]]

/** Several ways of making each letter, all of them in use at the time. The same one is never taken twice running. */
const LETTERS: Record<string, readonly Letter[]> = {
  a: [
    { width: 0.96, from: true, to: true, strokes: [[[0, 0.62], [0.34, 0.98], [0.66, 0.96, 1], [0.36, 0.95], [0.1, 0.56], [0.1, 0.14], [0.28, 0.02], [0.5, 0.34], [0.67, 0.98, 1], [0.61, 0.3], [0.71, 0.03], [0.98, 0.34]]] },
    // Rounder, and closed by a small loop at the top.
    { width: 1, from: true, to: true, strokes: [[[0, 0.5], [0.3, 0.86], [0.62, 0.86, 1], [0.38, 1.02], [0.08, 0.7], [0.06, 0.2], [0.3, -0.02], [0.58, 0.3], [0.7, 0.84], [0.6, 1.04], [0.54, 0.86], [0.64, 0.2], [0.78, 0.02], [1.02, 0.4]]] },
    // Pointed, made in two strokes: the bowl, and then the limb that shuts it.
    { width: 0.94, to: true, strokes: [[[0.6, 0.9], [0.3, 0.84], [0.04, 0.4], [0.12, 0.03], [0.34, 0.12], [0.58, 0.62]], [[0.7, 1.12], [0.58, 0.5], [0.62, 0.06], [0.76, 0.04], [0.98, 0.3]]] }
  ],
  // At the start of a word, with the spur to the left that gives away the hand of Sir Thomas More.
  'a^': [
    { width: 0.94, to: true, strokes: [[[0.66, 1.02], [0.36, 0.88], [-0.2, 0.52, 1], [0.1, 0.5], [0.06, 0.14], [0.26, 0.02], [0.5, 0.36], [0.68, 1, 1], [0.62, 0.3], [0.72, 0.03], [0.98, 0.34]]] },
    { width: 0.98, to: true, strokes: [[[0.7, 0.98], [0.3, 1.04], [-0.34, 0.74, 1], [0.06, 0.6], [0.04, 0.16], [0.28, 0], [0.54, 0.4], [0.7, 1.02, 1], [0.62, 0.24], [0.76, 0.02], [1, 0.38]]] }
  ],
  // At the end, its limb is let go upwards or under the line.
  a$: [
    { width: 1, from: true, strokes: [[[0, 0.62], [0.34, 0.98], [0.66, 0.96, 1], [0.36, 0.95], [0.1, 0.56], [0.1, 0.14], [0.28, 0.02], [0.5, 0.34], [0.67, 0.98, 1], [0.61, 0.26], [0.76, 0], [1.1, 0.3], [1.44, 0.92], [1.62, 0.98]]] },
    { width: 0.98, from: true, strokes: [[[0, 0.5], [0.3, 0.9], [0.62, 0.9, 1], [0.34, 1], [0.08, 0.6], [0.1, 0.1], [0.3, 0], [0.54, 0.36], [0.7, 1, 1], [0.66, 0.2], [0.86, -0.1], [1.2, 0.02]]] }
  ],
  b: [
    { width: 0.82, from: true, strokes: [[[0.08, 0.7], [0.42, 1.7], [0.44, 2.2], [0.24, 2.22], [0.1, 1.5], [0.06, 0.4], [0.26, 0.02], [0.58, 0.24], [0.6, 0.76], [0.36, 0.94], [0.2, 0.72]]] }
  ],
  c: [
    { width: 0.66, to: true, strokes: [[[0.2, 0.98], [0.08, 0.6], [0.14, 0.1], [0.34, 0], [0.58, 0.2]], [[0.14, 0.86], [0.38, 1], [0.7, 0.92]]] },
    { width: 0.7, to: true, strokes: [[[0.24, 0.92], [0.06, 0.48], [0.2, 0.01], [0.44, 0.02], [0.66, 0.28]], [[0.08, 0.98], [0.3, 0.9], [0.56, 1.06], [0.78, 0.98]]] }
  ],
  'c^': [
    { width: 0.92, strokes: [[[0.8, 1.1], [0.62, 1.34], [0.24, 1.08], [0.02, 0.5], [0.2, 0.02], [0.52, -0.02], [0.9, 0.3]]] },
    { width: 0.86, strokes: [[[0.74, 0.98], [0.62, 1.22], [0.32, 1.16], [0.04, 0.7], [0.08, 0.14], [0.38, -0.04], [0.82, 0.24]]] }
  ],
  // Where a small c would do, Hand D is fond of a great one. Here it only opens a line.
  'c^^': [
    { width: 1.12, strokes: [[[0.98, 1.36], [0.86, 1.72], [0.46, 1.62], [0.06, 0.96], [0.1, 0.22], [0.48, -0.04], [0.92, 0.18], [1.14, 0.44]], [[0.54, 1.5], [0.42, 0.98], [0.5, 0.52], [0.66, 0.46]]] }
  ],
  d: [
    { width: 0.9, strokes: [[[0.56, 0.9], [0.28, 0.94], [0.06, 0.5], [0.16, 0.05], [0.46, 0.08], [0.7, 0.6], [0.6, 1.3], [0.22, 1.86], [-0.1, 1.84], [0, 1.54], [0.44, 1.36], [0.92, 1.42]]] },
    { width: 0.86, strokes: [[[0.56, 0.9], [0.28, 0.94], [0.06, 0.5], [0.16, 0.05], [0.46, 0.08], [0.72, 0.56], [0.62, 1.14], [0.16, 1.74], [-0.34, 2.14], [-0.5, 2.1]]] },
    { width: 0.9, strokes: [[[0.5, 0.94], [0.2, 0.84], [0.04, 0.36], [0.2, 0], [0.52, 0.14], [0.72, 0.7], [0.62, 1.5], [0.4, 2.06], [0.18, 2.1], [0.24, 1.7], [0.6, 1.24], [0.9, 1.1]]] }
  ],
  // The great looped d of the lawyers: a flat eye laid to the left, closed by a stroke with the whole nib.
  'd^': [
    { width: 0.92, clear: 0.45, heavy: 0, strokes: [[[0.76, 1.62], [0.1, 2.04], [-0.72, 1.94], [-0.98, 1.72], [-0.6, 1.6], [0.16, 1.36], [0.66, 0.92], [0.72, 0.4], [0.42, 0], [0.12, 0.12], [0.06, 0.56], [0.34, 0.94]]] },
    // And the one that falls like an axe.
    { width: 0.88, heavy: 0, strokes: [[[-0.62, 2.16], [-0.1, 1.68], [0.5, 1.12], [0.7, 0.6], [0.5, 0.06], [0.18, 0.04], [0.06, 0.46], [0.3, 0.92], [0.56, 0.9]]] }
  ],
  e: [
    { width: 0.7, to: true, strokes: [[[0.24, 0.9], [0.07, 0.5], [0.14, 0.08], [0.32, 0.02], [0.5, 0.14]], [[0.2, 0.82], [0.4, 1.06], [0.56, 0.94], [0.44, 0.66], [0.14, 0.54, 1], [0.46, 0.56], [0.78, 0.66]]] },
    // In one go, turned the other way round, its loop thrown back over it.
    { width: 0.74, from: true, to: true, strokes: [[[0, 0.36], [0.3, 0.5], [0.52, 0.8], [0.42, 1.04], [0.18, 0.92], [0.06, 0.46], [0.18, 0.04], [0.42, 0.04], [0.74, 0.38]]] },
    { width: 0.72, to: true, strokes: [[[0.18, 0.78], [0.04, 0.36], [0.18, 0], [0.42, 0.06], [0.54, 0.24]], [[0.14, 0.66], [0.3, 1.02], [0.54, 1.12], [0.62, 0.9], [0.36, 0.62], [0.2, 0.6, 1], [0.5, 0.52], [0.8, 0.74]]] }
  ],
  // At the end of a word it leaves with a flourish.
  e$: [
    { width: 0.8, strokes: [[[0.24, 0.9], [0.07, 0.5], [0.14, 0.08], [0.32, 0.02], [0.5, 0.14]], [[0.2, 0.82], [0.4, 1.06], [0.56, 0.94], [0.44, 0.66], [0.14, 0.54, 1], [0.56, 0.58], [0.88, 0.76], [1.16, 0.8]]] },
    { width: 0.78, strokes: [[[0.2, 0.86], [0.05, 0.44], [0.16, 0.03], [0.42, 0.02], [0.62, 0.24]], [[0.16, 0.74], [0.36, 1.1], [0.6, 1.02], [0.46, 0.7], [0.2, 0.56, 1], [0.6, 0.5], [1, 0.52], [1.24, 0.72], [1.12, 0.86]]] },
    { width: 0.72, from: true, strokes: [[[0, 0.36], [0.32, 0.54], [0.54, 0.86], [0.4, 1.06], [0.16, 0.88], [0.06, 0.4], [0.24, 0], [0.62, 0.12], [1, 0.5]]] }
  ],
  f: [
    { width: 0.56, to: true, heavy: 0, strokes: [[[0.32, 1.7], [0.2, 0.8], [0.02, -0.3], [-0.2, -1.2]], [[0.31, 1.6], [0.5, 2.12], [0.74, 2.2], [0.9, 1.98]], [[-0.08, 0.92], [0.3, 0.98], [0.64, 0.94]]] },
    { width: 0.58, to: true, heavy: 0, strokes: [[[0.34, 1.6], [0.2, 0.7], [0, -0.5], [-0.3, -1.3]], [[0.32, 1.5], [0.6, 2.24], [1.04, 2.36], [1.16, 1.96], [0.84, 1.74]], [[-0.2, 0.86], [0.2, 1], [0.68, 0.9]]] }
  ],
  g: [
    { width: 0.88, to: true, strokes: [[[0.14, 0.94], [0.06, 0.5], [0.16, 0.12], [0.4, 0.2], [0.62, 0.92, 1], [0.6, 0.1], [0.42, -0.66], [0.02, -1.02], [-0.36, -0.86], [-0.22, -0.56], [0.1, -0.44]], [[0, 0.94], [0.4, 1], [0.92, 0.95]]] },
    { width: 0.9, to: true, strokes: [[[0.18, 0.96], [0.04, 0.6], [0.12, 0.16], [0.38, 0.14], [0.64, 0.94, 1], [0.64, 0], [0.36, -0.9], [-0.3, -1.3], [-0.92, -1.06], [-0.8, -0.66], [-0.2, -0.5]], [[-0.04, 0.9], [0.36, 1.02], [0.94, 0.98]]] },
    { width: 0.88, to: true, strokes: [[[0.12, 0.92], [0.06, 0.42], [0.2, 0.06], [0.44, 0.3], [0.62, 0.9, 1], [0.58, 0], [0.5, -0.8], [0.2, -1.2], [-0.1, -1.06]], [[0.02, 0.98], [0.44, 0.94], [0.92, 1.02]]] }
  ],
  // The clerks shrank its arch to a bend and swung the limb below the line, and it was hard to read: here the arch is kept.
  h: [
    { width: 0.98, from: true, to: true, strokes: [[[0.06, 0.8], [0.42, 1.6], [0.44, 2.04], [0.26, 2.06], [0.14, 1.4], [0.08, 0.03, 1], [0.22, 0.62], [0.48, 1], [0.62, 0.72], [0.56, 0.2], [0.7, 0.01], [1.02, 0.36]]] },
    { width: 0.94, from: true, to: true, strokes: [[[0.1, 0.92], [0.46, 1.72], [0.4, 2.12], [0.2, 1.9], [0.12, 1.2], [0.06, 0.02, 1], [0.26, 0.66], [0.5, 0.92], [0.6, 0.6], [0.54, 0.16], [0.66, 0], [0.98, 0.3]]] },
    { width: 0.98, from: true, to: true, strokes: [[[0.04, 0.74], [0.36, 1.5], [0.5, 2], [0.34, 2.16], [0.18, 1.6], [0.1, 0.05, 1], [0.2, 0.56], [0.44, 1.02], [0.64, 0.8], [0.6, 0.24], [0.72, 0.03], [1.04, 0.4]]] }
  ],
  // At the end of a word the limb does swing below the line.
  h$: [
    { width: 0.9, from: true, strokes: [[[0.06, 0.8], [0.42, 1.6], [0.44, 2.04], [0.26, 2.06], [0.14, 1.4], [0.08, 0.03, 1], [0.22, 0.62], [0.48, 1], [0.66, 0.66], [0.6, 0], [0.34, -0.5], [-0.02, -0.72], [-0.24, -0.56]]] }
  ],
  i: [
    { width: 0.42, from: true, to: true, strokes: [[[0, 0.72], [0.17, 1, 1], [0.11, 0.24], [0.24, 0.02], [0.5, 0.36]]], late: DOT },
    { width: 0.46, from: true, to: true, strokes: [[[0, 0.6], [0.2, 0.98, 1], [0.08, 0.4], [0.14, 0.03], [0.32, 0.06], [0.54, 0.44]]], late: DASH },
    { width: 0.4, from: true, to: true, strokes: [[[0.02, 0.76], [0.16, 1.06, 1], [0.14, 0.2], [0.28, 0], [0.48, 0.28]]], late: TICK }
  ],
  j: [
    { width: 0.44, from: true, strokes: [[[0, 0.72], [0.2, 1, 1], [0.2, 0.1], [0.04, -0.62], [-0.34, -1.04], [-0.62, -0.88]]], late: DOT }
  ],
  // The loop of an l, and against it a small bowl and a leg.
  k: [
    { width: 0.88, to: true, strokes: [[[0.06, 0.8], [0.4, 1.6], [0.46, 2.12], [0.28, 2.18], [0.14, 1.6], [0.08, 0.6], [0.04, -0.02]], [[0.1, 0.56], [0.36, 1], [0.6, 0.92], [0.48, 0.62], [0.18, 0.5, 1], [0.42, 0.34], [0.62, 0.02], [0.94, 0.32]]] }
  ],
  l: [
    { width: 0.46, from: true, to: true, strokes: [[[0, 0.5], [0.34, 1.4], [0.46, 2.1], [0.3, 2.28], [0.16, 1.8], [0.08, 0.5], [0.22, 0.02], [0.52, 0.36]]] }
  ],
  m: [
    { width: 1.36, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.04, 1], [0.24, 0.6], [0.56, 1, 1], [0.5, 0.04, 1], [0.66, 0.6], [0.98, 1, 1], [0.94, 0.24], [1.08, 0.02], [1.4, 0.36]]] },
    // With its first arches rounded instead of pointed.
    { width: 1.42, from: true, to: true, strokes: [[[0, 0.62], [0.16, 0.96, 1], [0.1, 0.02, 1], [0.2, 0.66], [0.42, 1], [0.54, 0.76], [0.5, 0, 1], [0.62, 0.62], [0.88, 1.02], [1, 0.7], [0.96, 0.2], [1.12, 0.02], [1.46, 0.42]]] },
    { width: 1.3, from: true, to: true, strokes: [[[0, 0.76], [0.14, 1.04, 1], [0.06, 0.08, 1], [0.26, 0.62], [0.5, 0.94, 1], [0.46, 0.06, 1], [0.64, 0.56], [0.94, 0.96, 1], [0.88, 0.2], [1, 0], [1.34, 0.3]]] }
  ],
  n: [
    { width: 0.94, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.04, 1], [0.24, 0.6], [0.56, 1, 1], [0.52, 0.24], [0.66, 0.02], [0.98, 0.36]]] },
    { width: 0.98, from: true, to: true, strokes: [[[0, 0.6], [0.16, 0.96, 1], [0.1, 0.02, 1], [0.22, 0.64], [0.44, 1.02], [0.58, 0.74], [0.54, 0.18], [0.7, 0.02], [1.02, 0.42]]] },
    { width: 0.9, from: true, to: true, strokes: [[[0.02, 0.78], [0.14, 1.04, 1], [0.04, 0.06, 1], [0.28, 0.66], [0.54, 0.94, 1], [0.46, 0.3], [0.58, 0], [0.92, 0.28]]] }
  ],
  // At the end of a word, its last limb turns under the line.
  n$: [
    { width: 0.9, from: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.04, 1], [0.24, 0.6], [0.56, 1, 1], [0.6, 0.3], [0.44, -0.34], [0.12, -0.56]]] },
    { width: 0.94, from: true, strokes: [[[0, 0.64], [0.16, 0.98, 1], [0.1, 0.02, 1], [0.22, 0.64], [0.46, 1.02], [0.6, 0.66], [0.62, 0], [0.4, -0.66], [0, -0.92], [-0.24, -0.76]]] }
  ],
  o: [
    { width: 0.72, strokes: [[[0.38, 1], [0.1, 0.72], [0.08, 0.22], [0.28, 0.02], [0.54, 0.3], [0.56, 0.8], [0.36, 1.02], [0.28, 0.9]]] },
    // In two halves, left and right.
    { width: 0.74, strokes: [[[0.32, 0.96], [0.08, 0.6], [0.1, 0.12], [0.32, 0.02]], [[0.26, 0.94], [0.5, 0.92], [0.62, 0.52], [0.5, 0.1], [0.28, 0]]] },
    { width: 0.76, strokes: [[[0.44, 0.94], [0.18, 0.92], [0.04, 0.44], [0.2, 0], [0.48, 0.12], [0.6, 0.6], [0.44, 0.98], [0.36, 0.84], [0.56, 0.78], [0.8, 0.92]]] }
  ],
  p: [
    { width: 0.86, from: true, strokes: [[[-0.06, 0.7], [0.14, 1.04, 1], [0.08, 0.2], [-0.08, -0.6], [-0.22, -1.1]], [[0.1, 0.62], [0.36, 1.02], [0.64, 0.84], [0.62, 0.3], [0.36, 0.02], [0.08, 0.16]]] },
    // Its foot comes back up in a loop and makes the bowl without a lift.
    { width: 0.9, from: true, strokes: [[[-0.08, 0.62], [0.12, 1, 1], [0.06, 0.1], [-0.12, -0.8], [-0.36, -1.24], [-0.46, -1.02], [-0.12, -0.3], [0.16, 0.6], [0.44, 1.02], [0.68, 0.76], [0.6, 0.24], [0.34, 0], [0.12, 0.14]]] }
  ],
  // A long hair flies in from the left before it.
  'p^': [
    { width: 0.88, strokes: [[[-0.66, 0.52], [-0.3, 0.82], [0.14, 1.06, 1], [0.06, 0.1], [-0.14, -0.8], [-0.36, -1.34]], [[0.1, 0.62], [0.38, 1.04], [0.66, 0.84], [0.62, 0.28], [0.34, 0], [0.04, 0.18]]] }
  ],
  r: [
    { width: 0.68, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.1, 0.03, 1], [0.24, 0.62], [0.46, 1], [0.72, 0.9]]] },
    // With a foot, and its ear apart.
    { width: 0.72, to: true, strokes: [[[0.06, 0.86], [0.2, 0.98, 1], [0.12, 0.4], [0.1, 0.03], [0.26, 0.06]], [[0.16, 0.66], [0.36, 0.98], [0.56, 1.02], [0.78, 0.86]]] },
    { width: 0.7, from: true, to: true, strokes: [[[0, 0.62], [0.12, 0.94, 1], [0.12, 0, 1], [0.2, 0.7], [0.36, 1.04], [0.54, 0.86], [0.76, 1.02]]] }
  ],
  r$: [
    { width: 0.76, from: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.1, 0.03, 1], [0.24, 0.62], [0.46, 1.02], [0.72, 0.84], [1.06, 1.06], [1.4, 1.5], [1.32, 1.66]]] }
  ],
  // Of the small s, open and with both its bends well turned. The long one, as tall as an f, was hard to read.
  s: [
    { width: 0.72, strokes: [[[0.66, 0.9], [0.46, 1.16], [0.14, 1.02], [0.14, 0.72], [0.44, 0.48], [0.54, 0.18], [0.28, -0.04], [-0.06, 0.12]]] },
    // Its head flies a little, and its tail curls.
    { width: 0.74, strokes: [[[0.84, 1.04], [0.58, 1.24], [0.2, 1.1], [0.12, 0.78], [0.42, 0.52], [0.52, 0.18], [0.22, -0.06], [-0.1, 0.08], [0, 0.26]]] },
    { width: 0.7, strokes: [[[0.58, 0.84], [0.5, 1.1], [0.22, 1.12], [0.08, 0.84], [0.3, 0.58], [0.54, 0.32], [0.4, 0], [0.06, -0.02], [-0.08, 0.2]]] }
  ],
  // The one that opens a word is its sister, a little larger.
  's^': [
    { width: 0.76, strokes: [[[0.82, 1.14], [0.58, 1.44], [0.18, 1.28], [0.14, 0.88], [0.5, 0.58], [0.62, 0.2], [0.3, -0.08], [-0.1, 0.1]]] },
    { width: 0.78, strokes: [[[1, 1.3], [0.7, 1.5], [0.26, 1.36], [0.12, 0.96], [0.48, 0.62], [0.62, 0.22], [0.26, -0.1], [-0.16, 0.06], [-0.04, 0.3]]] },
    { width: 0.74, strokes: [[[0.7, 1.04], [0.62, 1.36], [0.28, 1.4], [0.1, 1.04], [0.36, 0.72], [0.64, 0.4], [0.46, 0], [0.04, -0.06], [-0.14, 0.22]]] }
  ],
  // The small s that ends words, closed below and with its head flying off.
  s$: [
    { width: 0.74, strokes: [[[0.3, 0.74], [0.08, 0.5], [0.1, 0.12], [0.34, 0], [0.56, 0.24], [0.46, 0.6], [0.22, 0.86], [0.34, 1.2], [0.7, 1.34], [0.94, 1.24]]] },
    { width: 0.76, strokes: [[[0.36, 0.66], [0.12, 0.6], [0.06, 0.2], [0.28, -0.02], [0.54, 0.16], [0.52, 0.56], [0.24, 0.94], [0.38, 1.38], [0.86, 1.5], [1.16, 1.24], [1.02, 1.04]]] },
    { width: 0.72, strokes: [[[0.24, 0.8], [0.04, 0.44], [0.14, 0.04], [0.4, 0.02], [0.58, 0.34], [0.4, 0.7], [0.26, 0.98], [0.5, 1.2], [0.8, 1.12]]] }
  ],
  t: [
    { width: 0.58, to: true, strokes: [[[0.26, 1.56], [0.16, 0.9], [0.12, 0.2], [0.28, 0.02], [0.46, 0.14]], [[-0.1, 0.94], [0.24, 1], [0.62, 0.94]]] },
    { width: 0.62, to: true, strokes: [[[0.2, 1.4], [0.12, 0.8], [0.1, 0.16], [0.3, 0], [0.54, 0.24]], [[-0.18, 0.86], [0.2, 1.02], [0.66, 1]]] },
    { width: 0.6, to: true, strokes: [[[0.34, 1.78], [0.18, 1.1], [0.08, 0.36], [0.18, 0.01], [0.42, 0.04]], [[-0.24, 1.02], [0.1, 0.9], [0.4, 1.04], [0.66, 0.92]]] }
  ],
  u: [
    { width: 0.98, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.3], [0.2, 0.03], [0.42, 0.34], [0.6, 1, 1], [0.54, 0.24], [0.68, 0.02], [1, 0.36]]] },
    { width: 1.02, from: true, to: true, strokes: [[[0, 0.62], [0.2, 0.98, 1], [0.06, 0.4], [0.16, 0], [0.4, 0.2], [0.62, 0.94, 1], [0.6, 0.2], [0.76, 0.04], [1.06, 0.44]]] },
    { width: 0.94, from: true, to: true, strokes: [[[0.02, 0.76], [0.14, 1.04, 1], [0.12, 0.22], [0.26, 0.02], [0.46, 0.42], [0.58, 1.06, 1], [0.5, 0.3], [0.62, 0], [0.96, 0.3]]] }
  ],
  v: [
    { width: 0.78, from: true, strokes: [[[0, 0.74], [0.16, 1.04, 1], [0.12, 0.4], [0.22, 0.02], [0.52, 0.2], [0.64, 0.7], [0.46, 1.02], [0.3, 0.84]]] }
  ],
  w: [
    { width: 1.24, from: true, strokes: [[[0, 0.72], [0.16, 1.04, 1], [0.1, 0.34], [0.24, 0.02], [0.46, 0.3], [0.6, 0.96, 1], [0.56, 0.3], [0.7, 0.02], [0.98, 0.24], [1.08, 0.74], [0.92, 1.04], [0.78, 0.86]]] },
    { width: 1.2, from: true, strokes: [[[0, 0.64], [0.14, 0.98, 1], [0.08, 0.26], [0.26, 0], [0.48, 0.4], [0.58, 1, 1], [0.54, 0.22], [0.74, 0], [1, 0.36], [1.04, 0.92], [1.3, 0.86]]] }
  ],
  // At the start of a word, its first limb comes from higher up.
  'w^': [
    { width: 1.24, strokes: [[[-0.24, 1.02], [0.04, 1.42], [0.18, 1.16], [0.1, 0.36], [0.26, 0.01], [0.48, 0.32], [0.62, 1, 1], [0.56, 0.3], [0.72, 0.02], [1, 0.26], [1.1, 0.78], [0.92, 1.08], [0.78, 0.88]]] },
    { width: 1.22, strokes: [[[-0.1, 1.5], [0.16, 1.3], [0.1, 0.4], [0.24, 0], [0.48, 0.36], [0.6, 1.02, 1], [0.56, 0.26], [0.74, 0], [1.02, 0.34], [1.06, 0.9], [0.86, 1.02]]] }
  ],
  x: [
    { width: 0.8, strokes: [[[0, 0.82], [0.2, 1], [0.36, 0.6], [0.5, 0.08], [0.68, 0.06], [0.8, 0.24]], [[0.74, 1], [0.44, 0.6], [0.02, -0.1], [-0.3, -0.62]]] }
  ],
  y: [
    { width: 0.86, strokes: [[[-0.5, 0.5], [-0.2, 0.96], [0.12, 1.02], [0.16, 0.44], [0.3, 0.22], [0.5, 0.46], [0.68, 1.06, 1], [0.62, 0.1], [0.26, -0.86], [-0.5, -1.5], [-1.2, -1.34], [-1.1, -0.86], [-0.3, -0.56], [0.6, -0.5]]] }
  ],
  z: [
    { width: 0.7, strokes: [[[0.04, 0.92], [0.3, 1.04], [0.56, 0.94, 1], [0.2, 0.44, 1], [0.48, 0.42], [0.56, 0.02], [0.3, -0.5], [-0.14, -0.72], [-0.34, -0.52]]] }
  ],
  // Great letters that open the lines. The A has a hat, and a bar that comes back from its foot.
  A: [
    { width: 1.3, to: true, heavy: 1, strokes: [[[0.84, 1.8], [0.62, 1.2], [0.32, 0.36], [0.02, -0.06], [-0.3, 0.02], [-0.28, 0.3]], [[0.3, 1.74], [0.56, 2.02], [0.86, 1.84], [0.92, 1.1], [0.98, 0.26], [1.12, 0], [1.38, 0.3]], [[0.14, 0.58], [0.5, 0.74], [1.12, 0.66]]] },
    { width: 1.32, to: true, heavy: 1, strokes: [[[0.8, 1.86], [0.56, 1.1], [0.26, 0.24], [-0.06, -0.12], [-0.42, 0.06]], [[0.2, 1.9], [0.5, 1.94], [0.82, 1.9, 1], [0.9, 1.1], [0.98, 0.24], [1.14, 0], [1.4, 0.34]], [[0.08, 0.66], [0.46, 0.62], [1.14, 0.76]]] }
  ],
  W: [
    { width: 1.92, heavy: 0, strokes: [[[-0.3, 1.3], [-0.08, 1.78], [0.22, 1.8], [0.3, 1.2], [0.3, 0.4], [0.46, 0], [0.78, 0.44], [1.02, 1.62, 1], [1, 0.56], [1.14, 0], [1.5, 0.34], [1.78, 1.2], [1.7, 1.86], [1.42, 1.8], [1.48, 1.44]]] }
  ],
  // Two shafts that curl at the foot, and a bar that waves between them.
  H: [
    { width: 1.5, heavy: 0, strokes: [[[-0.34, 1.36], [-0.2, 1.8], [0.14, 1.96], [0.3, 1.66], [0.28, 0.9], [0.2, 0.2], [-0.04, -0.12], [-0.36, 0], [-0.34, 0.28]], [[1.34, 1.92], [1.08, 1.98], [1, 1.5], [0.98, 0.7], [1, 0.16], [1.16, -0.02], [1.44, 0.26]], [[0.02, 0.92], [0.32, 1.12], [0.72, 0.96], [1.2, 1.1]]] }
  ],
  // The curve of the capital wraps itself in its own tail.
  S: [
    { width: 1.5, strokes: [[[1.24, 1.6], [1.2, 2.04], [0.78, 2.14], [0.46, 1.76], [0.64, 1.32], [1.06, 0.92], [1.08, 0.32], [0.64, -0.08], [-0.02, 0.08], [-0.46, 0.8], [-0.24, 1.8], [0.5, 2.54], [1.5, 2.66], [2.2, 2.3], [2.16, 1.96]]] }
  ],
  ',': [
    { width: 0.3, strokes: [[[0.1, 0.1], [0.16, 0.02], [0.1, -0.2], [-0.06, -0.42]]] },
    { width: 0.3, strokes: [[[0.06, 0.12], [0.18, 0.06], [0.14, -0.3], [-0.2, -0.72]]] }
  ],
  '-': [{ width: 0.68, strokes: [[[0.04, 0.5], [0.28, 0.6], [0.58, 0.52]]] }],
  '…': [{ width: 1.5, strokes: [[[0.08, 0.1], [0.14, 0.04], [0.17, 0.03]], [[0.6, 0.12], [0.66, 0.06], [0.69, 0.04]], [[1.14, 0.09], [1.2, 0.03], [1.22, 0.02]]] }],
  '.': [{ width: 0.3, strokes: [[[0.08, 0.1], [0.14, 0.04], [0.17, 0.03]]] }]
}

/** Strokes with which the pen flies in at the start of some words, from below or round from the left. */
const APPROACHES: Record<string, readonly Path[]> = {
  m: [[[-1.02, -1.16], [-0.84, -0.5], [-0.44, 0.3]]],
  v: [[[-1.02, -1.16], [-0.84, -0.5], [-0.44, 0.3]]],
  // Only at the head of a line, where there is room.
  'm^': [[[-1.9, -1.1], [-1.86, -1.44], [-1.44, -1.2], [-0.98, -0.3], [-0.42, 0.4]]],
  'l^': [[[-1, 0.86], [-1.06, 0.44], [-0.72, 0.18], [-0.3, 0.24]]]
}
/** The great curve that closes the text: it comes round the last word and runs back under it. */
const CLOSING: Path = [[0.9, 2.1], [1.5, 1.5], [1.66, 0.5], [1.16, -0.6], [-0.2, -1.42], [-2.6, -1.72], [-5.2, -1.5], [-6.4, -1.06], [-6.1, -0.84]]

/** The places where a letter may have a form of its own: `^^` opens the line, `^` the word, and `$` ends it. */
const places = (word: string, i: number, w: number) => [i + w === 0 ? '^^' : '', i === 0 ? '^' : '', /[a-zA-Z]/.test(word[i + 1] ?? '') ? '' : '$'].filter(Boolean)

/** One movement of the pen on the paper: points a small distance apart, and how wide the ink is at each. */
export interface Stroke { x: number[]; y: number[]; width: number[]; length: number }
export interface Row { strokes: Stroke[]; width: number }

/** Pairs that would be taken for another letter if they stood as close as the rest. */
const APART: Record<string, number> = { cl: 0.2, ch: 0.12, wi: 0.14, 's…': 0.3 }

/** The letter that opens the text is so much taller than the rest, and written with so much more ink. */
const GREAT = 1.6, FULL = 1.85

/** `WIDE`: how much broader than drawn the letters are made. `TIGHT`: how much of its natural room each of them takes. */
const SLANT = 0.2, SPACE = 0.9, WIDE = 1.05, TIGHT = 1.05, FINE = 0.03
/** The quill is cut broad and held askew: up to the right it draws hairlines, and down to the right its whole width. */
const NIB = Math.PI * 0.24, THIN = 0.048, BROAD = 0.196

function draw(points: readonly Point[], weight = 1, blot = random(1), ink = 1): Stroke {
  const stroke: Stroke = { x: [], y: [], width: [], length: 0 }, { x, y, width } = stroke
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i], c = points[i + 1]
    // At a corner the curve forgets where it came from.
    const a = i === 0 || b[2] ? b : points[i - 1], d = i + 2 >= points.length || c[2] ? c : points[i + 2]
    const steps = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / FINE))
    for (let s = i ? 1 : 0; s <= steps; s++) {
      const t = s / steps, at = (k: 0 | 1) => {
        const m = (c[k] - a[k]) * 0.5, n = (d[k] - b[k]) * 0.5, u = c[k] - b[k]
        return b[k] + t * (m + t * (3 * u - 2 * m - n + t * (m + n - 2 * u)))
      }
      x.push(at(0)); y.push(at(1))
    }
  }
  const raw = x.map((_, i) => {
    const p = Math.max(0, i - 1), q = Math.min(x.length - 1, i + 1), dx = x[q] - x[p], dy = y[q] - y[p], long = Math.hypot(dx, dy) || 1
    const across = Math.abs(Math.sin(Math.atan2(dy, dx) - NIB)), press = 0.85 + 0.3 * Math.max(0, -dy / long)
    return (THIN + (BROAD - THIN) * across ** 1.3 * weight) * press
  })
  // Where the pen stops to turn, the ink gathers; and now and then the quill lets go of more than it should.
  const pools = raw.map((_, i) => {
    const p = Math.max(0, i - 4), q = Math.min(x.length - 1, i + 4), before = Math.atan2(y[i] - y[p], x[i] - x[p]), after = Math.atan2(y[q] - y[i], x[q] - x[i])
    return i === p || i === q ? 0 : Math.min(1, Math.abs(Math.atan2(Math.sin(after - before), Math.cos(after - before))) / 2.4) ** 1.5
  })
  const spills = Array.from({ length: Math.floor(blot.next() * 2.2) }, () => ({ at: blot.next() * x.length, wide: blot.range(1.2, 4), much: blot.range(0.3, 1.1) }))
  let gone = 0
  for (let i = 1; i < x.length; i++) stroke.length += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])
  for (let i = 0; i < x.length; i++) {
    if (i) gone += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])
    let sum = 0, count = 0
    for (let k = Math.max(0, i - 3); k <= Math.min(x.length - 1, i + 3); k++, count++) sum += raw[k] * (1 + 0.8 * pools[k]) + 0.21 * spills.reduce((all, s) => all + s.much * Math.exp(-(((k - s.at) / s.wide) ** 2)), 0)
    // It lands with a touch of ink, and leaves as a hair.
    const left = stroke.length - gone, end = stroke.length < 0.4 ? 1 : Math.min(1, 0.3 + left / 0.35)
    width.push((sum / count) * ink * end * (1 + 0.45 * Math.exp(-gone / 0.07)))
  }
  return stroke
}

/** A line of text as the movements of the pen that write it, from first to last. */
export function write(text: string, seed: number, opens = false, closes = false): Row {
  const r = random(seed), blot = random(seed + 500), strokes: Stroke[] = [], used: Record<string, number> = {}
  /** One of the forms that fit the place, but never the one just used. */
  const choose = (word: string, i: number, w: number) => {
    const key = [...places(word, i, w).map(place => word[i] + place), word[i]].find(k => LETTERS[k])
    if (!key) throw new Error(`The hand has no "${word[i]}"`)
    const forms = LETTERS[key], before = used[key]
    used[key] = before === undefined ? Math.floor(r.next() * forms.length) : (before + 1 + Math.floor(r.next() * (forms.length - 1))) % forms.length
    return forms[used[key]]
  }
  let x = 0
  text.split(' ').forEach((word, w, words) => {
    const late: Point[][] = []
    let pen: Point[] = [], weight = 1, ink = 1, open = false
    const lift = () => {
      if (pen.length > 1) strokes.push(draw(pen, weight, blot, ink))
      pen = []
    }
    const dot = () => {
      for (const path of late.splice(0)) strokes.push(draw(path, 1, blot))
    }
    for (let i = 0; i < word.length; i++) {
      // The row must end with the pen at its far end, so its last word is dotted before the last letter or the stop.
      if (late.length && w === words.length - 1 && i === word.length - 1) {
        const from = pen[pen.length - 1]
        lift()
        dot()
        if (open) pen = [from]
      }
      const letter = choose(word, i, w)
      if (w) x += letter.clear ?? 0
      if (i) x += APART[word[i - 1] + word[i]] ?? 0
      // Nor is a form ever made twice alike: its proportions, its lean, its limbs and every bend change a little.
      const great = opens && w + i === 0, size = (1 + r.spread(0.07)) * (great ? GREAT : 1), lean = SLANT + r.spread(0.06), rise = r.spread(0.05), wide = WIDE + r.spread(0.13), up = 1 + r.spread(0.13), down = 1 + r.spread(0.2)
      const belly = r.spread(0.09), phase = r.range(0, 6.3), hand = 1 + r.spread(0.16)
      const place = (path: Path): Point[] => path.map(([px, py, corner]) => {
        const tall = py > 1 ? 1 + (py - 1) * up : py < 0 ? py * down : py, h = tall * size + rise + r.spread(0.035)
        return [x + (px * wide + belly * Math.sin(py * 2.6 + phase)) * size + h * lean + r.spread(0.035), h, corner]
      })
      letter.strokes.forEach((path, k) => {
        const placed = place(path)
        if (k === 0 && open && letter.from) pen.push(...placed.slice(1))
        else {
          lift()
          const flown = k === 0 && i === 0 && word.length > 1 ? (w === 0 && APPROACHES[`${word[0]}^`]) || APPROACHES[word[0]] : undefined
          pen = flown ? [...place(r.pick(flown)), ...placed.slice(1)] : placed
        }
        weight = hand * (letter.heavy === k ? 1.4 : 1)
        ink = great ? FULL : 1
      })
      if (letter.late) late.push(place(letter.late))
      open = !!letter.to
      x += letter.width * wide * size * TIGHT
    }
    lift()
    dot()
    if (closes && w === words.length - 1) strokes.push(draw(CLOSING.map(([px, py]) => [x + px + py * SLANT, py] as Point), 1.35, blot))
    x += SPACE + r.spread(0.1)
  })
  return { strokes, width: x - SPACE }
}
