// Stage registry (order = unlock order, roughly easiest to hardest).
// The Remix unlocks when all eight are cleared.
import { BlobBand } from './blobband.js';
import { PogoPals } from './pogopals.js';
import { DumplingLine } from './dumplingline.js';
import { EchoCats } from './echocats.js';
import { ShadowShow } from './shadowshow.js';
import { RocketBarber } from './rocketbarber.js';
import { SkyShow } from './skyshow.js';
import { NightDrummers } from './nightdrummers.js';
import { Remix } from './remix.js';

export const STAGES = [BlobBand, PogoPals, DumplingLine, EchoCats, ShadowShow, RocketBarber, SkyShow, NightDrummers];
export const REMIX_STAGE = Remix;
export const ALL_STAGES = [...STAGES, Remix];
