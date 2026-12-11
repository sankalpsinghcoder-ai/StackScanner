import type { Adapter, EcosystemId } from '../types';
import { cargoAdapter } from './cargo';
import { composerAdapter } from './composer';
import { goAdapter } from './go';
import { npmAdapter } from './npm';
import { pipAdapter } from './pip';

export const adapters: Adapter[] = [npmAdapter, pipAdapter, goAdapter, cargoAdapter, composerAdapter];
export const adapterById = Object.fromEntries(adapters.map((a) => [a.id, a])) as Record<EcosystemId, Adapter>;
