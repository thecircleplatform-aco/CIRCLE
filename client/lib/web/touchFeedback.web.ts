import { Platform } from 'react-native';

/** Subtle press ripple on web buttons/links — native apps use platform feedback separately. */
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const id = 'circle-web-touch-feedback';
  if (!document.getElementById(id)) {
    const style = document.createElement('style');
    style.id = id;
    style.textContent = `
      @media (hover: none) and (pointer: coarse) {
        button, a, [role="button"], [data-pressable="true"] {
          -webkit-tap-highlight-color: rgba(34, 158, 217, 0.18);
          transition: transform 0.12s ease, opacity 0.12s ease;
        }
        button:active, a:active, [role="button"]:active, [data-pressable="true"]:active {
          transform: scale(0.98);
          opacity: 0.92;
        }
      }
    `;
    document.head.appendChild(style);
  }
}
