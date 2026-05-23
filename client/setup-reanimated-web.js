// Fix for react-native-reanimated 4.x on web platform
// This polyfills the missing global._getAnimationTimestamp function
if (typeof window !== 'undefined') {
  if (!global._getAnimationTimestamp) {
    global._getAnimationTimestamp = function() {
      return performance.now();
    };
  }
  // Also ensure performance API is available
  if (!window.performance && typeof require !== 'undefined') {
    try {
      window.performance = require('perf_hooks').performance;
    } catch (e) {
      // Fallback if perf_hooks not available
      window.performance = {
        now: () => Date.now()
      };
    }
  }
}
