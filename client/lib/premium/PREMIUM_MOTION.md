# Circle premium motion stack

Libraries: **Reanimated**, **Gesture Handler**, **Skia**, **FlashList**, **Moti**, **Lottie**.

## Usage

- Lists: `PremiumFlashList` or `MessageList` (`variant="chat"` | `"chatRow"`).
- Press feedback: `PremiumPressable` (UI-thread scale + haptics).
- Glass / gradient chrome: `SkiaGlassSurface` (native GPU; web solid fallback).
- Motion tokens: `lib/premium/motionPresets.ts` (`premiumEnter`, `premiumSpring`, …).
- Boot / empty: `LottieState`.
- Root: `PremiumExperienceProvider` in `App.js` (screens + freeze).

## Android

- FlashList `removeClippedSubviews` on Android only.
- Legacy layout animations disabled in `configurePremiumNativeApp`.
- Prefer `estimatedItemSize` accurate per list type.

## Avoid

- Animating every recycled list cell on mount.
- Skia on every row (use sparingly on chrome).
- Mixing RN `Animated` and Reanimated on the same property.
