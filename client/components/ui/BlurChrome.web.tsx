import React from 'react';
import { View, type ViewProps } from 'react-native';

type Props = ViewProps & {
  intensity?: number;
  tint?: 'light' | 'dark' | 'default' | string;
  experimentalBlurMethod?: string;
};

/** Web must never import `expo-blur` (native view manager at module scope). */
export function BlurChrome({
  children,
  style,
  intensity: _i,
  tint: _t,
  experimentalBlurMethod: _e,
  ...rest
}: Props) {
  return (
    <View style={style} {...rest}>
      {children}
    </View>
  );
}
