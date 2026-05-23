// Web stub for react-native-worklets — native serialization must not run on web.
// Mirrors the public API from node_modules/react-native-worklets/src/index.ts with safe no-ops.

const identity = (v) => v;
const noop = () => {};
const asyncNoop = async () => {};
const fnPassthrough = (fn) => (typeof fn === 'function' ? fn : noop);

// Install globals that react-native-reanimated expects from the worklets runtime setup.
// Without these, reanimated crashes on web because the native worklets package normally
// installs them via PlatformChecker SHOULD_BE_USE_WEB code paths.
const _g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
const _perfNow = () => {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
};
if (typeof _g._getAnimationTimestamp !== 'function') _g._getAnimationTimestamp = _perfNow;
if (typeof _g._WORKLET === 'undefined') _g._WORKLET = false;
if (typeof _g._IS_FABRIC === 'undefined') _g._IS_FABRIC = false;
if (typeof _g.__RUNTIME_KIND === 'undefined') _g.__RUNTIME_KIND = 1; // React Native Runtime
if (typeof _g.__callMicrotasks !== 'function') _g.__callMicrotasks = noop;
if (typeof _g._microtaskQueueFinalizers === 'undefined') _g._microtaskQueueFinalizers = [];
if (typeof _g._scheduleHostFunctionOnJS !== 'function') {
  _g._scheduleHostFunctionOnJS = (fn, ...args) => {
    if (typeof fn === 'function') queueMicrotask(() => fn(...args));
  };
}

// Reanimated-specific globals (normally installed via native bindings; safe no-ops on web).
if (typeof _g._REANIMATED_IS_REDUCED_MOTION === 'undefined') _g._REANIMATED_IS_REDUCED_MOTION = false;
if (typeof _g._REANIMATED_VERSION_CPP === 'undefined') _g._REANIMATED_VERSION_CPP = '4.1.1';
if (typeof _g._REANIMATED_VERSION_JS === 'undefined') _g._REANIMATED_VERSION_JS = '4.1.1';
if (typeof _g._dispatchCommand !== 'function') _g._dispatchCommand = noop;
if (typeof _g._frameCallbackRegistry === 'undefined') {
  _g._frameCallbackRegistry = {
    registerFrameCallback: () => 0,
    unregisterFrameCallback: noop,
    manageStateFrameCallback: noop,
  };
}
if (typeof _g._measure !== 'function') _g._measure = () => ({ x: 0, y: 0, width: 0, height: 0, pageX: 0, pageY: 0 });
if (typeof _g._notifyAboutEnd !== 'function') _g._notifyAboutEnd = noop;
if (typeof _g._notifyAboutProgress !== 'function') _g._notifyAboutProgress = noop;
if (typeof _g._setGestureState !== 'function') _g._setGestureState = noop;
if (typeof _g._tagToJSPropNamesMapping === 'undefined') _g._tagToJSPropNamesMapping = {};
if (typeof _g._updateProps !== 'function') _g._updateProps = noop;

// Deprecated / shareable APIs
const isShareableRef = () => false;
const makeShareable = identity;
const makeShareableCloneOnUIRecursive = identity;
const makeShareableCloneRecursive = identity;
const shareableMappingCache = {
  set: noop,
  get: () => undefined,
  delete: noop,
};

// Feature flags
const getStaticFeatureFlag = () => false;
const setDynamicFeatureFlag = noop;

// Synchronizable
const isSynchronizable = () => false;
const createSynchronizable = (initial) => {
  let value = initial;
  return {
    getDirty: () => value,
    setDirty: (v) => { value = v; },
    getBlocking: () => value,
    setBlocking: (v) => { value = v; },
    lock: noop,
    unlock: noop,
  };
};

// Runtime kind
const RuntimeKind = Object.freeze({ ReactNative: 1, UI: 2, Worker: 3 });
const getRuntimeKind = () => RuntimeKind.ReactNative;

// Runtimes
const createWorkletRuntime = () => ({ name: 'web-stub' });
const runOnRuntime = (_runtime, fn) => fnPassthrough(fn);

// Serializable — primary fix for the current error
const createSerializable = (value) => ({
  __workletHash: 0,
  __initData: { code: '', location: '', sourceMap: '' },
  value,
});
const isSerializableRef = () => false;
const serializableMappingCache = {
  set: noop,
  get: () => undefined,
  delete: noop,
};

// Threads
const callMicrotasks = noop;
const executeOnUIRuntimeSync = (fn) => (...args) => (typeof fn === 'function' ? fn(...args) : undefined);
const runOnJS = (fn) => (...args) => {
  if (typeof fn === 'function') return fn(...args);
  return undefined;
};
const runOnUI = (fn) => (...args) => {
  if (typeof fn === 'function') return fn(...args);
  return undefined;
};
const runOnUIAsync = (fn) => async (...args) => {
  if (typeof fn === 'function') return fn(...args);
  return undefined;
};
const runOnUISync = (fn) => (...args) => {
  if (typeof fn === 'function') return fn(...args);
  return undefined;
};
const scheduleOnRN = (fn, ...args) => {
  if (typeof fn === 'function') queueMicrotask(() => fn(...args));
};
const scheduleOnUI = (fn, ...args) => {
  if (typeof fn === 'function') queueMicrotask(() => fn(...args));
};
const unstable_eventLoopTask = (fn) => fnPassthrough(fn);

// Worklet function helpers
const isWorkletFunction = () => false;

// WorkletsModule
const WorkletsModule = {
  createSerializable: createSerializable,
  scheduleOnUI: scheduleOnUI,
  scheduleOnRN: scheduleOnRN,
};

// Error class
class WorkletsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WorkletsError';
  }
}

module.exports = {
  // Deprecated / shareable
  isShareableRef,
  makeShareable,
  makeShareableCloneOnUIRecursive,
  makeShareableCloneRecursive,
  shareableMappingCache,
  // Feature flags
  getStaticFeatureFlag,
  setDynamicFeatureFlag,
  // Synchronizable
  isSynchronizable,
  createSynchronizable,
  // Runtime kind
  getRuntimeKind,
  RuntimeKind,
  // Runtimes
  createWorkletRuntime,
  runOnRuntime,
  // Serializable
  createSerializable,
  isSerializableRef,
  serializableMappingCache,
  // Threads
  callMicrotasks,
  executeOnUIRuntimeSync,
  runOnJS,
  runOnUI,
  runOnUIAsync,
  runOnUISync,
  scheduleOnRN,
  scheduleOnUI,
  unstable_eventLoopTask,
  // Worklet helpers
  isWorkletFunction,
  // Module + error
  WorkletsModule,
  WorkletsError,
};
