// Stage registry (order = unlock order). The Remix unlocks when all six are cleared.
import { BlobBand } from './blobband.js';
import { PogoPals } from './pogopals.js';
import { DumplingLine } from './dumplingline.js';
import { EchoCats } from './echocats.js';
import { RocketBarber } from './rocketbarber.js';
import { NightDrummers } from './nightdrummers.js';
import { Remix } from './remix.js';

export const STAGES = [BlobBand, PogoPals, DumplingLine, EchoCats, RocketBarber, NightDrummers];
export const REMIX_STAGE = Remix;
export const ALL_STAGES = [...STAGES, Remix];
