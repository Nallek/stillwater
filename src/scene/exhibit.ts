import type { PlacedItemRecord } from '../game/ecosystem';
import type { CreaturesRig } from './creatures';
import type { DecorRig } from './decor';

// An unsaved, living example. The front channel is left open for schooling fish.
const planting: PlacedItemRecord[] = [
  { id: 'vallisneria', x: -0.75, z: -0.75, rotY: 0.1 },
  { id: 'ludwigia', x: -0.06, z: -0.75, rotY: 0 },
  { id: 'vallisneria', x: 0.72, z: -0.76, rotY: 1.8 },
  { id: 'driftwood', x: 0.35, z: -0.04, rotY: 0 },
  { id: 'javaFern', x: -0.68, z: -0.02, rotY: 0.2 },
  { id: 'lavaRock', x: -0.71, z: 0.65, rotY: 0.3 },
  { id: 'anubias', x: -0.05, z: 0.65, rotY: 0 },
  { id: 'mossCushion', x: 0.63, z: 0.60, rotY: 0.3 },
  { id: 'frogbit', x: 0.63, z: 0.32, rotY: 0.25 },
  { id: 'frogbit', x: -0.64, z: -0.12, rotY: 0 },
];

export function showExhibit(decor: DecorRig, creatures: CreaturesRig) {
  decor.clearAndRebuild(planting);
  for (let i = 0; i < 6; i++) creatures.addCreature('rasbora');
  for (let i = 0; i < 3; i++) creatures.addCreature('danio');
  creatures.addCreature('gourami');
  creatures.addCreature('shrimp');
  creatures.addCreature('blueShrimp');
  creatures.addCreature('snail');
}
