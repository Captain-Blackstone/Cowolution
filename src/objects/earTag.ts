import Phaser from 'phaser';
import { currentDesign } from '../art';

/**
 * The blue DNA ear tag a sequenced animal wears (sequenced at one position or more). The picture is
 * public/art{,-painted}/ear-tag.png, made by mockups/ear-tag/make_ear_tag.py; where it hangs on each cow picture
 * (just under the near ear) comes from mockups/ear-tag/anchors.py, as a fraction of the picture's size.
 */
export const EAR_TAG_KEY = 'ear-tag';

/** The tag's width as a fraction of a cow picture's width, and its stud (the point that sits on the ear). */
const TAG_WIDTH = 0.1036;
const TAG_ORIGIN = { x: 0.651, y: 0.187 };

type Anchors = Readonly<Record<string, readonly [number, number]>>;
const ANCHORS: Readonly<Record<'clay' | 'painted', Anchors>> = {
  clay: {
    'art-female-black': [0.666, 0.208],
    'art-female-black-white': [0.66, 0.213],
    'art-female-brown': [0.629, 0.228],
    'art-female-brown-white': [0.662, 0.208],
    'art-female-red': [0.661, 0.209],
    'art-female-red-white': [0.654, 0.205],
    'art-female-white': [0.67, 0.212],
    'art-female-white-black': [0.663, 0.201],
    'art-male-black': [0.58, 0.283],
    'art-male-black-white': [0.584, 0.283],
    'art-male-brown': [0.596, 0.283],
    'art-male-brown-white': [0.62, 0.27],
    'art-male-red': [0.588, 0.28], // set by hand: the pink inside its ear is too faint to find
    'art-male-red-white': [0.607, 0.285],
    'art-male-white': [0.591, 0.276],
    'art-male-white-black': [0.592, 0.275],
  },
  painted: {
    'art-female-black': [0.699, 0.187],
    'art-female-black-white': [0.684, 0.198],
    'art-female-brown': [0.698, 0.191],
    'art-female-brown-white': [0.693, 0.193],
    'art-female-red': [0.702, 0.191],
    'art-female-red-white': [0.702, 0.191],
    'art-female-white': [0.71, 0.188],
    'art-female-white-black': [0.7, 0.185],
    'art-male-black': [0.627, 0.273],
    'art-male-black-white': [0.626, 0.271],
    'art-male-brown': [0.646, 0.277],
    'art-male-brown-white': [0.641, 0.278],
    'art-male-red': [0.639, 0.277],
    'art-male-red-white': [0.643, 0.279],
    'art-male-white': [0.638, 0.271],
    'art-male-white-black': [0.624, 0.273],
  },
};

/** Where the tag hangs on a picture (a fraction of its size); the drawn fallback cows get a female/male guess. */
function anchorFor(textureKey: string, male: boolean): readonly [number, number] {
  const set = ANCHORS[currentDesign() === 'painted' ? 'painted' : 'clay'];
  return set[textureKey] ?? set[male ? 'art-male-brown' : 'art-female-brown'];
}

/** Puts the tag on the animal's ear: follows its position, size, facing, tilt and fading. */
export function placeEarTag(tag: Phaser.GameObjects.Image, animal: Phaser.GameObjects.Sprite, male: boolean): void {
  const frame = animal.frame;
  const [u, v] = anchorFor(animal.texture.key, male);
  let dx = (u - animal.originX) * frame.width;
  const dy = (v - animal.originY) * frame.height;
  if (animal.flipX) dx = -dx;
  const sx = dx * animal.scaleX;
  const sy = dy * animal.scaleY;
  const cos = Math.cos(animal.rotation);
  const sin = Math.sin(animal.rotation);
  tag.setPosition(animal.x + sx * cos - sy * sin, animal.y + sx * sin + sy * cos);
  tag.setRotation(animal.rotation);
  tag.setFlipX(animal.flipX);
  tag.setOrigin(animal.flipX ? 1 - TAG_ORIGIN.x : TAG_ORIGIN.x, TAG_ORIGIN.y);
  tag.setScale((frame.width * animal.scaleX * TAG_WIDTH) / tag.frame.width);
  tag.setDepth(animal.depth + 0.1);
  tag.setAlpha(animal.alpha);
  tag.setVisible(animal.visible);
}
