export const SOFT_VOLUME = 0.12;

export type AudioState = {
  enabled: boolean;
  sourceAvailable: boolean;
  userGestureSeen: boolean;
  initialized: boolean;
  volume: number;
};

export type AudioStateEvent =
  | { type: "USER_GESTURE" }
  | { type: "TOGGLE" }
  | { type: "SOURCE_CHANGED"; available: boolean };

export function createAudioState(sourceAvailable: boolean): AudioState {
  return {
    enabled: true,
    sourceAvailable,
    userGestureSeen: false,
    initialized: false,
    volume: SOFT_VOLUME,
  };
}

function canInitialize(state: AudioState): boolean {
  return state.enabled && state.sourceAvailable && state.userGestureSeen;
}

export function reduceAudioState(state: AudioState, event: AudioStateEvent): AudioState {
  switch (event.type) {
    case "USER_GESTURE": {
      if (state.userGestureSeen) return state;
      const next = { ...state, userGestureSeen: true };
      return { ...next, initialized: canInitialize(next) };
    }
    case "TOGGLE": {
      const next = { ...state, enabled: !state.enabled };
      return {
        ...next,
        initialized: next.initialized || canInitialize(next),
      };
    }
    case "SOURCE_CHANGED": {
      const next = { ...state, sourceAvailable: event.available };
      return {
        ...next,
        initialized: next.initialized || canInitialize(next),
      };
    }
  }
}
