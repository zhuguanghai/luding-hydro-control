import { useSyncExternalStore } from 'react';
import { engine, type SimState } from '../engine/sim';

export function useSim<T>(selector: (s: SimState) => T): T {
  // 快照用单调递增版本号（每次 emit 变化），渲染期间再从可变 store 读取派生值
  useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engine.version,
  );
  return selector(engine.state);
}

export function useSimState(): SimState {
  useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engine.version,
  );
  return engine.state;
}
