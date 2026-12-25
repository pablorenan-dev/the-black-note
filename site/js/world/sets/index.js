import { library } from './library.js';
import { office } from './office.js';
import { rooftop } from './rooftop.js';
import { tower } from './tower.js';
import { train } from './train.js';
import { voidSet } from './void.js';

export const SETS = { office, rooftop, train, library, tower, void: voidSet };
