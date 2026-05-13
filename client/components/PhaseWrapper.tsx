import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

type Props = {
  children: React.ReactNode;
  visible: boolean;
};

export function PhaseWrapper({ children, visible }: Props) {
  if (!visible) return null;

  return (
    <Animated.View 
      entering={FadeIn.duration(300)} 
      exiting={FadeOut.duration(200)} 
      style={StyleSheet.absoluteFill}
    >
      {children}
    </Animated.View>
  );
}
